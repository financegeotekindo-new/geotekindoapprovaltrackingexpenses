# GATE Petty Cash - Live Webpage & Cache Elimination Plan

A complete architectural strategy to ensure the application always presents the latest published code and synchronized live data across all browsers, devices, and incognito sessions by removing aggressive Service Worker caching and prioritizing cloud data hydration.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> The user confirmed the root causes and requirements during interactive clarification:
> - **Environment**: Direct preview link (`ais-pre-...` / shared preview URL) was serving stale cached assets from previous builds.
> - **Scope**: Both UI code asset caching (Service Worker `sw.js` and browser disk cache) and data isolation (`localStorage` per device) must be addressed.
> - **Strategy**: Completely remove Service Worker caching, purge legacy cache storage from visitor browsers, enforce live network fetching, and ensure cloud-first data synchronization across sessions.

---

### 1. Overview & Core Concept

When users access the application across multiple devices, mobile browsers, or incognito tabs, two layers of "staleness" can occur:
1. **Asset Layer (Code Staleness)**: `VitePWA` / Workbox previously registered a Service Worker that cached `index.html` and bundled JavaScript files in `CacheStorage`. Even when new code was deployed or rebuilt, browsers kept serving the old cached build until manually hard-refreshed.
2. **Data Layer (Storage Staleness)**: Transactions, active user profiles, and project lists relied on browser `localStorage` as their primary source. On a new device or incognito window, `localStorage` is completely empty or out of sync with transactions created on other devices.

**The Solution**:
- Completely dismantle the Service Worker caching mechanism in `vite.config.ts`.
- Inject an automatic cleanup script into `index.html` that actively deregisters any previously installed Service Workers and deletes old `caches` entries on client devices.
- Add HTTP/meta cache control headers (`no-cache, no-store, must-revalidate`) in `index.html` and preview configurations.
- Transition `App.tsx` and transaction services to **Cloud-First Hydration**: query Cloud Firestore and Google Sheets Webhook immediately on boot, so incognito windows and separate devices instantly load shared live data without waiting on local storage.
- Provide a subtle **"Force Sync & Hard Reload"** utility in the top navigation bar so users can trigger an instant cache-bust and cloud refresh at any time.

---

### 2. User Experience & Visual Design

#### Key User Flows

```
┌────────────────────────────────────────────────────────────────────────┐
│                        User Visits GATE Webpage                        │
│            (Desktop / Mobile / Incognito / Different Device)           │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ 1. HTML Entry & Auto-Purge Hook (index.html)                          │
│    - Browser fetches index.html with Cache-Control: no-cache           │
│    - Inline script checks for existing Service Workers:                │
│      • If found: unregister all sw registrations                       │
│      • Clear window.caches (CacheStorage)                              │
│    - Loads fresh hashed JS chunks directly from network                │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ 2. Cloud-First Hydration (App.tsx)                                     │
│    - Connects to Cloud Firestore (database: ai-studio-gate-...)        │
│    - Fetches live transactions & shared workspace credentials          │
│    - Populates state directly; uses localStorage only as offline backup│
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ 3. Live Synchronized Dashboard                                         │
│    - Shows real-time badge: "Live Network • Synced"                   │
│    - Instant visibility into all transactions, approvals, & projects   │
│    - Quick action button: "Refresh Live Data & Clear Local Cache"      │
└────────────────────────────────────────────────────────────────────────┘
```

#### Visual Elements & Controls
- **Top Navigation Status**: A discreet badge in the header indicating live connection status (`Live Network • Firestore Connected`), using clean unboxed typography without static pill chips.
- **Cache Buster Utility**: A dedicated button in the user profile menu and settings tab: `"Clear Cache & Reload Live"`. When clicked, it executes `navigator.serviceWorker.getRegistrations()` removal, clears browser caches, and performs `window.location.reload(true)`.

---

### 3. Key Product Decisions & Trade-Offs

#### Decision 1: Remove Service Worker Caching in Vite Configuration
- **Chosen Approach**: Remove or disable `VitePWA` caching in `vite.config.ts` (or set `selfDestroying: true` / remove Workbox precache), ensuring Vite serves fresh hashed bundles on every request.
- **Why**: For financial and approval workflow systems like GATE, real-time data accuracy and instant deployment visibility far outweigh offline caching. Caching `index.html` in a service worker is the #1 reason users see outdated websites.
- **Trade-off**: The app will require an active internet connection to load assets, which is already mandatory for Google Sheets and Firestore synchronization.

#### Decision 2: Self-Healing Client-Side Cache Eviction Script
- **Chosen Approach**: Add an inline initialization script at the top of `index.html` that runs synchronously before React boots:
  ```javascript
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(function(registrations) {
      for (var reg of registrations) { reg.unregister(); }
    });
  }
  if ('caches' in window) {
    caches.keys().then(function(names) {
      for (var name of names) { caches.delete(name); }
    });
  }
  ```
- **Why**: Devices that previously loaded the PWA still have the old Service Worker installed in their browsers. Simply changing the server code isn't enough for existing visitors—the client browser must actively deregister the worker on its next request.

#### Decision 3: Anti-Cache Meta Directives
- **Chosen Approach**: Add `<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate" />`, `<meta http-equiv="Pragma" content="no-cache" />`, and `<meta http-equiv="Expires" content="0" />` to `index.html`.
- **Why**: Instructs intermediate proxies, CDNs, and browser caches never to serve a stale HTML file, guaranteeing the browser always requests the latest chunk hashes.

#### Decision 4: Cloud-First Hydration for Multi-Device and Incognito Consistency
- **Chosen Approach**: In `App.tsx`, don't let `localTxs` block or delay cloud fetching. Query Firestore and Webhook immediately on mount, subscribe to real-time snapshots, and update the UI as soon as central data arrives.
- **Why**: In incognito or on a colleague's device, `localStorage` is empty. By prioritizing cloud fetch on boot, every device displays the exact same up-to-date transactions.

---

### 4. Technical Architecture & Implementation Steps

#### Implementation Breakdown

1. **`index.html` Hardening**:
   - Add anti-caching meta tags.
   - Inject the Service Worker deregistration and `CacheStorage` purge script in `<head>`.
2. **`vite.config.ts` Cleanup**:
   - Remove or reconfigure `VitePWA` to prevent generation of `sw.js` and offline cache manifests.
   - Ensure asset filenames use `[name]-[hash].js` in `build.rollupOptions`.
3. **`App.tsx` & Data Synchronization**:
   - Guarantee cloud Firestore subscription starts immediately regardless of `localStorage` state.
   - Add a manual "Purge Local Cache & Re-sync" handler in the UI.
4. **Smoke Test & Verification**:
   - Verify `npm run build` generates clean, non-cached entry points.
   - Run `npm run test:smoke` to ensure all 96 CRUD and tax calculations remain 100% intact.
