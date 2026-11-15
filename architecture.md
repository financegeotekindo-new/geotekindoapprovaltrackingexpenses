# GATE — Technical Architecture

**GATE (Geotekindo Approval Tracking Expenses)** is the internal petty-cash approval and tracking application of PT. Geotekindo (Indonesia). This document describes the technical architecture, technology stack, and system decisions of the repository at commit `acfe845b063ae032dd8f3c447886c82f709c1749` (application version **v3.17.8**, per `src/config/version.ts`).

Every statement below is traceable to a specific file / function in the repository snapshot. Content that cannot be confirmed from the code is marked **[inferred]** (reasoned from `GATE_manual.md` / `CHANGELOG.md`) or **Unverified** (no evidence in the repo).

---

## 1. System Overview

GATE is a three-tier system with two supporting Google services and one outbound notification channel:

1. **Frontend** — a React single-page application (SPA), built with Vite, served as static files at `https://gate-app.ai.studio` (the URL is pinned in `src/utils/approvalLogHelper.ts` as `PUBLIC_SHARED_APP_URL`).
2. **Backend** — a single Google Apps Script (GAS) file, `webhook.gs` (~6,700 lines), deployed as a GAS Web App (`/exec` URL). It exposes one HTTP endpoint whose `doPost()` routes JSON payloads by an `action` field to internal handlers.
3. **Storage** — one Google Spreadsheet acts as the primary database (the authoritative source of truth). Google Drive stores transaction attachments. Firebase Firestore is used as a cross-device cache / session store, **not** as the financial source of truth (`GATE_manual.md`: "Firestore = cache & bridge sinkronisasi cross-device, bukan sumber kebenaran data keuangan").

```mermaid
flowchart LR
    subgraph Browser["Employee Browser (React SPA)"]
        UI["App.tsx + components"]
        SVC["services/*.ts<br/>(webhook client, SWR cache,<br/>offline queue)"]
        LS[("localStorage<br/>cache / session")]
        UI --> SVC --> LS
    end

    subgraph GAS["Google Apps Script — webhook.gs (Web App /exec)"]
        POST["doPost(e) → handlePayload(data)"]
        GATES["Gate chain:<br/>rate limit → authKey (GATE_SHARED_SECRET)<br/>→ RBAC (Users sheet) → session gate<br/>→ idempotency cache"]
        ROUTER["Action router (~40 actions)<br/>CRUD · approval · users · projects ·<br/>header-format · Feishu admin"]
        LOCK["LockService<br/>(write lock 30 s)"]
        POST --> GATES --> ROUTER
        ROUTER --> LOCK
    end

    subgraph Google["Google Workspace"]
        SS[("Google Sheets<br/>DB · Users · Projects · CashOnHand ·<br/>System_Config · Feishu_Mappings · Notification_Log")]
        DRV[("Google Drive<br/>(attachment folder)")]
    end

    FS[("Firebase Firestore<br/>sessions + shared cache<br/>(NOT source of truth)")]
    MAIL["MailApp<br/>(HTML e-mail)"]
    FEI["Feishu OpenAPI<br/>(tenant token, interactive cards)"]

    SVC -->|"HTTPS POST JSON<br/>{action, authKey, actorEmail, sessionToken, ...}"| POST
    ROUTER --> SS
    ROUTER --> DRV
    ROUTER -->|"session docs (REST)"| FS
    SVC -->|"session restore / shared cache"| FS
    ROUTER --> MAIL
    ROUTER --> FEI
    MAIL -->|"deep link ?feishu_action=approve|reject"| UI
    FEI -->|"deep link ?feishu_action=approve|reject"| UI
```

Architecture principles stated in `GATE_manual.md` (§1, "Prinsip Arsitektur"):

- Only the super admin authenticates with Google; all other users log in with email + password.
- The webhook is the source of truth: every write goes through it and is validated server-side.
- RBAC is enforced server-side, not only in the frontend.
- The spreadsheet is the main database; Firestore is only a cache for offline capability and speed.
- Every write carries an idempotency key to prevent duplicates.

---

## 2. Technology Stack

| Layer | Technology | Evidence |
|---|---|---|
| Frontend framework | React 19 (`react` / `react-dom` ^19.0.1) | `package.json` |
| Language | TypeScript ^7.0.2 (frontend); ES5-style JavaScript (backend, GAS runtime) | `package.json`; `webhook.gs`; `scripts/verify-hf-parity.ts` notes the backend mirror is ES5 |
| Build | Vite ^8.3.0 + `@vitejs/plugin-react` + `@tailwindcss/vite` (Tailwind CSS 4) | `package.json`, `vite.config.ts` |
| State | React `useState` / context (`LanguageProvider`); no Redux | `GATE_manual.md` §2; `src/App.tsx` (115 `useState` calls), `src/main.tsx` |
| Icons / UI | `lucide-react`, `motion` | `package.json` |
| PDF / QR | `jspdf`, `qrcode` | `package.json`; `src/services/pdfService.ts` |
| i18n | Custom in-house system, 3 languages: Indonesian, English, Chinese | `src/utils/i18n.tsx` (`Language = 'id' \| 'en' \| 'zh'`) |
| Backend | Google Apps Script Web App, single file `webhook.gs` | `webhook.gs` header (deploy guide), `GATE_manual.md` §13.1 |
| Primary database | Google Sheets (one spreadsheet, several tabs) | `webhook.gs` `getSpreadsheet()` / `getDbSheet()` |
| Cache / session store | Firebase Firestore (`firebase` ^12.19.0) | `package.json`; `src/services/firestoreService.ts`, `src/services/sessionService.ts` |
| File storage | Google Drive (attachment folder) | `webhook.gs` `DEFAULT_FOLDER_ID`, `upload_attachment` / `download_attachment` |
| Notifications | `MailApp.sendEmail` (HTML e-mail) + Feishu OpenAPI (bot messages / interactive cards) | `webhook.gs` §Feishu module (L5233–6694), `feSendEmailNotification_` |
| Auth | SHA-256 password hashing (client + server identical scheme) + shared secret (`GATE_SHARED_SECRET`) + 64-hex session tokens | `src/services/hashService.ts`; `webhook.gs` `hashPassword()`, `isAuthorized()`, `generateToken()` |
| Hosting | Static build (`dist/`) built and published by Google AI Studio at `gate-app.ai.studio` | `CHANGELOG.md` ("Rebuild + republish from AI Studio"); `src/utils/approvalLogHelper.ts` |

Declared but **not currently imported** anywhere in `src/`: `@google/genai` (present in `package.json` dependencies and in `metadata.json` as `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`; a grep of `src/` finds no import). `vite-plugin-pwa` is listed in `devDependencies` but is **not** registered in `vite.config.ts` (only `react()`, `tailwindcss()`, `generateVersionJson()` are active plugins) — the PWA plugin is a leftover dependency; `index.html` and `src/main.tsx` actively **unregister** service workers instead.

---

## 3. Frontend Architecture

### 3.1 Directory layout (`src/`)

- `src/main.tsx` — entry point: wraps `<App/>` in `StrictMode` + `LanguageProvider`; runs `purgeStaleWebhookCache()` and unregisters any lingering service workers on boot.
- `src/App.tsx` — the main application component (~8,200 lines, monolithic by design; see §3.2).
- `src/components/` — 24 UI components (see §3.3).
- `src/services/` — 19 service modules: all backend communication, caching, PDF, COA (chart of accounts) engine, etc. (see §3.4).
- `src/config/version.ts` — single source of truth for the app version (`export const VERSION = 'v3.17.8'`).
- `src/config/webhookConfig.ts` — canonical webhook endpoint configuration (see §3.5).
- `src/hooks/` — `useAutoSync` and `useLiveCache` (SWR-style data hooks, §3.6).
- `src/utils/` — formatters (IDR / dates), i18n, approval-log QR helper, receipt image scanner, image compressor.
- `src/types/index.ts` — shared TypeScript types (`Transaction`, `UserProfile`, `AppRole`, `SystemSettings`, `NewTransactionPayload`).
- `src/constants/logoData.ts`, `src/services/geotekindoWarnaLogoData.ts` — embedded logo assets.

### 3.2 `App.tsx` — main flow (by responsibility zone)

`App.tsx` is deliberately one large component. Its responsibilities, by area:

1. **Boot & deep links** — on mount it parses two URL schemes: the approval-log QR payload (`parseApprovalLogFromUrl()` from `src/utils/approvalLogHelper.ts`) and the Feishu/e-mail quick action `?feishu_action=approve|reject|view&txId=...&voucher=...` (state `feishuQuickAction`, with `clearFeishuQuickActionFromUrl()` cleaning the address bar). The quick-action target transaction is resolved with a `useMemo` lookup by `txId` or voucher number.
2. **Authentication & session** — login is handled by `LoginPage.tsx` (SHA-256 password verification via the webhook `login` action; authoritative profile comes from the Users sheet). On success, App stores the user profile + session token; a `mustChangePassword` flow forces a password change and re-login (`LoginPage.tsx` L91, L240–255). Session restore on reload goes through `sessionService.restoreSessionFromFirestore()` + server-side `validate_session`.
3. **Navigation** — a single `activeTab` state (a 13-value union: `dashboard`, `transaksi`, `tambah`, `approval`, `cash_on_hand`, `cetak`, `laporan`, `pengaturan`, `sheet_inspect`, `tanya_summary`, `kelola_user`, `setup_header`, `projects`). The sidebar is grouped (`navMainGroup` / `navFinanceGroup` / `navSystemGroup`); restricted tabs are rendered only for authorized roles, and a guard `useEffect` redirects to `dashboard` if the current tab becomes inaccessible (`kelola_user` needs user-management rights, `setup_header` / `sheet_inspect` need Super Admin, `projects` needs the project-scoping flag + Admin).
4. **Data loading & sync** — per-tab sync triggers on `activeTab` change; background reconnection handling (`window` `online` listener) pushes queued offline transactions (`pendingSyncCount`, `pushPendingTransactionsToSheets()`).
5. **Transaction workflows** — create (outflow with PPN/PPh child tax rows, inflow), edit, delete, single + bulk approval (L1 Site Manager → L2 Project Manager), print voucher (PDF via `pdfService`), reports, cash-on-hand, summary inquiry.
6. **Attachment preview** — Drive blob fetching with blob-URL lifecycle management (revoke on deselect).
7. **Render** — one large JSX tree switching on `activeTab` (L3551–6705), with modals for quick actions, approval log, profile, instructions, reset cache, etc.

### 3.3 Components (`src/components/`)

| Component | Responsibility |
|---|---|
| `LoginPage.tsx` (725 lines) | Login form; password login via webhook; forced password-change flow; Drive connection status |
| `GateSplashScreen.tsx` | Boot splash screen shown while the app initializes |
| `SummaryInquiryView.tsx` (1,344 lines) | Chat-style financial Q&A view; computes answers **locally** from permitted transactions (`filterSummaryPermittedTransactions()` — department access filter, exported and unit-tested); no external AI call in the current code |
| `UserManagementDashboard.tsx` (1,397 lines) | Admin user CRUD (via `update_user` / `create_user` webhook actions) |
| `DeptCashOnHandDashboard.tsx` (1,407 lines) | Department cash-on-hand overview (Dana Masuk / transfers vs. expenses) |
| `HeaderFormatSetupDashboard.tsx` (775 lines) | Super-admin sheet header audit & format apply (drives `inspect_header_setup` / `apply_header_format`) |
| `FeishuEmailAdminPanel.tsx` (1,089 lines) | Feishu + e-mail notification admin: 3 sub-tabs (config & connection test, account mapping, notification log) |
| `SettingsPanel.tsx` | Settings incl. active sessions, "logout all devices", version & data freshness |
| `VersionCheckBanner.tsx` | New-version banner / auto-reload (see §3.7) |
| `VersionFreshnessPanel.tsx` | Settings panel showing deployed version + last sync freshness, with a manual "check now" button |
| `PettyCashVoucherCard.tsx` | Printable voucher card rendering |
| `ApprovalLogModal.tsx` | Approval-log (QR-scanned) display modal |
| `ChangePasswordModal.tsx` | Password change dialog |
| `CreateProjectModal.tsx` | Super-admin project creation form (project scoping Phase 2, v3.17.2) |
| `ProjectAssignmentModal.tsx` | Assign projects to users (flag-gated project-scoping surface) |
| `ProjectSwitcher.tsx` | Project switcher (flag-gated surface 1) |
| `ProjectCashOnHandCard.tsx` | Per-project cash card (flag-gated surface 3) |
| `ProjectsList.tsx` | Project registry list (flag-gated surfaces 2 & 7) |
| `ReceiptScannerModal.tsx` | Receipt scanning: perspective warp, auto corner detection, deskew, filters, PDF export — all local canvas operations via `src/utils/imageScanner.ts` |
| `EditTransactionModal.tsx` | Transaction editing dialog |
| `DeleteConfirmationModal.tsx` | Delete confirmation dialog |
| `InstructionModal.tsx` | In-app instructions dialog |
| `UserProfileModal.tsx` | User profile dialog |
| `ResetCacheConfirmModal.tsx` | Confirmation for the whitelist-mode cache reset (v3.16.1) |
| `OfflineIndicator.tsx` | Offline status indicator |
| `BrandLogos.tsx` | Brand logo rendering |

### 3.4 Services (`src/services/`)

| Service | Role |
|---|---|
| `autoSyncService.ts` | Webhook URL/authKey accessors, `APPS_SCRIPT_WEBHOOK_CODE` (embeds `webhook.gs` raw for reference), `pushPendingTransactionsToSheets()` (offline queue flush), `buildRowValuesFromHeaders()` (header-name → column mapping used on writes) |
| `webhookReadService.ts` | Generic webhook read client (`callWebhookActionRaw`, `fetchUsersViaWebhook`, `fetchSheetViaWebhook`, `fetchTransactionsViaWebhook`, `verifyGoogleEmailIsAdmin`) |
| `unifiedSheetSyncService.ts` | Orchestrates full/partial syncs (`autoSyncAllConnectedSheetData`, `syncCashOnHandOnly`, `syncProjectsOnly`, `syncUsersOnly`, `syncTransactionsOnly`) |
| `transactionService.ts` | Core transaction domain logic: numbering (`getNextGlobalNoUrut`, `generateProjectVoucherNo`), voucher normalization, tax child rows (`findTaxChildRow`, `detectWhtArticleName`, `resolveTaxPercentage`), CRUD against local cache, approval processing, pending-sync queue |
| `sessionService.ts` | Local session storage (`gate_session_v314`), session token for webhook calls, Firestore session restore, login log / active session list / revocation |
| `firestoreService.ts` | Firestore client: shared workspace doc, transaction cloud cache, quota-exhaustion cooldown (`gate_firestore_quota_cooldown_v1`) |
| `auth.ts` | Firebase app init, Google (GIS) sign-in for the Drive connection, shared Drive session persistence |
| `passwordService.ts` | Password verification helpers |
| `hashService.ts` | SHA-256 helpers; the GATE password scheme `hex(SHA-256(lowercase_email + ':' + password))`, deliberately duplicated with `webhook.gs` `hashPassword()` (both sides must change together — noted in code comments) |
| `headerFormatService.ts` | Header-format engine: `DB_STANDARD_FIELDS`, `USERS_STANDARD_FIELDS`, `matchAndBuildColumnLayout()`, inspect/apply via webhook (see §5.2) |
| `cashOnHandService.ts` | Department cash-on-hand domain logic (department normalization, ownership, overview calculation) |
| `coaEngine.ts` | Chart-of-accounts categories, description templates, category mapping |
| `sheetInspector.ts` | Sheet audit + the Gviz read fallback (`fetchSheetViaGviz`), sync-back of approved transactions, voucher number fixing |
| `projectService.ts` / `projectScopingService.ts` | Project registry reads; project-scoping flag, access checks, project creation |
| `driveService.ts` | Attachment upload to Drive (via webhook; falls back to a local mock reference when no OAuth token) |
| `feishuService.ts` | Feishu admin API client (admin data, save config, upsert mapping, auto open-ID lookup, test notification) |
| `pdfService.ts` | Voucher PDF generation (jsPDF + QR) |
| `dataReconciler.ts` | Anti-flicker reconciliation: `stableContentHash()` gating so identical refetches don't re-render |
| `attachmentStorage.ts`, `projectScopingService.ts`, `sheetInspector.ts`, `geotekindoWarnaLogoData.ts` | Attachment metadata storage; project scoping; sheet inspection; logo asset |

### 3.5 Webhook endpoint configuration (`src/config/webhookConfig.ts`)

The production GAS URL and shared secret are **embedded as constants** (`PRODUCTION_CANONICAL_URL`, `PRODUCTION_CANONICAL_SECRET`), making fresh browsers / incognito windows / mobile devices immediately LIVE with zero setup (this design followed Firestore quota-exhaustion outages — see §8). Key mechanisms:

- `sanitizeWebhookUrl()` always returns the canonical URL; `assertCanonicalWebhookUrl()` throws fail-loud if any code path ever resurrects a foreign URL (v3.15.10 hardening).
- `purgeStaleWebhookCache()` self-heals `localStorage` overrides on boot.
- `resetAllLocalCacheAndReload()` — one-click cache reset in **whitelist mode** (`CACHE_KEYS_TO_CLEAR`): only rebuildable cache keys are removed; business data, sessions, Drive connection, and preferences survive (v3.16.1; previously a nuclear `localStorage.clear()`).
- `reloadWithCacheBypass()` appends a `_v=<timestamp>` query param to defeat aggressive mobile/ISP/CDN HTML caches.

### 3.6 State management

No external state library. The pattern is:

- Component state via `useState`/`useMemo`/`useRef` (115 `useState` calls in `App.tsx` alone); language via React context (`LanguageProvider`).
- Persistence in `localStorage` under versioned keys, e.g. `gate_petty_cash_transactions_v40_clean` (transactions incl. `pending_sync` offline queue), `gate_petty_cash_settings_v40` (settings), `gate_session_v314` / `gate_active_user_v1` (session), `gate_petty_cash_lang` (language).
- SWR-style freshness: `useAutoSync` (immediate render from cache + background revalidation, default 12 s interval) and `useLiveCache` (cache-keyed TTL revalidation), combined with `dataReconciler.stableContentHash()` to avoid UI flicker when fresh data equals cached data.

### 3.7 Version check mechanism

Pipeline: `src/config/version.ts` (`VERSION`) → `vite.config.ts` plugin `generateVersionJson()` writes `public/version.json` (`{version, buildTime}`) **at every build/dev start** (the file is generated, not committed) → `src/components/VersionCheckBanner.tsx` fetches `/version.json` with `cache: 'no-store'` on mount and on window focus (throttled to 1 check/minute) and compares against the compiled-in `VERSION` with a numeric tuple compare (`compareVersions()`).

The decision is a pure, unit-tested function `decideVersionAction(remote, current, autoReloadAlreadyDone)`:

- `auto-reload` — remote strictly newer and this tab has not yet auto-reloaded for it → reload once (self-update on access). Guard: `sessionStorage` key `gate_auto_reloaded_<version>` allows at most one auto-reload per tab per version.
- `banner` — still on the old bundle after that one reload → dismissible manual banner (infinite-loop guard).
- `none` — same version, rollback (remote older), or unknown/unparseable version → never reload.

Dismissal persists under `localStorage` key `gate_dismissed_version`. `VersionFreshnessPanel`'s "Periksa Sekarang" button dispatches `FORCE_VERSION_CHECK_EVENT`, which the banner handles with the same decision flow, bypassing the 60 s throttle. Tested in `scripts/verify-dana-masuk-fix.ts` sections [10]–[11].

---

## 4. Backend Architecture (`webhook.gs`)

A single ~6,700-line ES5-style Apps Script file, deployed as a Web App ("Execute as: Me (super admin)", "Who has access: Anyone" — deploy guide in the file header and `GATE_manual.md` §13.1). Note: the header comment still says `VERSION: v3.15.10` while the repo is v3.17.8 — the comment was not updated in later releases; `src/config/version.ts` is the version source of truth.

### 4.1 Request entry and action routing

- `doGet(e)` — health check (`ping`/`status`) plus a CSRF guard: GET may only run read-only actions (`ping`, `test`, `status`, `get_headers`, `get_transactions`, `read_transactions`, `read`, `list`, `inspect_header_setup`); everything else is rejected with "use POST".
- `doPost(e)` — global rate limit (300 requests/minute via `CacheService`), JSON parse, then `handlePayload(data)`.
- `handlePayload(data)` — the action router. Before dispatching, every request passes a layered gate chain (in order):

  1. **Self-authenticating public actions**: `login` and `change_password` (no authKey; the user proves identity with the old password hash; per-email rate limit: 10 attempts / 10 minutes via `checkLoginRateLimit()`).
  2. **Session actions with individual gates**: `validate_session` (self-only), `revoke_all_user_sessions` (self-only), `revoke_user_session` (ADMIN + live session), `get_login_log`, `get_active_session_list`, plus `download_attachment` (any known user; IDOR-protected — the file must live in the authorized attachment folder `DEFAULT_FOLDER_ID`, max 20 MB preview), `update_user` (ADMIN + session), `create_project` (Super Admin + session), `create_user` (Super Admin or project ADMIN + session).
  3. **Shared-secret auth**: only `ping`/`test`/`status` are public; everything else requires `authKey` matching `GATE_SHARED_SECRET` from Script Properties, compared with the constant-time `timingSafeEqual()`. Fail-closed when the secret is not configured.
  4. **Server-side RBAC**: `getActorRole()` reads the role from the Users sheet (the client-sent role is never trusted), then `checkRbac()` enforces the action matrix (`RBAC_READ_ACTIONS`, `RBAC_CREATE_ACTIONS`, `RBAC_ADMIN_ACTIONS`, plus `checkUpdateRbac()` for updates). Unknown email → all non-public actions denied (fail-closed). Bootstrap rule: if the Users sheet has no ADMIN at all, the first registered user is auto-promoted to ADMIN (deliberate anti-lockout, documented in `GATE_manual.md`).
  5. **Session gate**: actions in `SESSION_REQUIRED_ACTIONS` (all write/money actions: `upload_attachment`, `append_transaction`, `batch_append`, `update_transaction`, `delete_transaction`, `init_cash_on_hand`, `add_cash_on_hand`, `migrate_passwords`, `apply_header_format`, `batch_update_transactions`, `sync_users`, `create_sheet_tab`, `list_drive_folder`, `get_feishu_admin_data`, `save_feishu_config`, `upsert_feishu_mapping`, `lookup_feishu_open_id`, `test_feishu_notify`) additionally require a valid live session token via `requireValidSession_()` (64-hex token matched against the caller's email; an authorized fallback exists for the case where token issuance previously failed — the caller must still pass authKey + be an active Users-sheet member).
  6. **Request-level idempotency**: responses are cached in `CacheService` under `IDEMP_<key>` — success TTL 6 h, failure TTL 5 min — so instant retries return the stored response instead of re-executing.

  Routed action groups (≈40 actions total): connection (`ping`/`test`), reads (`get_headers`, `get_transactions`/`read_transactions`/`read`/`list`, `read_users` — password columns stripped server-side via `isSecretPasswordHeader_()`, `read_sheet`, `list_projects`, `inspect_header_setup`, `get_cash_on_hand`/`read_cash_on_hand`), writes (`append_transaction`/`batch_append`, `update_transaction`, `batch_update_transactions`, `delete_transaction`, `fix_voucher_numbers`, `add_cash_on_hand`, `init_cash_on_hand`, `create_sheet_tab`, `sync_users`, `apply_header_format`), attachments (`upload_attachment`, `download_attachment`), Drive (`list_drive_folder`), user/session management (`update_user`, `create_user`, `migrate_passwords`, `reset_all_passwords`, session actions above), Feishu admin (`get_feishu_admin_data`, `save_feishu_config`, `upsert_feishu_mapping`, `lookup_feishu_open_id`, `test_feishu_notify`).

### 4.2 Business rules enforced server-side

- **Status transition machine** — `STATUS_TRANSITIONS_` + `isValidStatusTransition_(from, to, role)` define the approval ladder (PENDING_SM → PENDING_PM → APPROVED, REJECT_SM / REJECT_PM), checked on every status write.
- **Self-approval block** — `checkSelfApproval()` prevents an actor from approving their own transaction.
- **Server-side running balance** — `recomputeBalance()` (v3.10.0): the client never writes the balance; the server recomputes it.
- **Entity-level anti-duplication** — on append, the whole TX_ID column is read once into a map; a re-sent TX_ID becomes an update/skip instead of a duplicate row (protects against retries, double-clicks, auto-sync replays). CashOnHand entries are de-duplicated by NO_ORDER.
- **Password hygiene** — passwords stored as SHA-256 hashes; defaults (`GEOTEKINDO!` / super-admin default) exist for reset flows; `migrate_passwords` / `reset_all_passwords` are ADMIN-only and lock-protected; `runMigrationNow()` / `runResetAllPasswordsNow()` are manual one-shot entry points for the Apps Script editor.
- **Project scoping** (v3.16.x–v3.17.x, flag-gated by `PROJECT_SCOPING_ENABLED` in System_Config) — `evaluateProjectWriteScope_`, `checkProjectWriteScope_`, `getTransactionReadScope_`, `userHasProjectAccess()` restrict visibility/writes per project; Super Admin emails come from System_Config (`DEFAULT_SUPER_ADMIN_EMAILS` fallback).

### 4.3 Batch read/write pattern

All sheet IO is whole-range batched — one `getValues()` per read region, one `setValues()` per write region; per-cell loops are explicitly avoided. Examples: `read_users` reads header + all data rows in two calls; append reads the TX_ID column once; header-format apply computes the full layout in memory before writing; v3.17.8 replaced per-cell Feishu config writes (~15 writes/save) with a single `getValues()` → in-memory update → single `setValues()`. Undefined/null cell values are sanitized to `''` before `setValues()` to prevent exceptions.

### 4.4 Concurrency (LockService)

- The entire write section of `handlePayload` runs under `LockService.getScriptLock().waitLock(30000)` (30 s; L4099). Lock timeout returns a clear "server busy, retry" error.
- `tryAcquireLock_(timeoutMs)` / `releaseLock_()` — short-timeout `tryLock` wrapper used for `reset_all_passwords` (5 s).
- `withScriptLock_(fn, timeoutMs)` — guaranteed-release wrapper (try/finally) used by project-scoping writes.

### 4.5 Configuration

All environment-specific values are read from Apps Script **Script Properties** with code-level fallbacks: `SPREADSHEET_ID`, `DRIVE_FOLDER_ID`, `GATE_SHARED_SECRET`, `FIRESTORE_PROJECT_ID`, `FIRESTORE_DATABASE_ID`, `FEISHU_APP_ID`, `FEISHU_APP_SECRET`. Runtime feature switches live in the `System_Config` sheet (see §5.1), readable/writable via `getSystemConfigValue_` / `setSystemConfigValue_`.

---

## 5. Data Model

### 5.1 Sheets (tabs) in the Google Spreadsheet

Determined from code (`getSheetByName` / `insertSheet` call sites):

| Tab | Purpose | Evidence |
|---|---|---|
| **DB** (transaction database) | All petty-cash transactions, one row per transaction, including tax child rows (`<voucher>_VAT`, `<voucher>_WHT`) | `getDbSheet()` — resolves a client-supplied tab name, else tries `db/DB/Db/transaksi/Transaksi/database/Database`, else the first sheet |
| **Users** | Accounts: email, name, role, project, password hash, preferred language, department, status | `webhook.gs` (many call sites); `HF_USERS_STANDARD_FIELDS` |
| **Projects** | Project registry: `PROJECT_CODE, PROJECT_NAME, SITE, STATUS, PROJECT_ADMIN_EMAIL, CREATED_AT, CREATED_BY` | `PROJECTS_TAB_HEADER`; `ensureProjectsSheet_()` auto-creates |
| **CashOnHand** | Department cash-on-hand ledger: `SOURCE, DEPARTMENT, TRANSFER, EXPENSE, Date, MONTH, Year, DETAIL, PIC, NO_ORDER` | `init_cash_on_hand` / `add_cash_on_hand` (default tab name `CashOnHand`, legacy aliases recognized on read) |
| **System_Config** | Key-value runtime config: feature switches (`PROJECT_SCOPING_ENABLED`, `FEISHU_NOTIFY_ENABLED`, `EMAIL_NOTIFY_ENABLED`, `FEISHU_CARD_MODE`), `GATE_APP_URL`, `FEISHU_ACCOUNTANT_EMAIL`, super-admin emails | `ensureSystemConfigSheet_()`, `getSystemConfigValue_()` (legacy fallback tab `COA`) |
| **Feishu_Mappings** | GATE email → Feishu identity mapping: `GATE_Email, Feishu_Open_ID, Feishu_User_ID, Feishu_Name, Feishu_Email, Mapping_Status, Notify_Enabled, Last_Synced_At, Created_At, Created_By` | `FEISHU_MAPPINGS_HEADER`; `ensureFeishuSheets_()` auto-creates |
| **Notification_Log** | Notification audit + idempotency store: `idempotency_key, voucher_no, status, recipient_email, sent_at, feishu_message_id, success, error` | `FEISHU_LOG_HEADER`; auto-created |

Firestore collections (cache/session layer, per `firestore.rules` + `firebase-blueprint.json`): `system_config`, `shared_workspace`, `transactions`, `users`, and `users/{email}/sessions/{sessionId}` for persistent login sessions.

### 5.2 Header-format mechanism and frontend↔backend parity

Sheet headers are **name-keyed, not position-keyed**. Both sides carry the same standard-field catalogue:

- Frontend: `DB_STANDARD_FIELDS` (27 keys: `DATE, FROM_TO, COST_CODE, DESCRIPTION, RECEIVED_IDR, PAID_IDR, BALANCE, VOUCHER_NO, INV_NO, ATTACHMENT_IDS, ATTACHMENT_URLS, PIC, DEPT, TYPE, NO_URUT, APPROVAL_SM, SM_APPROVE_TIME, APPROVAL_PM, PM_APPROVE_TIME, STATUS, CREATED_BY, PROJECT_SITE_ID, TX_ID, FLOW, SIMPLIFIED_CATEGORY, WHT_NUMBER, PPN_NUMBER`) and `USERS_STANDARD_FIELDS` in `src/services/headerFormatService.ts`, with `matchAndBuildColumnLayout()` computing a layout of statuses (MATCH / TITLE_UPDATE / CUSTOM_FIELD / missing → fill first empty slot, else append).
- Backend: the ES5 mirror `HF_DB_STANDARD_FIELDS` / `HF_USERS_STANDARD_FIELDS` and `hfMatchAndBuildLayout_()` in `webhook.gs`; applied by `handleApplyHeaderFormat()` → `hfApplyToSheet_()`; audited by `handleInspectHeaderSetup()`. Alias matching (`HEADER_ALIASES`, `matchHeaderIndex()`) tolerates Indonesian/English header variants.
- **Parity proof**: `scripts/verify-hf-parity.ts` loads `webhook.gs` raw (via the `gs-raw-loader.mjs` Node loader shim), evaluates the backend layout function in a Node VM, and asserts byte-identical layouts against the frontend implementation across three scenarios (exact shuffled headers; casing/whitespace/alias/custom/empty-slot/missing mixes; Users-sheet legacy alias + custom + missing). This guarantees the client-computed "blind apply" path and the server-side fallback cannot diverge.

---

## 6. Notification Subsystem

Added in v3.17.6 (outbound Feishu bot) and v3.17.7 (interactive cards + internal e-mail + admin panel). Per project context, the Feishu channel is **newly added and not yet enabled in production** — activation requires `FEISHU_APP_ID` / `FEISHU_APP_SECRET` in Script Properties and populated `Feishu_Mappings` (`CHANGELOG.md` v3.17.6 deploy note). The code defaults both switches to ON (`FEISHU_NOTIFY_ENABLED` / `EMAIL_NOTIFY_ENABLED` default `'ON'` unless set to `'OFF'` in System_Config); the actual production state is **Unverified** from the repo (credentials live outside the repo).

### 6.1 E-mail channel (MailApp)

`feSendEmailNotification_()` builds a corporate HTML e-mail (`[GATE]` subject prefix, sender name "GATE Geotekindo Notification", navy `#00204A` header) with project, voucher number, amount, vendor, description, and action buttons. For approver recipients, Approve / Reject / Open buttons are deep links built by `feBuildActionUrl_()`: `?feishu_action=approve|reject|view&txId=...&voucher=...` against `GATE_APP_URL` (from System_Config). Sent via `MailApp.sendEmail()`.

### 6.2 Feishu channel

- **Auth**: `feGetTenantToken_()` fetches a `tenant_access_token` from `https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal` and caches it in `CacheService` for **6,600 seconds** (110 min, safely below Feishu's 2-hour TTL).
- **Sending**: `feSendInteractiveOrText_()` posts to `/open-apis/im/v1/messages?receive_id_type=open_id` with `msg_type: 'interactive'` (card built by `feBuildInteractiveCard_()`); falls back to plain text when `FEISHU_CARD_MODE=TEXT` or card sending fails.
- **Open-ID lookup**: `handleLookupFeishuOpenId_()` calls `/open-apis/contact/v3/users/batch_get_id?user_id_type=open_id` (max 50 e-mails/mobiles per request) and writes matches into `Feishu_Mappings`; exposed to the frontend as `lookup_feishu_open_id` (`feishuService.autoLookupFeishuOpenIds()`), bulk or per-row from the admin panel.
- **Recipient resolution**: Users sheet (role + project, status ACTIVE) → `Feishu_Mappings` (email → open_id, `Mapping_Status=ACTIVE`, `Notify_Enabled=TRUE`); cross-project or inactive recipients are skipped; project filtering reuses the RBAC `userHasProjectAccess()`.
- **Idempotency & audit**: per-channel keys `feishu_notify:{voucherNo}:{status}:{recipientEmail}` and `email_notify:{...}`; pre-send reads all successful keys from `Notification_Log` in one batch; every attempt (sent/skipped/error) appends one log row in batch. Success flags are explicit `'TRUE'`/`'FALSE'` strings.
- **Fault tolerance**: the whole module is fire-and-forget — empty credentials or API failures are logged (`Logger.log`) and never block the main flow.
- **Trigger events (5)**: new submission → SITE_MANAGER; SM approve (`PENDING_SM→PENDING_PM`) → PROJECT_MANAGER; PM approve (`PENDING_PM→APPROVED`) → Maker + accountant (`FEISHU_ACCOUNTANT_EMAIL`); SM reject (`REJECT_SM`) → Maker; PM reject (`REJECT_PM`) → Maker. Wired in `append`/`batch_append` (L4412), `update_transaction` (L4560), and `batch_update_transactions` (L4806).
- **Deep-link quick action**: the SPA parses `?feishu_action=approve|reject|view` on load and opens a quick-action modal for the resolved transaction (`App.tsx` L600–660).

---

## 7. Deployment & Build

**Current chain (as evidenced by `CHANGELOG.md` + `src/utils/approvalLogHelper.ts`):**

1. Source lives in the **GitHub repository**; developers hand patches to the release owner, who pushes (devs do not push directly).
2. The release owner pulls the repo into **Google AI Studio**, which builds (`vite build` → `dist/`) and publishes the static bundle to **`https://gate-app.ai.studio`** (`PUBLIC_SHARED_APP_URL`). `CHANGELOG.md` repeatedly instructs "Rebuild + republish from AI Studio" for frontend-only releases. (`metadata.json` declares the AI Studio app; its dev-server quirks — `DISABLE_HMR`, `no-store` headers — are encoded in `vite.config.ts`.)
3. The **GAS backend is deployed separately by the user**: paste `webhook.gs` into the spreadsheet-bound Apps Script project, set Script Properties, then Deploy → Manage deployments → New version. Updating an existing deployment keeps the `/exec` URL stable, so the frontend never needs reconfiguration (`GATE_manual.md` §13.1/§17.3, `webhook.gs` header).
4. `appsscript.json` exists **only inside the GAS project, not in this repository** (verified: no such file in the snapshot). `GATE_manual.md` §17.3 requires adding the Firestore `datastore` scope there for the session feature.
5. **Post-deploy refresh**: since v3.15.8, open tabs self-update (auto-reload once via `VersionCheckBanner`). Devices still on ≤ v3.15.7 need **one last manual hard refresh (Ctrl+Shift+R)** or Settings → Reset Cache to receive the auto-update mechanism (`CHANGELOG.md` v3.15.8 migration note). Additionally, `index.html` purges service workers + Cache API storage on every load.

**Inert / legacy files in the repo** (verified by reading): `vercel.json` (cache headers + SPA rewrite) and `public/_redirects` (Netlify-style SPA fallback) belong to earlier/alternative static-hosting setups — no Vercel/Netlify deploy is part of the current chain; `GATE_manual.md` §13.2 still mentions "Vercel / Firebase / Netlify" generically, which is older guidance superseded by the AI Studio chain **[inferred from CHANGELOG + project history]**.

---

## 8. Technical Decisions & Constraints

### 8.1 Why Google Apps Script + Google Sheets

- **[inferred — CHANGELOG.md]** Firestore free-tier daily quota exhaustion caused fresh devices / incognito windows to fail reading config, cascading into MAINTENANCE status and blocked logins. The fix was to make the GAS webhook the single canonical backend with its URL/secret embedded in the bundle — zero external quota, zero setup (v3.14.x series, `webhookConfig.ts` header comments).
- **Stated in `GATE_manual.md` §1**: the spreadsheet is the financial source of truth; Firestore is only a cache/bridge; the webhook is the security gatekeeper (authKey + server-side RBAC + SHA-256 verification); only the super admin needs Google authentication.
- **[inferred]** Sheets give finance staff a directly inspectable/auditable database and require no separate database infrastructure — consistent with the "spreadsheet = main database" principle and the manual's deploy guide targeting a single container spreadsheet.

### 8.2 GAS platform constraints and mitigations

- Apps Script Web Apps have a per-execution time limit (commonly 6 minutes) and daily service quotas (UrlFetch, MailApp, Cache, Lock). **The 6-minute figure itself is not referenced anywhere in the repo — Unverified in-repo; stated here as a platform-known constraint.** The repo's mitigations are visible in code: whole-range batch IO (§4.3), `CacheService` idempotency + rate limiting (300/min global, 100/min per authKey, 10 logins / 10 min / email), `LockService` write serialization, Feishu token caching (6,600 s), and client-side timeouts (`AbortController` 6.5 s on login, 5 s on session validation, 2–2.5 s on Firestore fallback reads — v3.15.4) so a slow GAS queue never hangs the UI.
- External calls use `UrlFetchApp` with `muteHttpExceptions`; Firestore is accessed from GAS via its REST API (`_fsFetch_` against `firestore.googleapis.com/v1`).

### 8.3 Firebase files — actual status

| File | Status | Evidence |
|---|---|---|
| `firebase-applet-config.json` | **Active** — imported by `src/services/auth.ts`, `firestoreService.ts`, `sessionService.ts` to initialize the Firebase app (project `brave-synthesis-2mn89`, Firestore DB `ai-studio-gate-...`) | import statements |
| `firestore.rules` | **Active (deploy artifact)** — the security-rules source that must be published via Firebase Console; v3.14.3 closed client writes (`allow write: if false`) for `system_config`, `shared_workspace`, `transactions`, `users`; session subcollection readable anonymously for pre-login restore, authoritative token validation done server-side by `validate_session` | file header comments; `GATE_manual.md` §17.3 step 4 |
| `firebase-blueprint.json` | **Planning blueprint, not executed code** — AI Studio-style entity/schema description (`SystemConfig`, `Transaction`) used to scaffold the Firestore model; nothing imports it | grep: no imports; file content is a schema document |
| `vercel.json` | **Inert legacy** — no Vercel deployment in the current chain | §7 |
| `vite-plugin-pwa` (devDependency) | **Installed but not wired** — absent from `vite.config.ts` plugins; service workers are actively unregistered at runtime | `vite.config.ts`, `index.html`, `src/main.tsx` |

### 8.4 Security posture (from code + `GATE_manual.md` §14.1)

Fixed historically: public Gviz read of Users (P0, v3.11.1 — webhook-first, Gviz read-only fallback), hardcoded SUPER_ADMIN backdoor (removed v3.9.0), self-approval (blocked v3.10.0), client-trusted balance (server-side recompute v3.10.0), anonymous Firestore writes (closed v3.14.3), password hashes shipped to browsers (stripped server-side v3.14.4), session-less admin actions (session gate v3.14.4 / v3.17.8). Known-accepted: authKey stored in `localStorage` (XSS risk, documented as Known in §14.1).

---

## 9. Auxiliary Scripts (`scripts/`)

| Script | Purpose |
|---|---|
| `verify-hf-parity.ts` (210 lines) | Proves frontend `matchAndBuildColumnLayout` and backend `hfMatchAndBuildLayout_` produce byte-identical header layouts (3 scenario sections). Run: `npx tsx --loader ./scripts/gs-raw-loader.mjs scripts/verify-hf-parity.ts` |
| `verify-wht-pdf-fix.ts` (290 lines) | Unit tests for WHT (PPh) article detection — false-positive guard for numbers in descriptions ("tgl 21" must not flip PPh 23 → PPh 21), fractional rate resolution (2.5%), IDR rounding tolerance, voucher normalization, tax-child-row lookup |
| `smoke-test-crud.ts` (557 lines) | End-to-end CRUD smoke test: inflow/outflow creation with PPN/PPh child rows, sequential `NO_URUT`, voucher cascade on update, L1→L2 approval, bulk approval, cascading delete, header-row mapping, print-voucher integrity. Wired as `npm run test:smoke` |
| `verify-dana-masuk-fix.ts` (642 lines) | Regression suite for v3.15.6–v3.15.8: DeptCashOnHand "Dana Masuk Rp 0" ownership fix, data-reconciliation anti-flicker gate, SummaryInquiryView department access predicate, `decideVersionAction` auto-reload logic, VersionFreshnessPanel helpers |
| `gs-raw-loader.mjs` (23 lines) | Node loader shim enabling Vite-style `?raw` imports of `webhook.gs` inside the test scripts (test-only, not used by the app build) |
| `build_official_gate_logo.py` (324 lines) | Generates the official GATE logo PNG from an inline SVG (sapphire metallic gradients) into `public/` |
| `generate_logos.py` (138 lines) / `generate_all_pngs.py` (156 lines) | Generate the Geotekindo / Geoharbour brand PNGs (color & monochrome variants) from inline SVGs into `public/` |

---

## 10. Known Gaps / Unverified Items

- **Feishu production enablement** — code is complete and defaults ON, but activation depends on Script Properties credentials + mappings outside the repo. Unverified.
- **Deployed backend version parity** — whether the GAS project currently runs exactly this `webhook.gs` cannot be verified from the repo (the header comment still says v3.15.10). Unverified.
- **`appsscript.json` contents** — lives only in the GAS project; not in the repo. Unverified.
- **GAS 6-minute execution limit** — not referenced in the repo; included in §8.2 as a platform-known constraint, not a repo fact.
- **`@google/genai`** — declared dependency + AI Studio capability flag, but no code imports it in `src/`; any AI-assistant feature using it is not present in this snapshot.
- The manual's §13.2 (static hosting "Vercel / Firebase / Netlify") and §2 (i18n "Indonesia, English") are **stale** relative to the code (actual chain: AI Studio; actual languages: id/en/zh) — the code is authoritative.

---

*Prepared from the repository snapshot at commit `acfe845b` (v3.17.8). All line numbers refer to the snapshot files.*
