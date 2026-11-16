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

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      generateVersionJson(),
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
