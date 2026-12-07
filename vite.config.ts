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
 * GATE v3.18.0 — Per-site configuration plugin (P1 + P2 + P3).
 *
 * Single source of truth: `gate.config.json` at the repo root. The committed
 * template ships REPLACE_ME placeholders; each deployment site supplies real
 * values by editing that file locally. CI (GitHub Pages) rewrites the file
 * from repository variables/secrets before building — see
 * .github/workflows/deploy-pages.yml.
 *
 * Responsibilities:
 *  - Load gate.config.json, apply GATE_* env overrides, then VALIDATE.
 *    A missing file, a placeholder value, or a webhook URL that is not a
 *    valid Apps Script /exec endpoint FAILS THE BUILD LOUDLY. This is the
 *    anti-cross-site-write gate: a copied site can never build (let alone
 *    silently post vouchers into another site's spreadsheet) unconfigured.
 *  - Set vite `base` from deployBase (works at root '/' AND '/repo/'
 *    sub-paths — P3).
 *  - Emit public/manifest.webmanifest with start_url/scope "./" and the
 *    configured names/colors (P2).
 *  - Compile scripts/sw.template.js → dist/sw.js with the version-keyed
 *    cache name gate-static-v<version> (P2, replaces v3.15.10 blanket wipe).
 *  - Copy dist/index.html → dist/404.html so GitHub Pages (no rewrite
 *    support) hands deep links back to the SPA (P3).
 *
 * `src/config/siteConfig.ts` reads the same file so runtime code and Node
 * verify scripts see exactly what this plugin validated.
 */
function gateSiteConfig() {
  const rootDir = import.meta.dirname || '.';
  const configPath = path.resolve(rootDir, 'gate.config.json');

  const fail = (message: string): never => {
    throw new Error(
      `\n[GATE] gate.config.json invalid — build stopped.\n  ${message}\n` +
        `  Fix: edit gate.config.json at the repo root with this site's real values.\n` +
        `  The committed template ships REPLACE_ME placeholders on purpose:\n` +
        `  a site that has not configured its own webhook must NOT build.\n`
    );
  };

  return {
    name: 'gate-site-config',
    config(_userConfig: Record<string, unknown>) {
      if (!fs.existsSync(configPath)) {
        fail(
          `gate.config.json not found at repo root.\n` +
            `  It defines siteId, appName, webhookUrl, webhookSecret, deployBase, colors\n` +
            `  and the optional Firebase config for THIS site.`
        );
      }

      let raw: any;
      try {
        raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      } catch (err: any) {
        fail(`gate.config.json is not valid JSON: ${err?.message || err}`);
      }

      // The FILE is the single source of truth (the browser bundle reads it
      // via the gate.config.json import in src/config/siteConfig.ts — env
      // vars cannot reach the browser bundle). CI therefore rewrites this
      // file from repository variables/secrets BEFORE building — see
      // .github/workflows/deploy-pages.yml.
      const cfg = {
        siteId: String(raw.siteId || ''),
        appName: String(raw.appName || ''),
        appShortName: String(raw.appShortName || raw.appName || ''),
        appTitle: String(raw.appTitle || raw.appName || ''),
        webhookUrl: String(raw.webhookUrl || ''),
        webhookSecret: String(raw.webhookSecret || ''),
        deployBase: String(raw.deployBase || './'),
        themeColor: String(raw.themeColor || '#00204A'),
        backgroundColor: String(raw.backgroundColor || '#00204A')
      };

      const isPlaceholder = (v: string): boolean => !v.trim() || v.indexOf('REPLACE_ME') !== -1;

      if (isPlaceholder(cfg.siteId)) fail('siteId is missing / still a placeholder.');
      if (isPlaceholder(cfg.appName)) fail('appName is missing / still a placeholder.');
      if (isPlaceholder(cfg.appTitle)) fail('appTitle is missing / still a placeholder.');
      if (isPlaceholder(cfg.webhookSecret)) {
        fail('webhookSecret is missing / still a placeholder (must match GATE_SHARED_SECRET in this site\'s Apps Script Project Settings).');
      }
      if (isPlaceholder(cfg.webhookUrl)) {
        fail('webhookUrl is missing / still a placeholder.');
      }
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(cfg.webhookUrl)) {
        fail(
          `webhookUrl is not a valid Apps Script web-app endpoint:\n` +
            `    ${cfg.webhookUrl}\n` +
            `  Expected: https://script.google.com/macros/s/<deployment id>/exec`
        );
      }
      // deployBase: './' | '/' | '/some-path/' — relative keeps the same
      // bundle working at root and under /repo/ (P3 dual-deploy requirement).
      if (!/^(?:\.\/|\/|\/[\w.-]+\/?)$/.test(cfg.deployBase)) {
        fail(
          `deployBase must be './', '/' or a sub-path like '/repo-name/' — got: ${cfg.deployBase}`
        );
      }

      return {
        base: cfg.deployBase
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
        const cfgJson = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        const cfg = {
          appName: String(cfgJson.appName || 'GATE'),
          appShortName: String(cfgJson.appShortName || cfgJson.appName || 'GATE'),
          themeColor: String(cfgJson.themeColor || '#00204A'),
          backgroundColor: String(cfgJson.backgroundColor || '#00204A')
        };
        const manifest = {
          id: './',
          name: cfg.appName,
          short_name: cfg.appShortName,
          description: 'GATE — Approval Tracking Expenses',
          start_url: './',
          scope: './',
          display: 'standalone',
          orientation: 'portrait-primary',
          theme_color: cfg.themeColor,
          background_color: cfg.backgroundColor,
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
