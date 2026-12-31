import { Transaction, UserProfile } from '../types';
import { getManagedUsers } from '../services/passwordService';
import { DEFAULT_SIGNER_REGISTRY } from '../config/defaultSignerRegistry';
import {
  getSignerRegistry,
  resolveSignerDisplay,
  resolveSignerStatusByName,
  SignerDisplayResolution
} from './signerRegistry';

const NON_FINAL_PRINT_STATUSES = new Set(['PENDING', 'PENDING_SM', 'PENDING_PM', 'DRAFT']);

function normalizeProjectList(assignedProject?: string): string[] {
  return String(assignedProject || '')
    .toUpperCase()
    .split(/[,;/\s]+/)
    .map(p => p.trim())
    .filter(Boolean);
}

function findUserCandidatesForRole(role: 'SM' | 'PM', projectCode?: string): UserProfile[] {
  const targetRole = role === 'PM' ? 'PROJECT_MANAGER' : 'SITE_MANAGER';
  const proj = String(projectCode || '').trim().toUpperCase();
  let users: UserProfile[] = [];
  try {
    users = getManagedUsers();
  } catch {
    users = [];
  }

  const matching = users.filter(u => {
    const r = String(u?.role || '').trim().toUpperCase();
    const name = String(u?.name || '').trim();
    return Boolean(name) && r === targetRole;
  });

  if (!matching.length) return [];

  const scored = matching.map(u => {
    const projects = normalizeProjectList(u.assignedProject);
    const exactMatch = Boolean(proj) && projects.includes(proj);
    const allMatch = projects.length === 0 || projects.includes('ALL');
    const score = exactMatch ? 2 : allMatch ? 1 : 0;
    return { user: u, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map(s => s.user);
}

function resolvePendingFallbackCandidate(role: 'SM' | 'PM', projectCode?: string): string {
  const userCandidates = findUserCandidatesForRole(role, projectCode);

  // 1. Prefer an ACTIVE user matching role (+ project) from the Users directory.
  const activeUser = userCandidates.find(u => {
    const st = resolveSignerStatusByName(u.name);
    return st !== 'RESIGNED' && st !== 'CLEARED';
  });
  if (activeUser) return String(activeUser.name).trim();

  // 2. Otherwise prefer an ACTIVE entry in the live signer registry.
  const activeReg = getSignerRegistry().find(e => e.role === role && e.status === 'ACTIVE');
  if (activeReg) return String(activeReg.name).trim();

  // 3. Otherwise prefer an ACTIVE bundled default signer.
  const activeDefault = DEFAULT_SIGNER_REGISTRY.find(e => e.role === role && e.status === 'ACTIVE');
  if (activeDefault) return String(activeDefault.name).trim().toUpperCase();

  // 4. If no active signer exists for this role (e.g. sole SM is RESIGNED),
  //    return the matching directory/registry signer so resolveSignerDisplay()
  //    applies the role's hide switch cleanly:
  //      - hide switch ON  -> '-' (hidden)
  //      - hide switch OFF -> real name + '(Resign)'
  if (userCandidates.length > 0) return String(userCandidates[0].name).trim();

  const anyReg = getSignerRegistry().find(e => e.role === role);
  if (anyReg) return String(anyReg.name).trim();

  const anyDefault = DEFAULT_SIGNER_REGISTRY.find(e => e.role === role);
  if (anyDefault) return String(anyDefault.name).trim().toUpperCase();

  return '';
}

/**
 * Shared signer resolver for BOTH the on-screen Voucher Card/Preview and the
 * printed A5 PDF.
 *
 * - If the voucher already has a recorded approver name (approvalSm/approvalPm),
 *   always display that exact recorded name filtered by the role's hide switch.
 * - If the voucher is NOT yet approved (PENDING / PENDING_SM / PENDING_PM /
 *   DRAFT) and the slot is still blank (because the voucher is printed first
 *   for physical wet signatures), resolve the expected signer name from the
 *   Users directory / registry and pass it through the exact same role-scoped
 *   hide switch (`hideRetiredSm` for SM, `hideRetiredPm` for PM).
 * - Never backfills a blank slot on an APPROVED voucher (keeps cleared/blank
 *   audit states honest).
 */
export function resolveVoucherSignerDisplay(
  tx: Pick<Transaction, 'status' | 'approvalSm' | 'approvalPm' | 'projectCode'>,
  role: 'SM' | 'PM'
): SignerDisplayResolution {
  const recorded = String(role === 'PM' ? tx.approvalPm || '' : tx.approvalSm || '').trim();
  if (recorded) {
    return resolveSignerDisplay(recorded, false, role);
  }

  const statusUpper = String(tx.status || '').trim().toUpperCase();
  if (!NON_FINAL_PRINT_STATUSES.has(statusUpper)) {
    return { display: '', cleared: true, resigned: false };
  }

  const fallbackName = resolvePendingFallbackCandidate(role, tx.projectCode);
  if (!fallbackName) {
    return { display: '', cleared: true, resigned: false };
  }

  return resolveSignerDisplay(fallbackName, false, role);
}
