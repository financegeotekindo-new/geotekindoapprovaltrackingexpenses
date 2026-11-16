# GATE — Agent Rulebook

> **For AI coding agents working on the GATE repository.**
> Current version at time of writing: **v3.17.8** (HEAD `acfe845b`)
> Last updated: 2026-11-15

---

## 1. Project Overview & Repository Map

### What is GATE?

**GATE** (Geotekindo Approval Tracking Expenses) is an internal petty-cash approval tracking application for PT Geotekindo (Indonesia). Employees submit expense vouchers (Kas Keluar / Kas Masuk), which flow through a two-level approval chain: **Site Manager (SM)** → **Project Manager (PM)**. The system tracks cash-on-hand per department and per project, generates printable PDF vouchers, supports withholding tax (PPh 21/23/4(2)) and VAT (PPN) calculations, and stores everything in Google Sheets.

### Technology Stack

| Layer | Technology | Notes |
|---|---|---|
| **Frontend** | React 19 + TypeScript + Vite 8 | SPA, PWA via `vite-plugin-pwa`, Tailwind CSS 4 |
| **State** | React `useState` + `useContext` + `localStorage` cache | No Redux. Firestore is optional cache (see `firestoreService.ts`) |
| **Backend** | Google Apps Script (`webhook.gs`, ~6,694 lines) | Runs as Web App deployed from Apps Script; all logic in a single `.gs` file |
| **Primary Database** | Google Sheets | Spreadsheet is the source of truth. Multiple tabs: DB (transactions), Users, CashOnHand, System_Config, Projects, Feishu_Mappings, Notification_Log |
| **File Storage** | Google Drive | Receipt attachments stored in Drive folders |
| **Notifications** | MailApp (email) + Feishu Bot (IM) | Feishu integration is new (v3.17.6+), controlled by feature flags in System_Config |
| **Build & Deploy** | GitHub → Google AI Studio → `https://gate-app.ai.studio` | GAS backend is deployed separately by the user via Apps Script editor |
| **i18n** | Custom system (`src/utils/i18n.tsx`) | Bahasa Indonesia + English |

### Repository Map

```
├── webhook.gs                      # Google Apps Script backend (6,694 lines) — ALL backend logic
├── src/
│   ├── main.tsx                    # React entry point
│   ├── App.tsx                     # Main app shell — form state, approval flow, routing
│   ├── index.css                   # Global styles (Tailwind + custom)
│   ├── config/
│   │   ├── version.ts              # ⚠️ Single source of truth for app version (e.g. 'v3.17.8')
│   │   └── webhookConfig.ts        # Webhook URL / authKey management
│   ├── components/                 # React components (20+ files)
│   │   ├── LoginPage.tsx           # Login screen
│   │   ├── PettyCashVoucherCard.tsx # Voucher card display
│   │   ├── EditTransactionModal.tsx # Edit transaction modal
│   │   ├── UserManagementDashboard.tsx # Admin: user list + roles
│   │   ├── FeishuEmailAdminPanel.tsx  # Admin: Feishu + email config (v3.17.7+)
│   │   ├── HeaderFormatSetupDashboard.tsx # Admin: standardize sheet headers
│   │   ├── DeptCashOnHandDashboard.tsx  # Department cash overview
│   │   ├── SummaryInquiryView.tsx  # Summary / reporting view
│   │   ├── VersionCheckBanner.tsx  # Auto-detect new build + prompt reload
│   │   └── ...
│   ├── services/                   # Business logic services
│   │   ├── transactionService.ts   # Core: CRUD, approval flow, tax calculation
│   │   ├── webhookReadService.ts   # HTTP POST client → webhook.gs (read + write actions)
│   │   ├── autoSyncService.ts      # Sync local cache ↔ Sheets via webhook
│   │   ├── headerFormatService.ts  # Column layout matching + standardization (frontend)
│   │   ├── cashOnHandService.ts    # Cash-on-hand calculations
│   │   ├── feishuService.ts        # Feishu bot integration client
│   │   ├── pdfService.ts           # jsPDF voucher generation
│   │   ├── passwordService.ts      # SHA-256 password hashing (client-side)
│   │   ├── sessionService.ts       # Session token management
│   │   ├── hashService.ts          # Hash utilities
│   │   ├── driveService.ts         # Google Drive attachment operations
│   │   ├── firestoreService.ts     # Firestore cache (optional / fallback)
│   │   ├── projectService.ts       # Project operations
│   │   ├── projectScopingService.ts # Multi-project scoping (v3.17.2+)
│   │   ├── coaEngine.ts            # Chart of Accounts engine
│   │   ├── dataReconciler.ts       # Reconcile local vs remote data
│   │   ├── sheetInspector.ts       # Parse + inspect sheet data
│   │   └── attachmentStorage.ts    # Attachment storage abstraction
│   ├── hooks/
│   │   ├── useAutoSync.ts          # Auto-sync hook
│   │   └── useLiveCache.ts         # Live cache hook
│   ├── types/
│   │   └── index.ts                # TypeScript types: Transaction, UserProfile, etc.
│   ├── utils/
│   │   ├── formatters.ts           # Number/date/currency formatters
│   │   ├── i18n.tsx                # Internationalization
│   │   ├── imageCompressor.ts      # Image compression for receipts
│   │   ├── imageScanner.ts         # Receipt scanner / document detection
│   │   └── approvalLogHelper.ts    # Approval log helpers
│   └── constants/
│       └── logoData.ts             # Logo asset data
├── scripts/
│   ├── verify-hf-parity.ts         # ✅ QA: header-format layout parity (frontend ↔ backend)
│   ├── smoke-test-crud.ts          # ✅ QA: CRUD + approval flow smoke test
│   ├── verify-dana-masuk-fix.ts    # ✅ QA: cash-on-hand "Dana Masuk" verification
│   ├── verify-wht-pdf-fix.ts       # ✅ QA: WHT article name on PDF verification
│   ├── gs-raw-loader.mjs           # Vite/Rollup loader for raw .gs imports
│   ├── generate_logos.py           # Logo generation (Python)
│   ├── generate_all_pngs.py        # PNG batch generation
│   └── build_official_gate_logo.py # Official GATE logo builder
├── public/
│   ├── logogate.png                # GATE logo
│   ├── geotekindowarna.png         # Geotekindo logo (color)
│   ├── geoharbourwarna.png         # Geoharbour logo (color)
│   └── _redirects                  # SPA redirect config
├── CHANGELOG.md                    # ⚠️ Version history — every change gets an entry
├── GATE_manual.md                  # Full technical manual (Bahasa Indonesia)
├── package.json                    # Dependencies + scripts
├── tsconfig.json                   # TypeScript config (noEmit, ES2022 target)
├── vite.config.ts                  # Vite config + version.json generator plugin
├── index.html                      # HTML entry point
├── .github/workflows/
│   └── pr-check.yml                # CI: bun install + build + test on PR to main
├── .env.example                    # Environment variable template
└── firebase-*.json / firestore.rules # Firebase config (optional cache layer)
```

---

## 2. GAS Three Golden Rules (RED LINES)

These are non-negotiable. Breaking any of these causes production incidents.

### Rule A — No per-cell I/O inside loops. Always batch with `getValues()` / `setValues()`.

**Why:** Each `getValue()` / `setValue()` call is a round-trip to the Sheets API. Inside a loop, this quickly hits execution time limits (6 min / GAS execution) and causes severe performance degradation.

**Correct pattern:** Read the entire range once with `getValues()`, manipulate the 2D array in memory, then write back once with `setValues()`.

**Real example — `handleSaveFeishuConfig_` (v3.17.8 fix):**
- **Before (anti-pattern):** `setSystemConfigValue_` was called 3× per config key, each doing individual `setValue()` calls — up to 15 cell writes per save.
- **After (correct):** Single `getValues()` → in-memory update → single `setValues()` — reduced from ~15 writes to **1 batch write**.
- Location: `webhook.gs` lines 6334–6415 (`handleSaveFeishuConfig_`).

**Another correct example — `append_transaction`:**
- All existing TX_IDs are read in one batch: `sheet.getRange(2, txIdColIdx + 1, trueLastRow - 1, 1).getValues()`
- Rows to append are built as a 2D array, then written once: `sheet.getRange(trueLastRow + 1, 1, rowsToAppend.length, targetCols).setValues(rowsToAppend)`
- Location: `webhook.gs` lines 4097–4396.

**Anti-pattern to avoid:**
```js
// ❌ WRONG — per-cell write in a loop
for (var r = 0; r < rows.length; r++) {
  sheet.getRange(r + 2, 3).setValue(rows[r].name);  // one API call per row
}

// ✅ CORRECT — batch write
var values = sheet.getRange(2, 1, rows.length, numCols).getValues();
for (var r = 0; r < rows.length; r++) {
  values[r][2] = rows[r].name;  // in-memory
}
sheet.getRange(2, 1, rows.length, numCols).setValues(values);  // one API call
```

**Note:** `setValues()` requires every cell to have a defined value. `undefined` / `null` must be replaced with `''` before writing — the codebase already has this protection (see header comment line 14: "Perlindungan setValues").

---

### Rule B — All `.gs` functions callable by the frontend must carry an `api_` or `server_` prefix.

**Why:** Makes the public surface area of the Apps Script project explicit and auditable. Internal helper functions (which may assume pre-validated inputs) must never be directly callable from outside.

**Current state:** The frontend communicates with the backend **via HTTP POST** to the webhook (`doPost` → `handlePayload`), not via `google.script.run`. Actions are dispatched by `data.action` string inside the JSON payload. This is the primary API surface.

**`server_` prefix usage:** The `server_` prefix is used for functions that are designed to be callable as standalone Apps Script functions (e.g., from the Apps Script editor, or via `google.script.run` in embedded contexts). Currently there is **one** such function:
- `server_testFeishuConnection(targetOpenId, optSs, optSampleTx, optUrl)` — `webhook.gs` line 6650
  - Used for testing Feishu bot connectivity from the admin panel
  - The webhook action `test_feishu_notify` wraps this function inside the standard auth/RBAC/session gates

**Rule for new code:**
- If you add a new function in `webhook.gs` that should be callable directly by the frontend (via `google.script.run` or as a standalone Apps Script endpoint), prefix it with `api_` or `server_`.
- Internal helper functions must use the trailing underscore convention (e.g., `myHelper_`), which is already the codebase standard (functions like `tryAcquireLock_`, `releaseLock_`, `withScriptLock_`, `ensureSystemConfigSheet_`, `feNotifyEnabled_`, etc.).
- The **primary** way the frontend calls backend is through webhook actions (`data.action` string), not `google.script.run`. New functionality should be added as a new action in `handlePayload`, not as a new `server_` function.

---

### Rule C — All core write operations that can be triggered concurrently by multiple users must use `LockService`.

**Why:** Google Sheets is not transactional. Two concurrent writes can overwrite each other's data, corrupt voucher numbering, or break idempotency guarantees.

**Implementation pattern:** The main write path in `handlePayload` acquires a **script lock** with a 30-second timeout before executing any write action:
```js
var lock = LockService.getScriptLock();
try {
  lock.waitLock(30000); // 30 detik
} catch (lockErr) {
  return jsonResponse({ success: false, error: 'Server sedang sibuk...' });
}
try {
  // ... all write operations inside this block ...
} finally {
  lock.releaseLock();
}
```
Location: `webhook.gs` lines 4096–4101 (main write lock).

**Helper wrappers:**
- `tryAcquireLock_(timeoutMs)` — `webhook.gs` line 1692. Non-blocking try-lock pattern with 5s default timeout. Returns `{lock, acquired}`.
- `releaseLock_(lockHandle)` — `webhook.gs` line 1716. Safe release (try/catch).
- `withScriptLock_(fn, timeoutMs)` — `webhook.gs` line 1987. Guaranteed-release wrapper using try/finally.

**Actions inside the lock:**
- `append_transaction` / `batch_append` — create new transactions
- `update_transaction` — modify existing transactions
- `delete_transaction` — delete transactions
- `batch_update_transactions` — bulk approval/rejection
- `init_cash_on_hand` / `add_cash_on_hand` — cash on hand operations
- `apply_header_format` — header standardization
- `sync_users` — user sync
- `create_sheet_tab` — create new sheet tabs
- Feishu admin actions (`save_feishu_config`, `upsert_feishu_mapping`, etc.)

**Also uses LockService:** `reset_all_passwords` uses its own `tryAcquireLock_(5000)` before the main lock block (line 3444).

**Rule for new code:** Any new write action that modifies sheet data must be placed **inside** the existing `LockService` block in `handlePayload`. Do not create write operations outside the lock. If you need a lock for a specific operation outside the main flow, use `withScriptLock_()` or `tryAcquireLock_()` + `releaseLock_()` with try/finally.

---

## 3. Frontend-Backend Contract

### How the Frontend Calls the Backend

All communication goes through **HTTP POST** to the webhook URL. The frontend uses two client functions in `src/services/webhookReadService.ts`:

- `callWebhookRead(action, extra)` — for read actions. Returns `null` on transport failure. Has candidate-URL fallback for resilience.
- `callWebhookActionRaw(action, extra)` — for write actions. Returns the full response object even on `success:false` (so the caller can show server error messages). Hits the **primary endpoint only** — no fallback URL, to prevent double-writes.

**Request payload structure:**
```json
{
  "action": "append_transaction",
  "spreadsheetId": "...",
  "authKey": "...",
  "actorEmail": "...",
  "sessionToken": "...",
  // ... action-specific fields
}
```

### Adding a New Backend Action — Registration Checklist

When you add a new action to `webhook.gs`, you must register it in **all** of these places:

1. **`handlePayload` dispatcher** — Add an `if (action === 'your_new_action')` branch in the appropriate section of `handlePayload` (read section, write section, admin section, etc.). Location: `webhook.gs` starting at line 3402.

2. **`SESSION_REQUIRED_ACTIONS`** — If the action requires an authenticated session (i.e., it's a write action or reads sensitive data), add the action name string to this array. Location: `webhook.gs` line 3685.
   - Read actions (`get_transactions`, `read_users`, `list_projects`, etc.) do NOT require a session — they only need `authKey`.
   - Write actions and admin actions MUST require a session.
   - `login` and `change_password` are self-authenticating and don't need a session.

3. **RBAC arrays** — Add the action to the appropriate role-based access control list:
   - `RBAC_READ_ACTIONS` (line 245) — any authenticated user can read
   - `RBAC_CREATE_ACTIONS` (line 246) — MAKER+ can create
   - `RBAC_ADMIN_ACTIONS` (line 249) — ADMIN-only
   - Location: `webhook.gs` lines 244–249
   - The `checkRbac(action, role, data)` function (line 251) handles the actual permission check.

4. **`checkRbac` special cases** — Some actions have custom RBAC logic (e.g., `fix_voucher_numbers` is ADMIN-only with a special branch). If your action needs custom scoping or role logic, add it to `checkRbac`.

5. **Frontend caller** — Add a call in the appropriate service file (e.g., `webhookReadService.ts` for generic reads, `feishuService.ts` for Feishu-specific, `projectScopingService.ts` for project actions, etc.).

6. **Project scoping (W9)** — If the action reads or writes transaction data and project scoping is relevant, add the appropriate scope check. See `getTransactionReadScope_` and `rowVisibleForScope_` in the Phase 2 block.

### Frontend-Backend Consistency — `verify-hf-parity.ts`

The header-format layout algorithm exists in **both** the frontend (`src/services/headerFormatService.ts`) and the backend (`webhook.gs` function `hfMatchAndBuildLayout_`). These **must produce byte-identical results**.

**Verification script:** `scripts/verify-hf-parity.ts`
- Extracts the backend implementation from `webhook.gs` and runs it in a VM
- Compares output against the frontend `matchAndBuildColumnLayout` function
- Tests 3 scenarios: exact headers shuffled, variants+alias+custom+empty slot, and Users sheet alias+custom+missing
- **Must pass before any change to header format logic.**

Run with:
```bash
npx tsx --loader ./scripts/gs-raw-loader.mjs scripts/verify-hf-parity.ts
```

### PPh Withholding Tax — Mutual Exclusivity Rule

**PPh 21, PPh 23, and PPh 4(2) are mutually exclusive — one payment, one tax article.**

This is correct behavior per Indonesian tax law (confirmed in changelog v3.17.4 post-v3.17.3 audit entry):
- **PPh 21** — services/labor to individuals (effective rate: 2.5% with NPWP, 3% without)
- **PPh 23** — services/rent to entities (rate: 2% with NPWP, 4% without)
- **PPh 4(2)** — final tax objects: construction, land/building rent (rate: 10% with NPWP, 20% without)

**Implementation in `src/App.tsx`** (lines 4438–4483):
Each PPh checkbox's `onChange` handler, when `checked` is true, sets the **other two** PPh states to `false`:
- Checking PPh 23 → unchecks PPh 21 and PPh 4(2)
- Checking PPh 21 → unchecks PPh 23 and PPh 4(2)
- Checking PPh 4(2) → unchecks PPh 23 and PPh 21

**Persistence model:** Only **one** WHT article is stored per transaction (`Transaction.wht` + `whtTaxName` + one `_WHT` child row). If somehow multiple are checked on submit, the priority order is **23 > 21 > 4(2)** (else-if chain in `submitTransaction` — see `src/services/transactionService.ts`).

**PPN (VAT) is independent** — it can be combined with any single PPh article.

---

## 4. Version & Changelog Discipline

### Single Source of Truth

The app version lives in **one place**: `src/config/version.ts`
```ts
export const VERSION = 'v3.17.8';
```

`vite.config.ts` reads this file at build time and generates `public/version.json` (used by `VersionCheckBanner` to detect new builds and prompt users to reload).

### Version Format

`vX.Y.Z` — Semantic-ish:
- **X** — Major version (breaking changes, major architecture shifts)
- **Y** — Minor version (new features, significant additions)
- **Z** — Patch version (bug fixes, small improvements, QA fixes)

### The Rule: Every Change Bumps Version + Updates Changelog

**Every** change to the codebase — no matter how small — must:
1. **Bump** `src/config/version.ts` (increment the appropriate number)
2. **Add** an entry to `CHANGELOG.md` with:
   - Version number and date
   - A descriptive title (what changed and why)
   - Itemized list of changes with file references
   - Verification notes (what was tested)
   - List of changed files

**Example from CHANGELOG.md (v3.17.8):**
```
## [v3.17.8] - 2026-11-11
### QA Fixes — Keamanan Session & Batch Config Write (2 isu medium dari audit QA v3.17.7)
- **Fix 1 — Session gate untuk `get_feishu_admin_data`**: ...
- **Fix 2 — Batch write untuk konfigurasi Feishu**: ...
- **Verifikasi**: hanya `webhook.gs` yang diubah; ...
- **Versi**: `src/config/version.ts` `v3.17.7` → `v3.17.8`; file berubah: `webhook.gs`, `src/config/version.ts`, `CHANGELOG.md`.
```

### Why This Matters

The `VersionCheckBanner` component compares the client's version against `version.json` on the server. When they differ, it prompts the user to hard-refresh. Without a version bump, users keep running stale code and bug fixes appear not to work.

---

## 5. Testing & QA Gates

### Available Verification Scripts

All scripts are in `scripts/`. Run with `npx tsx <script>` (stub `localStorage` if needed).

| Script | What It Verifies | When to Run |
|---|---|---|
| `smoke-test-crud.ts` | Full CRUD lifecycle: create (inflow + outflow with PPN/WHT), read, update (incl. cascading voucher + tax recalc), approval flow (SM → PM, bulk), delete (cascading parent + child), header mapping, voucher amount integrity | Before every change to transaction logic |
| `verify-hf-parity.ts` | Header-format layout algorithm produces identical results in frontend (TS) and backend (GAS/ES5). 3 scenarios: exact-shuffled, variants+alias+custom+empty, Users alias+custom+missing | After any change to `headerFormatService.ts` or `hfMatchAndBuildLayout_` in `webhook.gs` |
| `verify-dana-masuk-fix.ts` | Cash-on-hand "Dana Masuk" (Total Transfer) correctness for MAKER users. 11 sections covering dept dashboard, scoped cash on hand, data reconciliation gate, SummaryInquiryView, version freshness | After any change to cash-on-hand calculation or department filtering |
| `verify-wht-pdf-fix.ts` | WHT article name on printed PDF matches voucher card. 6 scenarios, 13 assertions: PPh 21/23/4(2) labels, amount consistency, legacy data fallback, no-WHT case | After any change to `pdfService.ts` WHT rendering or `whtTaxName` handling |

### TypeScript Check

```bash
bun run lint    # runs: tsc --noEmit
```
Must have **0 errors** before delivery.

### Build Check

```bash
bun run build   # runs: vite build
```
Must exit with code 0. The CI pipeline (`.github/workflows/pr-check.yml`) runs this on every PR to `main`.

### Delivery Flow

```
1. Write code
2. Run tsc --noEmit (0 errors)
3. Run vite build (success)
4. Run relevant verification scripts (all pass)
5. Bump version.ts + update CHANGELOG.md
6. Submit / hand off to user for deployment
```

**You (the agent) do NOT deploy to production.** You deliver verified code changes. The user handles deployment.

---

## 6. Git & Deployment Rules

### GitHub is the Single Source of Truth

- The canonical repository is on GitHub (`financegeotekindo-new/GATE`).
- All changes must be committed and pushed to GitHub.
- The deployed version at `https://gate-app.ai.studio` is built from the GitHub repo by **Google AI Studio**.

### Deployment — How It Works

**Frontend:**
- Built and deployed by **Google AI Studio** (not clasp, not VS Code, not manual `gcloud`).
- AI Studio watches the GitHub repo and auto-builds from `main`.
- The user triggers / manages the build through the AI Studio interface.

**Backend (`webhook.gs`):**
- Deployed manually by the user via the **Google Apps Script editor** (Extensions → Apps Script → paste code → Deploy → New deployment).
- This is a separate deployment from the frontend.
- The user handles all production deployments.

### Agent Deployment Boundary

**You must NOT:**
- Deploy to production directly
- Push to `main` without review (unless explicitly authorized)
- Modify production Google Sheets data
- Access production Script Properties or secrets

**You should:**
- Write and verify code locally
- Deliver changes with clear instructions
- Bump version and update changelog per §4
- Run all relevant QA checks per §5

### Post-Deployment — Hard Refresh

After a frontend deployment, users may still see the old version because of service worker caching. Tell users to:

- **Desktop:** `Ctrl + Shift + R` (hard reload / force refresh)
- **Mobile:** Close the browser tab and reopen the app

The `VersionCheckBanner` component automatically detects new versions and shows a reload prompt, but hard refresh is the reliable fallback.

---

## 7. Data Layer — Unbreakable Invariants

These are structural properties of the Google Sheets data layer that **must never be violated**. Breaking them corrupts existing data or breaks the app for all users.

### Invariant 1 — Header formatting only touches Row 1 + number formats

The `apply_header_format` action (and `handleApplyHeaderFormat` function) **only writes to Row 1** (header titles) and applies number formatting to columns. **Data rows (Row 2+) are never touched.**

From `webhook.gs` lines 457–463:
> 1. HANYA baris 1 (header) dan format kolom yang ditulis — nilai baris 2+ TIDAK pernah disentuh.
> 2. Posisi kolom existing dipertahankan (mis. PIC di kolom M tetap di M).
> 3. Kolom kustom dipertahankan utuh (judul & posisi).
> 4. Kolom standar yang hilang diisi ke slot kosong, bila tidak ada baru ditambahkan di ujung kanan.

### Invariant 2 — Never insert or delete rows/columns in the middle of data

**Never** use `insertRowBefore`, `insertColumnBefore`, `deleteRow`, or `deleteColumn` on the main data sheet (DB tab). These operations shift all subsequent rows/columns and break:
- Formulas in other columns
- Pivot tables or queries referencing the sheet
- Custom columns added by users
- Row-based references

**The only allowed row insertion is `insertRowsAfter(sheet.getMaxRows(), N)`** — appending rows at the very bottom of the sheet when more space is needed. This is done in the append flow (`webhook.gs` line 4393) and is safe because it only adds blank rows after all data.

### Invariant 3 — Custom column positions must be preserved

Users may have added custom columns to their sheets (e.g., specific project tracking fields). The header format algorithm preserves all existing columns in their current positions:
- Standard columns that match → `status: 'MATCH'` (left alone)
- Custom columns (no alias match) → `status: 'CUSTOM_FIELD'` (preserved exactly where they are)
- Missing standard columns → fill empty slots first, then append to the right end

**Real example:** PIC column being in column M is explicitly called out as something that must be preserved (line 460: "Posisi kolom existing dipertahankan (mis. PIC di kolom M tetap di M)").

### Invariant 4 — Never derive column indexes from `read_sheet` output

The `read_sheet` action filters out password columns (columns whose headers contain `pass`, `sandi`, or `pwd`, except for flag columns like `must_change_password`). This is done for security — password hashes must never be sent to the browser.

**What this means:** The column count and column positions in `read_sheet` output **do not match** the actual sheet. If the Users sheet has columns A=EMAIL, B=PASSWORD, C=ROLE, then `read_sheet` returns only A and C — column C at index 1 instead of index 2.

From `webhook.gs` lines 3796–3800:
> read_sheet can read ANY tab by name — including 'Users' — so the same password filter as read_users is applied here. Build the list of "safe" column indexes and only send those columns (headers and rows stay aligned because both use the same index list).

**Rule:** Always use `matchHeaderIndex(headerRow, 'COLUMN_NAME')` to find column positions by name. **Never** hardcode numeric column indexes based on `read_sheet` output. When you need to write back to the sheet, read the raw sheet headers directly (not from `read_sheet`) and match by column name.

---

## 8. Common Pitfalls & Reference Documents

### Common Pitfalls

#### Pitfall 1 — Forgetting to register a new action in `SESSION_REQUIRED_ACTIONS`

Every write action and admin action must be added to the `SESSION_REQUIRED_ACTIONS` array. If you forget, the action can be called with just an `authKey` (no session), which is a security vulnerability.

**Real example:** v3.17.8 fixed `get_feishu_admin_data` being missing from `SESSION_REQUIRED_ACTIONS` — it allowed anyone with `authKey` + knowledge of an admin email to enumerate users/mappings/logs.

**How to avoid:** When adding a new action, go through the full registration checklist in §3.

#### Pitfall 2 — Frontend calls a backend action that doesn't exist

If the frontend sends an `action` that has no corresponding `if (action === '...')` branch in `handlePayload`, the request falls through and returns... actually it depends on where in the dispatch chain it falls. Read actions fall through to the "unknown action" error handler. Always verify the action name string matches exactly (case-sensitive).

#### Pitfall 3 — Per-cell I/O creeping in during "small fixes"

It's tempting to write a quick `setValue()` for a single cell when you just need to update one value. **Resist the temptation.** Even a single `setValue` inside a loop is a performance bomb waiting to happen as data grows. Use the batch pattern: `getValues()` → modify in memory → `setValues()`.

**Real example:** `setSystemConfigValue_` used individual `setValue()` calls (3 per key). When called for 5 keys in `handleSaveFeishuConfig_`, that was ~15 cell writes per save. Fixed in v3.17.8 to 1 batch read + 1 batch write.

#### Pitfall 4 — Breaking header-format parity

When modifying `headerFormatService.ts` (frontend), you must also update `hfMatchAndBuildLayout_` in `webhook.gs` (backend) and run `verify-hf-parity.ts` to confirm they still produce identical layouts. The two implementations are in different languages (TypeScript vs ES5 JavaScript) and must be kept in sync manually.

#### Pitfall 5 — Version not bumped, users don't get the fix

You fix a bug, commit, and it gets deployed. But users still report the bug. Why? Because you forgot to bump `version.ts`, so `VersionCheckBanner` doesn't detect a new build, and users keep running the cached old version. **Always bump the version.**

#### Pitfall 6 — Assuming `read_sheet` column indexes match the sheet

See §7 Invariant 4. Always match columns by header name, never by numeric index from `read_sheet` output.

### Reference Documents

| Document | Location | Purpose |
|---|---|---|
| **GATE Manual** | `GATE_manual.md` | Full technical manual — architecture, data model, auth, workflows, tax logic, deployment, troubleshooting. Comprehensive reference. |
| **Changelog** | `CHANGELOG.md` | Complete version history. First place to check when you need to understand why something was changed. |
| **Security Guide** | `security.md` | *(Parallel write — not yet present in this snapshot)* Security rules, auth flow, RBAC, session management, secret handling. |
| **Design System** | `designsystem.md` | *(Parallel write — not yet present in this snapshot)* UI/UX standards, color palette, component patterns, mobile layout rules. |

> **Unverified:** `security.md` and `designsystem.md` are referenced by convention but were not found in the repository snapshot at HEAD `acfe845b`. They may exist in another branch or be planned documents.

---

*End of agent rulebook. When in doubt, read the code — it is the source of truth.*
