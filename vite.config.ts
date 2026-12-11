import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

/**
 * v3.14.3 P1-4 — Data Freshness Indicator.
 * Writes public/version.json at every build/dev start so the
 * VersionCheckBanner can detect a newer deployed build. The version is
 * read from src/config/version.ts (single source of truth — no
 * duplication), and buildTime records when this bundle was produced.
 */
function generateVersionJson() {
  const rootDir = import.meta.dirname || '.';
  return {
    name: 'gate-version-json',
    buildStart() {
      try {
        const versionSource = fs.readFileSync(
          path.resolve(rootDir, 'src/config/version.ts'),
          'utf-8'
        );
        const match = versionSource.match(/VERSION\s*=\s*['"]([^'"]+)['"]/);
        const version = match ? match[1] : 'unknown';
        const versionJsonPath = path.resolve(rootDir, 'public/version.json');
        let existingVersion = '';
        if (fs.existsSync(versionJsonPath)) {
          try {
            const existingObj = JSON.parse(fs.readFileSync(versionJsonPath, 'utf-8'));
            existingVersion = typeof existingObj?.version === 'string' ? existingObj.version : '';
          } catch {}
        }
        if (existingVersion !== version) {
          const payload = JSON.stringify(
            { version, buildTime: new Date().toISOString() },
            null,
            2
          );
          fs.mkdirSync(path.resolve(rootDir, 'public'), { recursive: true });
          fs.writeFileSync(versionJsonPath, payload + '\n');
        }

        // v3.17.9: Auto-sync version header & GATE_BACKEND_VERSION in webhook.gs
        const webhookPath = path.resolve(rootDir, 'webhook.gs');
        if (version !== 'unknown' && fs.existsSync(webhookPath)) {
          const whRaw = fs.readFileSync(webhookPath, 'utf-8');
          const whUpdated = whRaw
            .replace(/^(\s*\*\s*VERSION:\s*)v[\d.]+/m, `$1${version}`)
            .replace(/^(var\s+GATE_BACKEND_VERSION\s*=\s*['"])v[\d.]+(['"];)/m, `$1${version}$2`);
          if (whUpdated !== whRaw) {
            fs.writeFileSync(webhookPath, whUpdated, 'utf-8');
          }
        }
      } catch (err) {
        console.warn('[gate-version-json] failed to generate public/version.json:', err);
      }
    },
  };
}

/**
 * GATE v3.18.0/v3.18.1 — Per-site configuration plugin (P1 + P2 + P3).
 *
 * Single source of truth: `gate.config.json` at the repo root. The committed
 * template ships REPLACE_ME placeholders; each deployment site supplies real
 * values by editing that file locally. CI (GitHub Pages) rewrites the file
 * from repository variables/secrets before building — see
 * .github/workflows/deploy-pages.yml.
 *
 * Responsibilities:
 *  - Load gate.config.json, apply the gitignored gate.config.local.json
 *    override (v3.18.1 — local wins per key), then VALIDATE the merged
 *    config. A missing file, a placeholder value, or a webhook URL that is
 *    not a valid Apps Script /exec endpoint FAILS THE BUILD LOUDLY. This is
 *    the anti-cross-site-write gate: a copied site can never build (let
 *    alone silently post vouchers into another site's spreadsheet)
 *    unconfigured.
 *  - Set vite `base` from deployBase (works at root '/' AND '/repo/'
 *    sub-paths — P3).
 *  - Inject the local override deltas into the browser bundle via `define`
 *    (__GATE_LOCAL_OVERRIDE_JSON__) so src/config/siteConfig.ts sees the
 *    SAME merged config this plugin validated.
 *  - Emit public/manifest.webmanifest with start_url/scope "./" and the
 *    configured names/colors (P2).
 *  - Compile scripts/sw.template.js → dist/sw.js with the version-keyed
 *    cache name gate-static-v<version> (P2, replaces v3.15.10 blanket wipe).
 *  - Copy dist/index.html → dist/404.html so GitHub Pages (no rewrite
 *    support) hands deep links back to the SPA (P3).
 */
function gateSiteConfig() {
  const rootDir = import.meta.dirname || '.';
  const configPath = path.resolve(rootDir, 'gate.config.json');
  const localConfigPath = path.resolve(rootDir, 'gate.config.local.json');

  interface MergedGateConfig {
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
  }

  const fail = (message: string): never => {
    throw new Error(
      `\n[GATE] gate.config.json invalid — build stopped.\n  ${message}\n` +
        `  Fix: edit gate.config.json at the repo root with this site's real values,\n` +
        `  or (WITHOUT committing it) create gate.config.local.json — gitignored,\n` +
        `  takes precedence over the committed template per key.\n` +
        `  The committed template ships REPLACE_ME placeholders on purpose:\n` +
        `  a site that has not configured its own webhook must NOT build.\n`
    );
  };

  /**
   * Load the committed template ⊕ the gitignored local override (local wins
   * per key) and validate the MERGED result. Returns the merged config plus
   * the raw local file (for the browser-bundle `define` injection).
   *
   * During `vite dev` (`allowPlaceholders: true`), missing/placeholder values
   * log a warning instead of crashing the dev server so preview environments
   * can boot cleanly even before `gate.config.local.json` is created.
   */
  const loadGateConfig = (
    opts?: { allowPlaceholders?: boolean }
  ): { cfg: MergedGateConfig; localRaw: Record<string, unknown> | null } => {
    const allowPlaceholders = Boolean(opts?.allowPlaceholders);
    const defaultCfg: MergedGateConfig = {
      siteId: '',
      appName: 'GATE',
      appShortName: 'GATE',
      appTitle: 'GATE - Approval Tracking Expenses',
      webhookUrl: '',
      webhookSecret: '',
      spreadsheetId: '',
      attachmentFolderId: '',
      deployBase: './',
      themeColor: '#00204A',
      backgroundColor: '#00204A'
    };

    if (!fs.existsSync(configPath)) {
      const missingMsg =
        `gate.config.json not found at repo root.\n` +
        `  It defines siteId, appName, webhookUrl, webhookSecret, attachmentFolderId,\n` +
        `  deployBase, colors and the optional Firebase config for THIS site.\n` +
        `  spreadsheetId is OPTIONAL (recommended) — the webhook response stays\n` +
        `  the canonical source; an empty value disables the frontend fallback.`;
      if (allowPlaceholders) {
        console.warn(`[gate-site-config] dev mode warning: ${missingMsg}`);
        return { cfg: defaultCfg, localRaw: null };
      }
      fail(missingMsg);
    }

    let raw: any;
    try {
      raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    } catch (err: any) {
      fail(`gate.config.json is not valid JSON: ${err?.message || err}`);
    }

    // v3.18.1: gitignored local override — real values stay out of Git.
    // The committed template keeps placeholders; the local file wins per key.
    let localRaw: Record<string, unknown> | null = null;
    if (fs.existsSync(localConfigPath)) {
      try {
        localRaw = JSON.parse(fs.readFileSync(localConfigPath, 'utf-8'));
        console.log(
          '[gate-site-config] local override active: gate.config.local.json (gitignored, takes precedence)'
        );
      } catch (err: any) {
        fail(`gate.config.local.json exists but is not valid JSON: ${err?.message || err}`);
      }
    }
    const merged: any = { ...raw, ...(localRaw || {}) };

    // The FILE is the single source of truth (the browser bundle reads it
    // via the gate.config.json import in src/config/siteConfig.ts — env
    // vars cannot reach the browser bundle). CI therefore rewrites this
    // file from repository variables/secrets BEFORE building — see
    // .github/workflows/deploy-pages.yml.
    const cfg: MergedGateConfig = {
      siteId: String(merged.siteId || ''),
      appName: String(merged.appName || ''),
      appShortName: String(merged.appShortName || merged.appName || ''),
      appTitle: String(merged.appTitle || merged.appName || ''),
      webhookUrl: String(merged.webhookUrl || ''),
      webhookSecret: String(merged.webhookSecret || ''),
      spreadsheetId: String(merged.spreadsheetId || ''),
      attachmentFolderId: String(merged.attachmentFolderId || ''),
      deployBase: String(merged.deployBase || './'),
      themeColor: String(merged.themeColor || '#00204A'),
      backgroundColor: String(merged.backgroundColor || '#00204A')
    };

    const isPlaceholder = (v: string): boolean => !v.trim() || v.indexOf('REPLACE_ME') !== -1;

    const validationErrors: string[] = [];
    if (isPlaceholder(cfg.siteId)) validationErrors.push('siteId is missing / still a placeholder.');
    if (isPlaceholder(cfg.appName)) validationErrors.push('appName is missing / still a placeholder.');
    if (isPlaceholder(cfg.appTitle)) validationErrors.push('appTitle is missing / still a placeholder.');
    if (isPlaceholder(cfg.webhookSecret)) {
      validationErrors.push(
        'webhookSecret is missing / still a placeholder (must match GATE_SHARED_SECRET in this site\'s Apps Script Project Settings).'
      );
    }
    if (isPlaceholder(cfg.webhookUrl)) {
      validationErrors.push('webhookUrl is missing / still a placeholder.');
    } else if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(cfg.webhookUrl)) {
      validationErrors.push(
        `webhookUrl is not a valid Apps Script web-app endpoint:\n` +
          `    ${cfg.webhookUrl}\n` +
          `  Expected: https://script.google.com/macros/s/<deployment id>/exec`
      );
    }
    if (isPlaceholder(cfg.attachmentFolderId)) {
      validationErrors.push(
        `attachmentFolderId is missing / still a placeholder.\n` +
          `  It must be THIS site's Google Drive folder id for receipts — the same\n` +
          `  id as the backend's DRIVE_FOLDER_ID Script Property. A site that has\n` +
          `  not configured its own attachment folder must NOT build.`
      );
    } else if (!/^[A-Za-z0-9_-]{16,}$/.test(cfg.attachmentFolderId)) {
      validationErrors.push(
        `attachmentFolderId does not look like a Drive folder id (expected a long\n` +
          `  alphanumeric id like 'AbCdEf1234567890...') — got: ${cfg.attachmentFolderId}`
      );
    }
    // deployBase: './' | '/' | '/some-path/' — relative keeps the same
    // bundle working at root and under /repo/ (P3 dual-deploy requirement).
    if (!/^(?:\.\/|\/|\/[\w.-]+\/?)$/.test(cfg.deployBase)) {
      validationErrors.push(
        `deployBase must be './', '/' or a sub-path like '/repo-name/' — got: ${cfg.deployBase}`
      );
    }

    if (validationErrors.length > 0) {
      if (allowPlaceholders) {
        console.warn(
          `[gate-site-config] dev server started with unconfigured gate.config.json (${validationErrors.length} item(s)): ` +
            validationErrors[0].split('\n')[0] +
            ' — create gate.config.local.json (gitignored) with real values to enable backend requests & production builds.'
        );
        if (!/^(?:\.\/|\/|\/[\w.-]+\/?)$/.test(cfg.deployBase)) {
          cfg.deployBase = './';
        }
      } else {
        fail(validationErrors[0]);
      }
    }

    return { cfg, localRaw };
  };

  return {
    name: 'gate-site-config',
    config(_userConfig: Record<string, unknown>, env?: { command?: string; mode?: string }) {
      const isServe = env?.command === 'serve';
      const { cfg, localRaw } = loadGateConfig({ allowPlaceholders: isServe });

      return {
        base: isServe && cfg.deployBase === './' ? '/' : cfg.deployBase,
        // v3.18.1: inject the gitignored local override deltas into the
        // browser bundle so siteConfig.ts sees template ⊕ local — the same
        // merged shape validated above. No local file → literal null.
        define: {
          __GATE_LOCAL_OVERRIDE_JSON__: localRaw ? JSON.stringify(localRaw) : 'null'
        }
      };
    },
    writeBundle(options: { dir?: string } | undefined) {
      const outDir = path.resolve(rootDir, options?.dir || 'dist');
      try {
        const versionSource = fs.readFileSync(
          path.resolve(rootDir, 'src/config/version.ts'),
          'utf-8'
        );
        const match = versionSource.match(/VERSION\s*=\s*['"]([^'"]+)['"]/);
        const version = match ? match[1] : 'unknown';

        // --- P2: manifest.webmanifest (start_url/scope relative to base) ---
        const { cfg } = loadGateConfig();
        const manifest = {
          id: './',
          name: cfg.appName || 'GATE',
          short_name: cfg.appShortName || cfg.appName || 'GATE',
          description: 'GATE — Approval Tracking Expenses',
          start_url: './',
          scope: './',
          display: 'standalone',
          orientation: 'portrait-primary',
          theme_color: cfg.themeColor || '#00204A',
          background_color: cfg.backgroundColor || '#00204A',
          lang: 'id',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            }
          ]
        };
        fs.writeFileSync(
          path.join(outDir, 'manifest.webmanifest'),
          JSON.stringify(manifest, null, 2) + '\n'
        );

        // --- P2: compile sw.template.js → sw.js (version-keyed cache) ---
        const swTemplatePath = path.resolve(rootDir, 'scripts/sw.template.js');
        if (fs.existsSync(swTemplatePath)) {
          const swRaw = fs.readFileSync(swTemplatePath, 'utf-8');
          const swCompiled = swRaw.replace(
            /__GATE_SW_CACHE__/g,
            `gate-static-${version}`
          );
          if (swCompiled.indexOf('__GATE_SW_CACHE__') !== -1) {
            throw new Error('[gate-site-config] sw.js still contains unsubstituted placeholders');
          }
          fs.writeFileSync(path.join(outDir, 'sw.js'), swCompiled);
        } else {
          throw new Error('[gate-site-config] scripts/sw.template.js not found');
        }

        // --- P3: GitHub Pages deep-link fallback (no server rewrite there) ---
        const indexPath = path.join(outDir, 'index.html');
        if (fs.existsSync(indexPath)) {
          fs.copyFileSync(indexPath, path.join(outDir, '404.html'));
        } else {
          throw new Error('[gate-site-config] dist/index.html not found for 404.html copy');
        }

        console.log(`[gate-site-config] site build OK — sw cache gate-static-${version}, manifest + 404.html emitted`);
      } catch (err) {
        throw err;
      }
    }
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      generateVersionJson(),
      gateSiteConfig(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname || '.', '.')
      }
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'vendor-firebase';
            if (id.includes('/jspdf/') || id.includes('/html2canvas/') || id.includes('/canvg/')) return 'vendor-pdf';
            if (id.includes('/framer-motion/') || id.includes('/motion-dom/') || id.includes('/motion-utils/')) return 'vendor-motion';
            if (id.includes('/lucide-react/')) return 'vendor-icons';
            if (id.includes('/qrcode/')) return 'vendor-qr';
            return undefined;
          }
        }
      }
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate'
      }
    },
    preview: {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate'
      }
    }
  };
});
