/**
 * GATE MVP Frontend Phase 1 — Project Scoping feature-flag service + mock data.
 *
 * Flag semantics mirror the backend EXACTLY (webhook.gs, W3 System_Config reader):
 *   - Tab `System_Config`, header columns `KEY` and `VALUE` (or `NILAI`).
 *   - Key `PROJECT_SCOPING_ENABLED`.
 *   - Only the literal 'ON' (case-insensitive, trimmed) enables scoping.
 *   - Missing tab / missing row / empty value / read failure => OFF (fail-closed).
 *
 * Everything in this file is ADDITIVE for v3.16.4 (Phase 1 MVP):
 * when the flag resolves OFF, every flag-gated surface renders nothing and the
 * UI stays identical to the v3.16.3 baseline.
 *
 * Phase 2 handoff (do NOT wire real persistence before then):
 *   - MOCK_PROJECTS / MOCK_CASH_BY_PROJECT / MOCK_UNASSIGNED_AMOUNT /
 *     MOCK_TOTAL_CASH are replaced by the real Projects tab + per-project cash
 *     aggregation endpoints.
 *   - ProjectAssignmentModal persistence moves to the backend project-access
 *     fields (update_user), replacing the Phase 1 local-only save.
 */
import { fetchSheetViaWebhook } from './webhookReadService';
import { UserProfile } from '../types';

/** Switch key in System_Config — same literal as webhook.gs PROJECT_SCOPING_SWITCH_KEY. */
export const PROJECT_SCOPING_SWITCH_KEY = 'PROJECT_SCOPING_ENABLED';

/** localStorage cache of the last successfully-read flag (first-paint / offline). */
const FLAG_CACHE_KEY = 'gate_project_scoping_flag_v1';

/** localStorage key for the active project scope (per UI kit contract). */
const CURRENT_PROJECT_KEY = 'gate_current_project';

/** Super Admin identification — same email as BOOTSTRAP_SUPER_ADMIN (passwordService). */
export const SUPER_ADMIN_EMAIL = 'finance.geotekindo@gmail.com';

/** A project as rendered by Phase 1 surfaces (Phase 2 may add fields). */
export interface ScopingProject {
  code: string;
  name: string;
  site?: string;
  status?: 'active' | 'archived';
  projectAdminEmail?: string;
  createdAt?: string;
}

/** Per-project cash entry for the Phase 1 Cash-on-Hand card (mock). */
export interface ScopingCashEntry {
  code: string;
  name: string;
  amount: number;
}

/* ------------------------------------------------------------------ */
/* Flag read — fail-closed                                             */
/* ------------------------------------------------------------------ */

function readCachedFlag(): boolean | null {
  try {
    const raw = localStorage.getItem(FLAG_CACHE_KEY);
    if (raw === 'ON') return true;
    if (raw === 'OFF') return false;
  } catch {}
  return null;
}

function writeCachedFlag(on: boolean): void {
  try {
    localStorage.setItem(FLAG_CACHE_KEY, on ? 'ON' : 'OFF');
  } catch {}
}

/**
 * Read PROJECT_SCOPING_ENABLED from the System_Config tab via the existing
 * `read_sheet` webhook action (same channel as projectService's Projects-tab
 * read). Only the literal 'ON' (case-insensitive) returns true; anything else
 * — missing tab, missing KEY/VALUE columns, missing row, empty value, network
 * failure — returns false (fail-closed), identical to the backend reader.
 *
 * On a SUCCESSFUL read the result is cached so the next first-paint and
 * offline sessions can restore the last known state; on read failure the
 * cached value is used (still defaulting to false when no cache exists).
 */
export async function fetchProjectScopingFlag(): Promise<boolean> {
  try {
    const sheet = await fetchSheetViaWebhook('System_Config');
    if (!sheet) {
      // Tab missing/unreadable → backend semantics: OFF. Keep any cache for
      // offline first-paint, but the authoritative answer is OFF.
      const cached = readCachedFlag();
      return cached === true ? true : false;
    }
    const headers = (sheet.headers || []).map(h => String(h || '').trim().toUpperCase());
    let keyIdx = -1;
    let valIdx = -1;
    for (let i = 0; i < headers.length; i++) {
      if (keyIdx === -1 && headers[i] === 'KEY') keyIdx = i;
      if (valIdx === -1 && (headers[i] === 'VALUE' || headers[i] === 'NILAI')) valIdx = i;
    }
    if (keyIdx === -1 || valIdx === -1) return false;
    const wanted = PROJECT_SCOPING_SWITCH_KEY.trim().toUpperCase();
    let enabled = false;
    for (const row of sheet.rows || []) {
      if (String(row[keyIdx] || '').trim().toUpperCase() === wanted) {
        enabled = String(row[valIdx] || '').trim().toUpperCase() === 'ON';
        break;
      }
    }
    writeCachedFlag(enabled);
    return enabled;
  } catch {
    // Any failure is fail-closed: fall back to last known cache, else OFF.
    const cached = readCachedFlag();
    return cached === true ? true : false;
  }
}

/* ------------------------------------------------------------------ */
/* Current project scope persistence                                   */
/* ------------------------------------------------------------------ */

/** Read the persisted project scope; 'ALL' when unset (consolidated view). */
export function getSavedCurrentProject(): string {
  try {
    const raw = localStorage.getItem(CURRENT_PROJECT_KEY);
    if (raw && raw.trim()) return raw.trim();
  } catch {}
  return 'ALL';
}

/** Persist the active project scope ('ALL' or a project code). */
export function saveCurrentProject(code: string): void {
  try {
    localStorage.setItem(CURRENT_PROJECT_KEY, code || 'ALL');
  } catch {}
}

/* ------------------------------------------------------------------ */
/* Role predicates (no new role enum — locked in the approved spec)    */
/* ------------------------------------------------------------------ */

/** Super Admin is identified by EMAIL (mirrors BOOTSTRAP_SUPER_ADMIN). */
export function isSuperAdminEmail(email: string | undefined | null): boolean {
  return String(email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

/** Admin-or-above: role ADMIN (Super Admin also carries role ADMIN). */
export function isAdminRole(user: UserProfile | null | undefined): boolean {
  return !!user && user.role === 'ADMIN';
}

/**
 * Project Admin = role ADMIN + NOT the Super Admin email + assigned to one
 * specific project (not 'ALL' / empty). Per the locked role model this needs
 * no new role enum.
 */
export function isProjectAdminUser(user: UserProfile | null | undefined): boolean {
  if (!user || user.role !== 'ADMIN') return false;
  if (isSuperAdminEmail(user.email)) return false;
  const p = String(user.assignedProject || '').trim().toUpperCase();
  return p !== '' && p !== 'ALL';
}

/* ------------------------------------------------------------------ */
/* Phase 1 MOCK data (from the UI kit; replaced in Phase 2)            */
/* ------------------------------------------------------------------ */

/** Mock project master — PHASE 2 HANDOFF: replace with real Projects tab. */
export const MOCK_PROJECTS: ScopingProject[] = [
  {
    code: '26IN04',
    name: 'Tower A Jakarta',
    site: 'Jakarta',
    status: 'active',
    projectAdminEmail: 'admin.towerA@company.com',
    createdAt: '2026-01-15'
  },
  {
    code: '26IN05',
    name: 'Warehouse Surabaya',
    site: 'Surabaya',
    status: 'active',
    projectAdminEmail: 'admin.wh@company.com',
    createdAt: '2026-02-20'
  },
  {
    code: '26IN06',
    name: 'Office Building Bandung',
    site: 'Bandung',
    status: 'active',
    projectAdminEmail: 'admin.office@company.com',
    createdAt: '2026-03-10'
  },
  {
    code: '27IN01',
    name: 'New Site Medan',
    site: 'Medan',
    status: 'active',
    projectAdminEmail: 'admin.newsite@company.com',
    createdAt: '2026-10-01'
  }
];

/** Mock per-project cash — PHASE 2 HANDOFF: replace with real aggregation. */
export const MOCK_CASH_BY_PROJECT: ScopingCashEntry[] = [
  { code: '26IN04', name: 'Tower A Jakarta', amount: 4200000 },
  { code: '26IN05', name: 'Warehouse Surabaya', amount: 3100000 },
  { code: '26IN06', name: 'Office Building Bandung', amount: 3800000 }
];

/** Mock unassigned cash bucket — PHASE 2 HANDOFF. */
export const MOCK_UNASSIGNED_AMOUNT = 1400000;

/** Mock consolidated total — PHASE 2 HANDOFF. (4.2 + 3.1 + 3.8 + 1.4 = 12.5M ✓) */
export const MOCK_TOTAL_CASH = 12500000;
