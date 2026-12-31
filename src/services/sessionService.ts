/**
 * GATE v3.14.0 — Persistent Firestore Session Service (Paket 1)
 * =========================================================================
 * Sesi login persisten lintas perangkat & restart browser.
 *
 * Skema Firestore: users/{email}/sessions/{sessionId}
 *   - token        : string 64-hex (kredensial sesi; TIDAK pernah ditampilkan
 *                    di UI daftar sesi)
 *   - deviceInfo   : { userAgent, timestamp }
 *   - createdAt    : timestamp ISO
 *   - lastActivity : timestamp ISO (di-refresh server-side saat validasi)
 *   - isActive     : boolean
 *
 * Arsitektur keamanan:
 *   - Penyimpanan & pencabutan sesi dilakukan SERVER-SIDE oleh webhook.gs
 *     (OAuth server-side melewati security rules). Client tidak pernah
 *     menulis dokumen sesi langsung.
 *   - Validasi OTORITATIF token = aksi webhook `validate_session`.
 *     Query Firestore di client hanya untuk menemukan kandidat sesi aktif
 *     saat restore pra-login; token yang ditemukan tetap divalidasi webhook.
 *   - Pola fetch webhook mengikuti passwordService / autoSyncService
 *     (Content-Type text/plain;charset=utf-8, authKey + actorEmail di payload).
 */

import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  query,
  where,
  limit,
  getDocs,
  Firestore
} from 'firebase/firestore';
// v3.18.0 P1: Firebase is an optional per-site add-on (gate.config.json via
// src/config/siteConfig.ts) — replaces the hard-coded
// firebase-applet-config.json import.
import { getFirebaseConfig, SITE_CONFIG } from '../config/siteConfig';
import { getWebhookUrl, getWebhookAuthKey, getActorEmail } from './autoSyncService';
import {
  isFirestoreQuotaExhausted,
  isPermissionDeniedError,
  handleFirestoreError,
  OperationType
} from './firestoreService';
import { UserProfile } from '../types';

// ---------------------------------------------------------------------------
// Tipe & konstanta lokal
// ---------------------------------------------------------------------------

export interface LocalSession {
  email: string;
  token: string;
  sessionId: string;
  savedAt: string; // ISO
}

export interface SessionInfo {
  sessionId: string;
  deviceInfo?: { userAgent?: string; timestamp?: string | null } | null;
  createdAt?: string;
  lastActivity?: string;
  isActive: boolean;
  /** true bila sesi ini adalah sesi perangkat/browser saat ini */
  current?: boolean;
}

export interface RestoredSession {
  email: string;
  token: string;
  sessionId: string;
  userProfile: UserProfile;
}

const SESSION_KEY = 'gate_session_v314';
const ACTIVE_USER_KEY = 'gate_active_user_v1';
const REMEMBERED_EMAIL_KEY = 'gate_remembered_email';

// ---------------------------------------------------------------------------
// Local session store (localStorage)
// ---------------------------------------------------------------------------

export function storeLocalSession(session: LocalSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {}
}

export function getLocalSession(): LocalSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.email === 'string' &&
      typeof parsed.token === 'string' &&
      /^[0-9a-f]{64}$/.test(parsed.token)
    ) {
      return parsed as LocalSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearLocalSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {}
}

/**
 * v3.14.4 (MUST-3): returns the current session token so it can be attached
 * to every webhook WRITE/admin request (append/update/delete transaction,
 * cash-on-hand writes, user management, attachment upload).
 *
 * The server (webhook.gs, requireValidSession_) rejects those actions unless
 * this token matches a live login session belonging to the SAME user as
 * actorEmail. Returns '' when there is no valid local session, or when the
 * stored session belongs to a different user than the currently active one
 * (in that case the server would reject anyway).
 */
export function getSessionTokenForWebhook(): string {
  const session = getLocalSession();
  if (!session || !session.token) return '';
  const norm = (v: string) => String(v || '').trim().toLowerCase();
  const activeEmail = norm(getActorEmail());
  if (!activeEmail || norm(session.email) !== activeEmail) return '';
  return session.token;
}

// ---------------------------------------------------------------------------
// Webhook transport (pola sama dengan passwordService / autoSyncService)
// ---------------------------------------------------------------------------

async function postWebhook(payload: Record<string, unknown>, timeoutMs = 5000): Promise<any | null> {
  const url = getWebhookUrl();
  if (!url) return null;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const ssId = String(SITE_CONFIG.spreadsheetId || '').trim();
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        authKey: getWebhookAuthKey(),
        ...(ssId ? { spreadsheetId: ssId } : {}),
        ...payload
      }),
      signal: controller.signal
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

// ---------------------------------------------------------------------------
// Validasi sesi via webhook (satu-satunya validasi otoritatif)
// ---------------------------------------------------------------------------

export async function validateSessionViaWebhook(
  email: string,
  token: string
): Promise<{ valid: boolean; sessionId?: string; userProfile?: UserProfile }> {
  const normEmail = String(email || '').trim().toLowerCase();
  if (!normEmail || !/^[0-9a-f]{64}$/.test(token || '')) {
    return { valid: false };
  }
  const data = await postWebhook({
    action: 'validate_session',
    email: normEmail,
    actorEmail: normEmail,
    token
  });
  if (data && data.success && data.valid === true && data.userProfile) {
    return { valid: true, sessionId: data.sessionId || undefined, userProfile: data.userProfile as UserProfile };
  }
  return { valid: false };
}

// ---------------------------------------------------------------------------
// Restore sesi saat aplikasi start (App.tsx startup)
// ---------------------------------------------------------------------------

function getSessionDb(): Firestore | null {
  try {
    const firebaseConfig = getFirebaseConfig();
    if (!firebaseConfig) return null; // v3.18.0: site tanpa Firebase → null (graceful)
    const app: FirebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    return firebaseConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);
  } catch {
    return null;
  }
}

/**
 * Restore sesi persisten saat aplikasi dibuka:
 *   1. Fast path: sesi lokal masih ada → validasi via webhook.
 *      - valid  → pakai langsung (lastActivity di-refresh server-side);
 *      - invalid→ buang sesi lokal, lanjut ke langkah 2.
 *   2. Slow path: ada `gate_remembered_email` → cari sesi aktif di Firestore
 *      (paling baru lastActivity) → validasi tokennya via webhook → bila
 *      valid, simpan kembali ke localStorage.
 * Idempoten (aman dipanggil dua kali oleh React StrictMode).
 */
export async function restoreSessionFromFirestore(
  opts?: { allowUpgradeForEmail?: string }
): Promise<RestoredSession | null> {
  const upgradeEmail = String(opts?.allowUpgradeForEmail || '').trim().toLowerCase();

  // 1) Fast path — sesi lokal
  const local = getLocalSession();
  if (local) {
    const check = await validateSessionViaWebhook(local.email, local.token);
    if (check.valid) {
      const sessionId = check.sessionId || local.sessionId;
      storeLocalSession({ ...local, sessionId });
      return {
        email: local.email,
        token: local.token,
        sessionId,
        userProfile: check.userProfile as UserProfile
      };
    }
    clearLocalSession();
  }

  // 2) Slow path — pakai email yang ingin di-upgrade atau gate_remembered_email
  let targetEmail = upgradeEmail;
  if (!targetEmail) {
    try {
      targetEmail = String(localStorage.getItem(REMEMBERED_EMAIL_KEY) || '').trim().toLowerCase();
    } catch {}
  }
  if (!targetEmail) return null;

  // Jangan ganggu bila sudah ada user aktif di tab ini KECUALI sedang meng-upgrade sesi tanpa token
  if (!upgradeEmail) {
    try {
      if (localStorage.getItem(ACTIVE_USER_KEY)) return null;
    } catch {}
  }

  if (isFirestoreQuotaExhausted()) return null;
  const db = getSessionDb();
  if (!db) return null;

  const sessionPath = `users/${encodeURIComponent(targetEmail)}/sessions`;
  try {
    const sessionsRef = collection(db, 'users', encodeURIComponent(targetEmail), 'sessions');
    const q = query(sessionsRef, where('isActive', '==', true), limit(10));
    const snap = await Promise.race([
      getDocs(q),
      new Promise<null>(resolve => setTimeout(() => resolve(null), 2500))
    ]);
    if (!snap || snap.empty) return null;

    // Pilih sesi dengan lastActivity terbaru
    let best: { sessionId: string; token: string; lastActivity: string } | null = null;
    snap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      const token = typeof d.token === 'string' ? d.token : '';
      if (!/^[0-9a-f]{64}$/.test(token)) return;
      const lastActivity = typeof d.lastActivity === 'string' ? d.lastActivity : '';
      if (!best || lastActivity > best.lastActivity) {
        best = { sessionId: docSnap.id, token, lastActivity };
      }
    });
    if (!best) return null;

    const candidate = best as { sessionId: string; token: string; lastActivity: string };
    const check = await validateSessionViaWebhook(targetEmail, candidate.token);
    if (!check.valid) return null;

    const restored: LocalSession = {
      email: targetEmail,
      token: candidate.token,
      sessionId: check.sessionId || candidate.sessionId,
      savedAt: new Date().toISOString()
    };
    storeLocalSession(restored);
    return {
      email: restored.email,
      token: restored.token,
      sessionId: restored.sessionId,
      userProfile: check.userProfile as UserProfile
    };
  } catch (err: any) {
    if (isPermissionDeniedError(err)) {
      handleFirestoreError(err, OperationType.LIST, sessionPath);
    }
    return null;
  }
}

// ---------------------------------------------------------------------------
// Logout semua perangkat (self)
// ---------------------------------------------------------------------------

export async function logoutAllDevices(): Promise<{ success: boolean; message: string; sessionsRevoked?: number }> {
  const email = (getLocalSession()?.email || getActorEmail() || '').trim().toLowerCase();
  if (!email) {
    clearLocalSession();
    return { success: false, message: 'Tidak ada sesi aktif untuk dicabut.' };
  }
  const data = await postWebhook({
    action: 'revoke_all_user_sessions',
    email,
    actorEmail: email,
    sessionToken: getSessionTokenForWebhook()
  });
  if (data && data.success) {
    clearLocalSession();
    return {
      success: true,
      message: data.message || 'Semua sesi berhasil dicabut.',
      sessionsRevoked: typeof data.sessionsRevoked === 'number' ? data.sessionsRevoked : 0
    };
  }
  return { success: false, message: data?.error || 'Gagal mencabut sesi. Coba lagi.' };
}

// ---------------------------------------------------------------------------
// Daftar sesi aktif + login log
// ---------------------------------------------------------------------------

export async function getActiveSessionList(email: string): Promise<SessionInfo[]> {
  const normEmail = String(email || '').trim().toLowerCase();
  if (!normEmail) return [];
  const data = await postWebhook({
    action: 'get_active_session_list',
    email: normEmail,
    actorEmail: getActorEmail() || normEmail,
    sessionToken: getSessionTokenForWebhook()
  });
  if (!data || !data.success || !Array.isArray(data.sessions)) return [];

  const currentSessionId = getLocalSession()?.sessionId || '';
  return (data.sessions as any[]).map((s) => ({
    sessionId: String(s.sessionId || ''),
    deviceInfo: s.deviceInfo || null,
    createdAt: s.createdAt || undefined,
    lastActivity: s.lastActivity || undefined,
    isActive: Boolean(s.isActive),
    current: Boolean(currentSessionId && s.sessionId === currentSessionId)
  }));
}

export async function getLoginLog(email: string, limit = 50): Promise<any[]> {
  const normEmail = String(email || '').trim().toLowerCase();
  if (!normEmail) return [];
  const data = await postWebhook({
    action: 'get_login_log',
    email: normEmail,
    actorEmail: getActorEmail() || normEmail,
    sessionToken: getSessionTokenForWebhook(),
    limit
  });
  if (!data || !data.success || !Array.isArray(data.entries)) return [];
  return data.entries as any[];
}
