/**
 * GATE Canonical Permanent Webhook Configuration
 * 
 * Provides an immutable, zero-quota backend endpoint for Google Apps Script.
 * Guarantees that freshly opened devices, incognito windows, mobile devices,
 * and all user roles (Maker, Checker, Approver, Admin) remain LIVE forever
 * without relying on browser localStorage or fragile third-party cloud quotas.
 */

// Safe environment variable extractor compatible with both Vite (import.meta.env) and Node/TSX (process.env)
const envWebhookUrl =
  (typeof import.meta !== 'undefined' && (import.meta as any)?.env?.VITE_GATE_WEBHOOK_URL) ||
  (typeof process !== 'undefined' && process?.env?.VITE_GATE_WEBHOOK_URL) ||
  '';

const envWebhookSecret =
  (typeof import.meta !== 'undefined' && (import.meta as any)?.env?.VITE_GATE_WEBHOOK_SECRET) ||
  (typeof process !== 'undefined' && process?.env?.VITE_GATE_WEBHOOK_SECRET) ||
  'gate-geotekindo-2026-!';

export const PRODUCTION_CANONICAL_URL =
  'https://script.google.com/macros/s/AKfycbxyVZK1Cy4ffPqZa3mN4ZrIQKJAMzWG3i3At3fMN5NxIcELRHmMGbyFer4zyo0VjqG8/exec';

export const PRODUCTION_CANONICAL_SECRET = 'gate-geotekindo-2026-!';

/**
 * Sanitizes and validates webhook URLs.
 * The production canonical URL is the single immutable source of truth.
 */
export function sanitizeWebhookUrl(_raw?: string | null): string {
  return PRODUCTION_CANONICAL_URL;
}

/**
 * v3.15.10 hardening (item 3): runtime canonical-prefix assertion.
 * Call immediately before any webhook fetch. If any code path ever resurrects
 * a stale / foreign webhook URL (regression, stale cache, bad override), this
 * throws fail-loud instead of silently calling the wrong endpoint.
 * Returns the URL unchanged when it is canonical.
 */
export function assertCanonicalWebhookUrl(url: string): string {
  const clean = (url || '').trim();
  if (clean.indexOf(PRODUCTION_CANONICAL_URL) !== 0) {
    throw new Error('[GATE] URL Webhook non-kanonik diblokir demi keamanan: ' + clean.slice(0, 60) + '...');
  }
  return clean;
}

export function sanitizeWebhookSecret(raw?: string | null): string {
  const clean = (raw || '').trim();
  if (!clean || clean === 'GATE_SECURITY_KEY_2026') {
    return PRODUCTION_CANONICAL_SECRET;
  }
  return clean;
}

// 1. Primary Canonical URL (single source of truth)
export const CANONICAL_WEBHOOK_URL: string = PRODUCTION_CANONICAL_URL;

/**
 * Candidate URLs for consumers expecting multi-candidate lists.
 * Points strictly to the single canonical production URL.
 */
export const CANDIDATE_WEBHOOK_URLS: string[] = [PRODUCTION_CANONICAL_URL];

// 2. Primary Shared Secret Key (matches GATE_SHARED_SECRET in Apps Script Project Settings)
export const CANONICAL_WEBHOOK_SECRET: string = PRODUCTION_CANONICAL_SECRET;

export const WEBHOOK_STORAGE_KEY = 'gate_shared_drive_webhook_v1';
export const AUTHKEY_STORAGE_KEY = 'gate_shared_drive_authkey_v1';

export interface ResolvedWebhookEndpoint {
  url: string;
  authKey: string;
  isCanonical: boolean;
}

/**
 * Automatically purges any stale webhook overrides from localStorage
 * and locks the active endpoint to the single source of truth.
 */
export function purgeStaleWebhookCache(): { purged: boolean; reason?: string } {
  if (typeof localStorage === 'undefined') return { purged: false };

  let purged = false;
  try {
    const localUrl = localStorage.getItem(WEBHOOK_STORAGE_KEY);
    if (localUrl !== null) {
      localStorage.removeItem(WEBHOOK_STORAGE_KEY);
      purged = true;
    }

    const localKey = (localStorage.getItem(AUTHKEY_STORAGE_KEY) || '').trim();
    if (localKey !== PRODUCTION_CANONICAL_SECRET) {
      localStorage.setItem(AUTHKEY_STORAGE_KEY, PRODUCTION_CANONICAL_SECRET);
      purged = true;
    }
  } catch (err) {
    console.warn('[GATE] Failed to check/purge webhook cache:', err);
  }

  return { purged };
}

/**
 * Perform a hard reload that bypasses aggressive mobile/ISP/CDN HTML caches
 * by attaching a fresh `_v` query parameter before falling back to reload().
 */
export function reloadWithCacheBypass(versionTag?: string): void {
  try {
    if (typeof window !== 'undefined' && window.location) {
      const href = String(window.location.href || '');
      if (href.startsWith('http://') || href.startsWith('https://')) {
        const u = new URL(href);
        u.searchParams.set('_v', (versionTag ? `${versionTag}-` : '') + String(Date.now()));
        if (typeof window.location.replace === 'function') {
          window.location.replace(u.toString());
          return;
        }
      }
      if (typeof window.location.reload === 'function') {
        window.location.reload();
      }
    }
  } catch {
    try {
      window.location.reload();
    } catch {}
  }
}

/**
 * v3.16.1 — Reset Cache runs in WHITELIST mode: only the rebuildable cache
 * keys listed below are removed. Every other localStorage key survives by
 * default, so future keys can never be wiped accidentally.
 *
 * Keys INTENTIONALLY PRESERVED (never listed above, never removed):
 *  - gate_petty_cash_transactions_v40_clean  → pending_sync offline transactions
 *  - gate_petty_cash_settings_v40            → app settings
 *  - gate_user_passwords_v1 / gate_managed_users_v1 / gate_pwd_hashed_v1
 *  - gate_session_v314 / gate_active_user_v1 → logged-in session & profile
 *  - gate_shared_drive_token_v1 / gate_shared_drive_connected_v1 /
 *    gate_shared_drive_meta_v1 / gate_google_user_meta_v1 → Drive connection
 *  - gate_petty_cash_lang                    → language preference
 *  - gate_remembered_email / gate_remember_me
 *  - gate_firestore_quota_cooldown_v1
 *  - gate_dismissed_version, GTK_PUBLIC_APP_URL
 *
 * (The only deliberate overrides are the two webhook keys below, which are
 * RESET to canonical — that is the original purpose of this reset.)
 */
export const CACHE_KEYS_TO_CLEAR: string[] = [
  'gate_all_sheets_cache_v1', // full sheet data cache (re-fetched from Sheets)
  'gate_sheet_sync_meta_v1', // sheet sync metadata / timestamps
  'gate_auto_sync_metadata_v1', // auto-sync stats
  'gate_last_all_sheets_sync_v1', // last full-sync display summary
  'gate_dept_cash_on_hand_v1', // dept cash-on-hand cache (re-fetched live)
  'gate_projects_metadata_v1', // projects metadata cache (re-fetched live)
  'gate_user_session_v1' // orphaned legacy key (no longer written anywhere)
];

/**
 * One-click cache reset for users experiencing connection issues.
 * v3.16.1: surgical whitelist purge (was: nuclear localStorage.clear()).
 * Business data, session, Drive connection and preferences all survive.
 */
export function resetAllLocalCacheAndReload(): void {
  const asyncTasks: Promise<unknown>[] = [];

  try {
    if (typeof localStorage !== 'undefined') {
      // Reset any custom webhook override back to canonical (original intent)
      localStorage.setItem(WEBHOOK_STORAGE_KEY, CANONICAL_WEBHOOK_URL);
      localStorage.setItem(AUTHKEY_STORAGE_KEY, CANONICAL_WEBHOOK_SECRET);

      // Whitelist purge: only rebuildable cache keys are removed.
      CACHE_KEYS_TO_CLEAR.forEach((key) => {
        try {
          localStorage.removeItem(key);
        } catch {
          /* per-key guard: one bad key never aborts the reset */
        }
      });
    }
  } catch {}

  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.clear();
    }
  } catch {}

  try {
    if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      asyncTasks.push(
        caches
          .keys()
          .then((names) => Promise.all(names.map((name) => caches.delete(name))))
          .catch(() => {})
      );
    }
  } catch {}

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker) {
      asyncTasks.push(
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {})
      );
    }
  } catch {}

  if (asyncTasks.length > 0) {
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, 350));
    void Promise.race([Promise.allSettled(asyncTasks), timeout]).finally(() => {
      reloadWithCacheBypass();
    });
  } else {
    reloadWithCacheBypass();
  }
}

/**
 * Resolves the active Webhook URL and AuthKey in strict hierarchical order:
 * 1. Self-healing purge of obsolete/deprecated credentials in localStorage
 * 2. Canonical permanent built-in Webhook URL and secret
 */
export function getResolvedWebhookEndpoint(): ResolvedWebhookEndpoint {
  // Always run self-healing purge first
  purgeStaleWebhookCache();

  let localUrl = '';
  let localKey = '';

  try {
    if (typeof localStorage !== 'undefined') {
      localUrl = (localStorage.getItem(WEBHOOK_STORAGE_KEY) || '').trim();
      localKey = (localStorage.getItem(AUTHKEY_STORAGE_KEY) || '').trim();
    }
  } catch {}

  const fallbackSecret = CANONICAL_WEBHOOK_SECRET.length > 0 ? CANONICAL_WEBHOOK_SECRET : '';
  const effectiveAuthKey = localKey && localKey !== 'GATE_SECURITY_KEY_2026' ? localKey : fallbackSecret;

  // Use canonical if local matches or local is empty/obsolete, and sanitize any duplicate/space
  const effectiveUrl = sanitizeWebhookUrl(localUrl || CANONICAL_WEBHOOK_URL);

  return {
    url: effectiveUrl,
    authKey: effectiveAuthKey,
    isCanonical: effectiveUrl === CANONICAL_WEBHOOK_URL
  };
}
