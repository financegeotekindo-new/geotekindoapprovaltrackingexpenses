import { getWebhookUrl, getWebhookAuthKey, getActorEmail } from './autoSyncService';
import { getSessionTokenForWebhook } from './sessionService';
import { postWebhookJson } from './webhookClient';
import { fetchSystemModeFromCloud, subscribeToSystemMode } from './firestoreService';

export type AppSystemMode = 'live' | 'maintenance';

export interface SystemModeState {
  mode: AppSystemMode;
  message: string;
  updatedBy?: string;
  updatedAt?: string;
  source?: 'server' | 'cloud' | 'local';
}

export const SYSTEM_MODE_STORAGE_KEY = 'gate_system_mode_v1';
export const SYSTEM_MODE_EVENT = 'gate_system_mode_updated';
// Matches firebase-blueprint.json SystemConfig.message.maxLength verbatim
export const MAX_MAINTENANCE_MESSAGE_LENGTH = 300;

export const DEFAULT_SYSTEM_MODE: SystemModeState = {
  mode: 'live',
  message: ''
};

function sanitizeMode(raw: unknown): AppSystemMode {
  return String(raw || '').trim().toLowerCase() === 'maintenance' ? 'maintenance' : 'live';
}

export function sanitizeMaintenanceMessage(raw: unknown): string {
  return String(raw || '').trim().slice(0, MAX_MAINTENANCE_MESSAGE_LENGTH);
}

export function getCachedSystemMode(): SystemModeState {
  try {
    const raw = localStorage.getItem(SYSTEM_MODE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        mode: sanitizeMode(parsed?.mode),
        message: sanitizeMaintenanceMessage(parsed?.message),
        updatedBy: parsed?.updatedBy ? String(parsed.updatedBy).slice(0, 254) : undefined,
        updatedAt: parsed?.updatedAt ? String(parsed.updatedAt).slice(0, 64) : undefined,
        source: parsed?.source === 'server' || parsed?.source === 'cloud' ? parsed.source : 'local'
      };
    }
  } catch {}
  return { ...DEFAULT_SYSTEM_MODE };
}

export function saveCachedSystemMode(state: SystemModeState): SystemModeState {
  const normalized: SystemModeState = {
    mode: sanitizeMode(state.mode),
    message: sanitizeMaintenanceMessage(state.message),
    updatedBy: state.updatedBy ? String(state.updatedBy).slice(0, 254) : undefined,
    updatedAt: state.updatedAt ? String(state.updatedAt).slice(0, 64) : undefined,
    source: state.source || 'local'
  };
  try {
    localStorage.setItem(SYSTEM_MODE_STORAGE_KEY, JSON.stringify(normalized));
  } catch {}
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(SYSTEM_MODE_EVENT, { detail: normalized }));
    }
  } catch {}
  return normalized;
}

/**
 * Fetches authoritative Live / Maintenance status from Apps Script webhook,
 * falling back to Cloud Firestore `system_config/app_status` and local cache.
 */
export async function fetchSystemMode(): Promise<SystemModeState> {
  const webhookUrl = getWebhookUrl();
  if (webhookUrl) {
    try {
      const res = await postWebhookJson(webhookUrl, {
        action: 'get_system_mode',
        authKey: getWebhookAuthKey()
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.success && (data.mode === 'live' || data.mode === 'maintenance')) {
          return saveCachedSystemMode({
            mode: data.mode,
            message: sanitizeMaintenanceMessage(data.message),
            updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
            updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
            source: 'server'
          });
        }
      }
    } catch {}
  }

  try {
    const cloud = await fetchSystemModeFromCloud();
    if (cloud) {
      return saveCachedSystemMode({
        ...cloud,
        source: 'cloud'
      });
    }
  } catch {}

  return getCachedSystemMode();
}

/**
 * Subscribes to real-time Live / Maintenance status updates via Cloud Firestore
 * and cross-tab localStorage/custom events.
 */
export function watchSystemMode(onChange: (state: SystemModeState) => void): () => void {
  const unsubCloud = subscribeToSystemMode(docState => {
    const saved = saveCachedSystemMode({ ...docState, source: 'cloud' });
    onChange(saved);
  });

  const handleCustom = (e: Event) => {
    const detail = (e as CustomEvent<SystemModeState>).detail;
    if (detail && (detail.mode === 'live' || detail.mode === 'maintenance')) {
      onChange(detail);
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === SYSTEM_MODE_STORAGE_KEY) {
      onChange(getCachedSystemMode());
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(SYSTEM_MODE_EVENT, handleCustom as EventListener);
    window.addEventListener('storage', handleStorage);
  }

  return () => {
    if (unsubCloud) {
      try { unsubCloud(); } catch {}
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener(SYSTEM_MODE_EVENT, handleCustom as EventListener);
      window.removeEventListener('storage', handleStorage);
    }
  };
}

/**
 * Updates global Live / Maintenance mode (Super Admin only).
 * Sends authenticated `set_system_mode` to Apps Script webhook (which persists
 * server-side and mirrors to Firestore `system_config/app_status`).
 */
export async function updateSystemMode(params: {
  mode: AppSystemMode;
  message?: string;
  actorName?: string;
  messageOnly?: boolean;
}): Promise<{
  success: boolean;
  state: SystemModeState;
  syncedToServer: boolean;
  needsBackendRedeploy?: boolean;
  message: string;
}> {
  const mode = sanitizeMode(params.mode);
  const cleanMsg = sanitizeMaintenanceMessage(params.message);
  const nowIso = new Date().toISOString();
  const actorEmail = getActorEmail();
  const actorLabel = (params.actorName || actorEmail || 'Super Admin').slice(0, 254);
  const isMsgOnly = Boolean(params.messageOnly);

  const webhookUrl = getWebhookUrl();
  const sessionToken = getSessionTokenForWebhook();

  if (webhookUrl && actorEmail && sessionToken) {
    try {
      const res = await postWebhookJson(webhookUrl, {
        action: 'set_system_mode',
        authKey: getWebhookAuthKey(),
        actorEmail,
        sessionToken,
        mode,
        message: cleanMsg
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.success) {
          const saved = saveCachedSystemMode({
            mode: sanitizeMode(data.mode || mode),
            message: sanitizeMaintenanceMessage(data.message !== undefined ? data.message : cleanMsg),
            updatedBy: data.updatedBy ? String(data.updatedBy) : actorLabel,
            updatedAt: data.updatedAt ? String(data.updatedAt) : nowIso,
            source: 'server'
          });
          return {
            success: true,
            state: saved,
            syncedToServer: true,
            message: isMsgOnly
              ? 'Pesan pemeliharaan berhasil disimpan.'
              : mode === 'maintenance'
                ? 'Mode Maintenance diaktifkan untuk seluruh pengguna.'
                : 'Mode Live diaktifkan kembali untuk seluruh pengguna.'
          };
        }

        const errText = String(data?.error || data?.message || '');
        const isUnknownAction = /tidak dikenali|unknown action|unrecognized/i.test(errText);
        if (isUnknownAction) {
          const savedLocal = saveCachedSystemMode({
            mode,
            message: cleanMsg,
            updatedBy: actorLabel,
            updatedAt: nowIso,
            source: 'local'
          });
          return {
            success: true,
            state: savedLocal,
            syncedToServer: false,
            needsBackendRedeploy: true,
            message: isMsgOnly
              ? 'Pesan pemeliharaan disimpan di perangkat ini. Deploy ulang webhook.gs di Apps Script agar berlaku global.'
              : mode === 'maintenance'
                ? 'Mode Maintenance aktif di perangkat ini. Deploy ulang webhook.gs di Apps Script agar berlaku global.'
                : 'Mode Live aktif di perangkat ini. Deploy ulang webhook.gs di Apps Script agar berlaku global.'
          };
        }

        return {
          success: false,
          state: getCachedSystemMode(),
          syncedToServer: false,
          message: errText || 'Server menolak perubahan mode sistem.'
        };
      }

      return {
        success: false,
        state: getCachedSystemMode(),
        syncedToServer: false,
        message: `Server webhook mengembalikan HTTP ${res.status}.`
      };
    } catch (err: any) {
      return {
        success: false,
        state: getCachedSystemMode(),
        syncedToServer: false,
        message: err?.message || 'Gagal menghubungi server saat mengubah mode sistem.'
      };
    }
  }

  const savedLocal = saveCachedSystemMode({
    mode,
    message: cleanMsg,
    updatedBy: actorLabel,
    updatedAt: nowIso,
    source: 'local'
  });
  return {
    success: true,
    state: savedLocal,
    syncedToServer: false,
    message: isMsgOnly
      ? 'Pesan pemeliharaan disimpan lokal (login online untuk sinkronisasi global).'
      : mode === 'maintenance'
        ? 'Mode Maintenance disimpan lokal (login online untuk sinkronisasi global).'
        : 'Mode Live disimpan lokal (login online untuk sinkronisasi global).'
  };
}
