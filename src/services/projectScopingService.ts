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
import { fetchSheetViaWebhook, callWebhookActionRaw } from './webhookReadService';
import { getSessionTokenForWebhook } from './sessionService';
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
/* Phase 2 real data layer (replaces the Phase 1 MOCK_* constants)     */
/* ------------------------------------------------------------------ */

export interface ScopingProjectListResult {
  /** Echo of the server-side flag from the list_projects response. */
  scopingEnabled: boolean;
  projects: ScopingProject[];
}

/**
 * Fetch the real project registry via webhook `list_projects` (RBAC read
 * action; server already filters the list to the caller's accessible
 * projects for non-Super-Admin viewers). Maps the backend row shape
 * {code,name,site,status,adminEmail,createdAt,createdBy} onto ScopingProject.
 *
 * Backend status values are ACTIVE / ARCHIVED / PENDING; Phase 1 surfaces
 * only distinguish 'archived' vs everything-else, so PENDING renders as
 * active (no new UI state introduced in Phase 2).
 *
 * Fail-closed: transport failure / success:false → empty list (surfaces then
 * render their existing empty states).
 */
export async function fetchScopingProjects(): Promise<ScopingProjectListResult> {
  try {
    const json = await callWebhookActionRaw('list_projects');
    if (!json || json.success !== true) return { scopingEnabled: false, projects: [] };
    const payload = json.data !== undefined ? json.data : json;
    const scopingEnabled = payload.scopingEnabled === true;
    const rawList = Array.isArray(payload.projects) ? payload.projects : [];
    const projects: ScopingProject[] = [];
    for (const p of rawList) {
      const code = String((p && p.code) || '').trim().toUpperCase();
      if (!code) continue;
      const statusRaw = String((p && p.status) || '').trim().toLowerCase();
      const adminEmail = String((p && p.adminEmail) || '').trim();
      const createdAt = String((p && p.createdAt) || '').trim();
      projects.push({
        code,
        name: String((p && p.name) || '').trim(),
        site: String((p && p.site) || '').trim() || undefined,
        status: statusRaw === 'archived' ? 'archived' : 'active',
        projectAdminEmail: adminEmail || undefined,
        createdAt: createdAt || undefined
      });
    }
    return { scopingEnabled, projects };
  } catch {
    return { scopingEnabled: false, projects: [] };
  }
}

export interface ProjectCashAggregation {
  cashByProject: ScopingCashEntry[];
  unassignedAmount: number;
  totalCash: number;
}

/**
 * Real per-project cash aggregation for the dashboard card, built from the
 * webhook `get_cash_on_hand` entries (transfer = inflow, expense = outflow;
 * per-entry net = transfer − expense, mirroring the sheet semantics).
 *
 * W7 LIMITATION (until the Sheets PROJECT column lands — pending Step 0):
 * entries carry no dedicated project field, so each entry is attributed by
 * matching its `source` / `department` text against the known project codes
 * (exact match first, then code-contained). Entries matching no known project
 * go to the unassigned bucket. totalCash is the grand net over ALL entries,
 * so cashByProject + unassigned always reconciles to the total.
 */
export async function fetchProjectCashAggregation(projects: ScopingProject[]): Promise<ProjectCashAggregation> {
  const empty: ProjectCashAggregation = { cashByProject: [], unassignedAmount: 0, totalCash: 0 };
  try {
    const json = await callWebhookActionRaw('get_cash_on_hand');
    if (!json || json.success !== true) return empty;
    const payload = json.data !== undefined ? json.data : json;
    const entries = Array.isArray(payload.entries) ? payload.entries : [];
    const knownCodes = projects.map(p => p.code);
    const byCode: Record<string, number> = {};
    let unassigned = 0;
    let total = 0;
    for (const e of entries) {
      const transfer = Number(e && e.transfer) || 0;
      const expense = Number(e && e.expense) || 0;
      const net = transfer - expense;
      total += net;
      const source = String((e && e.source) || '').trim().toUpperCase();
      const dept = String((e && e.department) || '').trim().toUpperCase();
      let match = '';
      // Pass 1: exact equality on either field.
      for (const code of knownCodes) {
        if (source === code || dept === code) { match = code; break; }
      }
      // Pass 2: field contains the code (e.g. "PROYEK 26IN04").
      if (!match) {
        for (const code of knownCodes) {
          if ((source && source.indexOf(code) !== -1) || (dept && dept.indexOf(code) !== -1)) { match = code; break; }
        }
      }
      if (match) byCode[match] = (byCode[match] || 0) + net;
      else unassigned += net;
    }
    // One row per known project (0 included), registry order.
    const cashByProject: ScopingCashEntry[] = projects.map(p => ({
      code: p.code,
      name: p.name,
      amount: byCode[p.code] || 0
    }));
    return { cashByProject, unassignedAmount: unassigned, totalCash: total };
  } catch {
    return empty;
  }
}

/* ------------------------------------------------------------------ */
/* Multi-project access values — canonical ';' separator               */
/* ------------------------------------------------------------------ */

/**
 * Parse a stored assignedProject value into the modal's selection shape.
 * Accepts BOTH separators (canonical ';' from webhook.gs
 * canonicaliseProjectField and legacy ',' from Phase 1 local saves).
 */
export function parseAssignedProjectList(raw: string): string[] | 'ALL' {
  const s = String(raw || '').trim().toUpperCase();
  if (!s || s === 'ALL') return 'ALL';
  const parts = s.split(/[;,]/).map(x => x.trim()).filter(Boolean);
  if (parts.length === 0 || parts.indexOf('ALL') !== -1) return 'ALL';
  return Array.from(new Set(parts));
}

/**
 * Serialize the modal selection to the canonical backend form: ';'-joined,
 * de-duplicated, uppercased; 'ALL' absorbs any mix. Mirrors webhook.gs
 * canonicaliseProjectField so what we send is what the server re-derives.
 */
export function joinAssignedProjectList(next: string[] | 'ALL'): string {
  if (next === 'ALL') return 'ALL';
  const codes = Array.from(new Set(next.map(c => String(c || '').trim().toUpperCase()).filter(Boolean)));
  if (codes.length === 0 || codes.indexOf('ALL') !== -1) return 'ALL';
  return codes.join(';');
}

/* ------------------------------------------------------------------ */
/* Project-access persistence via webhook `update_user`                */
/* ------------------------------------------------------------------ */

export interface ProjectAccessUpdateResult {
  success: boolean;
  message?: string;
}

/**
 * Persist a user's project access through the backend W4 assignment chain
 * (webhook `update_user` → validateProjectAssignment_ → Users sheet write).
 * Payload matches handleUpdateUser's contract: target via `email`, changed
 * fields NESTED under `updates`, plus the live session token (RBAC admin
 * actions require a valid session server-side).
 *
 * The caller must hold the ADMIN role server-side; the server replies with
 * `success:false` + `error` when the assignment is rejected (unknown code,
 * assigner lacks authority over a target's project, etc.).
 */
export async function persistProjectAccessViaWebhook(
  targetEmail: string,
  assignedProject: string
): Promise<ProjectAccessUpdateResult> {
  const em = String(targetEmail || '').trim().toLowerCase();
  if (!em) return { success: false, message: 'Email target kosong.' };
  const value = String(assignedProject || '').trim() || 'ALL';
  let sessionToken = '';
  try { sessionToken = getSessionTokenForWebhook() || ''; } catch {}
  try {
    const json = await callWebhookActionRaw('update_user', {
      email: em,
      updates: { assignedProject: value },
      ...(sessionToken ? { sessionToken } : {})
    });
    if (!json) return { success: false, message: 'Webhook tidak tersedia / gagal dihubungi.' };
    if (json.success === true) return { success: true };
    return {
      success: false,
      message: String(json.error || json.message || 'Penugasan proyek ditolak oleh server.')
    };
  } catch {
    return { success: false, message: 'Gagal menyimpan akses proyek (kesalahan jaringan).' };
  }
}

/* ------------------------------------------------------------------ */
/* Project creation via webhook `create_project` (Super Admin only)    */
/* ------------------------------------------------------------------ */

export interface CreateProjectInput {
  projectCode: string;
  projectName: string;
  site?: string;
  status?: string;
  adminEmail?: string;
}

export interface CreateProjectResult {
  success: boolean;
  project?: ScopingProject;
  message?: string;
}

/** Client-side pre-check mirroring the backend code rule (^[A-Z0-9_-]{2,20}$, 'ALL' reserved). */
export function validateProjectCodeClient(code: string): string | null {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return 'Kode proyek wajib diisi.';
  if (c === 'ALL') return "Kode 'ALL' dicadangkan (scope konsolidasi).";
  if (!/^[A-Z0-9_-]{2,20}$/.test(c)) return 'Kode proyek: 2-20 karakter A-Z, 0-9, "_" atau "-".';
  return null;
}

/**
 * Create a project via webhook `create_project` (authKey + live session token
 * + isSuperAdmin_ enforced server-side). Returns the created project mapped
 * to ScopingProject, or the server's error message for inline display.
 */
export async function createProjectViaWebhook(input: CreateProjectInput): Promise<CreateProjectResult> {
  const code = String(input.projectCode || '').trim().toUpperCase();
  const preError = validateProjectCodeClient(code);
  if (preError) return { success: false, message: preError };
  const name = String(input.projectName || '').trim();
  if (!name) return { success: false, message: 'Nama proyek wajib diisi.' };
  let sessionToken = '';
  try { sessionToken = getSessionTokenForWebhook() || ''; } catch {}
  try {
    const json = await callWebhookActionRaw('create_project', {
      projectCode: code,
      projectName: name,
      site: String(input.site || '').trim(),
      status: String(input.status || 'ACTIVE').trim().toUpperCase(),
      adminEmail: String(input.adminEmail || '').trim().toLowerCase(),
      ...(sessionToken ? { sessionToken } : {})
    });
    if (!json) return { success: false, message: 'Webhook tidak tersedia / gagal dihubungi.' };
    if (json.success !== true) {
      return { success: false, message: String(json.error || json.message || 'Pembuatan proyek ditolak oleh server.') };
    }
    const p = json.project || {};
    return {
      success: true,
      project: {
        code: String(p.code || code).trim().toUpperCase(),
        name: String(p.name || name).trim(),
        site: String(p.site || '').trim() || undefined,
        status: String(p.status || '').trim().toLowerCase() === 'archived' ? 'archived' : 'active',
        projectAdminEmail: String(p.adminEmail || '').trim() || undefined,
        createdAt: String(p.createdAt || '').trim() || undefined
      }
    };
  } catch {
    return { success: false, message: 'Gagal membuat proyek (kesalahan jaringan).' };
  }
}
