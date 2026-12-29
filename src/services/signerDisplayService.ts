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
import { setSignerHideRetired, applyRetiredSignerNames } from '../utils/signerRegistry';

export interface SignerDisplayState {
  /** true = hide every registry RESIGNED/CLEARED signer name on all display paths. */
  hideRetiredNames: boolean;
  /** Retired-name list carried by the config so a cold client honours the switch immediately. */
  retiredNames: string[];
  updatedBy?: string;
  updatedAt?: string;
  source?: 'server' | 'cloud' | 'local';
}

export const SIGNER_DISPLAY_STORAGE_KEY = 'gate_signer_display_v1';
export const SIGNER_DISPLAY_EVENT = 'gate_signer_display_updated';

const DEFAULT_SIGNER_DISPLAY: SignerDisplayState = {
  hideRetiredNames: false,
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

/** Applies a resolved state to the display layer + writes the local cache. */
function applyAndCacheSignerDisplay(state: SignerDisplayState): SignerDisplayState {
  const normalized: SignerDisplayState = {
    hideRetiredNames: state.hideRetiredNames === true,
    retiredNames: sanitizeRetiredNames(state.retiredNames),
    updatedBy: state.updatedBy ? String(state.updatedBy).slice(0, 254) : undefined,
    updatedAt: state.updatedAt ? String(state.updatedAt).slice(0, 64) : undefined,
    source: state.source || 'local'
  };
  // Display layer first: every voucher render / QR build reads this synchronously.
  setSignerHideRetired(normalized.hideRetiredNames);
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
      return {
        hideRetiredNames: parsed?.hideRetiredNames === true,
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
 * Fetches the authoritative switch value from the Apps Script webhook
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
        if (data && data.success && typeof data.hideRetiredNames === 'boolean') {
          return applyAndCacheSignerDisplay({
            hideRetiredNames: data.hideRetiredNames === true,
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
    if (detail && typeof detail.hideRetiredNames === 'boolean') {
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
 * Updates the GLOBAL switch (Super Admin only). Sends authenticated
 * `set_signer_display` to the Apps Script webhook (server persists to
 * ScriptProperties, mirrors to Firestore `system_config/signer_settings`,
 * and writes a Signer_Audit entry with admin identity / old value / new value).
 */
export async function updateSignerDisplay(params: {
  hideRetiredNames: boolean;
  actorName?: string;
}): Promise<{
  success: boolean;
  state: SignerDisplayState;
  syncedToServer: boolean;
  needsBackendRedeploy?: boolean;
  message: string;
}> {
  const nextHide = params.hideRetiredNames === true;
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
        hideRetiredNames: nextHide
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.success) {
          const saved = applyAndCacheSignerDisplay({
            hideRetiredNames: typeof data.hideRetiredNames === 'boolean' ? data.hideRetiredNames : nextHide,
            retiredNames: data.retiredNames !== undefined ? sanitizeRetiredNames(data.retiredNames) : getCachedSignerDisplay().retiredNames,
            updatedBy: data.updatedBy ? String(data.updatedBy) : actorLabel,
            updatedAt: data.updatedAt ? String(data.updatedAt) : nowIso,
            source: 'server'
          });
          return {
            success: true,
            state: saved,
            syncedToServer: true,
            message: nextHide
              ? 'Retired signer names hidden on all vouchers (global).'
              : 'Retired signer names shown again on all vouchers (global).'
          };
        }

        const errText = String(data?.error || data?.message || '');
        const isUnknownAction = /tidak dikenali|unknown action|unrecognized/i.test(errText);
        if (isUnknownAction) {
          // Backend not yet redeployed with the new action: keep the change
          // local-only and tell the admin the deploy step (same contract as
          // systemModeService's needsBackendRedeploy path).
          const savedLocal = applyAndCacheSignerDisplay({
            hideRetiredNames: nextHide,
            retiredNames: getCachedSignerDisplay().retiredNames,
            updatedBy: actorLabel,
            updatedAt: nowIso,
            source: 'local'
          });
          return {
            success: true,
            state: savedLocal,
            syncedToServer: false,
            needsBackendRedeploy: true,
            message: 'Switch saved on this device only. Redeploy webhook.gs in Apps Script so the change applies to every user.'
          };
        }

        return {
          success: false,
          state: getCachedSignerDisplay(),
          syncedToServer: false,
          message: errText || 'Server rejected the signer display change.'
        };
      }

      return {
        success: false,
        state: getCachedSignerDisplay(),
        syncedToServer: false,
        message: `Webhook returned HTTP ${res.status}.`
      };
    } catch (err: any) {
      return {
        success: false,
        state: getCachedSignerDisplay(),
        syncedToServer: false,
        message: err?.message || 'Failed to reach the server while updating the signer display switch.'
      };
    }
  }

  const savedLocal = applyAndCacheSignerDisplay({
    hideRetiredNames: nextHide,
    retiredNames: getCachedSignerDisplay().retiredNames,
    updatedBy: actorLabel,
    updatedAt: nowIso,
    source: 'local'
  });
  return {
    success: true,
    state: savedLocal,
    syncedToServer: false,
    needsBackendRedeploy: false,
    message: 'Switch saved locally (log in online to sync it globally).'
  };
}
