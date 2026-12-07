/**
 * GATE v3.18.0 — service worker template.
 *
 * This file is a TEMPLATE: the `gateSiteConfig()` vite plugin reads it at
 * build time, substitutes __GATE_SW_CACHE__ with a version-keyed cache name
 * (gate-static-v<version>) and emits the result as dist/sw.js. The template
 * itself is never shipped.
 *
 * Staleness strategy (replaces — not deletes — the v3.15.10 hardening):
 * v3.15.10 deliberately unregistered every service worker and wiped all
 * Cache API storage on each load to guarantee live assets after a redeploy.
 * With a real SW, that protection moves here:
 *  - the cache name embeds the app version, so a new deploy allocates a NEW
 *    cache and never reads stale entries from an old one;
 *  - on activate, every cache whose name is not the current version's is
 *    deleted (this is the v3.15.10 "wipe" — now version-scoped and precise);
 *  - skipWaiting + clientsClaim mean the new SW takes over immediately.
 * `public/version.json` (used by VersionCheckBanner) is never cached, so the
 * deployed version is always read live.
 */
const GATE_SW_CACHE = '__GATE_SW_CACHE__'; // substituted at build: gate-static-v<version>
const VERSION_JSON_PATH = 'version.json';

self.addEventListener('install', (event) => {
  // No precache of the app shell: HTML stays network-first so deploys go live
  // immediately; assets are runtime-cached on first fetch. skipWaiting makes
  // the new SW active as soon as it installs.
  self.skipWaiting();
  event.waitUntil(Promise.resolve());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // v3.15.10 staleness protection, version-scoped: delete every cache
      // that is not the current version's cache.
      try {
        const names = await caches.keys();
        await Promise.all(
          names.map((name) => (name === GATE_SW_CACHE ? Promise.resolve() : caches.delete(name)))
        );
      } catch {}
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch cross-origin (webhook etc.)

  // version.json: always live — the freshness indicator must see deploys.
  if (url.pathname.slice(-VERSION_JSON_PATH.length) === VERSION_JSON_PATH) return;

  const isNavigation =
    req.mode === 'navigate' ||
    (req.headers.get('accept') || '').indexOf('text/html') !== -1;

  if (isNavigation) {
    // HTML: network-first, fall back to the cached shell when offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(GATE_SW_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() =>
          caches.open(GATE_SW_CACHE).then((c) => c.match(req, { ignoreSearch: true }))
        )
    );
    return;
  }

  // Same-origin static assets: cache-first into the version-keyed cache. A new
  // deploy gets a fresh cache; an old bundle keeps its old cache entries until
  // its SW is replaced, which activate() then purges.
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(GATE_SW_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.open(GATE_SW_CACHE).then((c) => c.match(req)));
    })
  );
});
