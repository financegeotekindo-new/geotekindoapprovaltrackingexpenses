/**
 * GATE v3.17.13 (Cleanup Batch C, DL-02) — single shared POST helper for the
 * canonical webhook.
 *
 * Ten call sites (7 in autoSyncService.ts, 3 in cashOnHandService.ts) each
 * previously wrote a raw `fetch(webhookUrl, { method: 'POST', headers:
 * {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(...) })`.
 * They now all funnel through here so the request shape (method, headers,
 * content-type) can never drift between services.
 *
 * Deliberately DIFFERENT from sessionService's private `postWebhook` — by
 * design, to keep v3.17.12 behavior byte-identical at the merged sites:
 *   - NO timeout / AbortController: the merged call sites never had one, and
 *     adding one here would be a behavior change (not a cleanup).
 *   - Returns the RAW Response: every call site keeps its own response
 *     handling (res.ok / json() / catch / status text), exactly as before.
 *   - The payload object is built by the caller (authKey, sessionToken,
 *     actorEmail, ...) and stringified here — same bodies as v3.17.12.
 *   - Optional `cache` pass-through: only the get_cash_on_hand poll site uses
 *     `cache: 'no-store'` (kept verbatim).
 */

import { notifySessionExpired } from './sessionExpiredNotifier';

export async function postWebhookJson(
  webhookUrl: string,
  payload: Record<string, unknown>,
  options?: { cache?: RequestCache }
): Promise<Response> {
  const res = await fetch(webhookUrl, {
    ...(options || {}),
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  // v3.18.6 (fix 1): deteksi respons sesi kedaluwarsa lewat clone — pemanggil
  // tetap menerima Response asli (body belum dikonsumsi). Best-effort.
  try {
    if (res.ok) {
      res.clone().json().then(notifySessionExpired).catch(() => {});
    }
  } catch {}
  return res;
}
