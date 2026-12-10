import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { notifySessionExpired } from '../src/services/sessionExpiredNotifier';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    }
  };
}

describe('Login-logout loop prevention & session persistence hardening', () => {
  const origWindow = (globalThis as any).window;
  const origLocalStorage = (globalThis as any).localStorage;
  const origCustomEvent = (globalThis as any).CustomEvent;
  const origFetch = globalThis.fetch;

  let dispatchedEvents: Array<{ type: string; detail: any }> = [];

  beforeEach(() => {
    dispatchedEvents = [];
    const mem = makeMemoryStorage();
    (globalThis as any).localStorage = mem;
    (globalThis as any).CustomEvent = class MockCustomEvent {
      type: string;
      detail: any;
      constructor(type: string, init?: { detail?: any }) {
        this.type = type;
        this.detail = init?.detail;
      }
    };
    (globalThis as any).window = {
      dispatchEvent: (ev: any) => {
        dispatchedEvents.push({ type: ev.type, detail: ev.detail });
        return true;
      }
    };
  });

  afterEach(() => {
    (globalThis as any).window = origWindow;
    (globalThis as any).localStorage = origLocalStorage;
    (globalThis as any).CustomEvent = origCustomEvent;
    globalThis.fetch = origFetch;
  });

  test('notifySessionExpired does NOT auto-logout on INVALID_SESSION or generic sessionDenied', () => {
    notifySessionExpired({ success: false, sessionDenied: true, sessionReason: 'INVALID_SESSION', error: 'Sesi tidak valid' });
    notifySessionExpired({ success: false, sessionDenied: true, error: 'Denied' });
    expect(dispatchedEvents.length).toBe(0);
  });

  test('notifySessionExpired DOES dispatch gate_session_expired on actual SESSION_EXPIRED', () => {
    notifySessionExpired({ success: false, sessionDenied: true, sessionReason: 'SESSION_EXPIRED', error: 'Sesi berakhir (12 jam)' });
    expect(dispatchedEvents.length).toBe(1);
    expect(dispatchedEvents[0].type).toBe('gate_session_expired');
    expect(dispatchedEvents[0].detail.reason).toBe('SESSION_EXPIRED');

    notifySessionExpired({ success: false, sessionExpired: true });
    expect(dispatchedEvents.length).toBe(2);
  });

  test('verifyUserPasswordViaWebhook rejects server wrong-password responses without tokenless fallback', async () => {
    const { verifyUserPasswordViaWebhook } = await import('../src/services/passwordService');
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: false, error: 'Email atau kata sandi salah.' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })) as unknown as typeof fetch;

    const res = await verifyUserPasswordViaWebhook('22in06ph@gmail.com', 'GEOTEKINDO!');
    expect(res.ok).toBe(false);
    expect(res.token).toBeUndefined();
    expect(res.error).toContain('salah');
  });

  test('pushPendingTransactionsToSheets skips network calls with sessionMissing when token is absent', async () => {
    const { saveTransactions } = await import('../src/services/transactionService');
    const { pushPendingTransactionsToSheets } = await import('../src/services/autoSyncService');

    saveTransactions([
      {
        txId: 'TX_TEST_1',
        voucherNo: '22IN06-2026-12-001',
        txDate: '2026-12-10',
        vendor: 'TOKO TEST',
        costCode: 'Auto',
        description: 'Material test',
        receivedIdr: 0,
        paidIdr: 100000,
        balance: 0,
        pic: 'RAHMAD',
        dept: 'ENG',
        status: 'PENDING_SM',
        createdBy: '22in06ph@gmail.com',
        projectCode: '22IN06',
        flow: 'OUT',
        syncStatus: 'pending_sync'
      }
    ]);

    localStorage.setItem('gate_active_user_v1', JSON.stringify({ email: '22in06ph@gmail.com', role: 'MAKER' }));
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;

    const res = await pushPendingTransactionsToSheets();
    expect(res.success).toBe(false);
    expect(res.sessionMissing).toBe(true);
    expect(fetchCalled).toBe(false);
  });

  test('pushPendingTransactionsToSheets syncs Maker pending rows and splits around locked rows', async () => {
    const { saveTransactions, getPendingSyncTransactions } = await import('../src/services/transactionService');
    const { pushPendingTransactionsToSheets } = await import('../src/services/autoSyncService');
    const { storeLocalSession } = await import('../src/services/sessionService');

    const token64 = 'a'.repeat(64);
    localStorage.setItem('gate_active_user_v1', JSON.stringify({ email: '22in06ph@gmail.com', role: 'MAKER' }));
    storeLocalSession({
      email: '22in06ph@gmail.com',
      token: token64,
      sessionId: 'sess-1',
      savedAt: new Date().toISOString()
    });

    saveTransactions([
      {
        txId: 'TX_OLD_LOCKED',
        voucherNo: '22IN06-2026-12-001',
        txDate: '2026-12-01',
        vendor: 'VENDOR A',
        costCode: 'Auto',
        description: 'Old PM locked item',
        receivedIdr: 0,
        paidIdr: 50000,
        balance: 0,
        pic: 'RAHMAD',
        dept: 'ENG',
        status: 'PENDING_PM',
        approvalPm: 'Sun Songkang',
        createdBy: '22in06ph@gmail.com',
        projectCode: '22IN06',
        flow: 'OUT',
        syncStatus: 'pending_sync'
      },
      {
        txId: 'TX_NEW_MAKER',
        voucherNo: '22IN06-2026-12-002',
        txDate: '2026-12-10',
        vendor: 'VENDOR B',
        costCode: 'Auto',
        description: 'New maker expense',
        receivedIdr: 0,
        paidIdr: 150000,
        balance: 0,
        pic: 'RAHMAD',
        dept: 'ENG',
        status: 'PENDING_SM',
        createdBy: '22in06ph@gmail.com',
        projectCode: '22IN06',
        flow: 'OUT',
        syncStatus: 'pending_sync'
      }
    ]);

    globalThis.fetch = (async (_url: any, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (body.action === 'read_sheet') {
        return new Response(JSON.stringify({ success: true, headers: ['DATE', 'FROM_TO', 'TX_ID'] }), { status: 200 });
      }
      if (body.action === 'batch_append') {
        const txs = Array.isArray(body.transactions) ? body.transactions : [];
        const hasLocked = txs.some((t: any) => t.txId === 'TX_OLD_LOCKED');
        if (hasLocked) {
          return new Response(
            JSON.stringify({
              success: false,
              makerEditLocked: true,
              error: 'Akses ditolak: transaksi yang sudah sampai tahap approval PM tidak dapat diubah oleh user MAKER.'
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ success: true, appended: txs.length }), { status: 200 });
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }) as unknown as typeof fetch;

    const res = await pushPendingTransactionsToSheets();
    expect(res.success).toBe(true);
    expect(res.pushedCount).toBe(1);
    const stillPending = getPendingSyncTransactions();
    expect(stillPending.map(t => t.txId)).toEqual(['TX_OLD_LOCKED']);
  });

  test('webhook.gs _saveNativeSessions_ truncates oversized userAgents and enforces <= 8000 bytes', () => {
    const gsPath = path.resolve(import.meta.dir, '../webhook.gs');
    const gsSource = fs.readFileSync(gsPath, 'utf-8');
    const fnMatch = gsSource.match(/function _saveNativeSessions_\([\s\S]*?\n\}/);
    const keyMatch = gsSource.match(/function _nativeSessionKey_\([\s\S]*?\n\}/);
    expect(fnMatch).toBeTruthy();
    expect(keyMatch).toBeTruthy();

    let savedPropJson = '';
    const ctx: Record<string, any> = {
      PropertiesService: {
        getScriptProperties: () => ({
          setProperty: (_k: string, v: string) => {
            if (v.length > 9000) throw new Error('Property too large');
            savedPropJson = v;
          }
        })
      },
      CacheService: {
        getScriptCache: () => ({
          put: () => {}
        })
      }
    };
    vm.createContext(ctx);
    vm.runInContext(`${keyMatch![0]}\n${fnMatch![0]}\nthis._saveNativeSessions_ = _saveNativeSessions_;`, ctx);

    const sessions = Array.from({ length: 10 }, (_, idx) => ({
      sessionId: `sid-${idx}`,
      token: 'b'.repeat(64),
      email: 'maker@geotekindo.com',
      isActive: true,
      expiresAtMs: Date.now() + 3600_000,
      deviceInfo: { userAgent: 'Mozilla/5.0 ' + 'X'.repeat(2500) }
    }));

    const out = ctx._saveNativeSessions_('maker@geotekindo.com', sessions);
    expect(out.propsOk).toBe(true);
    expect(savedPropJson.length).toBeLessThanOrEqual(8000);
    const parsed = JSON.parse(savedPropJson);
    expect(parsed[0].deviceInfo.userAgent.length).toBeLessThanOrEqual(100);
  });

  test('changePasswordViaWebhook forwards token, sessionId, and userProfile from webhook response', async () => {
    const { changePasswordViaWebhook } = await import('../src/services/passwordService');
    const tok = 'c'.repeat(64);
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: true,
          message: 'Password updated successfully.',
          token: tok,
          sessionId: 'sess-cp-1',
          userProfile: {
            email: '22in06ph@gmail.com',
            name: 'RAHMAD HADIANSYAH',
            role: 'MAKER',
            department: 'COMMERCIAL ENGINEERING',
            assignedProject: '26IN04'
          }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as unknown as typeof fetch;

    const res = await changePasswordViaWebhook('22in06ph@gmail.com', 'GEOTEKINDO!', 'Baru1234!');
    expect(res.success).toBe(true);
    expect(res.token).toBe(tok);
    expect(res.sessionId).toBe('sess-cp-1');
    expect(res.userProfile?.name).toBe('RAHMAD HADIANSYAH');
    expect(res.userProfile?.assignedProject).toBe('26IN04');
  });

  test('resetSuperAdminPasswordWithGoogle rejects non-super-admin email and fails cleanly on Sheets write HTTP error', async () => {
    const { resetSuperAdminPasswordWithGoogle } = await import('../src/services/passwordService');

    const denied = await resetSuperAdminPasswordWithGoogle('tok-1', 'maker@geotekindo.com', '1sampai8');
    expect(denied.ok).toBe(false);
    expect(denied.error).toContain('finance.geotekindo@gmail.com');

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('fields=sheets.properties.title')) {
        return new Response(JSON.stringify({ sheets: [{ properties: { title: 'Users' } }] }), { status: 200 });
      }
      if (url.includes('/values/') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            values: [
              ['Email', 'Nama', 'Role', 'Password', 'must_change_password'],
              ['finance.geotekindo@gmail.com', 'SUPER ADMIN', 'ADMIN', 'oldhash', 'TRUE']
            ]
          }),
          { status: 200 }
        );
      }
      if (init?.method === 'PUT') {
        return new Response(JSON.stringify({ error: { message: 'Permission denied' } }), { status: 403 });
      }
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;

    const writeFailed = await resetSuperAdminPasswordWithGoogle('tok-1', 'finance.geotekindo@gmail.com', '1sampai8');
    expect(writeFailed.ok).toBe(false);
    expect(writeFailed.error).toContain('HTTP 403');
  });

  test('webhook.gs handleLogin clears failures on success and handleChangePassword issues a fresh session token', () => {
    const gsPath = path.resolve(import.meta.dir, '../webhook.gs');
    const gsSource = fs.readFileSync(gsPath, 'utf-8');
    const clearFn = gsSource.match(/function clearLoginFailures\([\s\S]*?\n\}/);
    const loginFn = gsSource.match(/function handleLogin\([\s\S]*?\n\}/);
    const changeFn = gsSource.match(/function handleChangePassword\([\s\S]*?\n\}/);
    expect(clearFn).toBeTruthy();
    expect(loginFn).toBeTruthy();
    expect(changeFn).toBeTruthy();

    let removedKey = '';
    const oldHash = '1'.repeat(64);
    const newHash = '2'.repeat(64);
    const sheetRows = [
      ['Email', 'Nama', 'Role', 'Project', 'Password', 'must_change_password'],
      ['finance.geotekindo@gmail.com', 'SUPER ADMIN', 'ADMIN', 'ALL', oldHash, 'TRUE']
    ];
    const mockUsersSheet = {
      getLastRow: () => sheetRows.length,
      getLastColumn: () => sheetRows[0].length,
      getRange: (row: number, col: number, numRows = 1, numCols = 1) => ({
        getValues: () =>
          sheetRows.slice(row - 1, row - 1 + numRows).map(r => r.slice(col - 1, col - 1 + numCols)),
        setValue: (v: any) => {
          sheetRows[row - 1][col - 1] = v;
        }
      })
    };
    const mockSs = {
      getSheetByName: (name: string) => (name === 'Users' ? mockUsersSheet : null)
    };

    const ctx: Record<string, any> = {
      DEFAULT_USER_PASSWORD: 'GEOTEKINDO!',
      DEFAULT_SUPER_ADMIN_PASSWORD: '1sampai8',
      cleanKey: (s: string) => String(s || '').replace(/[^a-z0-9]/gi, ''),
      checkLoginRateLimit: () => true,
      recordLoginFailure: () => {},
      getActorRole: () => 'ADMIN',
      generateToken: () => 'f'.repeat(64),
      setFirestoreSession: () => ({ success: true, sessionId: 'sid-fresh-99' }),
      revokeAllUserSessions: () => ({ success: true, sessionsRevoked: 1 }),
      buildUserProfileFromSheet: (_ss: any, em: string) => ({
        email: em,
        name: 'SUPER ADMIN',
        role: 'ADMIN',
        department: 'FINANCE',
        assignedProject: 'ALL',
        mustChangePassword: false
      }),
      CacheService: {
        getScriptCache: () => ({
          remove: (k: string) => {
            removedKey = k;
          }
        })
      }
    };
    vm.createContext(ctx);
    vm.runInContext(
      `${clearFn![0]}\n${loginFn![0]}\n${changeFn![0]}\nthis.handleLogin = handleLogin;\nthis.handleChangePassword = handleChangePassword;`,
      ctx
    );

    const loginRes = ctx.handleLogin(mockSs, {
      email: 'finance.geotekindo@gmail.com',
      passwordHash: oldHash,
      userAgent: 'TestAgent'
    });
    expect(loginRes.success).toBe(true);
    expect(loginRes.token).toBe('f'.repeat(64));
    expect(removedKey).toBe('LOGINFAIL_financegeotekindogmailcom');

    removedKey = '';
    const cpRes = ctx.handleChangePassword(mockSs, {
      email: 'finance.geotekindo@gmail.com',
      oldPasswordHash: oldHash,
      newPasswordHash: newHash,
      userAgent: 'TestAgent'
    });
    expect(cpRes.success).toBe(true);
    expect(cpRes.token).toBe('f'.repeat(64));
    expect(cpRes.sessionId).toBe('sid-fresh-99');
    expect(cpRes.userProfile.role).toBe('ADMIN');
    expect(removedKey).toBe('LOGINFAIL_financegeotekindogmailcom');
    expect(sheetRows[1][4]).toBe(newHash);
    expect(sheetRows[1][5]).toBe(false);
  });

  test('verifyUserPasswordViaWebhook retries once on transient error and never falls back to tokenless mode while online', async () => {
    const { verifyUserPasswordViaWebhook } = await import('../src/services/passwordService');
    const origNav = (globalThis as any).navigator;
    try {
      (globalThis as any).navigator = { onLine: true, userAgent: 'BunTest' };
      let calls = 0;
      globalThis.fetch = (async () => {
        calls++;
        throw new Error('Transient cold-start timeout');
      }) as unknown as typeof fetch;

      const onlineFail = await verifyUserPasswordViaWebhook('finance.geotekindo@gmail.com', '1sampai8');
      expect(calls).toBeGreaterThanOrEqual(2);
      expect(onlineFail.ok).toBe(false);
      expect(onlineFail.offlineFallback).toBeUndefined();

      (globalThis as any).navigator = { onLine: false, userAgent: 'BunTest' };
      const offlineOk = await verifyUserPasswordViaWebhook('finance.geotekindo@gmail.com', '1sampai8');
      expect(offlineOk.ok).toBe(true);
      expect(offlineOk.offlineFallback).toBe(true);
    } finally {
      (globalThis as any).navigator = origNav;
    }
  });

  test('siteConfig loads provisioned Firebase config with ai-studio-gate database ID', async () => {
    const { getFirebaseConfig, isFirebaseEnabled } = await import('../src/config/siteConfig');
    expect(isFirebaseEnabled()).toBe(true);
    const fb = getFirebaseConfig();
    expect(fb?.projectId).toBe('brave-synthesis-2mn89');
    expect(fb?.firestoreDatabaseId).toBe('ai-studio-gate-62df1fb6-23d7-46d1-9920-9c73c61ac6da');
    expect(typeof fb?.oAuthClientId).toBe('string');
    expect(String(fb?.oAuthClientId || '').length).toBeGreaterThan(10);
  });

  test('webhook.gs sets provisioned Firestore defaults and backfills native store on Firestore session hit', () => {
    const gsPath = path.resolve(import.meta.dir, '../webhook.gs');
    const gsSource = fs.readFileSync(gsPath, 'utf-8');
    expect(gsSource).toContain("return 'brave-synthesis-2mn89';");
    expect(gsSource).toContain("return 'ai-studio-gate-62df1fb6-23d7-46d1-9920-9c73c61ac6da';");

    const valFn = gsSource.match(/function validateSessionToken\([\s\S]*?\n\}/);
    expect(valFn).toBeTruthy();

    const tok = 'd'.repeat(64);
    let backfilled: any[] = [];
    const futureExp = Date.now() + 3600_000;
    const ctx: Record<string, any> = {
      _loadNativeSessions_: () => [],
      _saveNativeSessions_: (_em: string, list: any[]) => {
        backfilled = list;
        return { propsOk: true, cacheOk: true };
      },
      _fsListSessionDocs_: () => ({
        ok: true,
        docs: [{ name: 'projects/p/databases/d/documents/users/u/sessions/sid-fs-1', fields: {} }]
      }),
      _fsDecodeDoc_: () => ({
        token: tok,
        email: 'maker@geotekindo.com',
        isActive: true,
        expiresAtMs: futureExp,
        createdAt: new Date().toISOString(),
        deviceInfo: { userAgent: 'Chrome', timestamp: new Date().toISOString() }
      }),
      _fsFetchAbs_: () => ({ code: 200 }),
      _fsEncodeValue_: (v: any) => v,
      timingSafeEqual: (a: string, b: string) => a === b
    };
    vm.createContext(ctx);
    vm.runInContext(`${valFn![0]}\nthis.validateSessionToken = validateSessionToken;`, ctx);

    const res = ctx.validateSessionToken('maker@geotekindo.com', tok);
    expect(res.valid).toBe(true);
    expect(res.sessionId).toBe('sid-fs-1');
    expect(backfilled.length).toBe(1);
    expect(backfilled[0].sessionId).toBe('sid-fs-1');
    expect(backfilled[0].token).toBe(tok);
  });
});
