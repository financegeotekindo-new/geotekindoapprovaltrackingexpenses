/**
 * GATE v3.18.0 — Per-site configuration (single source of truth: gate.config.json)
 *
 * v3.17.19 and earlier hard-locked the app to the Geotekindo Apps Script
 * endpoint and shared secret inside src/config/webhookConfig.ts, so a site
 * that copied the repo would either write vouchers into Geotekindo's
 * spreadsheet or throw. v3.18.0 moves every per-site value into
 * `gate.config.json` at the repo root (see original P1 spec).
 *
 * Where the values come from, in order:
 *  1. `gate.config.json` — the committed template ships REPLACE_ME placeholders.
 *     This is the ONLY source the browser bundle can see (it is imported below).
 *     CI rewrites this file from repository variables/secrets before building
 *     (see .github/workflows/deploy-pages.yml).
 *  2. `GATE_*` environment variables — these only reach Node contexts (the
 *     tsx verify scripts); the browser bundle cannot read process.env, so env
 *     overrides never affect production builds. They exist so local tooling
 *     can test against a real config without editing the file.
 *
 * The vite plugin (vite.config.ts `gateSiteConfig()`) reads the same file,
 * validates it and FAILS THE BUILD
 * loudly when a value is missing or the webhook URL is not a valid Apps
 * Script /exec endpoint. That is the "fail loud" gate: this template cannot
 * build — let alone silently post to someone else's spreadsheet — until a
 * real per-site config is provided.
 *
 * Note: the browser bundle necessarily embeds webhookUrl + webhookSecret
 * (the browser is the client). The secret only separates sites from each
 * other; it is not a security boundary against a determined attacker. Keep
 * GATE_SHARED_SECRET rotated per site and never reuse Geotekindo's.
 */
import gateConfigJson from '../../gate.config.json';

export interface GateFirebaseConfig {
  projectId: string;
  appId?: string;
  apiKey?: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  [key: string]: unknown;
}

export interface GateSiteConfig {
  siteId: string;
  appName: string;
  appShortName: string;
  appTitle: string;
  webhookUrl: string;
  webhookSecret: string;
  deployBase: string;
  themeColor: string;
  backgroundColor: string;
  firebase: GateFirebaseConfig | null;
}

const PLACEHOLDER = 'REPLACE_ME';

function readEnv(name: string): string {
  try {
    if (typeof process !== 'undefined' && process?.env) {
      return String((process.env as Record<string, string | undefined>)[name] || '').trim();
    }
  } catch {}
  return '';
}

function envOr(base: string, envName: string): string {
  const fromEnv = readEnv(envName);
  return fromEnv || base;
}

/**
 * Build the effective config. Mirrors the vite plugin's resolution so any
 * Node-based consumer (verify scripts run via tsx) sees the same values the
 * browser build sees. Vite replaces `process.env.GATE_*` references in
 * browser bundles with literals at build time, so this stays static there.
 */
function resolveSiteConfig(): GateSiteConfig {
  const fileCfg = gateConfigJson as unknown as Partial<GateSiteConfig>;

  let firebase: GateFirebaseConfig | null = null;
  const firebaseJsonEnv = readEnv('GATE_FIREBASE_JSON');
  if (firebaseJsonEnv) {
    try {
      firebase = JSON.parse(firebaseJsonEnv) as GateFirebaseConfig;
    } catch {
      firebase = null;
    }
  } else if (fileCfg.firebase && typeof fileCfg.firebase === 'object') {
    firebase = fileCfg.firebase as GateFirebaseConfig;
  }

  return {
    siteId: envOr(String(fileCfg.siteId || ''), 'GATE_SITE_ID'),
    appName: envOr(String(fileCfg.appName || ''), 'GATE_APP_NAME'),
    appShortName: envOr(String(fileCfg.appShortName || fileCfg.appName || ''), 'GATE_APP_SHORT_NAME'),
    appTitle: envOr(String(fileCfg.appTitle || fileCfg.appName || ''), 'GATE_APP_TITLE'),
    webhookUrl: envOr(String(fileCfg.webhookUrl || ''), 'GATE_WEBHOOK_URL'),
    webhookSecret: envOr(String(fileCfg.webhookSecret || ''), 'GATE_WEBHOOK_SECRET'),
    deployBase: envOr(String(fileCfg.deployBase || './'), 'GATE_DEPLOY_BASE'),
    themeColor: String(fileCfg.themeColor || '#00204A'),
    backgroundColor: String(fileCfg.backgroundColor || '#00204A'),
    firebase
  };
}

export const SITE_CONFIG: GateSiteConfig = resolveSiteConfig();

/** True when a required value is still the shipped template placeholder. */
export function isPlaceholder(value: string): boolean {
  const v = String(value || '').trim();
  return !v || v.indexOf(PLACEHOLDER) !== -1;
}

/** Valid Apps Script web-app endpoint: https://script.google.com/macros/s/<id>/exec */
export function isValidAppsScriptExecUrl(url: string): boolean {
  return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(
    String(url || '').trim()
  );
}

/**
 * Runtime mirror of the build-time validation. The vite plugin already fails
 * the build on placeholder/invalid config; this exists so startup can also
 * fail loud (clear console error) if someone bypassed the build gate.
 */
export function isSiteConfigValid(): boolean {
  return (
    !isPlaceholder(SITE_CONFIG.siteId) &&
    !isPlaceholder(SITE_CONFIG.appName) &&
    isValidAppsScriptExecUrl(SITE_CONFIG.webhookUrl) &&
    !isPlaceholder(SITE_CONFIG.webhookSecret)
  );
}

/** Firebase is an optional per-site add-on; a site can run without it. */
export function isFirebaseEnabled(): boolean {
  return Boolean(SITE_CONFIG.firebase && SITE_CONFIG.firebase.projectId);
}

/** Returns the per-site Firebase config, or null when Firebase is disabled. */
export function getFirebaseConfig(): GateFirebaseConfig | null {
  return isFirebaseEnabled() ? (SITE_CONFIG.firebase as GateFirebaseConfig) : null;
}
