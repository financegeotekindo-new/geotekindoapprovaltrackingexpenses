/**
 * GLOBAL "hide retired signer names on vouchers" switch (v3.19.0, REQ 6).
 *
 * Scope note (why this is NOT another SHOW_QR_ON_VOUCHER-style localStorage
 * setting): the QR visibility switch lives only in the admin's own browser
 * (gate_petty_cash_settings_v40), so only that browser is affected. The
 * business owner requires this switch to apply to EVERY user on EVERY device,
 * so the authoritative value is persisted server-side:
 *   - write  : authenticated webhook action `set_signer_display`
 *              (authKey + actorEmail + sessionToken, Super Admin only) —
 *              Apps Script persists to ScriptProperties, mirrors to Firestore
 *              `system_config/signer_settings`, and writes a Signer_Audit entry.
 *   - read   : webhook `get_signer_display` (authKey-only, session-free so the
 *              logged-out QR scan page also honours the switch) + a real-time
 *              Firestore onSnapshot subscription + a localStorage cache so the
 *              print path works offline and on a cold first load.
 * Default: OFF (names print normally) — nothing changes until the admin flips it.
 */

import { getWebhookUrl, getWebhookAuthKey, getActorEmail } from './autoSyncService';
import { getSessionTokenForWebhook } from './sessionService';
import { postWebhookJson } from './webhookClient';
import { fetchSignerDisplayFromCloud, subscribeToSignerDisplay } from './firestoreService';
import { setSignerHideRetiredByRole, applyRetiredSignerNames } from '../utils/signerRegistry';

export interface SignerDisplayState {
  /** Legacy combined flag: true when either SM or PM retired names are hidden. */
  hideRetiredNames: boolean;
  /** true = hide RESIGNED/CLEARED Site Manager (SM / Checked By) names on all display paths. */
  hideRetiredSm: boolean;
  /** true = hide RESIGNED/CLEARED Project Manager (PM / Approve By) names on all display paths. */
  hideRetiredPm: boolean;
  /** Retired-name list carried by the config so a cold client honours the switches immediately. */
  retiredNames: string[];
  updatedBy?: string;
  updatedAt?: string;
  source?: 'server' | 'cloud' | 'local';
}

export const SIGNER_DISPLAY_STORAGE_KEY = 'gate_signer_display_v1';
export const SIGNER_DISPLAY_EVENT = 'gate_signer_display_updated';

const DEFAULT_SIGNER_DISPLAY: SignerDisplayState = {
  hideRetiredNames: false,
  hideRetiredSm: false,
  hideRetiredPm: false,
  retiredNames: []
};

function sanitizeRetiredNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  raw.forEach(n => {
    const clean = String(n || '').trim().slice(0, 254);
    if (!clean) return;
    const key = clean.replace(/\s+/g, ' ').trim().toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  });
  return out.slice(0, 500);
}

function resolveRoleFlags(raw: {
  hideRetiredNames?: unknown;
  hideRetiredSm?: unknown;
  hideRetiredPm?: unknown;
}): { hideRetiredSm: boolean; hideRetiredPm: boolean; hideRetiredNames: boolean } {
  const legacy = raw.hideRetiredNames === true;
  const hideRetiredSm = typeof raw.hideRetiredSm === 'boolean' ? raw.hideRetiredSm : legacy;
  const hideRetiredPm = typeof raw.hideRetiredPm === 'boolean' ? raw.hideRetiredPm : legacy;
  return {
    hideRetiredSm,
    hideRetiredPm,
    hideRetiredNames: hideRetiredSm || hideRetiredPm
  };
}

/** Applies a resolved state to the display layer + writes the local cache. */
function applyAndCacheSignerDisplay(state: SignerDisplayState): SignerDisplayState {
  const flags = resolveRoleFlags(state);
  const normalized: SignerDisplayState = {
    ...flags,
    retiredNames: sanitizeRetiredNames(state.retiredNames),
    updatedBy: state.updatedBy ? String(state.updatedBy).slice(0, 254) : undefined,
    updatedAt: state.updatedAt ? String(state.updatedAt).slice(0, 64) : undefined,
    source: state.source || 'local'
  };
  // Display layer first: every voucher render / QR build reads this synchronously.
  setSignerHideRetiredByRole({
    hideRetiredSm: normalized.hideRetiredSm,
    hideRetiredPm: normalized.hideRetiredPm
  });
  applyRetiredSignerNames(normalized.retiredNames);
  try {
    localStorage.setItem(SIGNER_DISPLAY_STORAGE_KEY, JSON.stringify(normalized));
  } catch {}
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(SIGNER_DISPLAY_EVENT, { detail: normalized }));
    }
  } catch {}
  return normalized;
}

export function getCachedSignerDisplay(): SignerDisplayState {
  try {
    const raw = localStorage.getItem(SIGNER_DISPLAY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const flags = resolveRoleFlags(parsed || {});
      return {
        ...flags,
        retiredNames: sanitizeRetiredNames(parsed?.retiredNames),
        updatedBy: parsed?.updatedBy ? String(parsed.updatedBy).slice(0, 254) : undefined,
        updatedAt: parsed?.updatedAt ? String(parsed.updatedAt).slice(0, 64) : undefined,
        source: parsed?.source === 'server' || parsed?.source === 'cloud' ? parsed.source : 'local'
      };
    }
  } catch {}
  return { ...DEFAULT_SIGNER_DISPLAY };
}

/**
 * Fetches the authoritative switches from the Apps Script webhook
 * (authKey-only, session-free — works for the logged-out scan page too),
 * falling back to Firestore `system_config/signer_settings` and local cache.
 */
export async function fetchSignerDisplay(): Promise<SignerDisplayState> {
  const webhookUrl = getWebhookUrl();
  if (webhookUrl) {
    try {
      const res = await postWebhookJson(webhookUrl, {
        action: 'get_signer_display',
        authKey: getWebhookAuthKey()
      });
      if (res.ok) {
        const data = await res.json();
        const hasFlag =
          typeof data?.hideRetiredSm === 'boolean' ||
          typeof data?.hideRetiredPm === 'boolean' ||
          typeof data?.hideRetiredNames === 'boolean';
        if (data && data.success && hasFlag) {
          const flags = resolveRoleFlags(data);
          return applyAndCacheSignerDisplay({
            ...flags,
            retiredNames: sanitizeRetiredNames(data.retiredNames),
            updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
            updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
            source: 'server'
          });
        }
      }
    } catch {}
  }

  try {
    const cloud = await fetchSignerDisplayFromCloud();
    if (cloud) {
      return applyAndCacheSignerDisplay({ ...cloud, source: 'cloud' });
    }
  } catch {}

  return getCachedSignerDisplay();
}

/**
 * Subscribes to real-time global switch updates via Cloud Firestore
 * `system_config/signer_settings` and cross-tab localStorage/custom events.
 */
export function watchSignerDisplay(onChange: (state: SignerDisplayState) => void): () => void {
  const unsubCloud = subscribeToSignerDisplay(docState => {
    const saved = applyAndCacheSignerDisplay({ ...docState, source: 'cloud' });
    onChange(saved);
  });

  const handleCustom = (e: Event) => {
    const detail = (e as CustomEvent<SignerDisplayState>).detail;
    if (detail && (typeof detail.hideRetiredSm === 'boolean' || typeof detail.hideRetiredPm === 'boolean' || typeof detail.hideRetiredNames === 'boolean')) {
      onChange(detail);
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === SIGNER_DISPLAY_STORAGE_KEY) {
      onChange(getCachedSignerDisplay());
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(SIGNER_DISPLAY_EVENT, handleCustom as EventListener);
    window.addEventListener('storage', handleStorage);
  }

  return () => {
    if (unsubCloud) {
      try { unsubCloud(); } catch {}
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener(SIGNER_DISPLAY_EVENT, handleCustom as EventListener);
      window.removeEventListener('storage', handleStorage);
    }
  };
}

/**
 * Updates the GLOBAL SM/PM display switches (Super Admin only). Sends
 * authenticated `set_signer_display` to the Apps Script webhook (server
 * persists to ScriptProperties, mirrors to Firestore
 * `system_config/signer_settings`, and writes a Signer_Audit entry).
 */
export async function updateSignerDisplay(params: {
  hideRetiredSm?: boolean;
  hideRetiredPm?: boolean;
  /** Legacy helper: sets both SM and PM if role-specific fields are omitted. */
  hideRetiredNames?: boolean;
  actorName?: string;
}): Promise<{
  success: boolean;
  state: SignerDisplayState;
  syncedToServer: boolean;
  needsBackendRedeploy?: boolean;
  message: string;
}> {
  const current = getCachedSignerDisplay();
  const nextHideSm =
    typeof params.hideRetiredSm === 'boolean'
      ? params.hideRetiredSm
      : typeof params.hideRetiredNames === 'boolean'
        ? params.hideRetiredNames
        : current.hideRetiredSm;
  const nextHidePm =
    typeof params.hideRetiredPm === 'boolean'
      ? params.hideRetiredPm
      : typeof params.hideRetiredNames === 'boolean'
        ? params.hideRetiredNames
        : current.hideRetiredPm;
  const nextCombined = nextHideSm || nextHidePm;

  const nowIso = new Date().toISOString();
  const actorEmail = getActorEmail();
  const actorLabel = (params.actorName || actorEmail || 'Super Admin').slice(0, 254);
  const webhookUrl = getWebhookUrl();
  const sessionToken = getSessionTokenForWebhook();

  if (webhookUrl && actorEmail && sessionToken) {
    try {
      const res = await postWebhookJson(webhookUrl, {
        action: 'set_signer_display',
        authKey: getWebhookAuthKey(),
        actorEmail,
        sessionToken,
        hideRetiredSm: nextHideSm,
        hideRetiredPm: nextHidePm,
        hideRetiredNames: nextCombined
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.success) {
          const serverSupportsPerRole =
            typeof data.hideRetiredSm === 'boolean' && typeof data.hideRetiredPm === 'boolean';
          if (serverSupportsPerRole) {
            const saved = applyAndCacheSignerDisplay({
              hideRetiredSm: data.hideRetiredSm,
              hideRetiredPm: data.hideRetiredPm,
              hideRetiredNames: data.hideRetiredSm || data.hideRetiredPm,
              retiredNames: data.retiredNames !== undefined ? sanitizeRetiredNames(data.retiredNames) : current.retiredNames,
              updatedBy: data.updatedBy ? String(data.updatedBy) : actorLabel,
              updatedAt: data.updatedAt ? String(data.updatedAt) : nowIso,
              source: 'server'
            });
            return {
              success: true,
              state: saved,
              syncedToServer: true,
              message: `Tampilan signer global diperbarui — SM: ${saved.hideRetiredSm ? 'Disembunyikan' : 'Ditampilkan'}, PM: ${saved.hideRetiredPm ? 'Disembunyikan' : 'Ditampilkan'}.`
            };
          }

          // Backend is still on an older single-switch signerManagement.gs.
          const savedLocal = applyAndCacheSignerDisplay({
            hideRetiredSm: nextHideSm,
            hideRetiredPm: nextHidePm,
            hideRetiredNames: nextCombined,
            retiredNames: data.retiredNames !== undefined ? sanitizeRetiredNames(data.retiredNames) : current.retiredNames,
            updatedBy: data.updatedBy ? String(data.updatedBy) : actorLabel,
            updatedAt: data.updatedAt ? String(data.updatedAt) : nowIso,
            source: 'local'
          });
          return {
            success: true,
            state: savedLocal,
            syncedToServer: false,
            needsBackendRedeploy: true,
            message: 'Pengaturan SM/PM tersimpan di perangkat ini. Perbarui & deploy ulang signerManagement.gs di Apps Script agar berlaku global untuk semua user.'
          };
        }

        const errText = String(data?.error || data?.message || '');
        const isUnknownAction = /tidak dikenali|unknown action|unrecognized/i.test(errText);
        if (isUnknownAction) {
          const savedLocal = applyAndCacheSignerDisplay({
            hideRetiredSm: nextHideSm,
            hideRetiredPm: nextHidePm,
            hideRetiredNames: nextCombined,
            retiredNames: current.retiredNames,
            updatedBy: actorLabel,
            updatedAt: nowIso,
            source: 'local'
          });
          return {
            success: true,
            state: savedLocal,
            syncedToServer: false,
            needsBackendRedeploy: true,
            message: 'Pengaturan SM/PM tersimpan di perangkat ini saja. Deploy ulang webhook.gs & signerManagement.gs di Apps Script agar berlaku untuk semua user.'
          };
        }

        return {
          success: false,
          state: current,
          syncedToServer: false,
          message: errText || 'Server menolak perubahan tampilan signer.'
        };
      }

      return {
        success: false,
        state: current,
        syncedToServer: false,
        message: `Webhook mengembalikan HTTP ${res.status}.`
      };
    } catch (err: any) {
      return {
        success: false,
        state: current,
        syncedToServer: false,
        message: err?.message || 'Gagal menghubungi server saat memperbarui pengaturan signer.'
      };
    }
  }

  const savedLocal = applyAndCacheSignerDisplay({
    hideRetiredSm: nextHideSm,
    hideRetiredPm: nextHidePm,
    hideRetiredNames: nextCombined,
    retiredNames: current.retiredNames,
    updatedBy: actorLabel,
    updatedAt: nowIso,
    source: 'local'
  });
  return {
    success: true,
    state: savedLocal,
    syncedToServer: false,
    needsBackendRedeploy: false,
    message: 'Pengaturan SM/PM disimpan lokal (login online agar tersinkron ke semua user).'
  };
}
