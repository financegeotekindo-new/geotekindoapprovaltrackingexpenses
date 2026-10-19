import { initializeApp, getApps, getApp } from 'firebase/app';
// v3.14.3 P1-5: firebase/auth imports (getAuth, onAuthStateChanged, signOut, User) removed.
// Firebase Auth has been dead code since v3.14.2 — the Webhook is the only Google Workspace
// connection path, so no Firebase user exists. Session state lives in localStorage plus the
// Firestore shared_workspace document (see firestoreService).
import firebaseConfig from '../../firebase-applet-config.json';
import { saveSharedWorkspaceToCloud, clearSharedWorkspaceFromCloud, fetchSharedWorkspaceFromCloud } from './firestoreService';

// The Firebase app must stay initialized because Firestore (firestoreService) depends on it.
// v3.14.3 P1-5: getAuth(app) creation and the `auth` export were removed with Firebase Auth.
let app: any = null;
try {
  app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
} catch (e) {
  console.warn('Firebase app initialization notice:', e);
}

// In-memory cache for the access token
let cachedAccessToken: string | null = null;

import { CANONICAL_WEBHOOK_URL } from '../config/webhookConfig';

// User profile metadata cache (safe metadata only: email, displayName, photoURL)
const USER_META_KEY = 'gate_google_user_meta_v1';
const SHARED_DRIVE_CONNECTED_KEY = 'gate_shared_drive_connected_v1';
const SHARED_DRIVE_TOKEN_KEY = 'gate_shared_drive_token_v1';
const SHARED_DRIVE_META_KEY = 'gate_shared_drive_meta_v1';
const SHARED_DRIVE_WEBHOOK_KEY = 'gate_shared_drive_webhook_v1';

export const getSharedWebhookUrl = (): string => {
  return CANONICAL_WEBHOOK_URL;
};

export const saveSharedWebhookUrl = (_url?: string) => {
  try {
    localStorage.removeItem(SHARED_DRIVE_WEBHOOK_KEY);
  } catch {}
};

export const clearSharedWebhookUrl = () => {
  try {
    localStorage.removeItem(SHARED_DRIVE_WEBHOOK_KEY);
  } catch {}
};

export const getSavedGoogleUserMeta = (): { email: string; displayName: string; photoURL?: string } | null => {
  try {
    const raw = localStorage.getItem(USER_META_KEY) || localStorage.getItem(SHARED_DRIVE_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const saveGoogleUserMeta = (meta: { email: string; displayName: string; photoURL?: string }) => {
  try {
    localStorage.setItem(USER_META_KEY, JSON.stringify(meta));
    localStorage.setItem(SHARED_DRIVE_META_KEY, JSON.stringify(meta));
  } catch (e) {
    console.error('Failed to save Google user metadata:', e);
  }
};

export const clearGoogleUserMeta = () => {
  try {
    localStorage.removeItem(USER_META_KEY);
    localStorage.removeItem(SHARED_DRIVE_META_KEY);
  } catch {}
};

/**
 * Shared Google Drive session across all app users
 */
export const getSharedDriveSession = (): {
  isConnected: boolean;
  token: string | null;
  meta: { email: string; displayName: string; photoURL?: string } | null;
} => {
  try {
    const isConnected = localStorage.getItem(SHARED_DRIVE_CONNECTED_KEY) === 'true';
    const token = localStorage.getItem(SHARED_DRIVE_TOKEN_KEY);
    const metaRaw = localStorage.getItem(SHARED_DRIVE_META_KEY);
    const meta = metaRaw ? JSON.parse(metaRaw) : null;
    return {
      isConnected: isConnected && Boolean(token),
      token: isConnected ? token : null,
      meta
    };
  } catch {
    return { isConnected: false, token: null, meta: null };
  }
};

export const saveSharedDriveSession = (
  token: string,
  meta: { email: string; displayName: string; photoURL?: string }
) => {
  try {
    localStorage.setItem(SHARED_DRIVE_CONNECTED_KEY, 'true');
    localStorage.setItem(SHARED_DRIVE_TOKEN_KEY, token);
    localStorage.setItem(SHARED_DRIVE_META_KEY, JSON.stringify(meta));
  } catch (e) {
    console.error('Failed to save shared drive session to localStorage:', e);
  }
  // Sync to Cloud Firestore so other devices inherit it instantly
  saveSharedWorkspaceToCloud(token, meta).catch(err =>
    console.warn('Async cloud workspace save notice:', err)
  );
};

export const clearSharedDriveSession = () => {
  try {
    localStorage.removeItem(SHARED_DRIVE_CONNECTED_KEY);
    localStorage.removeItem(SHARED_DRIVE_TOKEN_KEY);
    localStorage.removeItem(SHARED_DRIVE_META_KEY);
    localStorage.removeItem(USER_META_KEY);
  } catch (e) {
    console.error('Failed to clear shared drive session from localStorage:', e);
  }
  // Sync disconnect to Cloud Firestore
  clearSharedWorkspaceFromCloud().catch(err =>
    console.warn('Async cloud workspace clear notice:', err)
  );
};

// v3.14.2: loadGisScript + googleSignInWithGis + connectWithManualToken removed —
// the Webhook is now the only connection path. No Google Identity Services script,
// OAuth token client, or manual-token validation exists in this file anymore.

/**
 * Initialize auth state listener. Call this on app load.
 */
export const initAuth = (
  onAuthSuccess?: (user: any, token: string) => void,
  onAuthFailure?: () => void
) => {
  // Check if there is an existing shared session first
  const shared = getSharedDriveSession();
  if (shared.isConnected && shared.token) {
    cachedAccessToken = shared.token;
    if (onAuthSuccess) {
      onAuthSuccess(
        shared.meta || {
          email: 'finance.geotekindo@gmail.com',
          displayName: 'Google Workspace Geotekindo'
        },
        shared.token
      );
    }
    return () => {};
  }

  // Try loading shared workspace from Cloud Firestore in background for other devices/incognito tabs
  fetchSharedWorkspaceFromCloud().then(cloudSession => {
    if (cloudSession && cloudSession.token && cloudSession.isConnected) {
      cachedAccessToken = cloudSession.token;
      saveSharedDriveSession(cloudSession.token, cloudSession.userMeta || {
        email: 'finance.geotekindo@gmail.com',
        displayName: 'Google Workspace Geotekindo'
      });
      if (onAuthSuccess) {
        onAuthSuccess(cloudSession.userMeta, cloudSession.token);
      }
    }
  }).catch(() => {});

  // v3.14.3 P1-5: the Firebase onAuthStateChanged listener was removed along with Firebase
  // Auth. Session restoration now comes exclusively from the shared localStorage session
  // (checked above) and the background Firestore lookup (started above, which may still
  // invoke onAuthSuccess when it resolves). If neither path has a session at this point,
  // surface the failure immediately.
  if (onAuthFailure) onAuthFailure();
  return () => {};
};

// v3.14.2: googleSignIn removed — OAuth sign-in (Firebase popup and GIS fallback) is no
// longer offered; the Webhook dialog is the only connection entry point. Existing shared
// sessions are still restored via initAuth/getAccessToken from localStorage/Firestore.

export const getAccessToken = async (): Promise<string | null> => {
  if (cachedAccessToken) return cachedAccessToken;
  const shared = getSharedDriveSession();
  if (shared.isConnected && shared.token) {
    cachedAccessToken = shared.token;
    return cachedAccessToken;
  }
  try {
    const cloudSession = await fetchSharedWorkspaceFromCloud();
    if (cloudSession && cloudSession.token && cloudSession.isConnected) {
      cachedAccessToken = cloudSession.token;
      saveSharedDriveSession(cloudSession.token, cloudSession.userMeta || {
        email: 'finance.geotekindo@gmail.com',
        displayName: 'Google Workspace Geotekindo'
      });
      return cachedAccessToken;
    }
  } catch {}
  return null;
};

// v3.14.2: refreshGoogleAccessTokenSilently removed — silent OAuth refresh no longer
// exists; legacy Sheets paths that lose their token simply surface a connection notice.

export const logoutGoogle = async () => {
  cachedAccessToken = null;
  clearGoogleUserMeta();
  clearSharedDriveSession();
  // v3.14.3 P1-5: Firebase signOut(auth) removed — Firebase Auth is no longer initialized.
  // Clearing the local + cloud shared session above is the complete logout.
};
