import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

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

function sha256Hex(email: string, password: string): string {
  return crypto
    .createHash('sha256')
    .update(`${email.trim().toLowerCase()}:${password}`)
    .digest('hex');
}

function extractGsFunction(gsSource: string, fnName: string): string {
  const startToken = `function ${fnName}(`;
  const startIdx = gsSource.indexOf(startToken);
  if (startIdx === -1) throw new Error(`Function ${fnName} not found in webhook.gs`);
  const braceStart = gsSource.indexOf('{', startIdx);
  let depth = 0;
  for (let i = braceStart; i < gsSource.length; i++) {
    const ch = gsSource[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return gsSource.slice(startIdx, i + 1);
    }
  }
  throw new Error(`Unclosed function ${fnName} in webhook.gs`);
}

describe('Admin password reset, update_user payload, and Site Manager login', () => {
  const origWindow = (globalThis as any).window;
  const origLocalStorage = (globalThis as any).localStorage;
  const origCustomEvent = (globalThis as any).CustomEvent;
  const origFetch = globalThis.fetch;

  let dispatchedEvents: Array<{ type: string; detail: any }> = [];

  beforeEach(() => {
    dispatchedEvents = [];
    (globalThis as any).localStorage = makeMemoryStorage();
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

  test('updateUserProfileViaWebhook sends nested updates with trimmed hash, sessionToken, spreadsheetId, and createIfMissing', async () => {
    const { updateUserProfileViaWebhook } = await import('../src/services/passwordService');
    const { storeLocalSession } = await import('../src/services/sessionService');

    const adminEmail = 'finance.geotekindo@gmail.com';
    const tok = 'e'.repeat(64);
    localStorage.setItem('gate_active_user_v1', JSON.stringify({ email: adminEmail, role: 'ADMIN' }));
    storeLocalSession({ email: adminEmail, token: tok, sessionId: 'sess-adm', savedAt: new Date().toISOString() });

    let capturedBody: any = null;
    globalThis.fetch = (async (_url: any, init?: RequestInit) => {
      capturedBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ success: true, applied: ['password', 'mustChangePassword'] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }) as unknown as typeof fetch;

    const res = await updateUserProfileViaWebhook(
      'ADHITYAMSP@GMAIL.COM',
      { newPassword: '  SiteMgr2026!  ', mustChangePassword: false },
      adminEmail,
      {
        createIfMissing: true,
        defaultProfile: { name: 'ADHITYA MAHAPUTERA S.P', role: 'SITE_MANAGER', assignedProject: 'ALL' }
      }
    );

    expect(res.success).toBe(true);
    expect(res.viaWebhook).toBe(true);
    expect(capturedBody.action).toBe('update_user');
    expect(capturedBody.email).toBe('adhityamsp@gmail.com');
    expect(capturedBody.targetEmail).toBe('adhityamsp@gmail.com');
    expect(capturedBody.actorEmail).toBe(adminEmail);
    expect(capturedBody.sessionToken).toBe(tok);
    expect(capturedBody.createIfMissing).toBe(true);
    expect(capturedBody.spreadsheetId).toBeTruthy();
    expect(capturedBody.updates).toBeDefined();
    expect(capturedBody.updates.mustChangePassword).toBe(false);
    expect(capturedBody.updates.newPasswordHash).toBe(sha256Hex('adhityamsp@gmail.com', 'SiteMgr2026!'));
  });

  test('changePasswordViaWebhook trims leading/trailing spaces consistently with verifyUserPasswordViaWebhook', async () => {
    const { changePasswordViaWebhook } = await import('../src/services/passwordService');

    let capturedBody: any = null;
    globalThis.fetch = (async (_url: any, init?: RequestInit) => {
      capturedBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }) as unknown as typeof fetch;

    const res = await changePasswordViaWebhook('adhityamsp@gmail.com', '  GEOTEKINDO!  ', '  Baru2026!  ');
    expect(res.success).toBe(true);
    expect(capturedBody.oldPasswordHash).toBe(sha256Hex('adhityamsp@gmail.com', 'GEOTEKINDO!'));
    expect(capturedBody.newPasswordHash).toBe(sha256Hex('adhityamsp@gmail.com', 'Baru2026!'));
    expect(capturedBody.spreadsheetId).toBeTruthy();
  });

  test('parseUsersSheetHeaders does not confuse must_change_password with password column even when placed first', async () => {
    const { parseUsersSheetHeaders } = await import('../src/services/passwordService');
    const cols = parseUsersSheetHeaders([
      'Email',
      'Nama',
      'Role',
      'Project',
      'must_change_password',
      'Password',
      'Status'
    ]);
    expect(cols.mustChangeCol).toBe(4);
    expect(cols.passwordCol).toBe(5);
  });

  test('webhook.gs handleUpdateUser resets password across duplicate rows, clears LOGINFAIL lock, allows login, and avoids must_change_password header collision', () => {
    const gsPath = path.resolve(import.meta.dir, '../webhook.gs');
    const gsSource = fs.readFileSync(gsPath, 'utf-8');

    const neededFns = [
      'normalizeRoleForRbac',
      'getActorRole',
      'hfFindSheet_',
      'findUsersSheet_',
      'clearLoginFailures',
      'recordLoginFailure',
      'checkLoginRateLimit',
      'handleLogin',
      'handleChangePassword',
      'handleUpdateUser'
    ];
    const code = neededFns.map(fn => extractGsFunction(gsSource, fn)).join('\n\n');

    const cacheStore = new Map<string, string>();
    const smEmail = 'adhityamsp@gmail.com';
    const staleHash = sha256Hex(smEmail, 'OldStalePass1');
    const newHash = sha256Hex(smEmail, 'SiteMgrFixed2026!');

    // Intentionally place must_change_password BEFORE Password, use lowercase 'users' tab,
    // include checkbox TRUE status, and include a duplicate row to stress all edge cases.
    const sheetRows: any[][] = [
      ['Email', 'Nama', 'Role', 'Project', 'Status', 'must_change_password', 'Password', 'Last_Updated'],
      ['finance.geotekindo@gmail.com', 'SUPER ADMIN', 'ADMIN', 'ALL', 'Active', false, sha256Hex('finance.geotekindo@gmail.com', '1sampai8'), ''],
      [smEmail, 'ADHITYA MAHAPUTERA S.P', 'SITE_MANAGER', 'ALL', 'TRUE', true, staleHash, ''],
      [smEmail, 'ADHITYA DUPLICATE', 'SITE_MANAGER', 'ALL', 'Active', true, staleHash, '']
    ];

    // Pre-lock account at 10 failed attempts
    cacheStore.set('LOGINFAIL_adhityamspgmailcom', '10');

    const makeRange = (row: number, col: number, numRows = 1, numCols = 1) => ({
      getValues: () => sheetRows.slice(row - 1, row - 1 + numRows).map(r => r.slice(col - 1, col - 1 + numCols)),
      setValue: (v: any) => {
        while (sheetRows[row - 1].length < col) sheetRows[row - 1].push('');
        sheetRows[row - 1][col - 1] = v;
      }
    });

    const mockUsersSheet = {
      getName: () => 'users',
      getLastRow: () => sheetRows.length,
      getLastColumn: () => sheetRows[0].length,
      getRange: makeRange,
      appendRow: (rowArr: any[]) => {
        sheetRows.push([...rowArr]);
      }
    };

    const mockSs = {
      getSheetByName: (name: string) => (name === 'users' ? mockUsersSheet : null),
      getSheets: () => [mockUsersSheet]
    };

    const ctx: Record<string, any> = {
      DEFAULT_USER_PASSWORD: 'GEOTEKINDO!',
      DEFAULT_SUPER_ADMIN_PASSWORD: '1sampai8',
      cleanKey: (s: string) => String(s || '').replace(/[^a-z0-9]/gi, ''),
      generateToken: () => 'a'.repeat(64),
      setFirestoreSession: () => ({ success: true, sessionId: 'sid-sm-1' }),
      revokeAllUserSessions: () => ({ success: true, sessionsRevoked: 1 }),
      buildUserProfileFromSheet: (_ss: any, em: string) => ({ email: em, role: 'SITE_MANAGER' }),
      isProjectScopingEnabled_: () => false,
      Utilities: {
        formatDate: () => '12/12/2026 09:00',
        computeDigest: () => [],
        DigestAlgorithm: { SHA_256: 'SHA_256' },
        Charset: { UTF_8: 'UTF_8' }
      },
      CacheService: {
        getScriptCache: () => ({
          get: (k: string) => (cacheStore.has(k) ? cacheStore.get(k)! : null),
          put: (k: string, v: string) => {
            cacheStore.set(k, String(v));
          },
          remove: (k: string) => {
            cacheStore.delete(k);
          }
        })
      }
    };

    vm.createContext(ctx);
    vm.runInContext(
      `${code}
      this.handleLogin = handleLogin;
      this.handleUpdateUser = handleUpdateUser;
      this.handleChangePassword = handleChangePassword;`,
      ctx
    );

    // Locked initially before Admin reset
    const lockedLogin = ctx.handleLogin(mockSs, { email: smEmail, passwordHash: staleHash });
    expect(lockedLogin.success).toBe(false);
    expect(lockedLogin.rateLimited).toBe(true);

    // Admin resets password via handleUpdateUser (nested updates)
    const updRes = ctx.handleUpdateUser(mockSs, {
      actorEmail: 'finance.geotekindo@gmail.com',
      email: smEmail,
      updates: { newPasswordHash: newHash, mustChangePassword: false }
    });
    expect(updRes.success).toBe(true);
    expect(updRes.updatedRows).toBe(2);
    expect(sheetRows[2][5]).toBe(false);
    expect(sheetRows[2][6]).toBe(newHash);
    expect(sheetRows[3][5]).toBe(false);
    expect(sheetRows[3][6]).toBe(newHash);
    expect(cacheStore.has('LOGINFAIL_adhityamspgmailcom')).toBe(false);

    // Site Manager can log in immediately with new password (even with Status='TRUE')
    const loginRes = ctx.handleLogin(mockSs, { email: smEmail, passwordHash: newHash });
    expect(loginRes.success).toBe(true);
    expect(loginRes.userProfile.role).toBe('SITE_MANAGER');
    expect(loginRes.mustChangePassword).toBe(false);
    expect(loginRes.token).toBe('a'.repeat(64));

    // Admin adds a missing Site Manager via createIfMissing: true and top-level/updates payload
    const newSmEmail = 'sitemgr.baru@geotekindo.com';
    const newSmHash = sha256Hex(newSmEmail, 'FreshSiteMgr9!');
    const createRes = ctx.handleUpdateUser(mockSs, {
      actorEmail: 'finance.geotekindo@gmail.com',
      email: newSmEmail,
      createIfMissing: true,
      updates: {
        name: 'SITE MANAGER BARU',
        role: 'SITE_MANAGER',
        assignedProject: '26IN04',
        newPasswordHash: newSmHash,
        mustChangePassword: false
      }
    });
    expect(createRes.success).toBe(true);
    expect(createRes.created).toBe(true);

    const newSmLogin = ctx.handleLogin(mockSs, { email: newSmEmail, passwordHash: newSmHash });
    expect(newSmLogin.success).toBe(true);
    expect(newSmLogin.userProfile.role).toBe('SITE_MANAGER');
    expect(newSmLogin.userProfile.assignedProject).toBe('26IN04');
  });

  test('UserManagementDashboard routes Admin password reset through webhook and leaves edit password blank', () => {
    const dashSrc = fs.readFileSync(path.resolve(import.meta.dir, '../src/components/UserManagementDashboard.tsx'), 'utf8');
    expect(dashSrc).toContain('const handleSaveResetPassword = async');
    expect(dashSrc).toContain('updateUserProfileViaWebhook(');
    expect(dashSrc).toContain('setFormPassword(\'\')');
    expect(dashSrc).not.toContain('setFormPassword(getUserPassword(u.email))');
  });
});
