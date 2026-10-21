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
