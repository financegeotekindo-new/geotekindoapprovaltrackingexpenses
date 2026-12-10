import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  getCachedSystemMode,
  saveCachedSystemMode,
  sanitizeMaintenanceMessage,
  updateSystemMode,
  fetchSystemMode,
  MAX_MAINTENANCE_MESSAGE_LENGTH,
  SYSTEM_MODE_STORAGE_KEY
} from '../src/services/systemModeService';

function createStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; }
  };
}

describe('System Operational Mode (Live / Maintenance)', () => {
  const origLocalStorage = (globalThis as any).localStorage;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    (globalThis as any).localStorage = createStorageMock();
  });

  afterEach(() => {
    (globalThis as any).localStorage = origLocalStorage;
    globalThis.fetch = origFetch;
  });

  it('defaults to live mode and truncates custom message to 300 chars', () => {
    const def = getCachedSystemMode();
    expect(def.mode).toBe('live');
    expect(def.message).toBe('');

    const longMsg = 'A'.repeat(450);
    expect(sanitizeMaintenanceMessage(longMsg).length).toBe(MAX_MAINTENANCE_MESSAGE_LENGTH);

    const saved = saveCachedSystemMode({
      mode: 'maintenance',
      message: longMsg,
      updatedBy: 'finance.geotekindo@gmail.com',
      updatedAt: '2026-12-10T10:00:00.000Z',
      source: 'server'
    });
    expect(saved.mode).toBe('maintenance');
    expect(saved.message.length).toBe(300);
    expect(getCachedSystemMode().mode).toBe('maintenance');
    expect(localStorage.getItem(SYSTEM_MODE_STORAGE_KEY)).toBeTruthy();
  });

  it('updateSystemMode persists server response when webhook succeeds', async () => {
    localStorage.setItem('gate_shared_drive_webhook_v1', 'https://script.google.com/macros/s/test/exec');
    localStorage.setItem('gate_webhook_secret_v1', 'secret123');
    localStorage.setItem('gate_active_user_v1', JSON.stringify({ email: 'finance.geotekindo@gmail.com', role: 'ADMIN' }));
    localStorage.setItem('gate_session_v314', JSON.stringify({
      email: 'finance.geotekindo@gmail.com',
      token: 'a'.repeat(64),
      sessionId: 'sess_1',
      savedAt: Date.now()
    }));

    let capturedBody: any = null;
    globalThis.fetch = (async (_url: any, opts: any) => {
      capturedBody = JSON.parse(opts.body);
      return new Response(
        JSON.stringify({
          success: true,
          mode: 'maintenance',
          message: 'Scheduled upgrade',
          updatedBy: 'finance.geotekindo@gmail.com',
          updatedAt: '2026-12-10T11:00:00.000Z'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as any;

    const result = await updateSystemMode({
      mode: 'maintenance',
      message: 'Scheduled upgrade',
      actorName: 'finance.geotekindo@gmail.com'
    });

    expect(result.success).toBe(true);
    expect(result.syncedToServer).toBe(true);
    expect(result.state.mode).toBe('maintenance');
    expect(result.state.message).toBe('Scheduled upgrade');
    expect(capturedBody.action).toBe('set_system_mode');
    expect(capturedBody.mode).toBe('maintenance');
  });

  it('updateSystemMode falls back gracefully when deployed webhook returns unknown action', async () => {
    localStorage.setItem('gate_shared_drive_webhook_v1', 'https://script.google.com/macros/s/test/exec');
    localStorage.setItem('gate_webhook_secret_v1', 'secret123');
    localStorage.setItem('gate_active_user_v1', JSON.stringify({ email: 'finance.geotekindo@gmail.com', role: 'ADMIN' }));
    localStorage.setItem('gate_session_v314', JSON.stringify({
      email: 'finance.geotekindo@gmail.com',
      token: 'b'.repeat(64),
      sessionId: 'sess_2',
      savedAt: Date.now()
    }));

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ success: false, error: 'Aksi "set_system_mode" tidak dikenali' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as any;

    const result = await updateSystemMode({
      mode: 'maintenance',
      message: 'Local preview'
    });

    expect(result.success).toBe(true);
    expect(result.syncedToServer).toBe(false);
    expect(result.needsBackendRedeploy).toBe(true);
    expect(result.state.mode).toBe('maintenance');
  });

  it('updateSystemMode preserves prior state when server rejects with RBAC denied', async () => {
    saveCachedSystemMode({ mode: 'live', message: '', source: 'server' });
    localStorage.setItem('gate_shared_drive_webhook_v1', 'https://script.google.com/macros/s/test/exec');
    localStorage.setItem('gate_webhook_secret_v1', 'secret123');
    localStorage.setItem('gate_active_user_v1', JSON.stringify({ email: 'maker@geotekindo.com', role: 'MAKER' }));
    localStorage.setItem('gate_session_v314', JSON.stringify({
      email: 'maker@geotekindo.com',
      token: 'c'.repeat(64),
      sessionId: 'sess_3',
      savedAt: Date.now()
    }));

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ success: false, error: 'Akses ditolak: hanya ADMIN.', rbacDenied: true }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as any;

    const result = await updateSystemMode({
      mode: 'maintenance',
      message: 'Unauthorized attempt'
    });

    expect(result.success).toBe(false);
    expect(result.state.mode).toBe('live');
    expect(getCachedSystemMode().mode).toBe('live');
  });

  it('fetchSystemMode parses authoritative server response', async () => {
    localStorage.setItem('gate_shared_drive_webhook_v1', 'https://script.google.com/macros/s/test/exec');
    localStorage.setItem('gate_webhook_secret_v1', 'secret123');

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: true,
          mode: 'maintenance',
          message: 'Server sync window',
          updatedBy: 'finance.geotekindo@gmail.com',
          updatedAt: '2026-12-10T11:05:00.000Z'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as any;

    const state = await fetchSystemMode();
    expect(state.mode).toBe('maintenance');
    expect(state.message).toBe('Server sync window');
    expect(state.source).toBe('server');
  });

  it('webhook.gs RBAC enforces get_system_mode readable by all and set_system_mode ADMIN-only', () => {
    const gsPath = path.resolve(process.cwd(), 'webhook.gs');
    const src = fs.readFileSync(gsPath, 'utf8');
    const startIdx = src.indexOf('/* ==RBAC-PURE-BEGIN== */');
    const endIdx = src.indexOf('/* ==RBAC-PURE-END== */');
    expect(startIdx).toBeGreaterThan(-1);
    expect(endIdx).toBeGreaterThan(startIdx);

    const block = src.slice(startIdx, endIdx);
    const sandbox: any = {};
    vm.runInNewContext(block, sandbox);

    expect(sandbox.checkRbac('get_system_mode', 'MAKER', {}).allowed).toBe(true);
    expect(sandbox.checkRbac('get_system_mode', 'VIEWER', {}).allowed).toBe(true);
    expect(sandbox.checkRbac('get_system_mode', 'ADMIN', {}).allowed).toBe(true);

    expect(sandbox.checkRbac('set_system_mode', 'ADMIN', {}).allowed).toBe(true);
    expect(sandbox.checkRbac('set_system_mode', 'MAKER', {}).allowed).toBe(false);
    expect(sandbox.checkRbac('set_system_mode', 'SITE_MANAGER', {}).allowed).toBe(false);
    expect(sandbox.checkRbac('set_system_mode', 'PROJECT_MANAGER', {}).allowed).toBe(false);
    expect(sandbox.checkRbac('set_system_mode', 'VIEWER', {}).allowed).toBe(false);
    expect(sandbox.checkRbac('set_system_mode', '', {}).allowed).toBe(false);
  });
});
