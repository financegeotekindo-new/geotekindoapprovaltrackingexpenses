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

// =========================================================================
// v3.16.0 Phase 2 — Google Identity Services (GIS) token-mode popup.
//
// ADMIN-only OPTIONAL layer: the Webhook stays the PRIMARY connection path
// for ALL users. GIS exists solely so an ADMIN can obtain a user OAuth token
// and connect the Shared Drive session (saveSharedDriveSession) used by the
// legacy Drive/Sheets helpers that still accept a token.
//
// SECURITY CONTRACT: callers MUST verify the signed-in email is ADMIN (see
// verifyGoogleEmailIsAdmin in webhookReadService) BEFORE persisting the
// token. A non-ADMIN token must be discarded and never saved.
// =========================================================================
let gisScriptLoaded = false;
let gisLoadPromise: Promise<void> | null = null;

// v3.16.0 P0 (Option A) — this service throws language-neutral ERROR CODES.
// The `message` stays ENGLISH for debugging only; callers translate `code`
// via src/utils/i18n.tsx (googleAuthErrorText). No i18n import here.
export type GoogleAuthErrorCode =
  | 'GIS_LOAD_FAILED'
  | 'GIS_UNAVAILABLE'
  | 'LOGIN_CANCELLED'
  | 'EMPTY_TOKEN';

export class GoogleAuthError extends Error {
  code: GoogleAuthErrorCode;
  constructor(code: GoogleAuthErrorCode, debugMessage: string) {
    super(debugMessage);
    this.name = 'GoogleAuthError';
    this.code = code;
  }
}

// Fallback display name when tokeninfo returns neither name nor email.
// Data constant only — the caller decides how (or whether) to present it.
export const GOOGLE_USER_FALLBACK_NAME = 'Google User';

export const loadGisScript = (): Promise<void> => {
  if (gisScriptLoaded || (window as any).google?.accounts?.oauth2) {
    gisScriptLoaded = true;
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;
  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      gisScriptLoaded = true;
      resolve();
    };
    script.onerror = () => {
      gisLoadPromise = null; // allow retry after a transient network failure
      reject(new GoogleAuthError('GIS_LOAD_FAILED', 'Failed to load Google Identity Services'));
    };
    document.head.appendChild(script);
  });
  return gisLoadPromise;
};

export const signInWithGooglePopup = async (): Promise<{
  token: string;
  email: string;
  displayName: string;
  photoURL?: string;
}> => {
  await loadGisScript();
  const googleAccounts = (window as any).google?.accounts?.oauth2;
  if (!googleAccounts || typeof googleAccounts.initTokenClient !== 'function') {
    throw new GoogleAuthError('GIS_UNAVAILABLE', 'Google Identity Services is not available in this browser.');
  }
  const client = googleAccounts.initTokenClient({
    client_id: firebaseConfig.oAuthClientId,
    scope: [
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/drive',
      'email',
      'profile'
    ].join(' '),
    callback: '',
    prompt: 'select_account'
  });
  return new Promise((resolve, reject) => {
    client.callback = (response: any) => {
      if (!response || response.error) {
        reject(new GoogleAuthError(
          'LOGIN_CANCELLED',
          String((response && (response.error_description || response.error)) || 'Google login cancelled.')
        ));
        return;
      }
      const accessToken = String(response.access_token || '');
      if (!accessToken) {
        reject(new GoogleAuthError('EMPTY_TOKEN', 'Access token not received from Google.'));
        return;
      }
      // Resolve identity (email/name/picture) via tokeninfo. An identity
      // lookup failure resolves with an EMPTY email — the caller's ADMIN
      // verification then denies the connection (fail-closed).
      fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(accessToken))
        .then(r => r.json())
        .then(info => {
          resolve({
            token: accessToken,
            email: String((info && info.email) || '').trim().toLowerCase(),
            displayName: (info && info.name) || (info && info.email) || GOOGLE_USER_FALLBACK_NAME,
            photoURL: (info && info.picture) || undefined
          });
        })
        .catch(() => {
          resolve({ token: accessToken, email: '', displayName: GOOGLE_USER_FALLBACK_NAME });
        });
    };
    client.requestAccessToken({ prompt: 'select_account' });
  });
};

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
