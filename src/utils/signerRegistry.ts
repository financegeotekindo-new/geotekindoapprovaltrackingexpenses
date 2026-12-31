/**
 * Signer registry store (v3.19.0).
 *
 * Front-side resolution of signer status for display paths. The authoritative
 * registry lives in the backend `Signer_Registry` sheet tab and is maintained
 * by the Super Admin "Signer Management" screen. This module keeps a snapshot
 * in memory:
 *   - boot value = bundled default snapshot (src/config/defaultSignerRegistry.ts)
 *   - on app mount the scan page / app try one live public read of the
 *     registry (webhook action `public_signer_registry`, no session needed);
 *     on failure the bundled copy stays in effect.
 *
 * Name matching is EXACT after trim + whitespace collapse + case fold — the
 * same normalization the backend bulk engine uses. No fuzzy substring match
 * anywhere (REQ 4).
 */

import { DEFAULT_SIGNER_REGISTRY, BundledSignerEntry } from '../config/defaultSignerRegistry';
import { postWebhookJson } from '../services/webhookClient';
import { getWebhookEndpoint } from '../services/hashService';

export type SignerStatus = 'ACTIVE' | 'RESIGNED' | 'CLEARED';

/** Resigned label appended to printed/displayed names — spec ID copy "(Resign)". */
export const RESIGNED_LABEL = '(Resign)';

const REGISTRY_CACHE_KEY = 'GTK_SIGNER_REGISTRY_CACHE';
const REGISTRY_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

// v3.19.0 (REQ 6) — GLOBAL "hide retired signer names" switch. The authority
// is the backend (webhook `get_signer_display` / Firestore mirror), but a
// local cache copy (written by signerDisplayService) is read at module init so
// the print path honours the switch OFFLINE and on a cold first load before
// any subscription resolves. Storage key is shared with signerDisplayService.
const SIGNER_DISPLAY_CACHE_KEY = 'gate_signer_display_v1';

let currentRegistry: BundledSignerEntry[] = DEFAULT_SIGNER_REGISTRY.slice();
let hideRetiredSm = false;
let hideRetiredPm = false;

// Cold-boot init: read the cached global switches (and retired-name list)
// synchronously so the very first voucher render is already correct.
(function initDisplayCache() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SIGNER_DISPLAY_CACHE_KEY) : null;
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed) {
      if (typeof parsed.hideRetiredSm === 'boolean' || typeof parsed.hideRetiredPm === 'boolean') {
        hideRetiredSm = parsed.hideRetiredSm === true;
        hideRetiredPm = parsed.hideRetiredPm === true;
      } else if (typeof parsed.hideRetiredNames === 'boolean') {
        hideRetiredSm = parsed.hideRetiredNames === true;
        hideRetiredPm = parsed.hideRetiredNames === true;
      }
      if (Array.isArray(parsed.retiredNames)) {
        applyRetiredSignerNames(parsed.retiredNames);
      }
    }
  } catch { /* corrupt/missing cache — defaults stay in effect */ }
})();

/** v3.19.0 (REQ 6): set both GLOBAL display-layer switches at once (legacy helper). */
export function setSignerHideRetired(on: boolean): void {
  const flag = on === true;
  hideRetiredSm = flag;
  hideRetiredPm = flag;
}

/** Set independent GLOBAL display-layer switches for Site Manager (SM) and Project Manager (PM). */
export function setSignerHideRetiredByRole(flags: { hideRetiredSm: boolean; hideRetiredPm: boolean }): void {
  hideRetiredSm = flags.hideRetiredSm === true;
  hideRetiredPm = flags.hideRetiredPm === true;
}

/** true when either SM or PM hide switch is ON (legacy combined reader). */
export function isSignerHideRetired(): boolean {
  return hideRetiredSm || hideRetiredPm;
}

/** true when the GLOBAL hide switch for Site Manager (SM / Checked By) is ON. */
export function isSignerHideRetiredSm(): boolean {
  return hideRetiredSm;
}

/** true when the GLOBAL hide switch for Project Manager (PM / Approve By) is ON. */
export function isSignerHideRetiredPm(): boolean {
  return hideRetiredPm;
}

function shouldHideForRole(role: 'SM' | 'PM' | undefined, entryRole: 'SM' | 'PM' | undefined): boolean {
  if (role === 'SM') return hideRetiredSm;
  if (role === 'PM') return hideRetiredPm;
  if (entryRole === 'PM') return hideRetiredPm;
  if (entryRole === 'SM') return hideRetiredSm;
  return hideRetiredSm || hideRetiredPm;
}

/**
 * v3.19.0 (REQ 6): true when this name is a registry RESIGNED/CLEARED signer
 * AND the global switch for that slot/role is ON — i.e. the name must NOT
 * appear on the voucher, the card, the approval-log modal, or in the QR payload.
 */
export function isSignerHiddenFromDisplay(name: string, role?: 'SM' | 'PM'): boolean {
  const raw = String(name || '').trim();
  if (!raw) return false;
  const key = normalizeSignerName(raw);
  const hit = currentRegistry.find(e => normalizeSignerName(e.name) === key);
  if (!hit || (hit.status !== 'RESIGNED' && hit.status !== 'CLEARED')) return false;
  if (hit.status === 'CLEARED') return true;
  return shouldHideForRole(role, hit.role);
}

/**
 * v3.19.0 (REQ 6): merges the retired-name list carried by the global config
 * into the in-memory registry so a COLD client (registry fetch not yet
 * resolved) already knows which names are retired. Existing CLEARED entries
 * are never downgraded; unknown names enter as RESIGNED.
 */
export function applyRetiredSignerNames(names: string[]): void {
  if (!Array.isArray(names)) return;
  const wanted = names
    .map(n => String(n || '').trim())
    .filter(Boolean);
  if (!wanted.length) return;
  const wantedKeys = new Set(wanted.map(normalizeSignerName));
  currentRegistry = currentRegistry.map(e => {
    if (!wantedKeys.has(normalizeSignerName(e.name))) return e;
    return e.status === 'CLEARED' ? e : { ...e, status: 'RESIGNED' };
  });
  // Names not yet in the registry (and not in the bundled snapshot) join as
  // RESIGNED so the hide rule covers them immediately.
  wanted.forEach(name => {
    if (!currentRegistry.some(e => normalizeSignerName(e.name) === normalizeSignerName(name))) {
      currentRegistry.push({ name, role: 'SM', status: 'RESIGNED' });
    }
  });
}

/** Exact-match normalization: trim + collapse inner whitespace + case fold. */
export function normalizeSignerName(name: string): string {
  return String(name || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function setSignerRegistry(entries: BundledSignerEntry[]): void {
  if (!Array.isArray(entries) || entries.length === 0) return;
  currentRegistry = entries
    .filter(e => e && typeof e.name === 'string' && String(e.name).trim())
    .map(e => ({
      name: String(e.name).trim(),
      role: e.role === 'PM' ? 'PM' : 'SM',
      status: (['ACTIVE', 'RESIGNED', 'CLEARED'].indexOf(e.status) !== -1
        ? e.status
        : 'ACTIVE') as SignerStatus
    }));
}

export function getSignerRegistry(): BundledSignerEntry[] {
  return currentRegistry;
}

/**
 * Resolves the status of a signer by exact name match.
 * Returns 'RESIGNED' | 'CLEARED' when found, undefined when the name is not
 * in the registry (treated as an ordinary, unmanaged signer).
 */
export function resolveSignerStatusByName(name: string): SignerStatus | undefined {
  const key = normalizeSignerName(name);
  if (!key) return undefined;
  const hit = currentRegistry.find(e => normalizeSignerName(e.name) === key);
  return hit ? hit.status : undefined;
}

export interface SignerDisplayResolution {
  /** Text to render in the signer name slot (never a hardcoded person). */
  display: string;
  /** 'CLEARED' — show a cleared-state placeholder instead of a live name. */
  cleared: boolean;
  /** 'RESIGNED' — real name kept for audit with a "(Resign)" label. */
  resigned: boolean;
}

/**
 * Single resolution helper shared by the voucher PDF, the on-screen voucher
 * card and the approval-log modal so print and scan can never disagree
 * (REQ 1 / REQ 2 / REQ 5):
 *   - absent / cleared approval -> cleared state, no name (never a fallback name)
 *   - signer marked RESIGNED   -> real name + " (Resign)" label (audit-visible)
 *   - signer marked CLEARED    -> cleared state, name NOT shown as a live approver
 *   - everything else          -> the real name as-is
 * v3.19.0 (REQ 6) — GLOBAL switch: when the Super Admin "hide retired signer
 * names" switch is ON (stored globally via signerDisplayService, NOT
 * per-browser), a RESIGNED signer resolves to the same cleared state as a
 * CLEARED one, so no retired name can appear on any display path. The
 * underlying approvalSm value is NEVER modified — flipping the switch back
 * restores the name with zero data change.
 */
export function resolveSignerDisplay(name: string, explicitCleared = false, role?: 'SM' | 'PM'): SignerDisplayResolution {
  const raw = String(name || '').trim();
  const key = normalizeSignerName(raw);
  const hit = key ? currentRegistry.find(e => normalizeSignerName(e.name) === key) : undefined;
  const status = hit ? hit.status : undefined;
  if (!raw || explicitCleared || status === 'CLEARED') {
    return { display: '', cleared: true, resigned: false };
  }
  if (status === 'RESIGNED') {
    // Role-scoped global hide switch: SM and PM are controlled independently.
    if (shouldHideForRole(role, hit?.role)) {
      return { display: '', cleared: true, resigned: true };
    }
    return { display: `${raw} ${RESIGNED_LABEL}`, cleared: false, resigned: true };
  }
  return { display: raw, cleared: false, resigned: false };
}

/**
 * Best-effort live read of the public signer registry (no login session
 * required). Returns the applied registry. Never throws — on any failure the
 * bundled default snapshot stays active.
 */
export async function loadSignerRegistryRemote(): Promise<BundlerSignerEntryList> {
  try {
    // sessionStorage cache so a logged-out scan does not refetch on every render.
    if (typeof window !== 'undefined' && window.sessionStorage) {
      try {
        const cached = window.sessionStorage.getItem(REGISTRY_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && parsed.at && Date.now() - parsed.at < REGISTRY_CACHE_TTL_MS && Array.isArray(parsed.registry)) {
            setSignerRegistry(parsed.registry);
            return getSignerRegistry();
          }
        }
      } catch { /* cache miss/corrupt — proceed to fetch */ }
    }
    const { url, authKey } = getWebhookEndpoint();
    const res = await postWebhookJson(url, {
      action: 'public_signer_registry',
      authKey
    });
    if (!res.ok) return getSignerRegistry();
    const body = await res.json();
    if (body && body.success && Array.isArray(body.registry)) {
      setSignerRegistry(body.registry);
      if (typeof window !== 'undefined' && window.sessionStorage) {
        try {
          window.sessionStorage.setItem(REGISTRY_CACHE_KEY, JSON.stringify({ at: Date.now(), registry: body.registry }));
        } catch { /* storage full/unavailable — ignore */ }
      }
    }
    return getSignerRegistry();
  } catch {
    return getSignerRegistry();
  }
}

// The remote loader's list type: identical shape to the bundled snapshot.
type BundlerSignerEntryList = BundledSignerEntry[];
