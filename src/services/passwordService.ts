import { getAccessToken } from './auth';
// v3.14.4 (MUST-1): fetchSheetRowsViaGviz import REMOVED — it was used to read
// the Users sheet WITHOUT any login (zero-auth), which leaked every user's
// password to anyone who knew the spreadsheet ID. The Users sheet is now only
// read through the authenticated webhook or the user's own OAuth token.
import { CONTAINER_SPREADSHEET_ID, fetchSheetWithRetry } from './sheetInspector';
import { fetchUsersViaWebhook } from './webhookReadService';
import { gateHashPassword, getWebhookEndpoint } from './hashService';
// v3.14.4 (MUST-3): update_user is an ADMIN money-adjacent action — the server
// now requires a valid session token along with the shared key.
import { getSessionTokenForWebhook } from './sessionService';
export { getWebhookEndpoint } from './hashService';
import { fetchSharedWorkspaceFromCloud } from './firestoreService';
import { saveWebhookUrl, saveWebhookAuthKey } from './autoSyncService';
import { CANDIDATE_WEBHOOK_URLS, sanitizeWebhookUrl } from '../config/webhookConfig';
import { notifySessionExpired } from './sessionExpiredNotifier';
import { UserProfile, AppRole } from '../types';

const PASSWORD_STORAGE_KEY = 'gate_user_passwords_v1';
const MANAGED_USERS_KEY = 'gate_managed_users_v1';

export const DEFAULT_INITIAL_PASSWORD = 'GEOTEKINDO!';

export const BOOTSTRAP_SUPER_ADMIN: UserProfile = {
  email: 'finance.geotekindo@gmail.com',
  name: 'SUPER ADMIN (FINANCE)',
  role: 'ADMIN',
  department: 'FINANCE & ACCOUNTING',
  assignedProject: 'ALL',
  initials: 'SA'
};

export const BOOTSTRAP_TEAM_USERS: UserProfile[] = [
  BOOTSTRAP_SUPER_ADMIN,
  {
    email: 'anggafadilah22@gmail.com',
    name: 'ANGGA FADILAH',
    role: 'MAKER',
    department: 'PM DRIVER',
    assignedProject: '22IN06',
    initials: 'AF'
  },
  {
    email: '22in06ph@gmail.com',
    name: 'RAHMAD HADIANSYAH',
    role: 'MAKER',
    department: 'COMMERCIAL ENGINEERING',
    assignedProject: '26IN04',
    initials: 'RH'
  },
  {
    email: 'djoddess@gmail.com',
    name: 'DJODI HADIBRATA',
    role: 'MAKER',
    department: 'ACCOUNTING',
    assignedProject: 'ALL',
    initials: 'DH'
  },
  {
    email: 'dovissdm@gmail.com',
    name: 'DOVISTER',
    role: 'MAKER',
    department: 'LOGISTIC',
    assignedProject: 'ALL',
    initials: 'DO'
  },
  {
    email: 'geotekindo22in06@gmail.com',
    name: 'NAZRI ADLANI',
    role: 'MAKER',
    department: 'HUMAN RESOURCE',
    assignedProject: 'ALL',
    initials: 'NA'
  },
  {
    email: 'ichsanianarmaasri48@gmail.com',
    name: 'ICHSANIA',
    role: 'MAKER',
    department: 'GENERAL AFFAIR',
    assignedProject: 'ALL',
    initials: 'IC'
  },
  {
    email: 'ryzal.prasetyof@gmail.com',
    name: 'RYZAL PRASETYO',
    role: 'MAKER',
    department: 'CONSTRUCTION',
    assignedProject: '26IN04',
    initials: 'RP'
  },
  {
    email: 'djolly.pranata@geotekindo.com',
    name: 'DJOLLY P',
    role: 'MAKER',
    department: 'ACCOUNTING',
    assignedProject: 'ALL',
    initials: 'DP'
  },
  {
    email: 'adhityamsp@gmail.com',
    name: 'ADHITYA MAHAPUTERA S.P',
    role: 'SITE_MANAGER',
    department: 'SITE MANAGER',
    assignedProject: 'ALL',
    initials: 'AM'
  },
  {
    email: 'sunsongkang@geoharbour.com',
    name: 'SUN SONGKANG',
    role: 'PROJECT_MANAGER',
    department: 'PROJECT MANAGER',
    assignedProject: 'ALL',
    initials: 'SS'
  },
  {
    email: 'work.djolly@gmail.com',
    name: 'DJOLLY P',
    role: 'MAKER',
    department: 'FINANCE',
    assignedProject: 'ALL',
    initials: 'WD'
  },
  {
    email: 'miftachmuthiaayu@gmail.com',
    name: 'MIFTACH MUTIA AYU',
    role: 'MAKER',
    department: 'GENERAL AFFAIR',
    assignedProject: 'ALL',
    initials: 'MM'
  },
  {
    email: 'cicipdulu@geotekindo.com',
    name: 'DEMO VIEWER',
    role: 'VIEWER',
    department: 'VIEWER',
    assignedProject: 'ALL',
    initials: 'DV'
  },
  {
    email: 'anggafadilah22@gmail.com',
    name: 'ANGGA FADILAH',
    role: 'MAKER',
    department: 'OPERATIONAL',
    assignedProject: 'ALL',
    initials: 'AF'
  }
];

/**
 * Checks if a string is strictly an accidental timestamp or date log string
 * instead of a genuine project name/code.
 */
export function isCorruptedProjectValue(val: any): boolean {
  if (val === null || val === undefined) return false;
  const s = String(val).trim();
  if (!s || s === '-' || s === 'UNDEFINED' || s === 'NULL') return false;
  // A corrupted value is strictly an accidental date/time log string like "04/10/2026, 12:30:00"
  const isDateTimestamp =
    /^\d{1,4}[/-]\d{1,2}[/-]\d{2,4}([, ]+\d{1,2}[:.]\d{1,2}([:.]\d{1,2})?.*)?$/.test(s) ||
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) ||
    /^\d{1,2}\.\d{1,2}\.\d{2,4}\s+\d{1,2}[:.]\d{1,2}/.test(s);
  return isDateTimestamp;
}

/**
 * Returns the genuine project code/name from the spreadsheet exactly as written by the user.
 * Preserves project names of any length (e.g. KCIC, PROYEK CISUMDAWU, etc.).
 */
export function cleanProjectCode(val: any, fallbackOrEmail = 'ALL'): string {
  if (val !== null && val !== undefined) {
    const s = String(val).trim();
    if (s && s !== '-' && s !== 'UNDEFINED' && s !== 'NULL' && !isCorruptedProjectValue(s)) {
      return s; // Keep the user's project name exactly as written in the sheet!
    }
  }
  const fallbackStr = String(fallbackOrEmail || '').trim();
  if (fallbackStr && !fallbackStr.includes('@') && !isCorruptedProjectValue(fallbackStr)) {
    return fallbackStr;
  }
  return 'ALL';
}

/**
 * Converts a 0-indexed column number to an Excel/Google Sheets column letter (0 -> A, 1 -> B, etc.).
 */
export function columnToLetter(columnIndex: number): string {
  let temp: number;
  let letter = '';
  let col = columnIndex + 1;
  while (col > 0) {
    temp = (col - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    col = Math.floor((col - temp - 1) / 26);
  }
  return letter;
}

/**
 * Returns user map: { [emailLowercase]: password }
 */
export function getAllSavedPasswords(): Record<string, string> {
  try {
    const raw = localStorage.getItem(PASSWORD_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    'finance.geotekindo@gmail.com': '1sampai8'
  };
}

/**
 * Gets the current password for an email.
 * Defaults to '1sampai8' for finance.geotekindo@gmail.com (super admin),
 * or 'GEOTEKINDO!' for everyone else.
 */
export function getUserPassword(email: string): string {
  const normEmail = email.trim().toLowerCase();
  const map = getAllSavedPasswords();
  if (map[normEmail]) return map[normEmail];
  if (normEmail === 'finance.geotekindo@gmail.com') return '1sampai8';
  return DEFAULT_INITIAL_PASSWORD;
}

/**
 * [P0-1 Round 2] Verifikasi password via login server-side di webhook.
 * Client mengirim SHA-256(email:password) — TIDAK pernah mengirim password
 * mentah, dan TIDAK lagi membandingkan plaintext dari sheet.
 * Fallback bootstrap superadmin hanya jika webhook belum dikonfigurasi.
 */
export async function verifyUserPasswordViaWebhook(
  email: string,
  inputPass: string
): Promise<{
  ok: boolean;
  error?: string;
  rateLimited?: boolean;
  offlineFallback?: boolean;
  profile?: UserProfile;
  mustChangePassword?: boolean;
  // v3.14.0 Paket 1: token sesi persisten dari webhook (64-hex) bila tersimpan
  token?: string;
  sessionId?: string;
}> {
  const normEmail = email.trim().toLowerCase();
  const pass = (inputPass || '').trim();
  if (!pass) return { ok: false, error: 'Kata sandi kosong.' };

  const isFinanceSuperAdmin = normEmail === 'finance.geotekindo@gmail.com' || normEmail === BOOTSTRAP_SUPER_ADMIN.email;
  // v3.12.3: dual-alias dihapus total. Hanya ada dua default sah:
  //   super admin → '1sampai8', semua user lain → 'GEOTEKINDO!'.
  const isDefaultPasswordMatch =
    (isFinanceSuperAdmin && pass.toLowerCase() === '1sampai8') ||
    (!isFinanceSuperAdmin && pass === 'GEOTEKINDO!');

  let { url, authKey } = getWebhookEndpoint();
  const shortUa = typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent.slice(0, 100) : '';

  const attemptLogin = async (targetUrl: string, keyToUse: string): Promise<any> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);
    try {
      const passwordHash = await gateHashPassword(normEmail, pass);
      const res = await fetch(targetUrl, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'login',
          email: normEmail,
          passwordHash,
          authKey: keyToUse,
          userAgent: shortUa,
          ...(CONTAINER_SPREADSHEET_ID ? { spreadsheetId: CONTAINER_SPREADSHEET_ID } : {}),
          _ts: Date.now()
        }),
        signal: controller.signal
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn(`[Login] Endpoint unreachable (${targetUrl.slice(0, 45)}...):`, e);
    } finally {
      clearTimeout(timeoutId);
    }
    return null;
  };

  let activeUrl = url;
  let data: any = null;
  const isBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (activeUrl && !isBrowserOffline) {
    data = await attemptLogin(activeUrl, authKey);
    // Single transient retry for Apps Script cold starts when online
    if (!data) {
      data = await attemptLogin(activeUrl, authKey);
    }
  }

  // If primary URL was unreachable while online, try Firestore (bounded to 2s) and candidate deployments before failing
  if (!data && !isBrowserOffline) {
    const candidates: string[] = [];

    // 1. Try Firestore shared workspace configuration (max 2000ms wait)
    try {
      const cloudSession = await Promise.race([
        fetchSharedWorkspaceFromCloud(),
        new Promise<null>(resolve => setTimeout(() => resolve(null), 2000))
      ]);
      if (cloudSession?.webhookUrl) {
        const cleanCloud = sanitizeWebhookUrl(cloudSession.webhookUrl);
        if (cleanCloud && cleanCloud !== activeUrl && !candidates.includes(cleanCloud)) {
          candidates.push(cleanCloud);
        }
        if (cloudSession.authKey) {
          authKey = cloudSession.authKey;
          saveWebhookAuthKey(authKey);
        }
      }
    } catch {}

    // 2. Try alternate deployment candidates
    for (const cand of CANDIDATE_WEBHOOK_URLS) {
      if (cand !== activeUrl && !candidates.includes(cand)) {
        candidates.push(cand);
      }
    }

    // Try candidates in order
    for (const candUrl of candidates) {
      console.info(`[GATE] Attempting fallback webhook URL: ${candUrl.slice(0, 45)}...`);
      const candData = await attemptLogin(candUrl, authKey);
      if (candData) {
        data = candData;
        activeUrl = candUrl;
        saveWebhookUrl(candUrl);
        break;
      }
    }
  }

  if (data && data.success) {
    const p = data.userProfile || {};
    const profile: UserProfile = {
      email: normEmail,
      name: p.name || normEmail.split('@')[0].toUpperCase(),
      role: (p.role as AppRole) || (isFinanceSuperAdmin ? 'ADMIN' : 'MAKER'),
      department: p.department || (isFinanceSuperAdmin ? 'FINANCE & ACCOUNTING' : ''),
      assignedProject: p.assignedProject || 'ALL',
      initials:
        (p.name || '')
          .split(' ')
          .filter(Boolean)
          .map((x: string) => x[0])
          .join('')
          .slice(0, 2)
          .toUpperCase() || normEmail.slice(0, 2).toUpperCase()
    };
    if (isFinanceSuperAdmin) profile.role = 'ADMIN';
    const mustChangePassword = Boolean(data.mustChangePassword);
    const token =
      typeof data.token === 'string' && /^[0-9a-f]{64}$/.test(data.token) ? data.token : undefined;
    const sessionId = typeof data.sessionId === 'string' ? data.sessionId : undefined;
    return { ok: true, profile, mustChangePassword, token, sessionId };
  }

  // Server merespons secara eksplisit bahwa kredensial ditolak -> JANGAN pernah
  // menimpa penolakan server dengan fallback password default tanpa token.
  if (data && data.success === false) {
    return {
      ok: false,
      error: data.error || 'Email atau kata sandi salah.',
      rateLimited: Boolean(data.rateLimited)
    };
  }

  // Fallback HANYA jika perangkat benar-benar offline (navigator.onLine === false).
  // Saat online, user tidak boleh pernah masuk diam-diam ke mode lokal tanpa token server.
  if (!data && isBrowserOffline && isFinanceSuperAdmin && isDefaultPasswordMatch) {
    return { ok: true, profile: { ...BOOTSTRAP_SUPER_ADMIN }, mustChangePassword: false, offlineFallback: true };
  }

  const knownUsers = getManagedUsers();
  const matchedUser = knownUsers.find(u => u.email.trim().toLowerCase() === normEmail);
  if (!data && isBrowserOffline && matchedUser && isDefaultPasswordMatch) {
    return { ok: true, profile: matchedUser, mustChangePassword: false, offlineFallback: true };
  }

  return {
    ok: false,
    error: !data
      ? 'Server autentikasi tidak merespons atau timeout. Pastikan koneksi internet stabil lalu coba masuk kembali.'
      : 'Gagal menghubungi server autentikasi. Periksa koneksi internet Anda lalu coba lagi.'
  };
}

/**
 * [GATE default-reset] Change password via webhook.
 * Mengirim hash SHA-256(old & new) ke endpoint 'change_password'.
 * Webhook memvalidasi hash lama cocok dengan yang tersimpan, lalu
 * menulis hash baru + reset flag must_change_password.
 *
 * Fallback ke changeUserPassword() lokal jika webhook tidak dikonfigurasi.
 *
 * On success, juga update localStorage agar login offline berikutnya konsisten.
 */
export async function changePasswordViaWebhook(
  email: string,
  oldPass: string,
  newPass: string
): Promise<{
  success: boolean;
  message: string;
  sheetSynced: boolean;
  mustChangePassword?: boolean;
  token?: string;
  sessionId?: string;
  userProfile?: UserProfile;
  rateLimited?: boolean;
}> {
  const normEmail = email.trim().toLowerCase();
  const cleanOldPass = String(oldPass || '').trim();
  const cleanNewPass = String(newPass || '').trim();

  if (!cleanOldPass || !cleanNewPass) {
    return { success: false, message: 'Kata sandi lama dan baru wajib diisi.', sheetSynced: false };
  }
  if (cleanNewPass.length < 6) {
    return { success: false, message: 'Kata sandi baru minimal 6 karakter.', sheetSynced: false };
  }
  if (cleanNewPass === cleanOldPass) {
    return { success: false, message: 'Kata sandi baru tidak boleh sama dengan kata sandi lama.', sheetSynced: false };
  }

  let { url, authKey } = getWebhookEndpoint();
  if (!url) {
    try {
      const cloudSession = await fetchSharedWorkspaceFromCloud();
      if (cloudSession?.webhookUrl) {
        url = cloudSession.webhookUrl;
        saveWebhookUrl(url);
        if (cloudSession.authKey) {
          authKey = cloudSession.authKey;
          saveWebhookAuthKey(authKey);
        }
      }
    } catch {}
  }
  if (!url) {
    // Fallback: pakai flow changeUserPassword (lokal + sync via OAuth).
    const fallback = await changeUserPassword(normEmail, cleanOldPass, cleanNewPass);
    return { ...fallback, mustChangePassword: false };
  }

  try {
    const oldPasswordHash = await gateHashPassword(normEmail, cleanOldPass);
    const newPasswordHash = await gateHashPassword(normEmail, cleanNewPass);
    const shortUa = typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent.slice(0, 100) : '';

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'change_password',
        email: normEmail,
        oldPasswordHash,
        newPasswordHash,
        userAgent: shortUa,
        ...(CONTAINER_SPREADSHEET_ID ? { spreadsheetId: CONTAINER_SPREADSHEET_ID } : {})
      })
    });
    if (!res.ok) {
      return {
        success: false,
        message: `Webhook error HTTP ${res.status}.`,
        sheetSynced: false
      };
    }
    const data = await res.json();
    if (data && data.success) {
      // Update local cache agar login offline berikutnya konsisten.
      saveUserPasswordLocally(normEmail, cleanNewPass);
      const token =
        typeof data.token === 'string' && /^[0-9a-f]{64}$/.test(data.token) ? data.token : undefined;
      const sessionId = typeof data.sessionId === 'string' ? data.sessionId : undefined;
      const p = data.userProfile;
      const userProfile: UserProfile | undefined = p
        ? {
            email: normEmail,
            name: p.name || normEmail.split('@')[0].toUpperCase(),
            role: (p.role as AppRole) || (normEmail === 'finance.geotekindo@gmail.com' ? 'ADMIN' : 'MAKER'),
            department: p.department || '',
            assignedProject: p.assignedProject || 'ALL',
            initials:
              (p.name || '')
                .split(' ')
                .filter(Boolean)
                .map((x: string) => x[0])
                .join('')
                .slice(0, 2)
                .toUpperCase() || normEmail.slice(0, 2).toUpperCase()
          }
        : undefined;
      return {
        success: true,
        message: data.message || 'Kata sandi berhasil diperbarui.',
        sheetSynced: true,
        mustChangePassword: false,
        token,
        sessionId,
        userProfile
      };
    }
    return {
      success: false,
      message: data?.error || 'Gagal memperbarui kata sandi.',
      sheetSynced: false,
      rateLimited: Boolean(data?.rateLimited)
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Gagal menghubungi server.',
      sheetSynced: false
    };
  }
}

/**
 * Saves password locally in localStorage.
 */
export function saveUserPasswordLocally(email: string, newPass: string) {
  const normEmail = email.trim().toLowerCase();
  const map = getAllSavedPasswords();
  map[normEmail] = newPass;
  try {
    localStorage.setItem(PASSWORD_STORAGE_KEY, JSON.stringify(map));
  } catch (e) {
    console.error('Failed to save password locally:', e);
  }
}

/**
 * Retrieves all registered users in the system.
 * Source of truth is the Google Spreadsheet tab 'Users' (pulled via fetchUsersFromGoogleSheet).
 * Offline fallback is a single bootstrap super admin so login never deadlocks.
 */
export function getManagedUsers(): UserProfile[] {
  try {
    const raw = localStorage.getItem(MANAGED_USERS_KEY);
    if (raw) {
      const parsed: UserProfile[] = JSON.parse(raw);
      if (parsed.length > 1) return parsed;
      if (parsed.length === 1 && parsed[0].email === BOOTSTRAP_SUPER_ADMIN.email) {
        saveManagedUsers(BOOTSTRAP_TEAM_USERS);
        return BOOTSTRAP_TEAM_USERS;
      }
    }
  } catch {}
  const seed = BOOTSTRAP_TEAM_USERS;
  saveManagedUsers(seed);
  return seed;
}

/**
 * Saves managed users list to localStorage.
 */
export function saveManagedUsers(users: UserProfile[]) {
  try {
    localStorage.setItem(MANAGED_USERS_KEY, JSON.stringify(users));
    window.dispatchEvent(new CustomEvent('gate_users_updated', { detail: users }));
  } catch (e) {
    console.error('Failed to save managed users:', e);
  }
}

/**
 * Adds or updates a user profile and sets their password.
 */
export function upsertManagedUser(user: UserProfile, password?: string): UserProfile[] {
  const users = getManagedUsers();
  const normEmail = user.email.trim().toLowerCase();
  const existingIdx = users.findIndex(u => u.email.trim().toLowerCase() === normEmail);

  if (existingIdx >= 0) {
    users[existingIdx] = { ...users[existingIdx], ...user };
  } else {
    users.push(user);
  }

  saveManagedUsers(users);
  if (password) {
    saveUserPasswordLocally(normEmail, password);
  }
  return users;
}

/**
 * Deletes a user from managed users list.
 */
export function deleteManagedUser(email: string): UserProfile[] {
  const normEmail = email.trim().toLowerCase();
  const users = getManagedUsers().filter(u => u.email.trim().toLowerCase() !== normEmail);
  saveManagedUsers(users);
  return users;
}

export const CANONICAL_USERS_TAB_NAME = 'Users';

let cachedUsersTab: { title: string; time: number } | null = null;

/**
 * Detects the users tab title from spreadsheet metadata.
 * Strict standard: Uses 'Users' as the single canonical tab.
 * Caches resolution for 60 seconds to prevent hitting Google Sheets rate limits.
 */
export async function resolveUsersSheetTitle(token: string, ssId: string): Promise<string> {
  const now = Date.now();
  if (cachedUsersTab && now - cachedUsersTab.time < 60000) {
    return cachedUsersTab.title;
  }
  try {
    const metaRes = await fetchSheetWithRetry(
      `https://sheets.googleapis.com/v4/spreadsheets/${ssId}?fields=sheets.properties.title`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (metaRes.ok) {
      const metaData = await metaRes.json();
      const sheetTitles: string[] = (metaData.sheets || []).map(
        (s: any) => s.properties?.title || ''
      );

      // 1. Strict Priority #1: Exact 'Users' (canonical single source of truth)
      const canonicalMatch = sheetTitles.find(t => t.trim().toLowerCase() === 'users');
      if (canonicalMatch) {
        cachedUsersTab = { title: canonicalMatch, time: now };
        return canonicalMatch;
      }

      // 2. Legacy / alternate tabs: 'UsersAuth', 'UserAuth', or 'user'
      const legacyMatch = sheetTitles.find(t => {
        const lower = t.trim().toLowerCase();
        return (
          lower === 'usersauth' ||
          lower === 'userauth' ||
          lower === 'user' ||
          lower === 'pengguna' ||
          lower === 'daftar pengguna' ||
          lower === 'daftar user' ||
          lower === 'accounts'
        );
      });
      if (legacyMatch) {
        cachedUsersTab = { title: legacyMatch, time: now };
        return legacyMatch;
      }
    }
  } catch (err) {
    console.warn('Failed to resolve users sheet title from metadata:', err);
  }
  cachedUsersTab = { title: CANONICAL_USERS_TAB_NAME, time: now };
  return CANONICAL_USERS_TAB_NAME; // 'Users'
}

/**
 * Normalizes role text from sheet into supported AppRole enum.
 */
export function normalizeSheetRole(raw: string): AppRole {
  const r = (raw || '').trim().toUpperCase();
  if (r.includes('ADMIN') || r.includes('SUPER') || r.includes('FINANCE')) return 'ADMIN';
  if (r.includes('OPERATOR') || r.includes('OPR') || r.includes('OPERASIONAL')) return 'OPERATOR';
  if (r.includes('SITE') || r.includes('SM') || r.includes('L1') || r.includes('COMMERCIAL')) return 'SITE_MANAGER';
  if (r.includes('PROJECT') || r.includes('PM') || r.includes('L2') || r.includes('LEAD')) return 'PROJECT_MANAGER';
  if (r.includes('VIEW') || r.includes('DEMO') || r.includes('TAMU') || r.includes('GUEST') || r.includes('AUDIT') || r.includes('PENINJAU')) return 'VIEWER';
  return 'MAKER';
}

/**
 * Normalizes preferred language string into supported language code.
 */
export function normalizePreferredLanguage(raw: string | undefined): 'id' | 'en' | 'zh' {
  if (!raw) return 'id';
  const s = raw.trim().toLowerCase();
  if (s.startsWith('en') || s.includes('english') || s.includes('inggris')) return 'en';
  if (s.startsWith('zh') || s.includes('chinese') || s.includes('mandarin') || s.includes('中文')) return 'zh';
  return 'id';
}

export interface UsersSheetColumnMap {
  emailCol: number;
  nameCol: number;
  roleCol: number;
  projectCol: number;
  passwordCol: number;
  deptCol: number;
  languageCol: number;
  profilePicCol: number;
  positionCol: number;
  phoneCol: number;
  statusCol: number;
  lastUpdatedCol: number;
  mustChangeCol: number;
  headerRow: string[];
}

/**
 * Dynamically detects column indices from the spreadsheet header row.
 * Strictly avoids relying on hardcoded column numbers.
 */
export function parseUsersSheetHeaders(headerRow: string[]): UsersSheetColumnMap {
  const map: UsersSheetColumnMap = {
    emailCol: -1,
    nameCol: -1,
    roleCol: -1,
    projectCol: -1,
    passwordCol: -1,
    deptCol: -1,
    languageCol: -1,
    profilePicCol: -1,
    positionCol: -1,
    phoneCol: -1,
    statusCol: -1,
    lastUpdatedCol: -1,
    mustChangeCol: -1,
    headerRow: headerRow || []
  };

  if (!headerRow || headerRow.length === 0) return map;

  headerRow.forEach((rawH, idx) => {
    const h = String(rawH || '').trim().toLowerCase();
    if (!h) return;

    // 1. Email (surel, mail)
    if (map.emailCol === -1 && (h.includes('email') || h.includes('surel') || h.includes('mail'))) {
      map.emailCol = idx;
    }
    // 2. Preferred Language (bahasa, bhs, lang, prefer, prefered, language)
    else if (
      map.languageCol === -1 &&
      (h.includes('prefer') ||
        h.includes('language') ||
        h.includes('bahasa') ||
        h.includes('bhs') ||
        h === 'lang' ||
        h.includes('pilihan bahasa'))
    ) {
      map.languageCol = idx;
    }
    // 3. Profile Picture (photo, picture, foto, avatar, image, gambar - NOT Person In Charge / PIC)
    else if (
      map.profilePicCol === -1 &&
      (h.includes('picture') ||
        h.includes('profile_pic') ||
        h.includes('foto_profil') ||
        h.includes('foto') ||
        h.includes('photo') ||
        h.includes('avatar') ||
        h.includes('image') ||
        h.includes('gambar')) &&
      h !== 'pic' &&
      !h.startsWith('pic ') &&
      !h.endsWith(' pic') &&
      !h.includes('penanggung')
    ) {
      map.profilePicCol = idx;
    }
    // 4. Must Change Password flag (must_change, ganti_password, ubah_sandi, force_change)
    // Checked BEFORE Password so headers containing 'password' (e.g. must_change_password) are not misclassified.
    else if (
      map.mustChangeCol === -1 &&
      (h.includes('must_change') ||
        h.includes('ganti_password') ||
        h.includes('ubah_sandi') ||
        h.includes('force_change') ||
        h.includes('harus_ganti') ||
        h.includes('change_pass'))
    ) {
      map.mustChangeCol = idx;
    }
    // 5. Password / Kata Sandi (ensure not timestamp log or must_change flag)
    else if (
      map.passwordCol === -1 &&
      (h.includes('pass') || h.includes('sandi') || h.includes('pin') || h.includes('pwd')) &&
      !h.includes('tanggal') &&
      !h.includes('log') &&
      !h.includes('update') &&
      !h.includes('must_change') &&
      !h.includes('force_change') &&
      !h.includes('ganti_password') &&
      !h.includes('ubah_sandi') &&
      !h.includes('harus_ganti') &&
      !h.includes('change_pass')
    ) {
      map.passwordCol = idx;
    }
    // 5. Project / Proyek
    else if (
      map.projectCol === -1 &&
      (h.includes('proj') ||
        h.includes('proyek') ||
        h.includes('kode proyek') ||
        h.includes('site') ||
        h.includes('lokasi')) &&
      !h.includes('project manager') &&
      !h.includes('pm')
    ) {
      map.projectCol = idx;
    }
    // 6. Role / Peran / Level / Hak Akses
    else if (
      map.roleCol === -1 &&
      (h.includes('role') || h.includes('peran') || h.includes('level') || h.includes('hak') || h.includes('akses'))
    ) {
      map.roleCol = idx;
    }
    // 7. Name / Nama
    else if (
      map.nameCol === -1 &&
      (h === 'nama' ||
        h === 'name' ||
        h === 'pic' ||
        h.startsWith('nama_') ||
        h.startsWith('nama ') ||
        h === 'full_name' ||
        h.includes('nama lengkap') ||
        h.includes('personel') ||
        h.includes('karyawan') ||
        h.includes('penanggung') ||
        (h.includes('nama') && !h.includes('username') && !h.includes('tab')))
    ) {
      map.nameCol = idx;
    }
    // 8. Department / Departemen
    else if (
      map.deptCol === -1 &&
      (h.includes('dept') || h.includes('departemen') || h.includes('department') || h.includes('divisi'))
    ) {
      map.deptCol = idx;
    }
    // 9. Position / Posisi / Jabatan
    else if (
      map.positionCol === -1 &&
      (h.includes('posisi') || h.includes('position') || h.includes('jabatan') || h.includes('title'))
    ) {
      map.positionCol = idx;
    }
    // 10. Phone / No HP
    else if (
      map.phoneCol === -1 &&
      (h.includes('phone') || h.includes('telepon') || h.includes('hp') || h.includes('wa') || h.includes('whatsapp'))
    ) {
      map.phoneCol = idx;
    }
    // 11. Status
    else if (map.statusCol === -1 && (h.includes('status') || h === 'aktif' || h === 'active')) {
      map.statusCol = idx;
    }
    // 12. Last Updated / Log Update
    else if (
      map.lastUpdatedCol === -1 &&
      (h.includes('last_update') ||
        h.includes('updated') ||
        h.includes('terakhir') ||
        h.includes('log') ||
        h.includes('waktu') ||
        h.includes('tanggal update') ||
        h.includes('tanggal ganti'))
    ) {
      map.lastUpdatedCol = idx;
    }
    // 13. Must Change Password flag (fallback if missed above)
    else if (
      map.mustChangeCol === -1 &&
      (h.includes('must_change') ||
        h.includes('ganti_password') ||
        h.includes('ubah_sandi') ||
        h.includes('force_change') ||
        h.includes('harus_ganti') ||
        h.includes('change_pass'))
    ) {
      map.mustChangeCol = idx;
    }
  });

  return map;
}

/**
 * Updates user profile attributes (including profile picture and preferred language)
 * in Google Sheets dynamically targeting cells identified by header titles.
 */
export async function updateUserProfileInGoogleSheet(
  email: string,
  updates: Partial<UserProfile> & { newPassword?: string; mustChangePassword?: boolean },
  overrideAccessToken?: string
): Promise<{ success: boolean; message: string }> {
  const token = overrideAccessToken || (await getAccessToken());
  if (!token) {
    return {
      success: false,
      message: 'Google Workspace belum terhubung. Perubahan tersimpan secara lokal di browser.'
    };
  }

  const ssId = CONTAINER_SPREADSHEET_ID;
  const normEmail = email.trim().toLowerCase();

  try {
    const tabName = await resolveUsersSheetTitle(token, ssId);
    const rowsRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(tabName)}'!A1:ZZ200`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!rowsRes.ok) {
      return { success: false, message: 'Gagal membaca sheet users dari Google Sheets.' };
    }

    const data = await rowsRes.json();
    const rows: string[][] = data.values || [];
    if (rows.length === 0) {
      return { success: false, message: 'Sheet users masih kosong.' };
    }

    const headerRow = rows[0].map(h => String(h || '').trim());
    const cols = parseUsersSheetHeaders(headerRow);

    if (cols.emailCol === -1) {
      for (let r = 1; r < Math.min(rows.length, 6); r++) {
        const row = rows[r];
        if (!row) continue;
        const atIdx = row.findIndex(cell => cell && typeof cell === 'string' && cell.includes('@'));
        if (atIdx >= 0) {
          cols.emailCol = atIdx;
          break;
        }
      }
    }

    if (cols.emailCol === -1) {
      return { success: false, message: 'Kolom Email tidak ditemukan di header sheet.' };
    }

    // Ensure Profile Picture and Preferred Language columns exist if being saved
    let updatedHeader = false;
    const newHeaderList = [...headerRow];

    if (updates.preferredLanguage && cols.languageCol === -1) {
      newHeaderList.push('Preferred_Language');
      cols.languageCol = newHeaderList.length - 1;
      updatedHeader = true;
    }
    if (updates.profilePicture && cols.profilePicCol === -1) {
      newHeaderList.push('Profile_Picture');
      cols.profilePicCol = newHeaderList.length - 1;
      updatedHeader = true;
    }
    // [GATE default-reset] Auto-create kolom must_change_password jika belum ada.
    // Hanya auto-create saat caller secara eksplisit meminta write flag ini —
    // supaya sheet existing tanpa kolom ini tetap backward-compatible.
    if (updates.mustChangePassword !== undefined && cols.mustChangeCol === -1) {
      newHeaderList.push('must_change_password');
      cols.mustChangeCol = newHeaderList.length - 1;
      updatedHeader = true;
    }

    if (updatedHeader) {
      const endColLetter = columnToLetter(newHeaderList.length - 1);
      const hdrRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(tabName)}'!A1:${endColLetter}1?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ values: [newHeaderList] })
        }
      );
      if (!hdrRes.ok) {
        return { success: false, message: `Gagal memperbarui header Google Sheet (HTTP ${hdrRes.status}).` };
      }
    }

    // Find row index for this email (1-based)
    let foundIndex = -1;
    for (let i = 1; i < rows.length; i++) {
      if (rows[i] && rows[i][cols.emailCol] && String(rows[i][cols.emailCol]).trim().toLowerCase() === normEmail) {
        foundIndex = i + 1;
        break;
      }
    }

    if (foundIndex > 0) {
      const updatePromises: Promise<any>[] = [];

      // 1. Profile Picture (cell update by column letter)
      if (updates.profilePicture !== undefined && cols.profilePicCol >= 0) {
        const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.profilePicCol)}${foundIndex}`;
        updatePromises.push(
          fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [[updates.profilePicture]] })
          })
        );
      }

      // 2. Preferred Language (cell update by column letter)
      if (updates.preferredLanguage !== undefined && cols.languageCol >= 0) {
        const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.languageCol)}${foundIndex}`;
        updatePromises.push(
          fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [[updates.preferredLanguage]] })
          })
        );
      }

      // 3. Password (cell update by column letter) — [P0-1] selalu HASH, tidak pernah plaintext
      if (updates.newPassword && cols.passwordCol >= 0) {
        const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.passwordCol)}${foundIndex}`;
        const hashed = await gateHashPassword(normEmail, updates.newPassword);
        updatePromises.push(
          fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [[hashed]] })
          })
        );
      }

      // 4. Name
      if (updates.name && cols.nameCol >= 0) {
        const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.nameCol)}${foundIndex}`;
        updatePromises.push(
          fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [[updates.name]] })
          })
        );
      }

      // 5. Role
      if (updates.role && cols.roleCol >= 0) {
        const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.roleCol)}${foundIndex}`;
        updatePromises.push(
          fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [[updates.role]] })
          })
        );
      }

      // 6. Project (strictly clean project code)
      if (updates.assignedProject && cols.projectCol >= 0) {
        const cleanProj = cleanProjectCode(updates.assignedProject, normEmail);
        const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.projectCol)}${foundIndex}`;
        updatePromises.push(
          fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [[cleanProj]] })
          })
        );
      }

      // 7. Department
      if (updates.department && cols.deptCol >= 0) {
        const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.deptCol)}${foundIndex}`;
        updatePromises.push(
          fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [[updates.department]] })
          })
        );
      }

      // 8. Position
      if (updates.position && cols.positionCol >= 0) {
        const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.positionCol)}${foundIndex}`;
        updatePromises.push(
          fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [[updates.position]] })
          })
        );
      }

      // 9. Phone
      if (updates.phone && cols.phoneCol >= 0) {
        const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.phoneCol)}${foundIndex}`;
        updatePromises.push(
          fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [[updates.phone]] })
          })
        );
      }

      // 10. Last Updated
      if (cols.lastUpdatedCol >= 0) {
        const nowStr = new Date().toLocaleString('id-ID', {
          timeZone: 'Asia/Jakarta',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit'
        });
        const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.lastUpdatedCol)}${foundIndex}`;
        updatePromises.push(
          fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [[nowStr]] })
          })
        );
      }

      // 10b. Must Change Password flag — hanya ditulis jika caller set eksplisit
      //     (default-reset: new user → mustChangePassword=true). Header sudah
      //     di-auto-create di blok di atas jika belum ada.
      if (updates.mustChangePassword !== undefined && cols.mustChangeCol >= 0) {
        const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.mustChangeCol)}${foundIndex}`;
        const boolVal = updates.mustChangePassword ? 'TRUE' : 'FALSE';
        updatePromises.push(
          fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [[boolVal]] })
          })
        );
      }

      // 11. Custom Fields (matched dynamically by header title!)
      if (updates.customFields && typeof updates.customFields === 'object') {
        for (const [hdrKey, hdrVal] of Object.entries(updates.customFields)) {
          const colIdx = headerRow.findIndex(h => h.trim().toLowerCase() === hdrKey.trim().toLowerCase());
          if (colIdx >= 0) {
            const cell = `'${encodeURIComponent(tabName)}'!${columnToLetter(colIdx)}${foundIndex}`;
            updatePromises.push(
              fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${cell}?valueInputOption=USER_ENTERED`, {
                method: 'PUT',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ values: [[hdrVal]] })
              })
            );
          }
        }
      }

      const results: Response[] = await Promise.all(updatePromises);
      const failedRes = results.find(r => r && !r.ok);
      if (failedRes) {
        return {
          success: false,
          message: `Gagal menulis perubahan akun ${normEmail} ke Google Sheet (HTTP ${failedRes.status}). Pastikan akun Google Anda memiliki akses edit ke spreadsheet.`
        };
      }
      return { success: true, message: `Data akun ${normEmail} berhasil diperbarui di Google Sheet (Tab '${tabName}').` };
    } else {
      // Append new user row using detected headers
      const maxCol = Math.max(
        cols.emailCol,
        cols.nameCol,
        cols.roleCol,
        cols.projectCol,
        cols.passwordCol,
        cols.languageCol,
        cols.profilePicCol,
        cols.deptCol,
        cols.positionCol,
        headerRow.length - 1
      );
      const newRow = new Array(maxCol + 1).fill('');
      if (cols.emailCol >= 0) newRow[cols.emailCol] = normEmail;
      if (cols.nameCol >= 0) newRow[cols.nameCol] = updates.name || normEmail.split('@')[0].toUpperCase();
      if (cols.roleCol >= 0) newRow[cols.roleCol] = updates.role || 'MAKER';
      if (cols.projectCol >= 0) newRow[cols.projectCol] = cleanProjectCode(updates.assignedProject || '', normEmail);
      if (cols.passwordCol >= 0) {
        newRow[cols.passwordCol] = updates.newPassword
          ? await gateHashPassword(normEmail, updates.newPassword)
          : await gateHashPassword(normEmail, getUserPassword(normEmail));
      }
      if (cols.languageCol >= 0) newRow[cols.languageCol] = updates.preferredLanguage || 'id';
      if (cols.profilePicCol >= 0) newRow[cols.profilePicCol] = updates.profilePicture || '';
      if (cols.deptCol >= 0) newRow[cols.deptCol] = updates.department || 'COMMERCIAL ENGINEERING';
      if (cols.positionCol >= 0) newRow[cols.positionCol] = updates.position || '';

      if (updates.customFields) {
        for (const [hdrKey, hdrVal] of Object.entries(updates.customFields)) {
          const colIdx = headerRow.findIndex(h => h.trim().toLowerCase() === hdrKey.trim().toLowerCase());
          if (colIdx >= 0 && colIdx < newRow.length) {
            newRow[colIdx] = hdrVal;
          }
        }
      }

      const appendRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(tabName)}'!A1:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ values: [newRow] })
        }
      );
      if (!appendRes.ok) {
        return {
          success: false,
          message: `Gagal menambahkan akun ${normEmail} ke Google Sheet (HTTP ${appendRes.status}).`
        };
      }
      return { success: true, message: `Akun baru ${normEmail} berhasil ditambahkan ke Google Sheet (Tab '${tabName}').` };
    }
  } catch (err: any) {
    console.error('Update user profile error in Google Sheets:', err);
    return { success: false, message: err.message || 'Gagal menyinkronkan data pengguna.' };
  }
}

/**
 * Pulihkan kata sandi Super Admin (finance.geotekindo@gmail.com) menggunakan
 * Google OAuth token terverifikasi milik akun Google finance.geotekindo@gmail.com,
 * menulis hash SHA-256 kata sandi default ('1sampai8') ke tab Users di Google Sheet,
 * lalu melakukan login ulang via webhook agar mendapat token sesi server 64-hex.
 */
export async function resetSuperAdminPasswordWithGoogle(
  googleToken: string,
  googleEmail: string,
  newPass = '1sampai8'
): Promise<{
  ok: boolean;
  error?: string;
  rateLimited?: boolean;
  offlineFallback?: boolean;
  profile?: UserProfile;
  token?: string;
  sessionId?: string;
}> {
  const normGoogleEmail = String(googleEmail || '').trim().toLowerCase();
  if (normGoogleEmail !== BOOTSTRAP_SUPER_ADMIN.email) {
    return {
      ok: false,
      error: `Akun Google harus ${BOOTSTRAP_SUPER_ADMIN.email} untuk memulihkan akses Super Admin.`
    };
  }
  if (!googleToken) {
    return { ok: false, error: 'Token Google OAuth tidak tersedia.' };
  }

  const sheetUpdate = await updateUserProfileInGoogleSheet(
    BOOTSTRAP_SUPER_ADMIN.email,
    { newPassword: newPass, mustChangePassword: false },
    googleToken
  );
  if (!sheetUpdate.success) {
    return { ok: false, error: sheetUpdate.message };
  }

  saveUserPasswordLocally(BOOTSTRAP_SUPER_ADMIN.email, newPass);
  const loginRes = await verifyUserPasswordViaWebhook(BOOTSTRAP_SUPER_ADMIN.email, newPass);
  if (!loginRes.ok && loginRes.rateLimited) {
    return {
      ok: false,
      rateLimited: true,
      error:
        'Kata sandi Super Admin di Google Sheet sudah dipulihkan ke 1sampai8, namun akun masih terkena batas percobaan login 10 menit. Tunggu sebentar lalu masuk kembali dengan 1sampai8.'
    };
  }
  return loginRes;
}

/**
 * Syncs the updated password to Google Sheets tab ('user' or 'Users').
 */
export async function syncPasswordToGoogleSheet(
  email: string,
  newPassword: string,
  userInfo?: { name?: string; role?: string; assignedProject?: string }
): Promise<{ success: boolean; message: string; tabUsed: string }> {
  const token = await getAccessToken();
  if (!token) {
    return {
      success: false,
      tabUsed: CANONICAL_USERS_TAB_NAME,
      message: 'Google Workspace belum terhubung (Super Admin login required). Tersimpan di memori browser.'
    };
  }

  const ssId = CONTAINER_SPREADSHEET_ID;
  const normEmail = email.trim().toLowerCase();

  try {
    const tabName = await resolveUsersSheetTitle(token, ssId);

    // 1. Check if sheet exists
    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${ssId}?fields=sheets.properties.title`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!metaRes.ok) {
      return {
        success: false,
        tabUsed: tabName,
        message: 'Gagal mengakses metadata spreadsheet Google Sheets.'
      };
    }

    const metaData = await metaRes.json();
    const sheetTitles: string[] = (metaData.sheets || []).map(
      (s: any) => s.properties?.title || ''
    );

    const hasSheet = sheetTitles.some(t => t.trim().toLowerCase() === tabName.trim().toLowerCase());

    if (!hasSheet) {
      const addSheetRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            requests: [
              {
                addSheet: {
                  properties: {
                    title: tabName,
                    tabColor: { red: 0.05, green: 0.62, blue: 0.55 }
                  }
                }
              }
            ]
          })
        }
      );

      if (addSheetRes.ok) {
        await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(tabName)}'!A1:F1?valueInputOption=USER_ENTERED`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              values: [['Email', 'Nama', 'Role', 'Project', 'Password', 'Last_Updated']]
            })
          }
        );
      }
    }

    // 2. Read existing rows in users sheet to find if user row already exists
    const rowsRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(tabName)}'!A1:Z200`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    let rows: string[][] = [];
    if (rowsRes.ok) {
      const data = await rowsRes.json();
      rows = data.values || [];
    }

    const rawHeaderRow = (rows[0] || []).map(h => String(h || '').trim());
    const cols = parseUsersSheetHeaders(rawHeaderRow);

    if (cols.emailCol === -1) {
      for (let r = 1; r < Math.min(rows.length, 6); r++) {
        const row = rows[r];
        if (!row) continue;
        const atIdx = row.findIndex(cell => cell && typeof cell === 'string' && cell.includes('@'));
        if (atIdx >= 0) {
          cols.emailCol = atIdx;
          break;
        }
      }
      if (cols.emailCol === -1) cols.emailCol = 0;
    }

    const emailCol = cols.emailCol;
    const pwdCol = cols.passwordCol >= 0 ? cols.passwordCol : 4;
    const projCol = cols.projectCol;
    const nameCol = cols.nameCol;
    const roleCol = cols.roleCol;
    const lastUpdatedCol = cols.lastUpdatedCol;

    const nowStr = new Date().toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });

    // Search for existing email row (skip index 0 if header)
    let foundIndex = -1;
    for (let i = 1; i < rows.length; i++) {
      if (rows[i] && rows[i][emailCol] && String(rows[i][emailCol]).toLowerCase().trim() === normEmail) {
        foundIndex = i + 1; // 1-based row number
        break;
      }
    }

    if (foundIndex > 0) {
      const existingRow = [...(rows[foundIndex - 1] || [])];

      // 1. UPDATE PASSWORD: Target ONLY the password cell so Project column is NEVER overwritten!
      // [P0-1] Password yang ditulis SELALU hash SHA-256, tidak pernah plaintext.
      const pwdLetter = columnToLetter(pwdCol);
      const pwdCellRange = `'${encodeURIComponent(tabName)}'!${pwdLetter}${foundIndex}`;
      const hashedPassword = await gateHashPassword(normEmail, newPassword);
      const updatePwdRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${pwdCellRange}?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ values: [[hashedPassword]] })
        }
      );

      // Only update password cell; do not touch Project or other user columns
      if (updatePwdRes.ok) {
        return {
          success: true,
          tabUsed: tabName,
          message: `Kata sandi berhasil diperbarui di sel ${pwdLetter}${foundIndex} Google Sheet (Tab '${tabName}').`
        };
      }
    } else {
      // Construct new row matching detected columns
      const maxCol = Math.max(emailCol, nameCol, roleCol, projCol, pwdCol, lastUpdatedCol, 4);
      const newRow = new Array(maxCol + 1).fill('');
      newRow[emailCol] = normEmail;
      if (nameCol >= 0) newRow[nameCol] = userInfo?.name || normEmail.split('@')[0].toUpperCase();
      if (roleCol >= 0) newRow[roleCol] = userInfo?.role || 'MAKER';
      if (projCol >= 0) {
        const genuineProj = cleanProjectCode(
          userInfo?.assignedProject || '',
          'ALL'
        );
        newRow[projCol] = genuineProj;
      }
      if (pwdCol >= 0) newRow[pwdCol] = await gateHashPassword(normEmail, newPassword);
      if (lastUpdatedCol >= 0 && lastUpdatedCol !== projCol && lastUpdatedCol !== pwdCol) {
        newRow[lastUpdatedCol] = nowStr;
      }

      const appendRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(tabName)}'!A1:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ values: [newRow] })
        }
      );
      if (appendRes.ok) {
        return { success: true, tabUsed: tabName, message: `Berhasil ditambahkan ke Google Sheet (Tab '${tabName}').` };
      }
    }

    return {
      success: false,
      tabUsed: tabName,
      message: `Gagal memperbarui kata sandi di Google Sheet (Tab '${tabName}').`
    };
  } catch (error: any) {
    console.warn('Sync password to Google Sheets error:', error);
    return {
      success: false,
      tabUsed: CANONICAL_USERS_TAB_NAME,
      message: `Tersimpan secara lokal. Gagal sync Google Sheet: ${error.message || 'Error jaringan'}`
    };
  }
}

/**
 * Handles full password change workflow:
 * 1. Validate old password.
 * 2. Validate new password.
 * 3. Save locally in localStorage.
 * 4. Sync to Google Sheets.
 */
export async function changeUserPassword(
  email: string,
  oldPass: string,
  newPass: string,
  userInfo?: { name?: string; role?: string; assignedProject?: string }
): Promise<{ success: boolean; message: string; sheetSynced: boolean }> {
  const normEmail = email.trim().toLowerCase();
  const currentPass = getUserPassword(normEmail);

  if (oldPass !== currentPass) {
    return {
      success: false,
      message: 'Kata sandi saat ini tidak sesuai.',
      sheetSynced: false
    };
  }

  if (newPass.length < 6) {
    return {
      success: false,
      message: 'Kata sandi baru minimal 6 karakter.',
      sheetSynced: false
    };
  }

  if (newPass === oldPass) {
    return {
      success: false,
      message: 'Kata sandi baru tidak boleh sama dengan kata sandi lama.',
      sheetSynced: false
    };
  }

  // Save locally
  saveUserPasswordLocally(normEmail, newPass);

  // Sync to Google Sheet
  const sheetResult = await syncPasswordToGoogleSheet(normEmail, newPass, userInfo);

  return {
    success: true,
    message: sheetResult.success
      ? `Kata sandi berhasil diubah! ${sheetResult.message}`
      : 'Kata sandi berhasil diubah secara lokal.',
    sheetSynced: sheetResult.success
  };
}

/**
 * Syncs the entire list of managed users to Google Sheets non-destructively.
 * Respects the spreadsheet's existing column order, header names, and extra columns.
 * Only writes when manually invoked by Super Admin; NEVER runs automatically in the background.
 */
export async function syncAllUsersToGoogleSheet(): Promise<{ success: boolean; count: number; tabUsed: string; message: string }> {
  let token = await getAccessToken();
  if (!token) {
    return {
      success: false,
      count: 0,
      tabUsed: CANONICAL_USERS_TAB_NAME,
      message: 'Google Workspace belum terhubung (Super Admin login required).'
    };
  }

  const users = getManagedUsers();
  const ssId = CONTAINER_SPREADSHEET_ID;

  try {
    const tabName = await resolveUsersSheetTitle(token, ssId);

    // 1. Fetch current rows to preserve existing headers, columns, and structure
    let currentRes = await fetchSheetWithRetry(
      `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(tabName)}'!A1:ZZ500`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    // v3.14.2: silent OAuth token refresh removed — if the legacy Sheets path gets a
    // 401/403 here, downstream handling of !ok responses applies as-is.

    let existingRows: string[][] = [];
    if (currentRes.ok) {
      const data = await currentRes.json();
      existingRows = data.values || [];
    }

    const rawHeaderRow = (existingRows[0] || []).map(h => String(h || '').trim());
    const cols = parseUsersSheetHeaders(rawHeaderRow);

    const nowStr = new Date().toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });

    // If sheet is completely empty or has no headers, initialize with standard headers
    if (existingRows.length === 0 || cols.emailCol === -1) {
      const defaultHeader = ['Email', 'Nama', 'Role', 'Project', 'Password', 'Last_Updated'];
      const defaultRows = await Promise.all(
        users.map(async u => [
          u.email.toLowerCase(),
          u.name,
          u.role,
          cleanProjectCode(u.assignedProject, u.email),
          await gateHashPassword(u.email, getUserPassword(u.email)),
          nowStr
        ])
      );

      const createRes = await fetchSheetWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(tabName)}'!A1:F${defaultRows.length + 1}?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            values: [defaultHeader, ...defaultRows]
          })
        }
      );
      return {
        success: createRes.ok,
        count: users.length,
        tabUsed: tabName,
        message: createRes.ok
          ? `Berhasil membuat tabel pengguna baru di sheet '${tabName}'.`
          : `Gagal memperbarui sheet ${tabName}: ${createRes.statusText}`
      };
    }

    // 2. Non-destructive update: Update matching rows cell-by-cell without disturbing other columns
    const updates: { range: string; values: any[][] }[] = [];
    const newAppends: any[][] = [];

    // Map existing rows by email (1-based index)
    const emailToRowIndex = new Map<string, number>();
    for (let r = 1; r < existingRows.length; r++) {
      const row = existingRows[r];
      if (!row) continue;
      const em = String(row[cols.emailCol] || '').trim().toLowerCase();
      if (em.includes('@')) {
        emailToRowIndex.set(em, r + 1); // 1-based row number
      }
    }

    for (const u of users) {
      const normEmail = u.email.trim().toLowerCase();
      const existingRowNum = emailToRowIndex.get(normEmail);

      if (existingRowNum) {
        // User exists: update specific cells according to detected columns
        if (cols.nameCol >= 0 && u.name) {
          updates.push({
            range: `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.nameCol)}${existingRowNum}`,
            values: [[u.name]]
          });
        }
        if (cols.roleCol >= 0 && u.role) {
          updates.push({
            range: `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.roleCol)}${existingRowNum}`,
            values: [[u.role]]
          });
        }
        if (cols.projectCol >= 0 && u.assignedProject) {
          updates.push({
            range: `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.projectCol)}${existingRowNum}`,
            values: [[cleanProjectCode(u.assignedProject, normEmail)]]
          });
        }
        const pwd = getUserPassword(normEmail);
        if (cols.passwordCol >= 0 && pwd) {
          const hashedPwd = await gateHashPassword(normEmail, pwd);
          updates.push({
            range: `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.passwordCol)}${existingRowNum}`,
            values: [[hashedPwd]]
          });
        }
        if (cols.lastUpdatedCol >= 0) {
          updates.push({
            range: `'${encodeURIComponent(tabName)}'!${columnToLetter(cols.lastUpdatedCol)}${existingRowNum}`,
            values: [[nowStr]]
          });
        }
      } else {
        // New user: construct row adhering to existing header layout
        const maxLen = Math.max(rawHeaderRow.length, cols.passwordCol + 1, cols.projectCol + 1);
        const newRow = new Array(maxLen).fill('');
        if (cols.emailCol >= 0) newRow[cols.emailCol] = normEmail;
        if (cols.nameCol >= 0) newRow[cols.nameCol] = u.name;
        if (cols.roleCol >= 0) newRow[cols.roleCol] = u.role;
        if (cols.projectCol >= 0) newRow[cols.projectCol] = cleanProjectCode(u.assignedProject, normEmail);
        const pwd = getUserPassword(normEmail);
        if (cols.passwordCol >= 0 && pwd) newRow[cols.passwordCol] = await gateHashPassword(normEmail, pwd);
        if (cols.lastUpdatedCol >= 0) newRow[cols.lastUpdatedCol] = nowStr;
        newAppends.push(newRow);
      }
    }

    // Execute cell updates via batchUpdate
    if (updates.length > 0) {
      await fetchSheetWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: updates
          })
        }
      );
    }

    // Append new rows if any
    if (newAppends.length > 0) {
      await fetchSheetWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(tabName)}'!A1:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ values: newAppends })
        }
      );
    }

    return {
      success: true,
      count: users.length,
      tabUsed: tabName,
      message: `Berhasil menyinkronkan ${users.length} pengguna ke sheet '${tabName}' tanpa mengubah struktur kolom Anda.`
    };
  } catch (err: any) {
    return {
      success: false,
      count: 0,
      tabUsed: CANONICAL_USERS_TAB_NAME,
      message: err.message || 'Gagal menyinkronkan pengguna ke Google Sheets.'
    };
  }
}

/**
 * Fetches users directly from Google Sheets tab ('user' or 'Users') and updates local cache.
 * Intelligently maps header columns (Email, Nama, Role, Project, Password) and parses all users.
 */
export async function fetchUsersFromGoogleSheet(customTabName?: string): Promise<{
  success: boolean;
  users: UserProfile[];
  detectedTab: string;
  count: number;
  message: string;
}> {
  const ssId = CONTAINER_SPREADSHEET_ID;

  // 1. Authenticated read via webhook (preferred — RBAC-checked, no zero-auth leak).
  //    v3.14.4: if the webhook is not configured or fails we fall through ONLY to
  //    the OAuth-authorized read below (step 3). The old zero-auth Gviz fallback
  //    has been deleted (MUST-1 security fix).
  try {
    const webhookUsers = await fetchUsersViaWebhook();
    if (webhookUsers && webhookUsers.length > 0) {
      // Webhook returns user objects with raw sheet header names as keys.
      // Normalize to lowercase for case-insensitive lookup (headers can be
      // "Email" / "email" / "EMAIL" / "Surel" etc.).
      const users: UserProfile[] = webhookUsers.map((u: any) => {
        const norm: Record<string, string> = {};
        for (const k of Object.keys(u)) {
          norm[String(k).toLowerCase().trim()] = String(u[k] || '').trim();
        }
        // Find email key — could be "email", "surel", "mail", etc.
        let email = '';
        for (const k of Object.keys(norm)) {
          if (k.includes('email') || k.includes('surel') || k.includes('mail')) {
            email = norm[k].toLowerCase();
            break;
          }
        }
        // Find name key
        let name = '';
        for (const k of Object.keys(norm)) {
          if (k.includes('nama') || k.includes('name') || k.includes('full name') || k.includes('fullname')) {
            name = norm[k];
            break;
          }
        }
        // Find role key
        let role = 'VIEWER';
        for (const k of Object.keys(norm)) {
          if (k.includes('role') || k.includes('jabatan') || k.includes('peran')) {
            role = norm[k].toUpperCase() || 'VIEWER';
            break;
          }
        }
        // Find project key
        let project = '';
        for (const k of Object.keys(norm)) {
          if ((k.includes('proj') || k.includes('proyek') || k.includes('site') || k.includes('lokasi')) &&
              !k.includes('manager') && !k.includes('pm')) {
            project = norm[k];
            break;
          }
        }
        // Find status key
        let status = 'ACTIVE';
        for (const k of Object.keys(norm)) {
          if (k.includes('status') || k.includes('aktif') || k.includes('active')) {
            status = norm[k] || 'ACTIVE';
            break;
          }
        }
        // Find must_change_password key
        let mustChangePassword = false;
        for (const k of Object.keys(norm)) {
          if (k.includes('must_change') || k.includes('harus ganti') || k.includes('change_pass') || k.includes('ganti sandi')) {
            mustChangePassword = norm[k].toUpperCase() === 'TRUE' || norm[k] === '1';
            break;
          }
        }
        // Find avatar/photo key
        let avatar = '';
        for (const k of Object.keys(norm)) {
          if ((k.includes('foto') || k.includes('photo') || k.includes('avatar') || k.includes('picture') || k.includes('gambar')) &&
              !k.includes('penanggung')) {
            avatar = norm[k];
            break;
          }
        }
        // Find phone key
        let phone = '';
        for (const k of Object.keys(norm)) {
          if (k.includes('phone') || k.includes('telepon') || k.includes('hp') || k.includes('wa') || k.includes('whatsapp')) {
            phone = norm[k];
            break;
          }
        }
        // Find department key
        let department = '';
        for (const k of Object.keys(norm)) {
          if (k.includes('departemen') || k.includes('department') || k.includes('dept') || k.includes('divisi')) {
            department = norm[k];
            break;
          }
        }
        // Find NIK key
        let nik = '';
        for (const k of Object.keys(norm)) {
          if (k.includes('nik') || k.includes('nip') || k.includes('id karyawan') || k.includes('employee id')) {
            nik = norm[k];
            break;
          }
        }
        // Find preferred_language key (bahasa, bhs, lang, prefer, language)
        // v3.12.5: webhook path now extracts language so User Management UI
        // shows the correct flag/label per user (was silently falling back
        // to default 'id' because the field was never mapped here).
        let preferredLanguage: 'id' | 'en' | 'zh' = 'id';
        for (const k of Object.keys(norm)) {
          if (k.includes('prefer') ||
              k.includes('language') ||
              k.includes('bahasa') ||
              k.includes('bhs') ||
              k === 'lang' ||
              k.includes('pilihan bahasa')) {
            preferredLanguage = normalizePreferredLanguage(norm[k]);
            break;
          }
        }
        const assignedProject = cleanProjectCode(project, email) || 'ALL';
        const finalName = name || email.split('@')[0].toUpperCase().replace(/\./g, ' ');
        const initials =
          finalName
            .split(' ')
            .filter(Boolean)
            .map((p: string) => p[0])
            .join('')
            .slice(0, 2)
            .toUpperCase() || email.slice(0, 2).toUpperCase();
        const customFields: Record<string, string> = {};
        if (nik) customFields['NIK'] = nik;

        return {
          email,
          name: finalName,
          role: normalizeSheetRole(role),
          assignedProject,
          initials,
          department,
          status,
          mustChangePassword,
          profilePicture: avatar || undefined,
          phone: phone || undefined,
          preferredLanguage,
          customFields: Object.keys(customFields).length > 0 ? customFields : undefined,
        };
      });
      const validUsers = users.filter(u => u.email);
      if (validUsers.length > 0) {
        ensureSuperAdmin(validUsers);
        saveManagedUsers(validUsers);
        return {
          success: true,
          users: validUsers,
          detectedTab: customTabName || CANONICAL_USERS_TAB_NAME,
          count: validUsers.length,
          message: `Berhasil memuat ${validUsers.length} pengguna dari webhook (terotentikasi, RBAC-checked).`
        };
      }
    }
  } catch (webhookErr: any) {
    // v3.14.4 (MUST-1): this used to fall back to a ZERO-AUTH Gviz read of the
    // Users sheet, which leaked every password. We now fall through only to the
    // OAuth-authorized read below, which uses the signed-in user's own token.
    console.warn('Webhook users fetch failed, trying OAuth-authorized read next:', webhookErr?.message || webhookErr);
  }

  // 2. REMOVED in v3.14.4 (security fix MUST-1): the zero-auth Gviz read of the
  //    Users sheet used to live here. Anyone who knew the spreadsheet ID could
  //    download every user's password without logging in. There is deliberately
  //    NO anonymous fallback anymore — the only remaining read paths are the
  //    authenticated webhook (step 1) and the user's own OAuth token (step 3).

  // 3. Fallback: OAuth-authorized read (Sheets v4 API) — uses the signed-in
  //    user's OWN Google token, so it is safe (they only read what their own
  //    Google account is allowed to read). Used when the webhook is unavailable.
  let token = await getAccessToken();
  if (!token) {
    // Webhook unreachable AND no Google OAuth token available. Fail with a clear,
    // honest error instead of silently using an insecure (zero-auth) read method.
    return {
      success: false,
      users: getManagedUsers(),
      detectedTab: CANONICAL_USERS_TAB_NAME,
      count: getManagedUsers().length,
      message: 'Cannot connect to server. Please check your internet and try again. / Tidak dapat terhubung ke server. Periksa koneksi internet Anda dan coba lagi.'
    };
  }

  try {
    const tabName = customTabName || (await resolveUsersSheetTitle(token, ssId));

    // Try fetching the resolved tab name
    let res = await fetchSheetWithRetry(
      `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(tabName)}'!A1:Z300`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    // v3.14.2: silent OAuth token refresh removed — 401/403 falls through to the
    // existing !ok fallback handling below.

    let activeTab = tabName;

    // Fallback if initial title failed
    if (!res.ok) {
      const candidates = ['Users', 'UsersAuth', 'UserAuth', 'user'].filter(t => t.toLowerCase() !== tabName.toLowerCase());
      for (const cand of candidates) {
        const altRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(cand)}'!A1:Z300`,
          { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } }
        );
        if (altRes.ok) {
          res = altRes;
          activeTab = cand;
          break;
        }
      }

      if (!res.ok) {
        return {
          success: false,
          users: getManagedUsers(),
          detectedTab: CANONICAL_USERS_TAB_NAME,
          count: getManagedUsers().length,
          message: `Tab '${CANONICAL_USERS_TAB_NAME}' belum dapat diakses di Google Spreadsheet.`
        };
      }
    }

    const data = await res.json();
    let rows: string[][] = data.values || [];

    // If activeTab is 'Users' but has no data rows, check if legacy tab 'UsersAuth' or 'user' has data
    if (rows.length < 2) {
      const legacyTabs = ['UsersAuth', 'UserAuth', 'user'].filter(t => t.toLowerCase() !== activeTab.toLowerCase());
      for (const legTab of legacyTabs) {
        try {
          const legRes = await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(legTab)}'!A1:Z300`,
            { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } }
          );
          if (legRes.ok) {
            const legData = await legRes.json();
            const legRows: string[][] = legData.values || [];
            if (legRows.length >= 2) {
              rows = legRows;
              activeTab = legTab;
              break;
            }
          }
        } catch {}
      }
    }

    if (rows.length < 2) {
      return {
        success: false,
        users: getManagedUsers(),
        detectedTab: CANONICAL_USERS_TAB_NAME,
        count: getManagedUsers().length,
        message: `Tab '${CANONICAL_USERS_TAB_NAME}' kosong atau belum memiliki baris data pengguna.`
      };
    }

    const parsed = parseUsersRows(rows);
    if (parsed.users.length === 0) {
      return {
        success: true,
        users: getManagedUsers(),
        detectedTab: activeTab,
        count: getManagedUsers().length,
        message: 'Tidak ada baris pengguna yang valid ditemukan di Google Sheets.'
      };
    }

    ensureSuperAdmin(parsed.users);
    saveManagedUsers(parsed.users);
    return {
      success: true,
      users: parsed.users,
      detectedTab: activeTab,
      count: parsed.users.length,
      message: `Berhasil memuat ${parsed.users.length} pengguna dari Google Sheets (Tab '${activeTab}').`
    };
  } catch (err: any) {
    return {
      success: false,
      users: getManagedUsers(),
      detectedTab: CANONICAL_USERS_TAB_NAME,
      count: getManagedUsers().length,
      message: err.message || 'Gagal memuat pengguna dari Google Sheets.'
    };
  }
}

/**
 * Maps raw sheet rows into user profiles + persists passwords found in the sheet.
 */
function parseUsersRows(rows: string[][]): { users: UserProfile[] } {
  const rawHeaderRow = (rows[0] || []).map(h => String(h || '').trim());
  const cols = parseUsersSheetHeaders(rawHeaderRow);

  // If email column wasn't detected by header text, scan row values for '@'
  if (cols.emailCol === -1) {
    for (let r = 1; r < Math.min(rows.length, 6); r++) {
      const row = rows[r];
      if (!row) continue;
      const atIdx = row.findIndex(cell => cell && typeof cell === 'string' && cell.includes('@'));
      if (atIdx >= 0) {
        cols.emailCol = atIdx;
        break;
      }
    }
    if (cols.emailCol === -1) cols.emailCol = 0;
  }

  const users: UserProfile[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    const rawEmail = cols.emailCol >= 0 && row[cols.emailCol] ? String(row[cols.emailCol]).trim() : '';
    if (!rawEmail.includes('@')) continue;

    const email = rawEmail.toLowerCase();
    const rawName = cols.nameCol >= 0 && row[cols.nameCol] ? String(row[cols.nameCol]).trim() : '';
    const name = rawName || email.split('@')[0].toUpperCase().replace(/\./g, ' ');
    const rawRole = cols.roleCol >= 0 && row[cols.roleCol] ? String(row[cols.roleCol]).trim() : 'MAKER';
    const role = normalizeSheetRole(rawRole);
    const rawProj = cols.projectCol >= 0 && row[cols.projectCol] ? String(row[cols.projectCol]).trim() : '';
    const assignedProject = cleanProjectCode(rawProj, email);
    const rawDept = cols.deptCol >= 0 && row[cols.deptCol] ? String(row[cols.deptCol]).trim() : '';
    const department = rawDept;
    const password = cols.passwordCol >= 0 && row[cols.passwordCol] ? String(row[cols.passwordCol]).trim() : '';
    const rawLang = cols.languageCol >= 0 && row[cols.languageCol] ? String(row[cols.languageCol]).trim() : '';
    const preferredLanguage = normalizePreferredLanguage(rawLang);
    const profilePicture = cols.profilePicCol >= 0 && row[cols.profilePicCol] ? String(row[cols.profilePicCol]).trim() : '';
    const position = cols.positionCol >= 0 && row[cols.positionCol] ? String(row[cols.positionCol]).trim() : '';
    const phone = cols.phoneCol >= 0 && row[cols.phoneCol] ? String(row[cols.phoneCol]).trim() : '';
    const status = cols.statusCol >= 0 && row[cols.statusCol] ? String(row[cols.statusCol]).trim() : 'Active';
    const lastUpdated = cols.lastUpdatedCol >= 0 && row[cols.lastUpdatedCol] ? String(row[cols.lastUpdatedCol]).trim() : '';

    // Collect any newly added custom columns by header name
    const customFields: Record<string, string> = {};
    rawHeaderRow.forEach((hdr, hIdx) => {
      if (
        hIdx !== cols.emailCol &&
        hIdx !== cols.nameCol &&
        hIdx !== cols.roleCol &&
        hIdx !== cols.projectCol &&
        hIdx !== cols.passwordCol &&
        hIdx !== cols.languageCol &&
        hIdx !== cols.profilePicCol &&
        hIdx !== cols.deptCol &&
        hIdx !== cols.positionCol &&
        hIdx !== cols.phoneCol &&
        hIdx !== cols.statusCol &&
        hIdx !== cols.lastUpdatedCol
      ) {
        const val = row[hIdx] ? String(row[hIdx]).trim() : '';
        if (val) customFields[hdr] = val;
      }
    });

    const initials =
      name
        .split(' ')
        .filter(Boolean)
        .map(p => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || email.slice(0, 2).toUpperCase();

    users.push({
      email,
      name,
      role,
      department,
      assignedProject: assignedProject || 'ALL',
      initials,
      preferredLanguage,
      profilePicture: profilePicture || undefined,
      position: position || undefined,
      phone: phone || undefined,
      status: status || undefined,
      lastUpdated: lastUpdated || undefined,
      customFields: Object.keys(customFields).length > 0 ? customFields : undefined
    });

    if (password) {
      saveUserPasswordLocally(email, password);
    }
  }

  return { users };
}

/**
 * Guarantees the bootstrap super admin is always present in the users list.
 */
function ensureSuperAdmin(users: UserProfile[]) {
  if (!users.some(u => u.email === 'finance.geotekindo@gmail.com')) {
    users.unshift({ ...BOOTSTRAP_SUPER_ADMIN });
  }
}





// ===========================================================================
// v3.14.0 PAKET 2 — P0-2: update profil user via webhook (padanan
// updateUserProfileInGoogleSheet yang dulu memakai OAuth client-side).
// Aksi webhook: `update_user` — ADMIN-only (diverifikasi server-side oleh
// webhook.gs via getActorRole; role di payload tidak dipercaya).
// ===========================================================================

export interface UserProfileUpdates {
  name?: string;
  role?: string;
  assignedProject?: string;
  department?: string;
  position?: string;
  phone?: string;
  status?: string;
  /** Password baru plaintext — di-hash SHA-256(email:password) di client */
  newPassword?: string;
  mustChangePassword?: boolean;
}

export interface UpdateUserWebhookOptions {
  createIfMissing?: boolean;
  defaultProfile?: {
    name?: string;
    role?: string;
    assignedProject?: string;
    department?: string;
    position?: string;
    phone?: string;
    status?: string;
  };
}

export async function updateUserProfileViaWebhook(
  targetEmail: string,
  updates: UserProfileUpdates,
  actorEmail: string,
  options?: UpdateUserWebhookOptions
): Promise<{ success: boolean; message: string; viaWebhook: boolean; applied?: string[] }> {
  const normEmail = String(targetEmail || '').trim().toLowerCase();
  if (!normEmail) return { success: false, message: 'Email target kosong.', viaWebhook: false };

  let { url, authKey } = getWebhookEndpoint();
  if (!url) {
    try {
      const cloudSession = await fetchSharedWorkspaceFromCloud();
      if (cloudSession?.webhookUrl) {
        url = cloudSession.webhookUrl;
        saveWebhookUrl(url);
        if (cloudSession.authKey) {
          authKey = cloudSession.authKey;
          saveWebhookAuthKey(authKey);
        }
      }
    } catch {}
  }
  if (!url) {
    // Webhook belum dikonfigurasi → caller memakai legacy OAuth path.
    return { success: false, message: 'Webhook belum terhubung.', viaWebhook: false };
  }

  try {
    // handleUpdateUser di webhook.gs membaca `data.updates` (nested).
    // Kirim field perubahan di dalam `updates` agar kompatibel 100% dengan
    // webhook v3.18.6 maupun v3.18.9+.
    const updatesObj: Record<string, unknown> = {};
    if (updates.name !== undefined) updatesObj.name = updates.name;
    if (updates.role !== undefined) updatesObj.role = updates.role;
    if (updates.assignedProject !== undefined) updatesObj.assignedProject = updates.assignedProject;
    if (updates.department !== undefined) updatesObj.department = updates.department;
    if (updates.position !== undefined) updatesObj.position = updates.position;
    if (updates.phone !== undefined) updatesObj.phone = updates.phone;
    if (updates.status !== undefined) updatesObj.status = updates.status;
    if (updates.mustChangePassword !== undefined) updatesObj.mustChangePassword = updates.mustChangePassword;
    if (updates.newPassword !== undefined) {
      const cleanNewPass = String(updates.newPassword || '').trim();
      if (cleanNewPass) {
        updatesObj.newPasswordHash = await gateHashPassword(normEmail, cleanNewPass);
      }
    }

    if (Object.keys(updatesObj).length === 0) {
      return { success: false, message: 'Tidak ada perubahan yang dikirim.', viaWebhook: true };
    }

    const payload: Record<string, unknown> = {
      action: 'update_user',
      authKey,
      actorEmail: String(actorEmail || '').trim().toLowerCase(),
      sessionToken: getSessionTokenForWebhook(), // v3.14.4 (MUST-3)
      email: normEmail,
      targetEmail: normEmail,
      updates: updatesObj
    };
    if (CONTAINER_SPREADSHEET_ID) {
      payload.spreadsheetId = CONTAINER_SPREADSHEET_ID;
    }
    if (options?.createIfMissing) {
      payload.createIfMissing = true;
    }
    if (options?.defaultProfile) {
      payload.defaultProfile = options.defaultProfile;
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      return { success: false, message: `Webhook error HTTP ${res.status}.`, viaWebhook: true };
    }
    const data = await res.json();
    notifySessionExpired(data);
    if (data && data.success) {
      return {
        success: true,
        message: data.message || 'Profil user berhasil diperbarui.',
        viaWebhook: true,
        applied: Array.isArray(data.applied) ? data.applied : undefined
      };
    }
    return {
      success: false,
      message: data?.error || 'Gagal memperbarui profil user.',
      viaWebhook: true
    };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Gagal menghubungi server.', viaWebhook: true };
  }
}
