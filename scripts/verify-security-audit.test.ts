import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { extractCleanUrl } from '../src/utils/formatters';
import { parseApprovalLogFromUrl } from '../src/utils/approvalLogHelper';
import { updateSystemMode } from '../src/services/systemModeService';

describe('Full Audit Regression Suite — URL Sanitization, Session Gates & Maintenance Lock', () => {
  const origWindow = (globalThis as any).window;
  const origLocalStorage = (globalThis as any).localStorage;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); }
    };
  });

  afterEach(() => {
    (globalThis as any).window = origWindow;
    (globalThis as any).localStorage = origLocalStorage;
    globalThis.fetch = origFetch;
  });

  it('extractCleanUrl blocks javascript:, data:, vbscript:, and HYPERLINK drive.google.com bypasses', () => {
    expect(extractCleanUrl('javascript:alert(1)')).toBe('');
    expect(extractCleanUrl('JAVASCRIPT:alert(document.domain)')).toBe('');
    expect(extractCleanUrl('javascript:alert(1)//drive.google.com/file/d/123')).toBe('');
    expect(extractCleanUrl('=HYPERLINK("javascript:alert(1)//drive.google.com", "Receipt")')).toBe('');
    expect(extractCleanUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(extractCleanUrl('vbscript:msgbox(1)')).toBe('');

    expect(extractCleanUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view')).toBe(
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view'
    );
    expect(extractCleanUrl('drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view')).toBe(
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view'
    );
    expect(
      extractCleanUrl('=HYPERLINK("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view", "Nota")')
    ).toBe('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view');
  });

  it('parseApprovalLogFromUrl strips unsafe att query parameter while preserving valid Drive links', () => {
    (globalThis as any).window = {
      location: {
        search: '?verify=true&v=26IN04/01/001&att=javascript:alert(1)'
      }
    };
    const malicious = parseApprovalLogFromUrl();
    expect(malicious).not.toBeNull();
    expect(malicious?.attachmentUrls).toBeUndefined();

    (globalThis as any).window = {
      location: {
        search: '?verify=true&v=26IN04/01/001&att=https%3A%2F%2Fdrive.google.com%2Ffile%2Fd%2F1AbCdEfGhIjKlMnOpQrSt%2Fview'
      }
    };
    const valid = parseApprovalLogFromUrl();
    expect(valid?.attachmentUrls).toBe('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view');
  });

  it('ApprovalLogModal eliminates innerHTML and sanitizes attachment URLs', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ApprovalLogModal.tsx'), 'utf8');
    expect(src).not.toContain('.innerHTML');
    expect(src).toContain('extractCleanUrl(tx.attachmentUrls)');
  });

  it('webhook.gs enforces session checks on sensitive routes and server-side Maintenance write lock', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'webhook.gs'), 'utf8');

    // fix_voucher_numbers must be inside SESSION_REQUIRED_ACTIONS
    const sessListStart = src.indexOf('var SESSION_REQUIRED_ACTIONS = [');
    const sessListEnd = src.indexOf('];', sessListStart);
    const sessListBlock = src.slice(sessListStart, sessListEnd);
    expect(sessListBlock).toContain("'fix_voucher_numbers'");
    expect(sessListBlock).toContain("'set_system_mode'");

    // revoke_all_user_sessions, get_login_log, get_active_session_list, download_attachment require valid session
    for (const actionName of [
      'revoke_all_user_sessions',
      'get_login_log',
      'get_active_session_list',
      'download_attachment'
    ]) {
      const idx = src.indexOf(`if (action === '${actionName}')`);
      expect(idx).toBeGreaterThan(-1);
      const snippet = src.slice(idx, idx + 700);
      expect(snippet).toContain('requireValidSession_(data)');
    }

    // Maintenance write lock enforced server-side for non-ADMIN writes
    expect(src).toContain('maintenanceActive: true');
    expect(src).toContain("action !== 'set_system_mode' && rbacRole !== 'ADMIN'");
  });

  it('updateSystemMode returns dedicated message-saved toast when messageOnly is true', async () => {
    localStorage.setItem('gate_shared_drive_webhook_v1', 'https://script.google.com/macros/s/test/exec');
    localStorage.setItem('gate_webhook_secret_v1', 'secret123');
    localStorage.setItem('gate_active_user_v1', JSON.stringify({ email: 'finance.geotekindo@gmail.com', role: 'ADMIN' }));
    localStorage.setItem('gate_session_v314', JSON.stringify({
      email: 'finance.geotekindo@gmail.com',
      token: 'd'.repeat(64),
      sessionId: 'sess_4',
      savedAt: Date.now()
    }));

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: true,
          mode: 'live',
          message: 'Scheduled Sunday window',
          updatedBy: 'finance.geotekindo@gmail.com',
          updatedAt: '2026-12-10T11:20:00.000Z'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as any;

    const res = await updateSystemMode({
      mode: 'live',
      message: 'Scheduled Sunday window',
      messageOnly: true
    });
    expect(res.success).toBe(true);
    expect(res.message).toContain('Pesan pemeliharaan berhasil disimpan');
  });
});
