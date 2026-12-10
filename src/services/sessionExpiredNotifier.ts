/**
 * GATE v3.18.6 (fix 1) — session-expiry signal (standalone, dependency-free).
 *
 * Webhook responses for session-required actions can carry
 * `sessionReason: 'SESSION_EXPIRED'` (12-hour session TTL elapsed, or a
 * legacy session without `expiresAtMs`). This helper turns such a payload
 * into a `gate_session_expired` CustomEvent; the App.tsx listener reacts by
 * clearing the local session, forcing the login screen and showing the
 * i18n toast "Sesi berakhir (12 jam), silakan login kembali".
 *
 * Standalone module (no service imports) so webhookClient / webhookReadService
 * can import it without creating service cycles. Best-effort: never throws.
 */
export function notifySessionExpired(payload: unknown): void {
  try {
    if (!payload || typeof payload !== 'object') return;
    const p = payload as Record<string, unknown>;
    // Hanya paksa logout otomatis saat sesi benar-benar kedaluwarsa (TTL 12 jam).
    // Jangan auto-logout pada INVALID_SESSION / sessionDenied agar login offline
    // atau request latar yang belum punya token tidak memicu loop login-logout.
    if (p.sessionReason === 'SESSION_EXPIRED' || p.sessionExpired === true) {
      window.dispatchEvent(
        new CustomEvent('gate_session_expired', {
          detail: {
            reason: typeof p.sessionReason === 'string' ? p.sessionReason : 'SESSION_EXPIRED',
            message: typeof p.error === 'string' ? p.error : ''
          }
        })
      );
    }
  } catch {}
}
