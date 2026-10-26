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
import firebaseConfig from '../../firebase-applet-config.json';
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

/**
 * Marks Firestore quota as exhausted for a given number of minutes.
 */
export function markFirestoreQuotaExhausted(minutes = 60): void {
  handleFirestoreQuotaExceeded(minutes).catch(() => {});
}

// Initialize Firestore only if not on quota cooldown
if (!isFirestoreQuotaExhausted()) {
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

// Validate connection safely without throwing unhandled rejections
export async function testFirestoreConnection(): Promise<boolean> {
  if (!db || isFirestoreQuotaExhausted()) return false;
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
 * Subscribes to real-time transactions updates across all devices.
 */
export function subscribeToCloudTransactions(
  onUpdate: (txs: Transaction[]) => void
): Unsubscribe | null {
  if (!db || isFirestoreQuotaExhausted()) return null;
  let unsub: Unsubscribe | null = null;
  try {
    const ref = doc(db, 'system_config', 'transactions_snapshot');
    unsub = onSnapshot(
      ref,
      snapshot => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          if (Array.isArray(data?.transactions)) {
            onUpdate(data.transactions);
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
  }
  return null;
}
