import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  getDoc,
  onSnapshot,
  getDocFromServer,
  terminate,
  Firestore,
  Unsubscribe,
  setLogLevel
} from 'firebase/firestore';
// v3.18.0 P1: Firebase is now an OPTIONAL per-site add-on (gate.config.json
// → src/config/siteConfig.ts). A site can run without it: db stays null and
// every entry point below already guards `if (!db …)` — session state then
// lives in localStorage + the webhook's server-side session, which is the
// documented graceful degradation.
import { getFirebaseConfig } from '../config/siteConfig';
import { Transaction } from '../types';

// Silence verbose internal Firestore backoff logging to prevent console noise
try {
  setLogLevel('silent');
} catch {}

let db: Firestore | null = null;
const activeUnsubscribers = new Set<() => void>();

const FIRESTORE_QUOTA_COOLDOWN_KEY = 'gate_firestore_quota_cooldown_v1';

/**
 * Checks if Cloud Firestore has hit its daily/rate quota or is disabled.
 * When exhausted, the app seamlessly falls back to localStorage and direct Google Sheets API.
 */
export function isFirestoreQuotaExhausted(): boolean {
  try {
    const raw =
      sessionStorage.getItem(FIRESTORE_QUOTA_COOLDOWN_KEY) ||
      localStorage.getItem(FIRESTORE_QUOTA_COOLDOWN_KEY);
    if (raw) {
      const until = Number(raw);
      if (Date.now() < until) return true;
    }
  } catch {}
  return false;
}

/**
 * Marks Firestore quota as exhausted and cleanly terminates active connections.
 * This completely halts all backoff retry loops and avoids "Quota exceeded" console errors.
 */
export async function handleFirestoreQuotaExceeded(minutes = 60): Promise<void> {
  try {
    const until = Date.now() + minutes * 60 * 1000;
    sessionStorage.setItem(FIRESTORE_QUOTA_COOLDOWN_KEY, String(until));
    localStorage.setItem(FIRESTORE_QUOTA_COOLDOWN_KEY, String(until));
  } catch {}

  // 1. Unsubscribe all active listeners immediately
  activeUnsubscribers.forEach(unsub => {
    try {
      unsub();
    } catch {}
  });
  activeUnsubscribers.clear();

  // 2. Terminate the active Firestore instance so the internal WebChannel stops retrying
  if (db) {
    const currentDb = db;
    db = null;
    try {
      await terminate(currentDb);
    } catch {}
  }
}

// v3.18.0 P1: initialize ONLY when this site configured Firebase. With no
// firebase block in gate.config.json, db stays null and all functions below
// degrade gracefully (localStorage + webhook server-side session).
const firebaseConfig = getFirebaseConfig();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function readActiveEmailSafe(): string | null {
  try {
    const raw = localStorage.getItem('gate_active_user_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.email) return String(parsed.email).trim().toLowerCase();
    }
  } catch {}
  return null;
}

export function isPermissionDeniedError(err: unknown): boolean {
  const code = String((err as any)?.code || '').toLowerCase();
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return code === 'permission-denied' || msg.includes('missing or insufficient permissions');
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const activeEmail = readActiveEmailSafe();
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: activeEmail,
      email: activeEmail,
      emailVerified: null,
      isAnonymous: true,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Initialize Firestore only if enabled and not on quota cooldown
if (firebaseConfig && !isFirestoreQuotaExhausted()) {
  try {
    const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    db = firebaseConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);
  } catch (err) {
    // Graceful initialization fallback
  }
}

export { db };

// Validate connection safely while surfacing offline or permission diagnostics
export async function testFirestoreConnection(): Promise<boolean> {
  if (!db || isFirestoreQuotaExhausted()) return false;
  const testPath = 'system_config/test_connection';
  try {
    await getDocFromServer(doc(db, 'system_config', 'test_connection'));
    return true;
  } catch (err: any) {
    if (
      err?.code === 'resource-exhausted' ||
      err?.message?.includes('Quota exceeded') ||
      err?.message?.includes('resource-exhausted')
    ) {
      await handleFirestoreQuotaExceeded(60);
      return false;
    }
    if (err instanceof Error && err.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    if (isPermissionDeniedError(err)) {
      handleFirestoreError(err, OperationType.GET, testPath);
    }
    return false;
  }
}

export interface SharedWorkspaceDoc {
  token: string | null;
  webhookUrl?: string | null;
  authKey?: string | null;
  isConnected: boolean;
  userMeta: {
    email: string;
    displayName: string;
    photoURL?: string;
  } | null;
  updatedAt: string;
}

/**
 * v3.14.3 P0-3 Audit:
 * Direct client-side Firestore writes are intentionally disabled by firestore.rules (allow write: if false).
 * All persistence and state updates are authoritative through Google Sheets & server-side Admin SDK in webhook.gs.
 * The functions below are retained as safe no-ops so existing caller signatures remain intact without triggering
 * permission-denied exceptions.
 */
export async function saveSharedWorkspaceToCloud(
  _token: string,
  _userMeta: any,
  _webhookUrl?: string | null,
  _authKey?: string | null
): Promise<void> {
  return;
}

export async function saveWebhookToCloud(_webhookUrl: string, _authKey?: string | null): Promise<void> {
  return;
}

export async function clearSharedWorkspaceFromCloud(): Promise<void> {
  return;
}

import { sanitizeWebhookUrl, sanitizeWebhookSecret } from '../config/webhookConfig';

/**
 * Fetches the shared Google Workspace connection from Cloud Firestore once.
 * Ensures freshly opened devices and browsers instantly inherit Super Admin's connection.
 */
export async function fetchSharedWorkspaceFromCloud(): Promise<SharedWorkspaceDoc | null> {
  if (!db || isFirestoreQuotaExhausted()) return null;
  try {
    const ref = doc(db, 'system_config', 'google_workspace');
    const snapshot = await getDoc(ref);
    if (snapshot.exists()) {
      const data = snapshot.data() as SharedWorkspaceDoc;
      if (data && (data.webhookUrl || data.token)) {
        return {
          ...data,
          webhookUrl: data.webhookUrl ? sanitizeWebhookUrl(data.webhookUrl) : null,
          authKey: data.authKey ? sanitizeWebhookSecret(data.authKey) : null
        };
      }
    }
    const ref2 = doc(db, 'system_config', 'shared_workspace');
    const snap2 = await getDoc(ref2);
    if (snap2.exists()) {
      const data2 = snap2.data() as SharedWorkspaceDoc;
      if (data2 && (data2.webhookUrl || data2.token)) {
        return {
          ...data2,
          webhookUrl: data2.webhookUrl ? sanitizeWebhookUrl(data2.webhookUrl) : null,
          authKey: data2.authKey ? sanitizeWebhookSecret(data2.authKey) : null
        };
      }
    }
  } catch (err: any) {
    if (
      err?.code === 'resource-exhausted' ||
      err?.message?.includes('Quota exceeded') ||
      err?.message?.includes('resource-exhausted')
    ) {
      await handleFirestoreQuotaExceeded(60);
      return null;
    }
    if (isPermissionDeniedError(err)) {
      handleFirestoreError(err, OperationType.GET, 'system_config/google_workspace');
    }
  }
  return null;
}

/**
 * Subscribes to real-time changes to the shared Google Workspace connection across all devices.
 * Deduplicates emissions by connection signature so `updatedAt` heartbeats never cause infinite sync loops.
 */
export function subscribeToSharedWorkspace(
  onChange: (session: { isConnected: boolean; token: string | null; webhookUrl: string | null; authKey?: string | null; meta: any }) => void
): Unsubscribe | null {
  if (!db || isFirestoreQuotaExhausted()) return null;
  let unsub: Unsubscribe | null = null;
  let lastEmittedSig: string | null = null;
  try {
    const ref = doc(db, 'system_config', 'google_workspace');
    unsub = onSnapshot(
      ref,
      snapshot => {
        if (snapshot.exists()) {
          const data = snapshot.data() as SharedWorkspaceDoc;
          const cleanWebhookUrl = data?.webhookUrl ? sanitizeWebhookUrl(data.webhookUrl) : null;
          const cleanAuthKey = data?.authKey ? sanitizeWebhookSecret(data.authKey) : null;
          const cleanToken = data?.token || null;
          const hasConn = Boolean(data && (cleanToken || cleanWebhookUrl));
          if (data && data.isConnected && hasConn) {
            const sig = `1|${cleanToken || ''}|${cleanWebhookUrl || ''}|${cleanAuthKey || ''}`;
            if (sig === lastEmittedSig) return;
            lastEmittedSig = sig;
            onChange({
              isConnected: true,
              token: cleanToken,
              webhookUrl: cleanWebhookUrl,
              authKey: cleanAuthKey,
              meta: data.userMeta
            });
            return;
          } else if (data && (data.isConnected === false || !hasConn)) {
            const sig = '0|||';
            if (sig === lastEmittedSig) return;
            lastEmittedSig = sig;
            // Explicitly disconnected in Cloud Firestore by Super Admin
            onChange({
              isConnected: false,
              token: null,
              webhookUrl: null,
              authKey: null,
              meta: null
            });
            return;
          }
        }
      },
      (err: any) => {
        if (
          err?.code === 'resource-exhausted' ||
          err?.message?.includes('Quota exceeded') ||
          err?.message?.includes('resource-exhausted')
        ) {
          handleFirestoreQuotaExceeded(60);
          return;
        }
        if (isPermissionDeniedError(err)) {
          handleFirestoreError(err, OperationType.GET, 'system_config/google_workspace');
        }
      }
    );
    if (unsub) {
      activeUnsubscribers.add(unsub);
    }
    return () => {
      if (unsub) {
        activeUnsubscribers.delete(unsub);
        try { unsub(); } catch {}
      }
    };
  } catch (err: any) {
    if (
      err?.code === 'resource-exhausted' ||
      err?.message?.includes('Quota exceeded') ||
      err?.message?.includes('resource-exhausted')
    ) {
      handleFirestoreQuotaExceeded(60);
    } else if (isPermissionDeniedError(err)) {
      handleFirestoreError(err, OperationType.GET, 'system_config/google_workspace');
    }
    return null;
  }
}

/**
 * v3.14.3 P0-3 Audit:
 * Direct client-side Firestore writes are intentionally disabled by firestore.rules (allow write: if false).
 * Transactions are saved authoritatively to Google Sheets via webhook.gs.
 * This function is kept as a safe no-op so callers remain compatible.
 */
export async function saveTransactionsToCloud(_txs: Transaction[], _immediate = false): Promise<void> {
  return;
}

/**
 * Fetches transactions from Cloud Firestore once (useful for initial load).
 */
export async function fetchTransactionsFromCloud(): Promise<Transaction[] | null> {
  if (!db || isFirestoreQuotaExhausted()) return null;
  try {
    const ref = doc(db, 'system_config', 'transactions_snapshot');
    const snapshot = await getDoc(ref);
    if (snapshot.exists()) {
      const data = snapshot.data();
      if (Array.isArray(data?.transactions)) {
        return data.transactions as Transaction[];
      }
    }
  } catch (err: any) {
    if (
      err?.code === 'resource-exhausted' ||
      err?.message?.includes('Quota exceeded') ||
      err?.message?.includes('resource-exhausted')
    ) {
      await handleFirestoreQuotaExceeded(60);
      return null;
    }
    if (isPermissionDeniedError(err)) {
      handleFirestoreError(err, OperationType.GET, 'system_config/transactions_snapshot');
    }
  }
  return null;
}

export interface SystemModeDoc {
  mode: 'live' | 'maintenance';
  message: string;
  updatedBy?: string;
  updatedAt?: string;
}

/**
 * Fetches the global Live / Maintenance status from Cloud Firestore once.
 * Uses `system_config/shared_workspace` (already allowlisted by live Firestore rules)
 * and degrades silently to Apps Script webhook if Firestore denies access.
 */
export async function fetchSystemModeFromCloud(): Promise<SystemModeDoc | null> {
  if (!db || isFirestoreQuotaExhausted()) return null;
  try {
    const ref = doc(db, 'system_config', 'shared_workspace');
    const snapshot = await getDoc(ref);
    if (snapshot.exists()) {
      const data = snapshot.data();
      const rawMode = String(data?.mode || '').trim().toLowerCase();
      if (rawMode === 'live' || rawMode === 'maintenance') {
        return {
          mode: rawMode,
          message: String(data?.message || '').slice(0, 300),
          updatedBy: data?.updatedBy ? String(data.updatedBy).slice(0, 254) : undefined,
          updatedAt: data?.updatedAt ? String(data.updatedAt).slice(0, 64) : undefined
        };
      }
    }
  } catch (err: any) {
    if (
      err?.code === 'resource-exhausted' ||
      err?.message?.includes('Quota exceeded') ||
      err?.message?.includes('resource-exhausted')
    ) {
      await handleFirestoreQuotaExceeded(60);
      return null;
    }
    // Optional mirror: if Firestore rules deny read, silently fall back to Apps Script webhook
    if (isPermissionDeniedError(err)) {
      return null;
    }
  }
  return null;
}

/**
 * Subscribes in real time to global Live / Maintenance status updates on system_config/shared_workspace.
 * Degrades gracefully if Firestore is unavailable or denies access (webhook remains authoritative).
 */
export function subscribeToSystemMode(
  onChange: (state: SystemModeDoc) => void
): Unsubscribe | null {
  if (!db || isFirestoreQuotaExhausted()) return null;
  let unsub: Unsubscribe | null = null;
  let lastSig: string | null = null;
  try {
    const ref = doc(db, 'system_config', 'shared_workspace');
    unsub = onSnapshot(
      ref,
      snapshot => {
        if (!snapshot.exists()) return;
        const data = snapshot.data();
        const rawMode = String(data?.mode || '').trim().toLowerCase();
        if (rawMode !== 'live' && rawMode !== 'maintenance') return;
        const next: SystemModeDoc = {
          mode: rawMode,
          message: String(data?.message || '').slice(0, 300),
          updatedBy: data?.updatedBy ? String(data.updatedBy).slice(0, 254) : undefined,
          updatedAt: data?.updatedAt ? String(data.updatedAt).slice(0, 64) : undefined
        };
        const sig = `${next.mode}|${next.message}|${next.updatedAt || ''}`;
        if (sig === lastSig) return;
        lastSig = sig;
        onChange(next);
      },
      (err: any) => {
        if (
          err?.code === 'resource-exhausted' ||
          err?.message?.includes('Quota exceeded') ||
          err?.message?.includes('resource-exhausted')
        ) {
          handleFirestoreQuotaExceeded(60);
          return;
        }
        // Optional realtime mirror: detach cleanly on permission-denied without crashing UI
        if (isPermissionDeniedError(err)) {
          if (unsub) {
            activeUnsubscribers.delete(unsub);
            try { unsub(); } catch {}
          }
        }
      }
    );
    if (unsub) {
      activeUnsubscribers.add(unsub);
    }
    return () => {
      if (unsub) {
        activeUnsubscribers.delete(unsub);
        try { unsub(); } catch {}
      }
    };
  } catch (err: any) {
    if (
      err?.code === 'resource-exhausted' ||
      err?.message?.includes('Quota exceeded') ||
      err?.message?.includes('resource-exhausted')
    ) {
      handleFirestoreQuotaExceeded(60);
    }
    return null;
  }
}



export interface SignerDisplayDoc {
  hideRetiredNames: boolean;
  hideRetiredSm: boolean;
  hideRetiredPm: boolean;
  retiredNames: string[];
  updatedBy?: string;
  updatedAt?: string;
}

function parseSignerDisplayFlags(data: Record<string, any>): { hideRetiredSm: boolean; hideRetiredPm: boolean; hideRetiredNames: boolean } | null {
  const hasPerRole = typeof data?.hideRetiredSm === 'boolean' || typeof data?.hideRetiredPm === 'boolean';
  const hasLegacy = typeof data?.hideRetiredNames === 'boolean';
  if (!hasPerRole && !hasLegacy) return null;
  const legacy = data?.hideRetiredNames === true;
  const hideRetiredSm = typeof data?.hideRetiredSm === 'boolean' ? data.hideRetiredSm : legacy;
  const hideRetiredPm = typeof data?.hideRetiredPm === 'boolean' ? data.hideRetiredPm : legacy;
  return {
    hideRetiredSm,
    hideRetiredPm,
    hideRetiredNames: hideRetiredSm || hideRetiredPm
  };
}

/**
 * v3.19.0 (REQ 6): fetches the global "hide retired signer names" switch from
 * Cloud Firestore once (`system_config/signer_settings`, written by the Apps
 * Script `set_signer_display` action). The `retiredNames` field is stored as a
 * JSON array STRING (the GAS REST mirror has no array encoder), so it is
 * parsed defensively here. Degrades silently to the webhook if Firestore is
 * quota-exhausted or rules deny the read.
 */
export async function fetchSignerDisplayFromCloud(): Promise<SignerDisplayDoc | null> {
  if (!db || isFirestoreQuotaExhausted()) return null;
  try {
    const ref = doc(db, 'system_config', 'signer_settings');
    const snapshot = await getDoc(ref);
    if (snapshot.exists()) {
      const data = snapshot.data();
      const flags = parseSignerDisplayFlags(data);
      if (!flags) return null;
      let retiredNames: string[] = [];
      if (typeof data?.retiredNames === 'string') {
        try {
          const parsed = JSON.parse(data.retiredNames);
          if (Array.isArray(parsed)) retiredNames = parsed.map(String);
        } catch { /* corrupt mirror — fall back to empty list */ }
      } else if (Array.isArray(data?.retiredNames)) {
        retiredNames = data.retiredNames.map(String);
      }
      return {
        ...flags,
        retiredNames,
        updatedBy: data?.updatedBy ? String(data.updatedBy).slice(0, 254) : undefined,
        updatedAt: data?.updatedAt ? String(data.updatedAt).slice(0, 64) : undefined
      };
    }
  } catch (err: any) {
    if (
      err?.code === 'resource-exhausted' ||
      err?.message?.includes('Quota exceeded') ||
      err?.message?.includes('resource-exhausted')
    ) {
      await handleFirestoreQuotaExceeded(60);
      return null;
    }
    // Optional mirror: if Firestore rules deny read, silently fall back to the webhook
    if (isPermissionDeniedError(err)) {
      return null;
    }
  }
  return null;
}

/**
 * v3.19.0 (REQ 6): subscribes in real time to the global signer display
 * switch on `system_config/signer_settings`. Degrades gracefully when
 * Firestore is unavailable or denies access (webhook remains authoritative).
 */
export function subscribeToSignerDisplay(
  onChange: (state: SignerDisplayDoc) => void
): Unsubscribe | null {
  if (!db || isFirestoreQuotaExhausted()) return null;
  let unsub: Unsubscribe | null = null;
  let lastSig: string | null = null;
  try {
    const ref = doc(db, 'system_config', 'signer_settings');
    unsub = onSnapshot(
      ref,
      snapshot => {
        if (!snapshot.exists()) return;
        const data = snapshot.data();
        const flags = parseSignerDisplayFlags(data);
        if (!flags) return;
        let retiredNames: string[] = [];
        if (typeof data?.retiredNames === 'string') {
          try {
            const parsed = JSON.parse(data.retiredNames);
            if (Array.isArray(parsed)) retiredNames = parsed.map(String);
          } catch { /* corrupt mirror — empty list */ }
        } else if (Array.isArray(data?.retiredNames)) {
          retiredNames = data.retiredNames.map(String);
        }
        const next: SignerDisplayDoc = {
          ...flags,
          retiredNames,
          updatedBy: data?.updatedBy ? String(data.updatedBy).slice(0, 254) : undefined,
          updatedAt: data?.updatedAt ? String(data.updatedAt).slice(0, 64) : undefined
        };
        const sig = `${next.hideRetiredSm}|${next.hideRetiredPm}|${next.retiredNames.join('|')}|${next.updatedAt || ''}`;
        if (sig === lastSig) return;
        lastSig = sig;
        onChange(next);
      },
      (err: any) => {
        if (
          err?.code === 'resource-exhausted' ||
          err?.message?.includes('Quota exceeded') ||
          err?.message?.includes('resource-exhausted')
        ) {
          handleFirestoreQuotaExceeded(60);
          return;
        }
        // Optional realtime mirror: detach cleanly on permission-denied without crashing UI
        if (isPermissionDeniedError(err)) {
          if (unsub) {
            activeUnsubscribers.delete(unsub);
            try { unsub(); } catch {}
          }
          return;
        }
      }
    );
    if (unsub) {
      activeUnsubscribers.add(unsub);
    }
    return () => {
      if (unsub) {
        activeUnsubscribers.delete(unsub);
        try { unsub(); } catch {}
      }
    };
  } catch (err: any) {
    if (
      err?.code === 'resource-exhausted' ||
      err?.message?.includes('Quota exceeded') ||
      err?.message?.includes('resource-exhausted')
    ) {
      handleFirestoreQuotaExceeded(60);
    }
    return null;
  }
}
