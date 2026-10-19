// Shared sha256 helper: browser (WebCrypto) + GAS (Utilities.computeDigest).
// Format konsisten: hex lowercase tanpa pemisah.
async function sha256HexBrowser(message: string): Promise<string> {
  const data = new TextEncoder().encode(message);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

// ponytail: duplikasi kecil ini disengaja — webhook.gs tidak bisa mengimpor dari
// src/ (berjalan di runtime Apps Script yang berbeda). Saat mengubah format hash
// atau salt, ubah KEDUA sisi (di sini dan fungsi hashPassword di webhook.gs).
export async function sha256Hex(message: string): Promise<string> {
  return sha256HexBrowser(message);
}

/** GATE password scheme: hex(SHA-256(email_dalam_huruf_kecil + ':' + password)). */
export function gateHashPassword(email: string, password: string): Promise<string> {
  return sha256Hex(`${email.trim().toLowerCase()}:${password}`);
}

import { getResolvedWebhookEndpoint } from '../config/webhookConfig';

/** Ambil URL webhook dari storage client atau canonical config permanen. */
export function getWebhookEndpoint(): { url: string; authKey: string } {
  const resolved = getResolvedWebhookEndpoint();
  return { url: resolved.url, authKey: resolved.authKey };
}
