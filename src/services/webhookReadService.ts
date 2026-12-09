/**
 * GATE Webhook Read Service (v3.12.0)
 *
 * Authenticated read wrappers that go through the webhook instead of
 * zero-auth Gviz. All actions require authKey and are RBAC-checked
 * server-side (checkRbac in webhook.gs).
 *
 * v3.14.4 (MUST-1): for the Users sheet there is NO fallback to zero-auth
 * Gviz anymore — if this returns null, callers may only fall back to the
 * user's own OAuth token (see passwordService.fetchUsersFromGoogleSheet).
 * Non-sensitive tabs (db, Projects) keep their existing Gviz fallbacks.
 */

import { getWebhookEndpoint } from './hashService';
import { notifySessionExpired } from './sessionExpiredNotifier';

export interface WebhookReadResponse {
  success: boolean;
  data?: any;
  error?: string;
}

import { CANDIDATE_WEBHOOK_URLS } from '../config/webhookConfig';
import { saveWebhookUrl, getActorEmail } from './autoSyncService';

/** Generic webhook POST helper for read actions. */
async function callWebhookRead(action: string, extra: Record<string, any> = {}): Promise<any | null> {
  const { url, authKey } = getWebhookEndpoint();
  if (!url || !authKey) return null;
  const actorEmail = getActorEmail() || 'finance.geotekindo@gmail.com';

  const tryCall = async (targetUrl: string): Promise<any | null> => {
    try {
      const res = await fetch(targetUrl, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action,
          authKey,
          actorEmail,
          _ts: Date.now(),
          ...extra
        }),
      });
      if (!res.ok) return null;
      const json = await res.json();
      if (json && json.success) {
        return json.data !== undefined ? json.data : json;
      }
    } catch {}
    return null;
  };

  let data = await tryCall(url);
  if (!data) {
    // Attempt fallback candidate endpoints
    for (const altUrl of CANDIDATE_WEBHOOK_URLS) {
      if (altUrl !== url) {
        data = await tryCall(altUrl);
        if (data) {
          saveWebhookUrl(altUrl);
          break;
        }
      }
    }
  }

  return data;
}

/**
 * v3.17.2 Phase 2 — generic webhook POST returning the FULL parsed JSON
 * response (`success`, `error`/`message` and payload included), for actions
 * whose callers need the server's error text (create_project / update_user).
 *
 * Deliberate differences from callWebhookRead:
 *   - returns the response object even when `success` is false (the caller
 *     surfaces `error`/`message`), and
 *   - hits the PRIMARY endpoint only — NO candidate-URL fallback, so a write
 *     action can never be submitted twice (double-create / double-write) by a
 *     retry against an alternate endpoint.
 * Returns null only on transport failure / unconfigured endpoint.
 */
export async function callWebhookActionRaw(action: string, extra: Record<string, any> = {}): Promise<any | null> {
  const { url, authKey } = getWebhookEndpoint();
  if (!url || !authKey) return null;
  const actorEmail = getActorEmail() || 'finance.geotekindo@gmail.com';
  try {
    const res = await fetch(url, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action,
        authKey,
        actorEmail,
        _ts: Date.now(),
        ...extra
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    // v3.18.6 (fix 1): sesi kedaluwarsa (TTL 12 jam) -> sinyal logout paksa.
    notifySessionExpired(json);
    if (json && typeof json === 'object') return json;
  } catch {}
  return null;
}

/**
 * Fetch all users from Users sheet via webhook `read_users` action.
 * Returns null if webhook is not configured or call fails.
 */
export async function fetchUsersViaWebhook(): Promise<any[] | null> {
  const data = await callWebhookRead('read_users');
  if (!data) return null;
  if (Array.isArray(data.users)) return data.users;
  if (Array.isArray(data)) return data;
  if (data.data && Array.isArray(data.data.users)) return data.data.users;
  return null;
}

/**
 * v3.16.0 Phase 2 — ADMIN verification for the Google OAuth connect flow.
 *
 * Called BEFORE saveSharedDriveSession: the Google account that just signed
 * in via the GIS popup must be an ADMIN in the Users tab (role matched
 * case-insensitively, same ADMIN/SUPER/FINANCE normalization the server's
 * normalizeRoleForRbac applies), or the canonical finance super-admin email.
 *
 * Fail-closed: an unreadable Users list or an unknown email DENIES the
 * connection; the caller must discard the token and save nothing.
 */
function pickUserField_(row: Record<string, any>, clues: string[]): string {
  const keys = Object.keys(row || {});
  for (let i = 0; i < keys.length; i++) {
    const kl = keys[i].toLowerCase();
    for (let c = 0; c < clues.length; c++) {
      if (kl.indexOf(clues[c]) !== -1) return String((row as any)[keys[i]] || '').trim();
    }
  }
  return '';
}

// v3.16.0 P0 (Option A) — language-neutral ERROR CODES. `reason` stays
// ENGLISH for debugging only and is NEVER shown in the UI; callers map
// `code` (+ `role`) to display text via adminVerifyErrorText (src/utils/i18n).
export type WebhookVerifyErrorCode =
  | 'EMAIL_NOT_FOUND'
  | 'USERS_UNREADABLE'
  | 'NOT_ADMIN_ROLE'
  | 'EMAIL_NOT_REGISTERED';

export async function verifyGoogleEmailIsAdmin(email: string): Promise<{
  ok: boolean;
  code?: WebhookVerifyErrorCode;
  role?: string;
  reason?: string;
}> {
  const em = String(email || '').trim().toLowerCase();
  if (!em) return { ok: false, code: 'EMAIL_NOT_FOUND', reason: 'Email not found from the Google session.' };
  if (em === 'finance.geotekindo@gmail.com') return { ok: true };
  let users: any[] | null = null;
  try {
    users = await fetchUsersViaWebhook();
  } catch {}
  if (!users || users.length === 0) {
    return { ok: false, code: 'USERS_UNREADABLE', reason: 'Users list unreadable via webhook (fail-closed).' };
  }
  for (let i = 0; i < users.length; i++) {
    const rowEmail = pickUserField_(users[i], ['email', 'surel', 'mail']).toLowerCase();
    if (rowEmail !== em) continue;
    const rowRole = pickUserField_(users[i], ['role', 'peran', 'level', 'akses']).toUpperCase();
    // Mirror webhook.gs normalizeRoleForRbac: ADMIN / SUPER / FINANCE => ADMIN.
    if (rowRole.indexOf('ADMIN') !== -1 || rowRole.indexOf('SUPER') !== -1 || rowRole.indexOf('FINANCE') !== -1) {
      return { ok: true };
    }
    return {
      ok: false,
      code: 'NOT_ADMIN_ROLE',
      role: rowRole,
      reason: 'Account registered with role "' + (rowRole || 'NONE') + '", not ADMIN.'
    };
  }
  return { ok: false, code: 'EMAIL_NOT_REGISTERED', reason: 'Email not registered in the Users tab.' };
}

/**
 * Fetch a sheet's headers + rows via webhook `read_sheet` action.
 * Returns { headers, rows } or null.
 */
export async function fetchSheetViaWebhook(sheetName: string): Promise<{ headers: string[]; rows: string[][] } | null> {
  const data = await callWebhookRead('read_sheet', { sheetName });
  if (!data) return null;
  const payload = data.data !== undefined ? data.data : data;
  const headers: string[] = payload.headers || [];
  const rows: string[][] = payload.rows || [];
  if (headers.length === 0 && rows.length === 0) return null;
  return { headers, rows };
}

/**
 * Fetch transactions via webhook `read_transactions` action.
 * Optional filters: projectCode, status, dateFrom, dateTo, limit.
 */
export async function fetchTransactionsViaWebhook(filters?: Record<string, any>): Promise<any[] | null> {
  const data = await callWebhookRead('read_transactions', filters || {});
  if (!data) return null;
  if (Array.isArray(data.transactions)) return data.transactions;
  if (Array.isArray(data)) return data;
  if (data.data && Array.isArray(data.data.transactions)) return data.data.transactions;
  return null;
}
