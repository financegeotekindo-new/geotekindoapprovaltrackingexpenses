import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import App from './App.tsx';
import './index.css';
import { LanguageProvider } from './utils/i18n';

import { getSiteWebhookDiagnostics, purgeStaleWebhookCache } from './config/webhookConfig';
import { SITE_CONFIG, isPlaceholder } from './config/siteConfig';

// Run automatic cache self-healing on boot
try {
  purgeStaleWebhookCache();
} catch {}

// v3.18.0 P1 — per-site title from gate.config.json (replaces the hard-coded
// "GATE - Geotekindo ..." title; index.html ships a neutral placeholder).
try {
  if (!isPlaceholder(SITE_CONFIG.appTitle)) {
    document.title = SITE_CONFIG.appTitle;
  }
} catch {}

// v3.18.0 P1 — startup config sanity mirror. The vite build already FAILS on
// placeholder/invalid gate.config.json, so reaching this with a bad config
// means someone bypassed the build gate; fail loud, never fall back to
// another site's backend.
try {
  const diag = getSiteWebhookDiagnostics();
  if (!diag.ok) {
    const msg = `[GATE] Konfigurasi situs tidak valid: ${diag.reason} — isi gate.config.json (webhookUrl/webhookSecret) sebelum deploy.`;
    if (import.meta.env.DEV) {
      console.warn(msg);
    } else {
      console.error(msg);
    }
  }
} catch {}

// v3.18.0 P2 — register the version-keyed service worker at the deploy scope.
// The v3.15.10 blanket "unregister all service workers" block was REPLACED by
// this registration: staleness is now handled by the version-keyed cache name
// (gate-static-v<version>) + its activate-time purge of every older cache
// (see scripts/sw.template.js). Dev is excluded so HMR stays live.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    try {
      const swUrl = new URL((import.meta.env.BASE_URL || './') + 'sw.js', document.baseURI).href;
      navigator.serviceWorker.register(swUrl, { scope: import.meta.env.BASE_URL || './' }).catch(() => {
        // Registration failure (e.g. odd deep-link scope) must never break the app.
      });
    } catch {}
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </MotionConfig>
  </StrictMode>,
);
