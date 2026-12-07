/**
 * GATE Per-site Webhook Configuration (v3.18.0)
 *
 * v3.17.19 and earlier hard-locked this module to the Geotekindo endpoint
 * (PRODUCTION_CANONICAL_URL literal + sanitizeWebhookUrl ignoring its input
 * + assertCanonicalWebhookUrl throwing for anything else), so a copied site
 * would either write vouchers into Geotekindo's spreadsheet or throw.
 *
 * v3.18.0 keeps the SHAPE of that v3.15.10 hardening — one canonical
 * endpoint, a prefix assertion as the single choke point guarding every
 * webhook fetch against stale/foreign URL regressions — but the canonical
 * values now come from the per-site `gate.config.json` (see
 * src/config/siteConfig.ts). There is no Geotekindo fallback: a site that
 * has not configured its own webhook fails the build loudly, and an
 * unconfigured runtime cannot silently fall back to another site's backend.
 */

import {
  SITE_CONFIG,
  isPlaceholder,
  isValidAppsScriptExecUrl
} from './siteConfig';

// The site's own canonical webhook endpoint (from gate.config.json — the
// deployed Apps Script /exec URL of THIS site's backend). No default,
// no Geotekindo fallback.
export const CANONICAL_WEBHOOK_URL: string = (SITE_CONFIG.webhookUrl || '').trim();

// Matches GATE_SHARED_SECRET in this site's Apps Script Project Settings.
export const CANONICAL_WEBHOOK_SECRET: string = (SITE_CONFIG.webhookSecret || '').trim();

/**
 * Candidate URLs for consumers expecting multi-candidate lists.
 * Only ever the single per-site canonical URL.
 */
export const CANDIDATE_WEBHOOK_URLS: string[] = [CANONICAL_WEBHOOK_URL];

export const WEBHOOK_STORAGE_KEY = 'gate_shared_drive_webhook_v1';
export const AUTHKEY_STORAGE_KEY = 'gate_shared_drive_authkey_v1';

export interface ResolvedWebhookEndpoint {
  url: string;
  authKey: string;
  isCanonical: boolean;
}

/**
 * Sanitizes webhook URLs. The per-site canonical URL is the single immutable
 * source of truth: a stale/foreign override must never win. (v3.15.10
 * semantics, re-pointed from a hard-coded Geotekindo literal to the site
 * config.)
 */
export function sanitizeWebhookUrl(_raw?: string | null): string {
  return CANONICAL_WEBHOOK_URL;
}

/**
 * v3.15.10 hardening (item 3): runtime canonical-prefix assertion.
 * Call immediately before any webhook fetch. If any code path ever
 * resurrects a stale / foreign webhook URL (regression, stale cache, bad
 * override), this throws fail-loud instead of silently calling the wrong
 * endpoint. Returns the URL unchanged when it is canonical FOR THIS SITE.
 */
export function assertCanonicalWebhookUrl(url: string): string {
  const clean = (url || '').trim();
  // v3.18.1: an EMPTY canonical is itself a broken state — a misconfigured
  // build must fail loud here instead of the check silently passing every
  // URL through (the old `if (CANONICAL_WEBHOOK_URL && ...)` guard let any
  // url through when the canonical was empty, which is exactly the
  // quiet-cross-site hole this assertion exists to close).
  if (!CANONICAL_WEBHOOK_URL) {
    throw new Error('[GATE] Canonical webhook URL is not configured (gate.config.json webhookUrl) — refusing to call an unknown endpoint: ' + clean.slice(0, 60));
  }
  if (clean.indexOf(CANONICAL_WEBHOOK_URL) !== 0) {
    throw new Error('[GATE] URL Webhook non-kanonik diblokir demi keamanan: ' + clean.slice(0, 60) + '...');
  }
  return clean;
}

export function sanitizeWebhookSecret(raw?: string | null): string {
  const clean = (raw || '').trim();
  // Empty or the legacy placeholder secret resolve to the configured secret.
  if (!clean || clean === 'GATE_SECURITY_KEY_2026') {
    return CANONICAL_WEBHOOK_SECRET;
  }
  return clean;
}

/**
 * Boot-time config sanity: a placeholder/invalid endpoint must be visible,
 * not just a failed network call. The build already fails on placeholders
 * (vite gateSiteConfig plugin); this is the runtime mirror used by
 * getResolvedWebhookEndpoint callers' diagnostics.
 */
export function getSiteWebhookDiagnostics(): { ok: boolean; reason?: string } {
  if (isPlaceholder(CANONICAL_WEBHOOK_URL)) {
    return { ok: false, reason: 'gate.config.json webhookUrl belum diisi (placeholder)' };
  }
  if (!isValidAppsScriptExecUrl(CANONICAL_WEBHOOK_URL)) {
    return { ok: false, reason: 'webhookUrl bukan endpoint Apps Script /exec yang valid' };
  }
  if (isPlaceholder(CANONICAL_WEBHOOK_SECRET)) {
    return { ok: false, reason: 'gate.config.json webhookSecret belum diisi (placeholder)' };
  }
  return { ok: true };
}

/**
 * Automatically purges any stale webhook URL override from localStorage and
 * seeds the configured secret. (v3.15.10 self-healing, re-pointed: the secret
 * now comes from the site config instead of a hard-coded literal.)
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
    if (localKey !== CANONICAL_WEBHOOK_SECRET) {
      if (CANONICAL_WEBHOOK_SECRET) {
        localStorage.setItem(AUTHKEY_STORAGE_KEY, CANONICAL_WEBHOOK_SECRET);
      } else if (localKey) {
        // No configured secret to seed: never force a hard-coded one.
        localStorage.removeItem(AUTHKEY_STORAGE_KEY);
      }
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
 *  - gate_dismissed_version, gate_pwa_hint_dismissed_version, GTK_PUBLIC_APP_URL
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
 *
 * v3.18.0 note: the Cache API + service-worker unregister blocks remain —
 * they clear the OLD versioned caches too — while the app's own SW keeps
 * only the current version's cache (see scripts/sw.template.js).
 */
export function resetAllLocalCacheAndReload(): void {
  const asyncTasks: Promise<unknown>[] = [];

  try {
    if (typeof localStorage !== 'undefined') {
      // Reset any custom webhook override back to canonical (original intent)
      if (CANONICAL_WEBHOOK_URL) {
        localStorage.setItem(WEBHOOK_STORAGE_KEY, CANONICAL_WEBHOOK_URL);
      }
      if (CANONICAL_WEBHOOK_SECRET) {
        localStorage.setItem(AUTHKEY_STORAGE_KEY, CANONICAL_WEBHOOK_SECRET);
      }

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
 * 2. Canonical per-site Webhook URL and secret (gate.config.json)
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
