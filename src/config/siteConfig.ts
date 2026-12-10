/**
 * GATE v3.18.0/v3.18.1 — Per-site configuration (single source of truth:
 * gate.config.json, optionally overridden by gate.config.local.json)
 *
 * v3.17.19 and earlier hard-locked the app to the Geotekindo Apps Script
 * endpoint and shared secret inside src/config/webhookConfig.ts, so a site
 * that copied the repo would either write vouchers into Geotekindo's
 * spreadsheet or throw. v3.18.0 moves every per-site value into
 * `gate.config.json` at the repo root (see original P1 spec).
 *
 * v3.18.1 adds:
 *  - `attachmentFolderId` — THIS site's Drive folder for receipts. The
 *    template ships REPLACE_ME and the build fails until it is filled, so
 *    a copied site can never upload receipts into another site's Drive.
 *
 * v3.18.3 adds:
 *  - `spreadsheetId` (OPTIONAL, template "") — THIS site's spreadsheet id,
 *    used only as the frontend fallback (deep links + gviz reads); the
 *    webhook response stays the canonical source (v3.9.0). No company id
 *    is hard-coded anywhere: empty means "no fallback", never another
 *    site's ledger.
 *  - `gate.config.local.json` (gitignored, never committed): when present
 *    its values take precedence over gate.config.json, so a local builder
 *    can put real webhook/secret/folder values in the local file while the
 *    committed template stays placeholders. The vite gateSiteConfig plugin
 *    merges the two files at build time and injects the local-only deltas
 *    into the browser bundle via `define` (__GATE_LOCAL_OVERRIDE_JSON__);
 *    Node tooling (tsx verify scripts) has no such injection and simply
 *    sees the committed template.
 *
 * Where the values come from, in order:
 *  1. `gate.config.json` — the committed template ships REPLACE_ME
 *     placeholders. This is the ONLY file the browser bundle imports
 *     directly; CI rewrites it from repository variables/secrets before
 *     building (see .github/workflows/deploy-pages.yml).
 *  2. `gate.config.local.json` (v3.18.1, gitignored) — merged on top by
 *     the build plugin. Real secrets live here and never enter Git.
 *  3. `GATE_*` environment variables — these only reach Node contexts
 *     (the tsx verify scripts); the browser bundle cannot read process.env.
 *     They exist so local tooling can test against a real config without
 *     editing the file.
 *
 * The vite plugin (vite.config.ts `gateSiteConfig()`) reads the same files,
 * validates the MERGED config and FAILS THE BUILD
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
import firebaseAppletConfigJson from '../../firebase-applet-config.json';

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
  spreadsheetId: string;
  attachmentFolderId: string;
  deployBase: string;
  themeColor: string;
  backgroundColor: string;
  firebase: GateFirebaseConfig | null;
}

const PLACEHOLDER = 'REPLACE_ME';

// Injected at build time by the gateSiteConfig() vite plugin (vite `define`)
// with the parsed contents of gate.config.local.json — or `null` when no
// local override exists. Node contexts (tsx verify scripts) never define it,
// so readLocalOverride() falls back to the committed template there.
// Declared in src/types/gate-define.d.ts.
function readLocalOverride(): Record<string, unknown> {
  try {
    const injected = __GATE_LOCAL_OVERRIDE_JSON__;
    return injected || {};
  } catch {
    // Not injected (Node tooling) — template-only config.
    return {};
  }
}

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
 * Build the effective config: committed template ⊕ gitignored local
 * override (injected by the build plugin). The vite plugin validates the
 * SAME merged shape, so what the browser bundle sees is exactly what the
 * build gate validated.
 */
function resolveSiteConfig(): GateSiteConfig {
  const fileCfg = {
    ...(gateConfigJson as unknown as Record<string, unknown>),
    ...readLocalOverride()
  } as Partial<GateSiteConfig>;

  let firebase: GateFirebaseConfig | null = null;
  const firebaseJsonEnv = readEnv('GATE_FIREBASE_JSON');
  if (firebaseJsonEnv) {
    try {
      firebase = JSON.parse(firebaseJsonEnv) as GateFirebaseConfig;
    } catch {
      firebase = null;
    }
  } else if (
    fileCfg.firebase &&
    typeof fileCfg.firebase === 'object' &&
    (fileCfg.firebase as GateFirebaseConfig).projectId
  ) {
    firebase = fileCfg.firebase as GateFirebaseConfig;
  } else if (
    firebaseAppletConfigJson &&
    typeof firebaseAppletConfigJson === 'object' &&
    (firebaseAppletConfigJson as GateFirebaseConfig).projectId &&
    (firebaseAppletConfigJson as GateFirebaseConfig).projectId !== 'remixed-project-id'
  ) {
    firebase = firebaseAppletConfigJson as unknown as GateFirebaseConfig;
  }

  return {
    siteId: envOr(String(fileCfg.siteId || ''), 'GATE_SITE_ID'),
    appName: envOr(String(fileCfg.appName || ''), 'GATE_APP_NAME'),
    appShortName: envOr(String(fileCfg.appShortName || fileCfg.appName || ''), 'GATE_APP_SHORT_NAME'),
    appTitle: envOr(String(fileCfg.appTitle || fileCfg.appName || ''), 'GATE_APP_TITLE'),
    webhookUrl: envOr(String(fileCfg.webhookUrl || ''), 'GATE_WEBHOOK_URL'),
    webhookSecret: envOr(String(fileCfg.webhookSecret || ''), 'GATE_WEBHOOK_SECRET'),
    spreadsheetId: envOr(String(fileCfg.spreadsheetId || ''), 'GATE_SPREADSHEET_ID'),
    attachmentFolderId: envOr(String(fileCfg.attachmentFolderId || ''), 'GATE_ATTACHMENT_FOLDER_ID'),
    deployBase: String(fileCfg.deployBase || './'),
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
    !isPlaceholder(SITE_CONFIG.webhookSecret) &&
    !isPlaceholder(SITE_CONFIG.attachmentFolderId)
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
