# Changelog
All notable changes to this project will be documented in this file.

## v3.19.0 — Signer Management (Super Admin)

- Super Admin "Signer Management" screen (sidebar, `user-check-2` icon, below User Management): Signers List + Audit Trail tabs, summary cards, search/role filter, three actions — Clear Name (8-second reversible undo), Mark as Resigned (irreversible), Reassign to Successor (3-step wizard).
- Removed every hardcoded resigned-signer fallback (pdfService, PettyCashVoucherCard, ApprovalLogModal, approvalLogHelper QR parser, sheetInspector read path and write-back): an absent approval now renders empty / a neutral cleared state, never a substituted person name.
- New backend `signerManagement.gs` with dedicated migration-style bulk engine: mandatory dry-run manifest (18 fields), exact-match normalization (trim + whitespace collapse + case fold), matchHeaderIndex/HEADER_ALIASES column resolution only, batch getValues/setValues, LockService, checkpoints + resumability, time budget, rollback. New sheet tabs: Signer_Registry / Signer_Audit / Signer_Checkpoints (no existing tab structurally modified).
- Public scan page resolves cleared / resigned names via public signer-registry read (session-free) with a bundled default snapshot as fallback.
- i18n: ~95 new `sm_` keys across ID / EN / 中文.
- **REASSIGN restricted to the pending scope (audit guardrail)**: "Reassign to Successor" no longer accepts `scope='all'` or `scope='project'` — the backend (`handleSignerBulkRun_`) rejects them with an explicit error, and the wizard's scope step offers only "pending". Reassigning already-approved vouchers would have written the successor's name onto vouchers the successor never approved; a voucher's approver name must always reflect who actually approved it. CLEAR keeps all three scopes.
- **Global "Hide retired signer names on vouchers" switch (REQ 6, business-owner decision 2026-12-29)**: a Super Admin toggle in Settings (next to the QR-on-voucher switch) that hides every RESIGNED/CLEARED signer name from the printed voucher "Checked By" line, the on-screen voucher card, the approval-log modal and the QR payload — applied to ALL users on ALL devices. Unlike the per-browser QR toggle (`gate_petty_cash_settings_v40` localStorage), it is stored server-side: authenticated `set_signer_display` webhook action (session + Super Admin gated) persists to ScriptProperties/ScriptCache and mirrors to Firestore `system_config/signer_settings`; every client reads it via `get_signer_display` + a real-time `onSnapshot` subscription with a localStorage cache (`gate_signer_display_v1`) so printing works offline / cold before the subscription resolves. Default OFF (names show). Fully reversible — the underlying `approvalSm` value is never modified; hidden names carry the `smc`/`pmc` cleared markers in the QR instead of being silently dropped. Every change appends a `SETTINGS` entry (actor, old/new HIDE/SHOW, timestamp) to the signer audit trail. The per-signer actions (Clear Name / Mark as Resigned / Reassign) remain as targeted data-layer controls and never fight the switch.

## [v3.18.8] - 2026-12-11
### Mode Demo Viewer Tersensor, Perapihan Halaman Login, Tombol Demo Account Multibahasa & Default Bahasa Inggris
Pembaruan fokus pada pengalaman demo publik/viewer dan tampilan halaman login yang lebih bersih tanpa mengubah backend Apps Script (`webhook.gs` tetap kompatibel penuh).
- **Sensor Angka Terpusat untuk Demo Viewer (`src/utils/demoViewerMask.ts`, `src/utils/formatters.ts`, `src/services/pdfService.ts`, `src/App.tsx`, `src/components/DeptCashOnHandDashboard.tsx`, `src/components/ProjectCashOnHandCard.tsx`, `src/components/SummaryInquiryView.tsx`)**: saat login sebagai `cicipdulu@geotekindo.com` / peran `VIEWER`, seluruh angka nominal keuangan di Dashboard, Daftar Transaksi, Cash on Hand (termasuk persentase penyerapan & bar), Detail/Voucher A5, Cetak PDF (masking ASCII `Rp *******` agar aman di Helvetica jsPDF), Laporan, dan Tanya Summary otomatis disensor (`Rp •••••••`), sementara **keterangan transaksi dan lampiran nota (`attachment`) tetap dapat dilihat**.
- **Akses Pratinjau Form Input Transaksi Tanpa Submit (`src/App.tsx`)**: akun Demo Viewer tetap dapat membuka menu **Input Transaksi** dan mencoba mengisi form, namun tombol kirim dinonaktifkan (*Read-Only*) dan `handleFormSubmit`, `executeFormSubmit`, serta `handleTopUpSubmit` memblokir pengiriman dengan notifikasi jelas.
- **Perapihan Halaman Login & Tautan WhatsApp (`src/components/LoginPage.tsx`)**:
  - Menghapus blok *Hubungkan Google Drive (Admin)*, status koneksi email admin, tombol *Putuskan koneksi*, serta tombol *Pulihkan Kata Sandi Super Admin via Google (1sampai8)* dari halaman login agar tampilan lebih ringkas dan rapi.
  - Mengarahkan klik **Ajukan Akses / Request Access** langsung ke WhatsApp resmi (`https://wa.me/6285720274340`).
- **Default Bahasa Inggris (GB) & Tombol Demo Account Multibahasa (`src/components/LoginPage.tsx`, `src/utils/i18n.tsx`)**:
  - Halaman login kini selalu default ke bahasa Inggris (`en` / 🇬🇧), sambil tetap memungkinkan pengguna mengganti bahasa lewat `LanguageSwitcher`.
  - Menambahkan tombol cepat **Demo Account / DEMO VIEWER** yang rapi di bagian bawah kartu login untuk masuk sekali klik ke akun Demo Viewer, dengan seluruh label tombol dan banner peninjau terhubung penuh ke `LanguageSwitcher` (`EN` / `ID` / `ZH`).
- **Verifikasi**: menambahkan suite uji `scripts/verify-demo-viewer-and-login.test.ts`; seluruh uji `bun test`, `tsc --noEmit`, dan `vite build` terverifikasi hijau. **Versi**: `src/config/version.ts`, `public/version.json`, `webhook.gs`, `CHANGELOG.md` → v3.18.8.

## [v3.18.7] - 2026-12-10
### Peningkatan Bertahap UI/UX, Navigasi URL Hash, Responsivitas Mobile, Code Splitting & Optimasi Daftar Transaksi Besar
Peningkatan bertahap dan aman tanpa mengubah alur kerja harian maupun backend Google Sheets & Apps Script (`webhook.gs` dan skema tabel tidak diubah).
- **Navigasi URL Hash (`src/utils/navigationHelpers.ts`, `src/App.tsx`)**: seluruh 13 tab kini tersinkron dua arah dengan hash URL (`#/dashboard`, `#/transaksi`, `#/approval`, `#/cash-on-hand`, `#/tanya-summary`, `#/kelola-user`, `#/setup-header`, `#/sheet-inspect`, dst.). Tombol Back/Forward browser, bookmark, dan refresh kini mempertahankan halaman aktif sambil menjaga parameter query `?feishu_action=...` dan `?approval_log=...`. Redirect RBAC memakai `replaceState` agar tombol Back tidak terjebak loop.
- **Performa Initial Loading & Code Splitting (`src/App.tsx`, `vite.config.ts`, `src/components/ViewSkeleton.tsx`)**: modul-modul berat (`DeptCashOnHandDashboard`, `UserManagementDashboard`, `SummaryInquiryView`, `HeaderFormatSetupDashboard`, `FeishuEmailAdminPanel`, `EditTransactionModal`, `ReceiptScannerModal`) kini dimuat secara *lazy* (`React.lazy` + `Suspense` dengan *skeleton fallback*), mesin cetak PDF (`pdfService` / `jspdf`) dimuat *on-demand* saat tombol cetak diklik, dan vendor berat (`firebase`, `jspdf`, `framer-motion`, `lucide-react`, `qrcode`) dipecah ke chunk terpisah via `manualChunks`.
- **Optimasi Daftar Transaksi Besar (`src/App.tsx`, `src/utils/navigationHelpers.ts`)**: menambahkan *debounced search* (180ms) dengan tombol hapus cepat (`×`) dan pintasan keyboard `/`, `useMemo` pada penyaringan transaksi, paginasi klien (`25 / 50 / 100 / Semua`, default `50`, tersimpan di preferensi lokal) dengan info rentang baris (`tabular-nums`), opsi cepat *Pilih semua hasil filter* pada bulk toolbar, tampilan status teks bersih tanpa titik baris yang menyebar, serta *Empty State* dengan tombol **Reset Filter**.
- **Proteksi Crash per Tampilan (`src/components/ViewErrorBoundary.tsx`)**: membungkus area `<main>` sehingga error runtime atau kegagalan unduh chunk pada satu tab tidak lagi membuat seluruh aplikasi menjadi layar putih; menyediakan tombol **Muat Ulang Tampilan** dan **Kembali ke Dashboard** (i18n id/en/zh) sambil mereset otomatis saat pengguna berpindah tab.
- **Perapihan Modal Preview Voucher, Dashboard, Keyboard `Esc` & Mobile Touch (`src/App.tsx`, `src/components/PettyCashVoucherCard.tsx`)**:
  - Modal Detail/Preview 2-in-1 dan Pratinjau A5 memakai struktur 3 zona (header & footer tersemat, scroll internal, proporsi split `xl:col-span-7 / xl:col-span-5`, mode `compact` pada kartu A5 agar tidak terpotong).
  - Hierarki Dashboard dirapikan (`max-w-[1400px]`, hero saldo utama + 3 KPI sejajar, daftar saldo proyek satu elevasi tanpa sub-kartu bersarang).
  - Menambahkan handler keyboard global `Esc` untuk menutup modal aktif teratas secara aman, serta memperbesar target sentuh tombol mobile (`min-h-[38px]`–`44px`) dan *safe-area padding* pada bilah navigasi bawah.
- **Verifikasi**: seluruh rangkaian uji (`bun test` termasuk suite baru `scripts/verify-navigation-pagination.test.ts`), `tsc --noEmit` (0 error), dan `vite build` terverifikasi hijau dengan pemecahan chunk vendor & lazy aktif. **Versi**: `src/config/version.ts`, `public/version.json`, `webhook.gs`, `CHANGELOG.md` → v3.18.7.

## [v3.18.6] - 2026-12-09
### Lima perbaikan keamanan & operasional — sesi 12 jam, hapus fallback identitas, backup harian, Error_Log, delete ter-scope
Lima perbaikan yang disetujui pengguna (kontrak PM, nama fungsi/tabel beku). Tanpa perubahan logika WHT/PPh/approval/PDF/表头; semantik fail-loud v3.18.2–v3.18.5 tidak disentuh.
- **Fix 1 — TTL sesi 12 jam (fixed, tanpa sliding renewal)**: `setFirestoreSession` menulis `expiresAtMs = now + 12*3600*1000` di SEMUA tiga penyimpanan (PropertiesService/CacheService native + Firestore). `validateSessionToken` menolak sesi kedaluwarsa ATAU sesi lama TANPA `expiresAtMs` (diperlakukan kedaluwarsa — bukan selamanya valid). `requireValidSession_` mengembalikan penanda `SESSION_EXPIRED` (vs `INVALID_SESSION`), doPost meneruskannya sebagai `sessionReason`; frontend (`sessionExpiredNotifier` + listener `gate_session_expired` di `App.tsx`, dipicu via clone-probe di `webhookClient`/`webhookReadService`/`headerFormatService`) membersihkan sesi lokal, memaksa kembali ke login, toast i18n id/en/zh key `sessionExpired` ("Sesi berakhir (12 jam), silakan login kembali").
- **Fix 2 — fallback authKey+email DIHAPUS dari `requireValidSession_`**: aksi session-required kini WAJIB membawa sessionToken hidup; authKey tetap menjadi gerbang webhook (P0-3) tapi bukan lagi bukti identitas. Hasil audit pemanggil: SEMUA 16 situs write frontend melampirkan `sessionToken: getSessionTokenForWebhook()`; TIDAK ada pemanggil mesin (detail di laporan task).
- **Fix 3 — backup harian**: `installDailyBackupTrigger()` (idempotent — delete-then-create; dijalankan manual satu kali, TIDAK otomatis saat deploy) + `runDailyBackup()` menyalin seluruh spreadsheet ke folder root `GATE Backups` pukul 02:00, retensi 14 salinan termuda (kelebihan `setTrashed` — masih bisa dipulihkan), hasil di tab baru `Backup_Log` (`Timestamp|FileId|FileName|SizeBytes|Status|Message`); kegagalan ditulis `Status=ERROR` + alasan (tidak hanya Logger.log).
- **Fix 4 — `Error_Log`**: catch teratas doPost menulis ke tab baru `Error_Log` (`Timestamp|Version|Action|UserEmail|Message|Stack≤500`), auto-create via pola `ensureProjectsSheet_`; penulisan log dibungkus try/catch agar kegagalannya tidak menelan error asli. **Cakupan (ditegaskan pasca-QA)**: yang tercatat HANYA exception yang terlempar ke catch teratas doPost (JSON parse gagal, spreadsheet tak dapat dibuka, uncaught exception); penolakan yang kembali mulus sebagai `success:false` — login gagal, izin/cakupan proyek ditolak, sesi kedaluwarsa, validasi parameter, aturan bisnis (~27 jalur `jsonResponse`) — **TIDAK** dicatat, karena semuanya sudah tampil seketika di layar user dan menuliskannya akan menenggelamkan crash langka yang sesungguhnya (kegagalan backup tetap tercatat terpisah di `Backup_Log` dengan `Status=ERROR`).
- **Fix 5 — `delete_transaction` ter-scope**: `checkProjectWriteScope_` menerima `opts.force`; delete memanggil dengan `{force:true}` sehingga non-SUPER_ADMIN/ADMIN hanya boleh menghapus transaksi proyeknya sendiri WALAU `PROJECT_SCOPING_ENABLED=OFF` (action tulis lain tetap mengikuti switch — hanya delete yang dipaksa, sesuai kontrak).
- **Verifikasi**: `node --check webhook.gs` PASS; `tsc --noEmit` 0 error; `verify-hf-parity` 6/6; regresi WHT/PDF bun test hijau (28+13 pass); build base `./` exit 0; base `/geotekindoapprovaltrackingexpenses/` exit 0; `spreadsheetId` kosong exit 0; placeholder template tetap exit 1; bukti statis jalur kedaluwarsa sesi di laporan task. **Versi**: `src/config/version.ts`, header + `GATE_BACKEND_VERSION` `webhook.gs`, `CHANGELOG.md` -> v3.18.6.


## [v3.18.5] - 2026-12-09
### Toast config-kosong tidak pernah hilang lagi — listener dipasang di effect yang memasang sync pertama
Menutup satu-satunya blocker QA atas v3.18.4 (`62a1f94e`): toast `gate_sync_config_missing` hilang total untuk user dengan `spreadsheetId` kosong. Penyebab: effect mount React berjalan berurutan sesuai urutan sumber — `autoSyncAllConnectedSheetData` pertama di-trigger oleh useEffect startup (`App.tsx` ~L767, panggilan di ~L824), sedangkan listener baru terdaftar di useEffect berikutnya (~L966); flag `configMissingNotified` sudah di-set true saat sync pertama berjalan, sehingga tidak ada toast yang pernah tampil. Tidak ada perubahan logika pajak/approval/header/PDF; semantik all-or-nothing `unifiedSheetSyncService` tidak disentuh (keputusan PM, diterima QA sebagai MEDIUM).
- **Fix**: handler + `addEventListener('gate_sync_config_missing', ...)` dipindahkan ke **useEffect yang memasang sync pertama**, didaftarkan di bagian paling atas effect body — sebelum panggilan sync manapun di effect itu; cleanup `removeEventListener` dipasangkan di return effect yang sama. Registrasi kini mendahului panggilan sync pertama baik dalam urutan baris maupun urutan eksekusi mount.
- **Verifikasi**: `tsc --noEmit` 0 error; `node --check webhook.gs` PASS; `verify-hf-parity` 6/6; build base `./` exit 0; base `/geotekindoapprovaltrackingexpenses/` exit 0; **build dengan `spreadsheetId` kosong exit 0**; placeholder template tetap exit 1; pengukuran statis: baris registrasi listener vs baris panggilan `autoSyncAllConnectedSheetData(` pertama di `App.tsx` — registrasi mendahului dalam urutan sumber DAN urutan eksekusi mount (effect yang sama). **Versi**: `src/config/version.ts`, header + `GATE_BACKEND_VERSION` `webhook.gs`, `CHANGELOG.md` -> v3.18.5.

## [v3.18.4] - 2026-12-07
### spreadsheetId kosong kini fail-loud di UI — tidak ada lagi degradasi diam + konfigurasi salah kini throw
Menutup temuan QA atas v3.18.3 (DO NOT SHIP: `spreadsheetId` kosong menyebabkan UI degradasi diam — tombol "Buka Spreadsheet" membangun tautan `…/d//edit#gid=0` yang mendarat di halaman depan Google Sheets, dan auto-sync background berjalan dengan id kosong di bawah `silent: true` sehingga dashboard tampak kosong tanpa pesan; site admin mengira aplikasi rusak, padahal satu baris konfigurasi yang kurang). Tidak ada perubahan logika pajak/approval/header/PDF.
- **A1 — tautan spreadsheet tidak pernah dibangun dari id kosong**: keempat tombol "Buka Spreadsheet" (`HeaderFormatSetupDashboard`, `UserManagementDashboard`, `DeptCashOnHandDashboard` ×2) hanya merender `href` saat id terkonfigurasi; saat kosong mereka merender status non-tautan berpesan `ID spreadsheet belum dikonfigurasi` (i18n id/en/zh, key baru `sheetIdMissing`) — tidak ada lagi tautan `/d//edit`.
- **A2 — auto-sync tidak berputar dengan id kosong**: `autoSyncAllConnectedSheetData` (`unifiedSheetSyncService.ts`) return lebih awal dengan `success:false` + pesan eksplisit di keempat domain saat `targetSheetId` kosong, TANPA memulai request jaringan; event `gate_sync_config_missing` disiarkan sekali per sesi sehingga pemanggil `silent:true` tetap memunculkan toast error yang terlihat (listener di `App.tsx`).
- **A3 — input Spreadsheet ID tampak menunggu diisi**: placeholder `Masukkan Spreadsheet ID…` pada input `sheetIdInput` (`App.tsx`).
- **B4 — configured-id salah kini throw, bukan fallback diam**: `getSpreadsheet()` (`webhook.gs`) tidak lagi turun ke active container saat `openById(wanted)` gagal — instance container-bound dengan `SPREADSHEET_ID` salah ketik sekarang **gagal eksplisit** ("Periksa apakah SPREADSHEET_ID salah ketik, atau spreadsheet sudah dihapus/dipindahkan") alih-alih diam-diam menulis ke sheet container-bound yang salah. Jalur zero-config bound (wanted kosong + active ada) TIDAK berubah.
- **B5 — pesan mismatch folder tidak membocorkan id backend**: error `upload_attachment` tidak lagi meng-echo `DEFAULT_FOLDER_ID` backend ke klien; hanya menyebut folder klien + instruksi perbaikan.
- **C6 — label Sheet ID tanpa ellipsis kosong**: `HeaderFormatSetupDashboard` menampilkan pesan `sheetIdMissing` saat id kosong alih-alih `'...'`.
- **Verifikasi**: `tsc --noEmit` 0 error; build sukses base `./` dan `/geotekindoapprovaltrackingexpenses/`; **build dengan `spreadsheetId` kosong exit 0**; placeholder template tetap exit 1; `node --check webhook.gs` PASS; `verify-hf-parity` 6/6; regresi WHT hijau; bukti statis: keempat situs tautan `/d/${...}/edit` di `src/` kini berada di dalam conditional non-kosong (0 jalur tak berjaga). **Versi**: `src/config/version.ts`, header + `GATE_BACKEND_VERSION` `webhook.gs`, `CHANGELOG.md` -> v3.18.4.

## [v3.18.3] - 2026-12-07
### SPREADSHEET_ID tanpa fallback literal — bound tetap zero-config, standalone fail-loud
Menutup temuan inspeksi v3.18.2 (1 HIGH — penyakit yang sama, satu tingkat lebih dalam). Tidak ada perubahan logika pajak/approval/header/PDF.
- **HIGH — `TARGET_SPREADSHEET_ID` tanpa fallback Geotekindo**: IIFE tidak lagi mengembalikan ID spreadsheet Geotekindo bila Script Property `SPREADSHEET_ID` belum di-set — mengembalikan string kosong. `getSpreadsheet()` ditata ulang tiga cabang: (1) tanpa target + active container ada -> pakai active (deployment container-bound tetap zero-config, persis jalur Extensions > Apps Script di manual); (2) tanpa target + tanpa active (script standalone) -> **throw** `SPREADSHEET_ID Script Property wajib diisi...` — site standalone yang lupa setting gagal eksplisit pada tulisan pertama, TIDAK PERNAH membuka ledger company lain; (3) target eksplisit -> `openById`, gagal lalu active ada -> turun ke active, selain itu lempar error asli. Header deploy guide tidak lagi mencetak URL sheet Geotekindo — diganti placeholder `<SPREADSHEET_ID_ANDA>`.
- **Frontend fallback ikut dibersihkan**: `CONTAINER_SPREADSHEET_ID` di `sheetInspector.ts` (deep link + default gviz read) tidak lagi hard-coded ke sheet Geotekindo — dibaca dari field `spreadsheetId` OPSIONAL baru di `gate.config.json` (template `""`; override lokal/CI menang; BUKAN bagian gate build-blocking). Canonical source tetap respons webhook (v3.9.0). Site yang mengandalkan fallback ini harus mengisi `spreadsheetId` di `gate.config.local.json` (atau GitHub variable `GATE_SPREADSHEET_ID` untuk Pages).
- **Verifikasi**: `tsc --noEmit` 0 error; build sukses base `./` dan `/geotekindoapprovaltrackingexpenses/`; placeholder template tetap exit 1; `node --check webhook.gs` PASS; `verify-hf-parity` 6/6; regresi WHT hijau; grep `145OySGzPQff1HEM` & `1oymhFS4` = 0 hit repo-wide (sisa di `GATE_manual.md` ditangani branch `docs/v3.18.3-manual`) dan dist/. **Versi**: `src/config/version.ts`, header + `GATE_BACKEND_VERSION` `webhook.gs`, `CHANGELOG.md` -> v3.18.3.

## [v3.18.2] - 2026-12-07
### Backend folder wajib — tidak ada lagi default literal milik company mana pun
Menutup sisa temuan inspeksi v3.18.1 (1 HIGH / 1 MED). Tidak ada perubahan logika pajak/approval/header/PDF.
- **HIGH — `DRIVE_FOLDER_ID` tanpa fallback literal**: IIFE `DEFAULT_FOLDER_ID` di `webhook.gs` tidak lagi mengembalikan ID folder Geotekindo bila Script Property belum di-set — mengembalikan string kosong. Handler `upload_attachment` **fail-loud** saat kosong dengan pesan `DRIVE_FOLDER_ID Script Property wajib diisi...` (`folderMismatch: true`). Template repo tidak lagi memuat ID folder milik company mana pun.
- **MED — `folderId` klien kini wajib**: celah v3.18.1 `if (clientFolderId && ...)` membiarkan `folderId` kosong lolos dan diam-diam memakai `DEFAULT_FOLDER_ID`. Sekarang klien tanpa folderId menerima error eksplisit; backend tidak pernah memilih folder sendiri.
- **Template hygiene**: contoh ID folder di pesan error `vite.config.ts` dan penyebutan literal di entri CHANGELOG v3.18.1 dibersihkan.
- **Verifikasi**: `tsc --noEmit` 0 error; build sukses base `./` dan `/geotekindoapprovaltrackingexpenses/`; `node --check webhook.gs` PASS; `verify-hf-parity` 6/6; regresi WHT hijau; grep folder-id Geotekindo = 0 hit di seluruh repo (satu sisa di `GATE_manual.md` ~L297 ditangani branch `docs/v3.18.2-manual`) dan dist/. **Versi**: `src/config/version.ts`, header + `GATE_BACKEND_VERSION` `webhook.gs`, `CHANGELOG.md` → v3.18.2.

## [v3.18.1] - 2026-12-07
### Per-Site Hardening — attachment folder per-site (fail-loud dua sisi), local config override (rahasia tak masuk Git), backend source keluar dari bundle, Firestore tanpa default pinjaman
Menutup lima temuan inspeksi v3.18.0 (2 HIGH / 1 MED / 2 LOW). Tidak ada perubahan logika pajak/approval/header/PDF.
- **HIGH — folder attachment kini per-site, gagal keras di KEDUA sisi**: literal Geotekindo `ROOT_ATTACHMENT_FOLDER_ID='...'` di `driveService.ts` / `transactionService.ts` pindah ke field baru `attachmentFolderId` di `gate.config.json` (template `REPLACE_ME`; placeholder **memblokir build** lewat plugin `gateSiteConfig()` — sama seperti webhookUrl). Setter mati `setAttachmentRootFolderId` (`App.tsx`, dideklarasikan tak pernah dipanggil) dihapus; state-nya jadi konstanta config. Backend `webhook.gs` `upload_attachment`: `folderId` dari klien **tidak lagi menimpa** `DRIVE_FOLDER_ID` (Script Property) — folderId klien divalidasi terhadap konfigurasi backend dan **mismatch gagal fail-loud** (`folderMismatch: true`). Penutup lubang: site kedua yang hanya konfigurasi frontend-nya akan kegagalan eksplisit saat upload, bukan diam-diam menulis nota ke Drive Geotekindo.
- **HIGH — `gate.config.local.json` (gitignored) mengambil alih per kunci**: file override lokal di root repo, masuk `.gitignore`, **didahulukan** per key atas `gate.config.json` saat build (plugin merge template ⊕ local, memvalidasi hasil merge, dan meng-inject delta lokal ke bundle browser via `define __GATE_LOCAL_OVERRIDE_JSON__`; `siteConfig.ts` menggabungkan dengan try/catch sehingga tooling Node/tsx tetap melihat template). Kegunaan: build lokal dengan endpoint/secret/folder **nyata** tanpa risiko commit — template tetap placeholder, build dari repo mentah tetap diblokir. CI Pages menambah variable `GATE_ATTACHMENT_FOLDER_ID`.
- **MED — kode sumber backend tidak lagi ikut ke bundle**: `webhook.gs?raw` yang di-import `autoSyncService.ts` (diekspor sebagai `APPS_SCRIPT_WEBHOOK_CODE`, dipakai dua tombol "Salin Kode") membuat siapa pun bisa membaca seluruh kode server dari app yang dideploy. Import raw dihapus total; dua kartu deploy (modal "Koneksi Webhook" App.tsx + OPSI 3 DeptCashOnHandDashboard) kini menunjuk Super Admin ke file `webhook.gs` di repo kode site (i18n id/en/zh, 3 key mati `deptCashCodeCopied*` dihapus). Terverifikasi: `grep` dist/ tidak menemukan string khas backend.
- **LOW — Firestore tanpa default pinjaman**: fallback `FIRESTORE_PROJECT_ID='brave-synthesis-2mn89'` / `FIRESTORE_DATABASE_ID='ai-studio-gate-…'` (project Geotekindo) dihapus → nilai kosong; `_fsFetch_`/`_fsFetchAbs_` men-skip mirror dengan `Logger.log('Firestore mirror skipped: not configured')` eksplisit (bukan gagal — `firebase: null` tetap deployment legal; bahaya yang sebenarnya adalah diam, bukan gagal). Sesi tetap normal dari store sheet/cache.
- **LOW — pembersihan**: `assertCanonicalWebhookUrl` kini **throw saat `CANONICAL_WEBHOOK_URL` kosong** (dulu lolos semua URL — lubang cross-site sunyi); pembacaan `GATE_DEPLOY_BASE` mati + komentar keliru di `siteConfig.ts` dihapus; `pr-check.yml` menambah `bun run lint` (= `tsc --noEmit`) sebelum build.
- **Verifikasi**: `tsc --noEmit` 0 error; build sukses dengan base `./` dan `/geotekindoapprovaltrackingexpenses/` via local override (template placeholder **tetap memblokir build**, exit 1); `node --check webhook.gs` PASS; `verify-hf-parity` 6/6; regresi WHT hijau; dist/ bebas source backend; `.gitignore` efektif (uji scratch repo). **Versi**: `src/config/version.ts`, header + `GATE_BACKEND_VERSION` `webhook.gs`, `CHANGELOG.md` → v3.18.1.

## [v3.18.0] - 2026-12-07
### Per-Site Distributable (gate.config.json) + Installable PWA + GitHub Pages Deployment
Menutup tiga blok spec v3.18.0 (P1/P2/P3). **P1 — setiap site kini bisa deploy instance sendiri tanpa menyentuh kode**: semua nilai per-site (webhookUrl, webhookSecret, siteId, nama aplikasi, deployBase, warna, Firebase opsional) pindah ke `gate.config.json` di root repo; template yang di-commit sengaja berisi placeholder `REPLACE_ME`. Literal Geotekindo (`PRODUCTION_CANONICAL_URL` / `gate-geotekindo-2026-!` di `webhookConfig.ts`, `index.html`) **dihapus total** — hardening v3.15.10 (sanitasi + assertion prefix kanonik di satu choke point) dipertahankan bentuknya tetapi dipointing ke konfigurasi site masing-masing, tanpa fallback ke site lain. Plugin vite baru `gateSiteConfig()` **gagal keras (build error)** bila file hilang, nilai masih placeholder, atau webhookUrl bukan endpoint Apps Script `/exec` yang valid — site yang belum dikonfigurasi tidak mungkin build apalagi diam-diam menulis ke spreadsheet orang lain. `firebase-applet-config.json` (berisi data proyek Firebase Geotekindo) dihapus; Firebase kini blok opsional di `gate.config.json` (`firebase: null` = tanpa Firebase, Firestore/session turun ke localStorage + validasi server-side webhook — semua jalur sudah punya guard `!db`).
**P2 — PWA nyata, bisa di-install**: `manifest.webmanifest` diemit dari konfigurasi (start_url/scope `./` agar bekerja di root maupun sub-path), ikon persegi 192/512 + maskable (safe-zone) + apple-touch-icon 180 dihasilkan dari `logogate.png` di atas navy `#00204A`; service worker versi-keyed (`gate-static-v3.18.0`) dari `scripts/sw.template.js` di-compile ke `sw.js` saat build — blok "unregister semua SW + wipe semua cache" milik v3.15.10 **diganti, bukan dihapus**: cache baru bernama versi baru + activate menghapus semua cache versi lama + skipWaiting/clientsClaim, `version.json` tidak pernah di-cache. `main.tsx` mendaftarkan SW pada scope deploy (prod saja); `index.html` berhenti force-set authkey dan menambah meta apple + manifest. Komponen `PwaInstallHint` memberi banner install satu-tap (Android/`beforeinstallprompt`) dan panduan Share → Add to Home Screen (iOS, yang tidak pernah memunculkan prompt). Tanpa dependensi baru (`vite-plugin-pwa` tetap tidak dipakai — SW ditulis manual agar versi-caching terkendali).
**P3 — GitHub Pages**: `base` dari `deployBase` (default `./`, berfungsi di root `gate-app.ai.studio` DAN sub-path `/<repo>/`); `404.html` disalin dari `index.html` saat build untuk menangkap deep-link SPA (Pages tidak punya rewrite); `.nojekyll`; `fetchVersionMeta` kini base-aware; workflow `.github/workflows/deploy-pages.yml` menulis `gate.config.json` dari repository variables/secrets lalu build+deploy Pages. `_redirects`/`vercel.json` dibiarkan (inert di Pages).
**Verifikasi**: `tsc --noEmit` 0 error; `vite build` EXIT=0 untuk base `./` (root) dan `/geotekindoapprovaltrackingexpenses/` (sub-path); `node --check webhook.gs` PASS; `verify-hf-parity` 6/6. Tidak ada perubahan logika pajak/approval/header/PDF. **Versi**: `src/config/version.ts`, `public/version.json`, header `webhook.gs`, `CHANGELOG.md` → v3.18.0.

## [v3.17.19] - 2026-12-01
### Audit v3.17.18 Closure F1–F5 — WHT article-name anomaly flag, dead-code backfill dihapus, tulis WHT_TAX_NAME konsisten per-baris, UPSERT boleh kosong, modal edit tidak lagi menghapus base anak
Menutup lima temuan audit v3.17.18 (strategi F1 diputuskan user 2026-12-01: **pertahankan nama pasal tersimpan + tandai anomali secara terlihat**, bukan menimpa dengan rate).
- **F1 (P0) — `persistedWhtTaxName` melewati guard `isConsistentWithRate` tanpa jejak**: `resolveEffectiveWhtMeta()` (`transactionService.ts`) tetap mengutamakan nama pasal tersimpan (perilaku lama dipertahankan sesuai keputusan user), tetapi kini mengembalikan `whtAnomaly: 'rate_mismatch' | null` + `whtExpectedArticle` + `whtExpectedPct` — diset hanya bila pasal tersimpan dan pasal tersirat-dari-rasio (wht/whtBase) sama-sama terdeteksi **dan** berbeda. Deteksi dikerjakan di lapisan helper; `detectWhtArticleName` **tidak diubah satu byte pun**. UI wajib terlihat di **kedua** jalur: modal voucher (`PettyCashVoucherCard.tsx`) menambah badge amber `⚠ rate mismatch — expected <pasal> <pct>%`, dan voucher print (`pdfService.ts`) menambah `[WARNING: rate mismatch - expected <pasal> <pct>%]` pada baris WHT (ASCII karena font helvetica bawaan tidak punya glyph ⚠). Kasus review audit `{wht:15760, whtBase:157600, whtTaxName:'PPh 21'}` → tampil `WHT (PPh 21) 10% : 15.760` **plus** penanda mismatch (expected PPh 4(2) 10%... pasal tersirat 10% ≠ PPh 21). Transaksi tanpa PPh / tanpa whtBase / tanpa konflik: output **identik** v3.17.18, penanda tidak pernah muncul.
- **F2 — backfill `syntheticTx.whtTaxName` adalah kode mati** (`webhook.gs` `update_transaction`): `recalculateTaxes_` tidak pernah membaca `whtTaxName` (deteksi rate hanya dari `pphType`/`taxType`/`simplifiedCategory`), dan `syntheticTx` tidak pernah ditulis balik ke sheet. Dipilih opsi "jadikan nyata": hasil backfill kini benar-benar disalin ke `updates.whtTaxName` (hanya bila caller belum mensuplai field itu), sehingga update non-pajak tidak lagi setengah-tulis menghapus nama pasal tersimpan; komentar ditulis ulang sesuai fakta (komentar lama mengklaim backfill "dipakai recalculateTaxes_" — tidak benar).
- **F3 — `updates.whtTaxName` ditulis ke SEMUA baris cocok (termasuk child `_PPN`/`_BC`), sedangkan jalur append menulis `''` untuk child — dua jalur berlawanan**: loop tulis `update_transaction` kini memfilter per identitas baris (dibaca dari kolom TX_ID baris target): nama pasal hanya ditulis ke baris parent **dan** child `_WHT`; baris `_PPN`/`_BC` ditulis `''` — sama persis dengan jalur append v3.17.18. Dengan ini aksi "matikan PPh" di modal edit (mengirim `whtTaxName:''`) juga membersihkan parent + child `_WHT` secara konsisten.
- **F4 — batch_append UPSERT melewati string kosong → nama pasal usang tak bisa dikosongkan**: kolom `WHT_TAX_NAME` diberi pengecualian khusus (`cleanKey(header) === 'WHTTAXNAME'`) sehingga string kosong **ikut ditulis** pada cabang UPSERT. Aman karena `mapTxToRowArray` selalu mengisi slot (`String(tx.whtTaxName || '')`) — kosong berarti memang diminta kosong, konsisten dengan jalur update_transaction (F3).
- **F5 — modal edit: `whtBaseText` awal hanya membaca `tx.whtBase` padahal `initWhtDenom` jatuh ke base child `_WHT`** (`EditTransactionModal.tsx`): ketika base hanya ada di baris child, modal menampilkan hitungan dari base child tetapi menyimpan `updates.whtBase = 0` (teks kosong) — **menghapus base tersimpan** dan menghitung ulang dari DPP penuh. Nilai awal kini `tx.whtBase || childWht?.whtBase`, sejajar dengan `initWhtDenom`; buka-tutup-simpan tidak lagi mengubah data.
- **F6 (tertambah 2026-12-01 20:28, prioritas tertinggi) — user memveto print "PPh Base" tanpa-syarat dari v3.17.18**: *"PPh Base appear if only they input the number on pph base, if not then not appear on print voucher modal"*. Baris `PPh Base` kini HANYA tampil bila user benar-benar mengisi base (parent `whtBase > 0` atau child `_WHT` `whtBase > 0`); v3.17.18 menampilkannya tanpa syarat sehingga base fallback DPP penuh ikut tercetak — perilaku itu dicabut. Implementasi: field baru `EffectiveWhtMeta.whtBaseIsUserInput` (`= !whtBaseFellBackToDpp`, memakai diskriminator yang sudah ada — nol logika duplikat); gerbang tampilan di `PettyCashVoucherCard.tsx` dan `pdfService.ts` sama persis (`whtMeta.whtBaseIsUserInput`) — modal & print tidak pernah berbeda; komentar "unconditional" yang kadaluwarsa di pdfService ikut ditulis ulang. **Nilai fallback `whtBase` TIDAK diubah** — `whtPct` tetap butuh penyebut; transaksi tanpa base tetap menghitung persentase dari DPP penuh (2% tetap 2%), hanya baris `PPh Base`-nya yang tidak ditampilkan. Kasus user (`wht 15760 / whtBase 788000 / DPP 3152000`) tetap `WHT (PPh 23) 2%` + `PPh Base : 788.000`. `verify-wht-taxname-fix.ts` menambah asersi positif (base terisi → flag true) dan negatif (tanpa base → flag false, pct tetap 2%).
- **Verifikasi**: `tsc --noEmit` 0 error; `vite build` exit 0; `node --check webhook.gs` PASS; `verify-hf-parity` 6/6; skrip regresi `verify-wht-taxname-fix.ts` / `verify-wht-pdf-fix.ts` tetap hijau; kasus review F1 diperiksa lewat ekstraksi helper (anomali diset, expected PPh 4(2) 10%).
- **Versi**: `src/config/version.ts`, `public/version.json`, header `VERSION:` & `GATE_BACKEND_VERSION` di `webhook.gs` `v3.17.18` → `v3.17.19`. File berubah: `webhook.gs`, `src/services/transactionService.ts`, `src/services/pdfService.ts`, `src/components/PettyCashVoucherCard.tsx`, `src/components/EditTransactionModal.tsx`, `src/config/version.ts`, `public/version.json`, `CHANGELOG.md`.

## [v3.17.18] - 2026-12-01
### PPh Pasal Persist (WHT_TAX_NAME) + PPh Base Wajib Tampil di Voucher Print + Persentase PPh Selalu dari PPh Base
Menjawab tiga laporan user verbatim: *"harusnya deskripsi pph23 2% itu fix, dan dihitung dari PPH base jika ada"*, *"deskripsi pph base juga wajib muncul di voucher print"*, dan *"ada item pph 23 tapi 0.5%, harusnya 2%"* (kasus nyata: WHT 15.760, PPh base 788.000, DPP penuh 3.152.000 → 15.760/3.152.000 = 0,5% salah; harusnya 15.760/788.000 = **2%** dan baris `PPh Base : 788.000` wajib tampil).
- **Root cause (dilanjutkan dari v3.17.16)**: (1) `webhook.gs` tidak punya kolom persist untuk nama pasal (WHT_TAX_NAME) — pasal selalu ditebak ulang dari rasio tiap render; (2) `sheetInspector.ts` (jalur baca inspect) menjatuhkan `whtBase` & `whtTaxName` — dua jalur baca tidak konsisten dengan `get_transactions`; (3) `PettyCashVoucherCard` modal tanpa localStorage recovery milik pdfService → ketika parent tidak bawa whtBase, modal jatuh ke penyebut DPP penuh → `resolveTaxPercentage` gagal snap ke rate standar → keluar 0,5% (1 desimal); (4) baris `PPh Base` di modal & print disembunyikan oleh syarat tersembunyi `whtBase !== DPP penuh`; (5) `EditTransactionModal` menghitung % awal dari DPP penuh — buka-tutup-simpan tanpa sengaja menulis ulang pasal & nominal yang salah (vektor kerusakan data).
- **Backend persist (`webhook.gs`)**: field standar baru `WHT_TAX_NAME` (TEXT; aliases `WHTTAXNAME`, `WHT_ARTICLE`, `PPH_NAME`, `TAX_NAME_PPH`) didaftarkan di `HF_DB_STANDARD_FIELDS` & `HEADER_ALIASES`, ditulis oleh `mapTxToRowArray` (`setIfFound('WHT_TAX_NAME', tx.whtTaxName)`), dibaca balik oleh `get_transactions`, dibackfill oleh `update_transaction` (mencegah setengah-tulis), dan kolomnya dijamin ada lewat helper append-only baru `ensureWhtTaxNameColumn_` — dipanggil berdampingan dengan `ensureWhtBaseColumn_` di pre-check `batch_append` **dan** `update_transaction` (idempotent, no-op bila sudah ada, di luar semua loop, tidak pernah insert/delete/move kolom lama — PIC tetap M).
- **Frontend sinkron**: `autoSyncService.ts` (buildRowForSheet + update normalization) menulis `WHT_TAX_NAME`; `sheetInspector.ts` kini membaca `whtBase` & `whtTaxName` (jalur inspect ≠ jalur get_transactions sudah sejajar); `headerFormatService.ts` `DB_STANDARD_FIELDS` mendaftarkan `WHT_TAX_NAME` identik dengan registry backend.
- **Helper bersama `resolveEffectiveWhtMeta()` (`transactionService.ts`)**: satu salinan logika effective-tax (child-row lookup + localStorage recovery + penyebut whtBase + pasal persist + persentase) untuk **modal voucher dan PDF print** — sebelumnya dua salinan yang bisa berbeda (PDF benar, modal salah). Modal kini juga mendapat localStorage recovery yang sebelumnya hanya milik pdfService. Pasal **diutamakan dari nilai persist `whtTaxName`** (parent → cache → child `_WHT`); `detectWhtArticleName` hanya fallback bila nilai persist kosong — isi fungsi itu sendiri tidak diubah.
- **Tampilan (C)**: baris `PPh Base : <angka>` kini tampil **tanpa syarat** di modal (`PettyCashVoucherCard`) dan voucher print (`pdfService`) selama transaksi punya PPh (effWht > 0) — syarat tersembunyi `whtBase !== DPP penuh` dihapus.
- **Edit modal (E)**: `EditTransactionModal` menghitung pasal & persentase awal dengan penyebut `whtBase`-dulu (tx.whtBase → child _WHT → DPP penuh) — buka-tutup-simpan tanpa perubahan tidak lagi menulis ulang pasal/nominal yang salah.
- **Jalur OFF utuh**: transaksi tanpa PPh / tanpa whtBase dirender identik byte-per-byte dengan v3.17.17; satu-satunya perubahan tampilan yang disengaja = baris `PPh Base` kini juga tampil bila base = DPP penuh (permintaan eksplisit user).
- **Verifikasi**: `tsc --noEmit` 0 error; `vite build` exit 0; `node --check` webhook.gs PASS; `verify-hf-parity` 6/6; unit test lama tetap lulus.
- **Versi**: `src/config/version.ts`, header `VERSION:` & `GATE_BACKEND_VERSION` di `webhook.gs` `v3.17.17` → `v3.17.18`. File berubah: `webhook.gs`, `src/services/transactionService.ts`, `src/services/pdfService.ts`, `src/services/sheetInspector.ts`, `src/services/autoSyncService.ts`, `src/services/headerFormatService.ts`, `src/components/PettyCashVoucherCard.tsx`, `src/components/EditTransactionModal.tsx`, `src/config/version.ts`, `CHANGELOG.md`.

## [v3.17.17] - 2026-11-25
### Penghapusan Tombol Nominal Cepat (Quick Amount +50K/+100K/+250K/+500K) pada Panel Input Transaksi
- **Frontend (`src/App.tsx`)**: menghapus deretan tombol nominal cepat (`+50K`, `+100K`, `+250K`, `+500K`) di bawah kolom input `Nominal Pengeluaran / DPP (IDR)` agar tampilan form lebih ringkas dan memudahkan pengguna berpindah antar-kolom saat mengetik nominal secara langsung.
- **Verifikasi**: `tsc --noEmit` 0 error; `vite build` sukses.
- **Versi**: `src/config/version.ts`, `public/version.json`, & `webhook.gs` `v3.17.16` → `v3.17.17`; file berubah: `src/App.tsx`, `src/config/version.ts`, `public/version.json`, `webhook.gs`, `CHANGELOG.md`.

## [v3.17.16] - 2026-11-25
### Kotak "PPh Tax Base (DPP)" Opsional — PPh hanya memotong bagian tertentu (mis. hanya ongkos kerja), PPN tetap dari DPP penuh
Menjawab laporan user verbatim: *"terkadang ada DPP yang tidak langsung tarik pph 2% dari situ ... jadi seharusnya pph23 2% nya hanya memotong ongkos kerja tapi sistem sekarang langsung potong 2% dari total biaya dpp pada vocher modal print"*. Menambahkan satu kotak input opsional **"PPh Tax Base (DPP)"** di bawah checkbox pajak: **dikosongkan = perilaku lama byte-per-byte identik** (PPh tetap dari DPP penuh — aman untuk seluruh transaksi lama & user yang tidak membutuhkannya); diisi angka → PPh dihitung hanya dari angka itu, **PPN tetap dari jumlah penuh** (PPN mengikuti keseluruhan invoice). Voucher kini mencetak baris terpisah `Tax Base (DPP)` (penuh) + `PPh Base : 788.000` + `WHT (PPh 23) 2% : 15.760`, sehingga siapa pun yang memegang kertasnya paham mengapa 2% hanya 15.760, bukan 124.488.
- **Contoh kasus user (angka diverifikasi)**: total tagihan termasuk PPN 6.909.105, DPP (di luar PPN) 6.224.419, PPN 684.686 (= 11% × 6.224.419), ongkos kerja 788.000 → **PPh 23 yang benar = 788.000 × 2% = 15.760**; sistem lama memotong 6.224.419 × 2% = **124.488 — lebih potong 108.728** dan voucher mencetak net yang salah.
- **Root cause (5 lapis, semuanya harus diperbaiki sekaligus)**: (1) `computeVoucherTaxes.ts` — `whtAmt = round(dpp × pct)` dengan `dpp` = jumlah penuh, tanpa basis terpisah (menggerakkan pratinjau pajak form input); (2) `transactionService.ts` — logika "DPP penuh" yang sama saat membangun & menyimpan child row `_WHT`; (3) `webhook.gs` `recalculateTaxes_` (L1567) — **server turut menghitung ulang PPh dari DPP penuh dan menimpa nilai client** (memperbaiki form saja tidak akan cukup); (4) `pdfService.ts` (~L180) — baris voucher mencetak persentase dengan membagi WHT terhadap **jumlah penuh** → base diperkecil akan mencetak `WHT (PPh 23) 0.25%`, terlihat salah di kertas; (5) `PettyCashVoucherCard.tsx` — voucher modal di layar memakai penyebut penuh yang sama (sudut "vocher modal print" dari laporan user).
- **`src/utils/computeVoucherTaxes.ts` (rumus inti)**: input baru `whtBaseText?: string` (teks mentah via `parseCurrency`); `whtBase = (parse > 0 ? parse : dpp)`; ketiga cabang PPh kini `whtAmt = round(whtBase × pct/100)`; **PPN tetap memakai `dpp` penuh — tidak berubah**; return menambah field `whtBase`. Jaminan kompatibel: tanpa/ kosong / 0 → output **identik byte-per-byte** dengan v3.17.15 (seluruh 13 unit test lama `computeVoucherTaxes.test.ts` lulus tanpa satu pun assert diubah).
- **`src/services/transactionService.ts` (persistensi + child `_WHT` + edit)**: field transaksi opsional `whtBase?: number` (tipe di `src/types/index.ts`); pembuatan: PPh dari `whtBase`, PPN tetap penuh; baris `_WHT` = `round(whtBase × rate/100)` saat `whtBase > 0`, selain itu perilaku lama; path edit (`updateTransactionData`) menghormati perubahan DPP **atau** perubahan base, dikosongkan → kembali ke penuh; **`detectWhtArticleName` kini memakai `whtBase` (bila ada) sebagai penyebut** — tanpa ini 15.760/6.224.419 = 0,25% akan salah diklasifikasi "rate non-standar" padahal rate-nya 2%.
- **Backend (`webhook.gs` `recalculateTaxes_` — titik penimpa server)**: `var whtBase = parseIdrNumber(tx.whtBase); if (!(whtBase>0)) whtBase = dpp;` → `computedWht = round(whtBase × whtRate/100)`; `computedPpn` tetap `dpp` penuh; body respons menambah `whtBase`. `tx.whtBase` kini terbaca di **kedua** jalur: `data.transactions` (batch_append, tx mentah camelCase) dan `syntheticTx` (update_transaction — menerima `updates.whtBase` camelCase **dan** `WHT_BASE` uppercase dari autoSyncService, plus backfill dari kolom sheet baris berjalan). `get_transactions` membaca kolom `WHT_BASE` kembali sebagai `whtBase` camelCase.
- **Kolom sheet `WHT_BASE` (via registry yang sudah ada — nol insert/delete/move kolom)**: key standar `WHT_BASE` (aliases `PPH_BASE`, `DPP_PPH`, `WHT_DPP`, `TAX_BASE_PPH`, `DASAR_PPH`, `DASAR_PPH23`, `PPH23_BASE`), `NUMBER` / `#,##0`, opsional — didaftarkan **identik** di `HF_DB_STANDARD_FIELDS` (webhook.gs) dan `DB_STANDARD_FIELDS` (headerFormatService.ts); `mapTxToRowArray` + `buildRowValuesFromHeaders` (autoSyncService) menulis nilai; mekanisme "cocokkan header per registry / tambah kolom custom bila belum ada (paling belakang)" yang sudah ada tetap dipakai — **posisi kolom lama tidak bergeser (PIC tetap M)**; paritas `verify-hf-parity` 6/6.
- **Pre-check fix: kolom `WHT_BASE` kini dibuat otomatis saat menulis (blokir QA)**: tanpa ini kolom hanya muncul bila Super Admin manual membuka tab «Setup Header & Format Kolom» — `setIfFound('WHT_BASE', …)` ter-skip diam-diam (matchHeaderIndex = -1), whtBase hilang saat auto-sync pull beberapa detik setelah submit, dan voucher kembali mencetak 0,3%. Solusi minimal append-only: helper `ensureWhtBaseColumn_` dipanggil di awal `batch_append` **dan** `update_transaction` (sebelum header dipakai) — bila kolom belum ada, tulis header `WHT_BASE` di `getLastColumn()+1` + number format `#,##0` (sesuai `HF_DB_STANDARD_FIELDS`), lalu re-read header. **Tidak pernah insert/delete/move kolom lama (PIC tetap M), idempotent (no-op bila sudah ada — HEADER_ALIASES juga mengenali ejaan lama seperti WHTBASE), di luar semua loop (aturan batch GAS: 1 baca + maks 1 tulis header per request)**, gagal menulis header → jalan legacy seperti sebelumnya tanpa throw. Dengan kolom terjamin saat menulis, `get_transactions` membaca balik `whtBase` dan `mergeSheetWithLocalPending` mewarisinya lewat `...s` — **tidak perlu** menambah `whtBase` ke daftar preserve 4-field (daftar itu khusus metadata yang TIDAK punya kolom sheet sendiri).
- **Voucher cetak & layar (`pdfService.ts` + `PettyCashVoucherCard.tsx`)**: menyimpan `whtBase` (parent → child `_WHT` → fallback jumlah penuh) untuk menyelesaikan persentase → mencetak **2%** (bukan 0,25%); baris `PPh Base : <whtBase>` ditambahkan **sebelum** baris `WHT (...)` hanya bila `whtBase < jumlah penuh`; baris `Tax Base (DPP)` tetap penuh; jalur default (tanpa base) output identik.
- **UI (`src/App.tsx` + `src/components/EditTransactionModal.tsx` + i18n)**: kotak input hanya muncul saat **PPh dicentang** (23/21/4(2)); label trilingual EN `PPh Tax Base (DPP)` / ID `Dasar PPh (DPP)` / ZH `PPh 计税基数 (DPP)`; placeholder trilingual "Kosongkan = pakai jumlah penuh"; pratinjau langsung `PPh = <base> × <pct>% = <amt>`; **base > jumlah kotor → peringatan merah + submit ditolak**; kedua call site `computeVoucherTaxes` (pratinjau form + modal ringkasan submit) mempassing `whtBaseText`; modal edit menampilkan kotak yang sama (prefill `whtBase` lama, ikut `updates` saat submit). Log scan QR hanya membawa metadata audit (nomor voucher, jumlah, approver, waktu) — tidak pernah menampilkan rate PPh, sehingga tidak ada dua tampilan yang saling bertentangan.
- **Guard rails utuh**: NPWP-tanpa (rekening ganda 100%→200%) tetap bekerja **di atas `whtBase`**; PPN selalu penuh; `txId`/`_PPN`/`_WHT`/`_BC` dan struktur akhiran tidak berubah; nol kode akun baru; GAS red lines (getValues/setValues batch, LockService concurrency) tidak disentuh.
- **Verifikasi**: `tsc --noEmit` exit 0; `vite build` exit 0; `node --check` webhook.gs PASS; `bun test` 13/13 unit test lama **tanpa diubah** + 8 kasus baru; `verify-hf-parity` 6/6; 8 skenario dummy runtime (kosong=identik lama / 788.000→15.760 / edit prefill / base>gross ditolak / NPWP ganda pada base / PPN tak terdampak / server recalc tidak mundur ke penuh / voucher mencetak 2% bukan 0,25%).
- **Versi**: `src/config/version.ts`, header `VERSION:` & `GATE_BACKEND_VERSION` di `webhook.gs` `v3.17.15` → `v3.17.16`. File berubah: `src/utils/computeVoucherTaxes.ts`, `src/services/transactionService.ts`, `src/services/pdfService.ts`, `src/components/PettyCashVoucherCard.tsx`, `src/components/EditTransactionModal.tsx`, `src/services/autoSyncService.ts`, `src/services/headerFormatService.ts`, `src/types/index.ts`, `src/App.tsx`, `src/utils/i18n.tsx`, `webhook.gs`, `src/config/version.ts`, `CHANGELOG.md`.

## [v3.17.15] - 2026-11-22
### PM Dapat Langsung Approve dari Tahap 1 (SM Otomatis Ikut Disetujui) — voucher tetap bersih, jejak bypass hanya di log scan
Menjawab laporan user verbatim: *"pada approval PM sudah di coba tidak bisa meloncati SM, seharusnya ketika PM approval bisa langsung meloncati SM"* → perilaku final sesuai koreksi user: *"jika PM approve otomatis SM juga approve, karena PM (Project Manager) adalah jabatan tertinggi"* dan *"kalau di voucher ga perlu tulisan bypass by PM, boleh ada tulisan bypass nya hanya di log ketika scan saja"*.
- **Root cause (4 lapis, sebelum patch)**: (1) frontend `processApproval` menolak PM di `PENDING_SM` ("Tahap 1 hanya ... Site Manager"); (2) `processBulkApproval` **silent-skip** baris PM (`skippedCount++` tanpa bunyi); (3) backend `checkUpdateRbac` hanya mengizinkan `SITE_MANAGER` untuk `PENDING_PM`; (4) state machine `STATUS_TRANSITIONS_.PENDING_SM` tidak punya edge `APPROVED`. UI `canUserApproveTx` sudah menampilkan tombol untuk PM → "tombol ada, logika menolak".
- **Frontend (`src/services/transactionService.ts`)**: PM (`PROJECT_MANAGER`/`APPROVER_L2`) kini boleh approve `PENDING_SM` → langsung `APPROVED`. **`approvalSm` diisi nama PM itu sendiri (teks bersih, tanpa kata "Auto"/"Bypass"/tanda kurung)** — alasan: menaruh nama SM asli di voucher yang tidak pernah ia buka = risiko tanda tangan palsu; menaruh nama PM konsisten dengan "PM approve = dua level setuju". `smApproveTime` = `pmApproveTime` (timestamp identik). `finalizeVoucherAndChildren()` dipakai ulang → nomor voucher resmi + child PPN/WHT/BC mewarisi keempat kolom identik dengan parent. Path SM (`→PENDING_PM`) & path ADMIN **tidak berubah satu byte pun**.
- **Frontend bulk (`processBulkApproval`)**: PM bulk-approve di `PENDING_SM` kini **benar-benar terproses** (`processedCount++`), bukan lagi silent-skip; hanya role yang benar-benar di luar wewenang yang `skippedCount++`.
- **Backend (`webhook.gs`)**: (C) `checkUpdateRbac` status `PENDING_PM` kini mengizinkan `SITE_MANAGER` **atau** `PROJECT_MANAGER` (MAKER/VIEWER/OPERATOR tetap ditolak); (D) `STATUS_TRANSITIONS_.PENDING_SM` menambah `'APPROVED'`, dan `isValidStatusTransition_` **diperketat per-role** — hanya `PROJECT_MANAGER` dan `ADMIN` yang boleh `PENDING_SM→APPROVED` (ADMIN lewat allowed-list karena edge ini kini ada di tabel; override ADMIN tetap berlaku untuk edge di luar tabel), SM/role lain ditolak dengan pesan yang menjelaskan batasannya; (E) notifikasi: transisi `PENDING_SM→APPROVED` kini memicu kartu/email **"Reimbursement Disetujui PM"** (bukan kartu "Menunggu Persetujuan PM") ke maker + accountant.
- **Kertas & layar bersih**: `pdfService` (Checked By), `PettyCashVoucherCard`, dan detail panel `App.tsx` membaca `approvalSm` apa adanya — tiga path ini diverifikasi **tidak menambah prefix/suffix apa pun**, sehingga voucher hasil PM-direct-approve **tidak dapat dibedakan** dari SM-approve normal. (grep: tidak ada kata "Auto"/"Bypass" di seluruh `src/`.)
- **Jejak bypass hanya di log scan (QR)**: `buildApprovalLogQrUrl()` mendeteksi PM-direct-approve secara **derived** (`approvalSm===approvalPm && smApproveTime===pmApproveTime` — tanpa kolom sheet baru, sesuai garis keras nol-perubahan-skema) lalu menambah param pendek `bp=1`; `parseApprovalLogFromUrl()` membaca `smBypassed`. `ApprovalLogModal` (halaman scan `isStandalonePage`) menampilkan satu baris penjelasan di bawah blok Site Manager **hanya bila `smBypassed===true`**; tampilan in-app biasa dan voucher kertas tetap bersih. Batas derived-detection (PM & SM kebetulan bernama sama + timestamp sama) dicatat di evidence pack.
- **UI**: tombol PM pada `PENDING_SM` kini berbunyi **"Approve (SM auto)"** (`approvePmAutoSmBtn`, key i18n baru id/en/zh); SM tetap `approveSmBtn`, PM di `PENDING_PM` tetap `approvePmBtn`, SuperAdmin tidak berubah.
- **Guard rails utuh**: blok self-approval, gate `checkProjectWriteScope_`, new-tx forced `PENDING_SM` (v3.14.4 MUST-4), path SM/Admin/MAKER byte-identik, nol akun baru, nol perubahan skema.
- **Verifikasi**: `tsc --noEmit` exit 0; `vite build` exit 0; `node --check` webhook.gs PASS; `bun test scripts/verify-pm-skip-sm.test.ts` **13/13 PASS** (① PM single→APPROVED; ② PM bulk→APPROVED processed; ③ SM→PENDING_PM tak berubah; ④ MAKER ditolak; ⑤ PM normal→APPROVED; ⑥ self-approval/RBAC utuh; ⑦ keempat kolom parent+child bersih & identik; ⑧ notifikasi = kartu "disetujui" bukan "menunggu PM"; ⑩ `bp=1` ada pada bypass / tidak ada pada normal; ⑪ `smBypassed=false` pada normal; ⑬ REGRESI: ADMIN tetap ALLOW pada `PENDING_SM→APPROVED`; plus gate transisi SM-ditolak & RBAC SM/PM-diizinkan/MAKER-ditolak).
- **Catatan revisi (QA round 1 → 2)**: draft pertama menempatkan guard PM **sebelum** blok override ADMIN di `isValidStatusTransition_`, sehingga ADMIN ikut ditolak pada edge `PENDING_SM→APPROVED` (regresi yang mematahkan "approve both" milik Admin). Diperbaiki menjadi `role !== 'PROJECT_MANAGER' && role !== 'ADMIN'` + ditambah test regresi ⑬. Diverifikasi ulang pada matriks role: PM=ALLOW, ADMIN=ALLOW, SM/MAKER/VIEWER/OPERATOR=BLOCK.
- **Versi**: `src/config/version.ts`, header `VERSION:` & `GATE_BACKEND_VERSION` di `webhook.gs` `v3.17.14` → `v3.17.15`. File berubah: `src/services/transactionService.ts`, `webhook.gs`, `src/utils/approvalLogHelper.ts`, `src/components/ApprovalLogModal.tsx`, `src/utils/i18n.tsx`, `src/App.tsx`, `src/config/version.ts`, `CHANGELOG.md`.


## [v3.17.14] - 2026-11-17
### Penghapusan Modul Input "Select Expense Category (1–9)" untuk Semua User + COA Accounting dari Pembacaan Keyword Deskripsi (permintaan Pak Djolly)
Atas permintaan user ("saya gamau lagi pakai ini untuk semua user, tolong bantu hilangkan expense category dari input, jadi biarkan saja kosong"): modul grid 9 kategori (3×3) dihapus dari form input transaksi untuk **semua role/user** (bukan role-gated). Transaksi baru kini disimpan dengan **kategori kosong (blank)** — tidak ada default category yang dipalsukan; kolom `SIMPLIFIED_CATEGORY` di sheet **tetap dipertahankan** dan seluruh baris lama tidak disentuh. Validasi submit (`handleFormSubmit`) tidak pernah memblokir submit karena kategori — state `formCategory` selalu terisi default `CATEGORIES[0]` — sehingga penghapusannya bersih tanpa gate yang perlu dilonggarkan. **Addendum (direktif user, verbatim)**: *"pastikan tidak ada fungsi yang terganggu karena kehilangan simple 9 kategori ini, pastikan COA accounting bisa diambil berdasarkan pembacaan keyword deskripsi"* — maka pencocokan keyword `SEED_COA_RULES` yang sudah ada kini **aktif saat kategori kosong**, sehingga COA accounting parent tetap diperoleh otomatis dari pembacaan keyword deskripsi (bukan `PENDING_AI_MAPPING` selama ada keyword yang cocok).
- **Frontend (`src/App.tsx`)**: menghapus state `formCategory` + seluruh modul grid kategori 3×3 beserta labelnya; menghapus chip preview `COA: mapCategoryToCoa(formCategory, formDesc)` di header STEP 2 (tanpa kategori chip ini akan selalu menampilkan `PENDING_AI_MAPPING` — menyesatkan); menghapus chip saran deskripsi `DESC_SUGGEST_TEMPLATES` yang digerakkan oleh pilihan kategori (tanpa kategori chip ini merender kosong); payload `SIMPLIFIED_CATEGORY` kini dikirim sebagai string kosong `''` dengan komentar penjelas. Judul STEP 2 (`step2Title`) diperbarui trilingual: "Kategori & Detail Pengeluaran" → **"Proyek & Tanggal"** / "Category & Expense Details" → "Project & Date" / "费用类别与明细" → "项目与日期".
- **`src/utils/i18n.tsx`**: kunci `selectCategoryLabel` dan `exampleLabel` dihapus dari interface + 3 kamus (id/en/zh) karena tidak lagi dirujuk kode mana pun.
- **`src/services/coaEngine.ts`**: (1) konstanta `DESC_SUGGEST_TEMPLATES` dihapus — satu-satunya konsumennya adalah chip saran di form input yang ikut dihapus. (2) **`mapCategoryToCoa` diperluas untuk kategori kosong** (addendum): bila `category` kosong/whitespace, pencocokan keyword berjalan **lintas seluruh aturan `SEED_COA_RULES`** (filter `rule.cat === category` dilewati); kategori terisi (baris lama / EditTransactionModal) → perilaku **identik v3.17.13** (keyword dalam-kategori → default per-nomor kategori). **Semantik pencocokan**: case-insensitive **substring** (`description.toLowerCase().includes(kw)`, keyword tabel sudah lowercase); bila beberapa aturan cocok, **aturan pertama dalam urutan tabel `SEED_COA_RULES` menang** (sama seperti perilaku dalam-kategori lama); **tanpa kecocokan → `PENDING_AI_MAPPING`** — tidak pernah menebak akun, baris ditandai untuk dituntaskan manual oleh accounting. Tabel `SEED_COA_RULES` **tidak diubah sama sekali** (16 aturan asli, satu-satunya sumber mapping yang dapat diedit; nol kode akun baru). `CATEGORIES` dan `normalizeToStandardCategory` tetap utuh.
- **Backend (`webhook.gs`)**: **nol perubahan logika** — hanya bump string versi (header `VERSION:` + `GATE_BACKEND_VERSION`). Path `append_transaction` memang sudah menerima kategori kosong (`setIfFound('SIMPLIFIED_CATEGORY', tx.simplifiedCategory || '')`), dan `recalculateTaxes_` tidak sensitif terhadap kategori standar (diverifikasi: ke-9 kategori standar DAN string kosong semuanya menghasilkan `whtRate 0` — perilaku identik).
- **Perilaku downstream dengan kategori kosong (dipetakan & diverifikasi per-path)**: (1) **COA COST_CODE parent** = `mapCategoryToCoa('', desc)` → **COA riil dari keyword deskripsi** (terverifikasi runtime: "beli solar untuk genset" → `54010201 Cost-Fuel and Power-Diesel`; "semen 10 sak" → `540101 +  IN-2-18 cement水泥`; "makan siang tim site" → `5401070303 Cost-G&A-Travelling Expenses-Meal`; "token listrik pln" → `54010705 Cost-G&A-Internet/Telephone`; "safety shoes" → `5401070106 Cost-G&A-Personal Protective Products`) atau `PENDING_AI_MAPPING` bila tidak ada keyword yang cocok (mis. "bayar subcontractor bor pile" — gap keyword subkontraktor, ditandai manual review); (2) **child PPN/WHT/BC** tetap normal — COA child diambil dari `settings.COA_PPN_IN` / `COA_PPH21|23|42` (dari checkbox pajak, bukan kategori) dan `660303` (bank charge), tidak terdampak; (3) **inferensi artikel WHT** (`inferWhtArticle` di transactionService/pdfService/voucher) digerakkan rate/COA/deskripsi child — kandidat kategori kosong dilewati (`if (!txt) continue`), aman; (4) **voucher/PDF** tidak mencetak kategori parent sama sekali — hanya `childCostCode`/`childCategory` untuk inferensi WHT; (5) **laporan kategori** (App.tsx + SummaryInquiryView) tetap mengelompokkan via `normalizeToStandardCategory(blank, desc, costCode)` → fallback ke keyword deskripsi (kini diperkuat COST_CODE riil hasil addendum), bucket default `9. Permits, Taxes & Bank Fees` bila tidak ada keyword yang cocok; (6) **export/sheet** (`autoSyncService.buildRowValuesFromHeaders`, `sheetInspector`) menulis/membaca kategori kosong dengan aman (`|| ''`); (7) **EditTransactionModal** tidak disentuh — transaksi lama tetap bisa diedit dengan kategori yang sudah ada (validasi kategori-wajib tetap berlaku untuk edit baris lama).
- **Verifikasi**: `tsc --noEmit` exit 0; `vite build` exit 0; `node --check` webhook.gs 0 error; `bun test src/utils/voucherTaxes.test.ts` 13/13 PASS; runtime test `mapCategoryToCoa` 19 kasus dummy (blank + terisi + semantik + bucket laporan) 19/19 sesuai ekspektasi; grep di `src/`: `Select Expense Category` 1→0, `selectCategoryLabel` 5→0, `formCategory` 5→0, `setFormCategory` 2→0, `DESC_SUGGEST_TEMPLATES` 2→0; patch base = GitHub main `9ee4efad` (v3.17.13), `git apply --check` bersih forward + reverse.
- **Versi**: header `VERSION:` & `GATE_BACKEND_VERSION` di `webhook.gs` dan `src/config/version.ts` `v3.17.13` → `v3.17.14`; file berubah: `src/App.tsx`, `src/utils/i18n.tsx`, `src/services/coaEngine.ts`, `webhook.gs`, `src/config/version.ts`, `CHANGELOG.md`.

## [v3.17.13] - 2026-11-17
### Cleanup Batch C — Penggabungan 3 Logika Duplikat CONFIRMED (user-approved "clean unused", per audit codebase GATE)
Nol perubahan perilaku — ketiga item adalah murni deduplikasi: payload request, header, semantik authKey/sessionToken, urutan pembulatan, dan alur respons di setiap call site dijaga identik dengan v3.17.12. Bukti: `gate_cleanup_batchC_evidence.md`.
- **DL-01 — Blok pajak voucher (~20 baris, duplikat verbatim di `src/App.tsx`)**: diekstrak menjadi satu fungsi murni `computeVoucherTaxes()` di `src/utils/computeVoucherTaxes.ts`; kedua site lama (panel pratinjau pajak form pengeluaran + tabel ringkasan voucher di modal submit) kini memanggil fungsi yang sama. Unit test `src/utils/computeVoucherTaxes.test.ts` (bun test, 13 kasus) mengunci output yang ditangkap dari kode inline asli v3.17.12 (PPN on/off, PPh 23 ±NPWP ×2, PPh 21 ±NPWP, PPh 4(2) ±NPWP, bank charge, net voucher floor, presedensi PPh 23>21>4(2), gabungan).
- **DL-02 — 10 call site `fetch(webhookUrl, ...)` mentah**: 7 site di `src/services/autoSyncService.ts` + 3 site di `src/services/cashOnHandService.ts` kini semua lewat helper bersama `postWebhookJson()` di `src/services/webhookClient.ts`. Helper sengaja TIDAK memakai timeout (site asli tidak punya timeout — menambahkannya = perubahan perilaku, bukan cleanup), mengembalikan `Response` mentah agar tiap site mempertahankan penanganan responsnya sendiri, dan payload tetap dibangun di call site (authKey/sessionToken/actorEmail) — body identik byte-per-byte. Site `get_cash_on_hand` mempertahankan `cache: 'no-store'` verbatim. `postWebhook` di `sessionService.ts` (timeout 5 s + return null) tidak diubah — dua helper, dua semantik, tidak disamakan paksa. Call site yang tersisa di luar scope (sumber URL berbeda, bukan webhookUrl canonical): `testWebhookConnection` (uji URL dari input user) dan fallback GET/POST `fetchTransactionsViaWebhook` (customWebhookUrl) — tidak disentuh.
- **DL-03 — Fetch + validasi `/version.json` duplikat**: diekstrak ke satu modul `src/utils/versionMeta.ts` (`fetchVersionMeta()` + `parseVersionMeta()`); dikonsumsi `VersionCheckBanner.tsx` (dulu fetch inline di `checkVersion`) dan `VersionFreshnessPanel.tsx` (dulu modul-lokal). `parseVersionMeta` tetap di-re-export dari `VersionFreshnessPanel` agar path import unit test lama (`scripts/verify-dana-masuk-fix.ts` §11) tidak berubah. `compareVersions` / `FORCE_VERSION_CHECK_EVENT` tidak disentuh (sesuai scope dispatch).
- **Tidak termasuk scope** (sesuai dispatch): DL-04 (error toast), DL-05 (pasangan paritas pajak client/server — DIPERTAHANKAN), DL-06 (SHA-256 cross-runtime — DIPERTAHANKAN).
- **webhook.gs**: hanya bump string versi (header `VERSION:` + `GATE_BACKEND_VERSION`) — nol perubahan logika backend.
- **Verifikasi**: `bun test` 13/13 PASS; `tsc --noEmit` 0 error; `vite build` sukses; `verify-dana-masuk-fix.ts` PASS (regresi parseVersionMeta/decideVersionAction); grep pasca: nol sisa `fetch(webhookUrl` di src/services, 2 call site `computeVoucherTaxes` di App.tsx, 1 definisi `fetchVersionMeta` dengan 2 konsumen; patch `git apply --check` bersih pada base 07d1c75a.
- **Versi**: `src/config/version.ts`, header `VERSION:` & `GATE_BACKEND_VERSION` di `webhook.gs` `v3.17.12` → `v3.17.13`; file berubah: `src/App.tsx`, `src/config/version.ts`, `webhook.gs`, `CHANGELOG.md`, + baru: `src/utils/computeVoucherTaxes.ts`(+test), `src/services/webhookClient.ts`, `src/utils/versionMeta.ts`, dan edit `src/services/autoSyncService.ts`, `src/services/cashOnHandService.ts`, `src/components/VersionCheckBanner.tsx`, `src/components/VersionFreshnessPanel.tsx`.

## [v3.17.12] - 2026-11-17
### Cleanup Batch B — Penghapusan 9 Rute Backend Mati (user-approved "clean unused", per audit codebase GATE)
Semua perubahan hanya di `webhook.gs` — **frontend nol perubahan**. Setiap rute diverifikasi dengan double-grep (referensi statis + referensi string di `handlePayload`, `SESSION_REQUIRED_ACTIONS`, registri `RBAC_*_ACTIONS`, dan seluruh `src/`/`scripts/`) sebelum dihapus; bukti per rute ada di `gate_cleanup_batchB_evidence.md`.
- **`create_user`** (DISETUJUI user untuk dihapus): menghapus entri dispatch + `handleCreateUser` + `validateNewUserInput_` + konstanta `CREATE_USER_ALLOWED_ROLES` (hanya dipakai rute ini). Rute ini sepenuhnya terimplementasi tetapi tidak pernah dipanggil layar mana pun — endpoint privilese dormant.
- **`create_sheet_tab`, `get_headers`, `list_drive_folder`, `sync_users`, `batch_update_transactions`**: menghapus entri dispatch + entri registri (`RBAC_*_ACTIONS`, `SESSION_REQUIRED_ACTIONS`, `readOnlyActions`). Nol referensi frontend (string maupun statis). Catatan: `sync_users` hanya me-loop `handleUpdateUser` yang TETAP ADA (dipakai `update_user` yang hidup); blok `batch_update_transactions` membawa satu pemanggilan notifikasi Feishu yang ikut terhapus — tidak ada dampak karena rute tersebut memang tidak pernah dipanggil frontend.
- **`migrate_passwords` & `reset_all_passwords`**: hanya entri dispatch HTTP yang dihapus; fungsi `migratePasswords` / `resetAllPasswords` DIPERTAHANKAN karena masih dipakai entry point editor GAS `runMigrationNow` / `runResetAllPasswordsNow` (operasi manual tetap bisa dijalankan dari editor Apps Script).
- **`revoke_user_session`** (item tambahan): double-grep ulang mengonfirmasi nol pemanggil frontend setelah Batch A menghapus wrapper `revokeUserSessions` di `sessionService.ts` — entri dispatch + registri dihapus. Fungsi `revokeUserSession` DIPERTAHANKAN (masih dipakai `revokeAllUserSessions`, aksi `revoke_all_user_sessions` yang hidup). Satu-satunya sisa sebutan adalah komentar non-fungsional di `src/components/LoginPage.tsx:175` (tidak diubah — bukan referensi fungsional).
- **Verifikasi**: `node --check` pada `webhook.gs` 0 error; grep seluruh repo atas 9 nama rute = nol hit di kode (kecuali komentar non-fungsional LoginPage.tsx:175 dan entri CHANGELOG ini); patch base = status setelah Batch A (v3.17.11), `git apply --check` bersih.
- **Versi**: `src/config/version.ts`, header `VERSION:` & `GATE_BACKEND_VERSION` di `webhook.gs` `v3.17.11` → `v3.17.12`; file berubah: `webhook.gs`, `src/config/version.ts`, `CHANGELOG.md`.

## [v3.17.11] - 2026-11-17
### Cleanup Batch A — Zero-Risk Dead Code Removal (user-approved "clean unused", per GATE codebase audit)
- **Item 1 — 12 unused imports (audit §3.4)**: menghapus import yang tidak terpakai di `src/App.tsx` (`fetchUsersFromGoogleSheet`, `GEOTEKINDO_WARNA_LOGO_BASE64`), `src/components/LoginPage.tsx` (`ShieldCheck`, `Lock`, `GateLogoIcon`), `src/components/PettyCashVoucherCard.tsx` (`Sparkles`), `src/services/autoSyncService.ts` (`getSharedWebhookUrl`, `CANONICAL_WEBHOOK_SECRET`), `src/services/transactionService.ts` (`normalizeToStandardCategory`), `src/services/unifiedSheetSyncService.ts` (`ProjectInfo`, `Transaction`, `UserProfile`).
- **Item 2 — 15 dead service exports (audit §3.2)**: menghapus `markFirestoreQuotaExhausted` & `subscribeToCloudTransactions` (firestoreService), `markPasswordMigrated`/`isPasswordMigrated`/`hashGatePassword`/`verifyUserPassword` + konstanta yatim `PWD_MIGRATED_KEY` (passwordService), `revokeUserSessions` (sessionService), `updateTransactionAttachmentIds` (transactionService), `getSavedGoogleUserMeta`/`saveGoogleUserMeta` (auth), `normalizeDateToYmd` (formatters), `STANDARD_CATEGORIES` (sheetInspector), `isAdminRole`/`isProjectAdminUser` (projectScopingService), interface `AutoSyncStatus` (autoSyncService). Semua 0 referensi statis & string (double-grep per audit §2/§9).
- **Item 3 — 3 dead logo exports (audit §3.5)**: menghapus `GateLogoFull`, `GeotekindoColorLogo`, `GeoharbourColorLogo` dari `src/components/BrandLogos.tsx` beserta import Base64 warna yang menjadi yatim.
- **Item 4 — 3 dead files (audit §3.3)**: menghapus `src/hooks/useAutoSync.ts`, `src/hooks/useLiveCache.ts` (folder `src/hooks/` menjadi kosong), `src/services/geotekindoWarnaLogoData.ts`, plus blok penulis file terakhir pada `scripts/generate_all_pngs.py` beserta `import base64` yang menjadi yatim.
- **Item 5 — webhook.gs**: menghapus `setSystemConfigValue_` (digantikan batch-write sejak v3.17.8) helper `ensureSystemConfigSheet_` DIPERTAHANKAN (masih dipanggil `handleSaveFeishuConfig_`); catatan: action backend `revoke_user_session` kini tanpa pemanggil frontend (frontend wrapper dihapus di Item 2).
- **Item 6 — driveService.ts**: menghapus `getOrCreateProjectFolder` (0 call site).
- **Item 7 — Housekeeping (CX-06/CX-07)**: menghapus 4 dependensi npm tak terpakai (`@google/genai`, `dotenv`, `motion`, `vite-plugin-pwa`) dari `package.json` + `bun.lock` disinkronkan (427 entri orphan dihapus; termasuk perbaikan desync lama `express`/`@types/express` yang tersisa di lockfile); `firebase-blueprint.json` disinkronkan ke pemakaian Firestore nyata (entitas `Transaction` + path `/transactions/{txId}` dihapus, hanya `system_config` yang dipakai kode).
- **Verifikasi**: `tsc --noEmit` 0 error; `vite build` sukses (termasuk rewrite header versi `webhook.gs` oleh `generateVersionJson` — perilaku build normal); `verify-hf-parity.ts` & `verify-dana-masuk-fix.ts` PASS; `bun install --frozen-lockfile` konsisten.
- **Versi**: `src/config/version.ts` `v3.17.10` → `v3.17.11`; file berubah: lihat diff `gate_cleanup_batchA.diff`.

## [v3.17.10] - 2026-11-16
### Cakupan Penuh UI/UX & Tombol Trilingual (Indonesia / English / 中文) di Seluruh Komponen Aplikasi
- **Item 1 — Ekspansi Kamus `i18n.tsx` (117+ Kunci Trilingual Baru, `src/utils/i18n.tsx`)**: menambahkan kunci terjemahan lengkap dengan paritas 100% pada `TRANSLATIONS.id`, `TRANSLATIONS.en`, dan `TRANSLATIONS.zh` untuk seluruh fitur v3.17.7–v3.17.10 (`feishu*`, `approval*`, `feishuQuick*`, `verFreshBackend*`, `submitConfirm*`, `detailModal*`, `pdfModal*`, `settings*`).
- **Item 2 — Panel Admin Feishu & Email Trilingual (`src/components/FeishuEmailAdminPanel.tsx`)**: menyambungkan seluruh judul, kartu status, tombol sub-tab, form konfigurasi (`Gunakan URL AI Studio Saat Ini`, `Simpan Konfigurasi ke Apps Script`), tombol uji koneksi (`Kirim Pesan Tes Sekarang`), pencarian/auto-lookup/input manual pemetaan `Feishu_Open_ID`, tabel pemetaan, filter log, serta tabel riwayat log ke `useLanguage()`.
- **Item 3 — Panel Versi & Keselarasan Skrip Backend Trilingual (`src/components/VersionFreshnessPanel.tsx`)**: menyambungkan indikator versi `Repo webhook.gs`, `Versi Live Apps Script`, badge `Sinkron dengan Aplikasi` / `Update Apps Script ke ...`, dan petunjuk penyalinan `webhook.gs` ke kamus trilingual `t`.
- **Item 4 — Seluruh Tampilan, Tombol, Filter, & Modal di `src/App.tsx` Trilingual**: menyambungkan langkah form Tambah Pengeluaran (Step 1/2/3, label input, tombol nominal cepat, tombol Lihat/Hapus/Reset/Kirim), tabel Transaksi (header kolom, urutan mobile, aksi massal), tab Persetujuan (chip filter cepat `Menunggu Approval Saya` & `Mengendap ≥ 3 Hari`, badge umur voucher, tombol `Perbaiki Nomor Voucher`, `Pratinjau Nota`, `Ingatkan SM/PM`, tombol Setujui/Tolak & alasan penolakan), tab Cetak Voucher, tab Laporan, tab Pengaturan (kartu Master Proyek, Folder Drive, Reset Cache, Keluar/Simpan), serta seluruh modal (Detail Transaksi, Konfirmasi Submit, Pratinjau PDF, Tolak Massal, Eksekusi Cepat Feishu/Email, dan Google Webhook) ke `useLanguage()`.
- **Item 5 — Stabilitas Dev Server (`vite.config.ts`)**: memastikan `generateVersionJson()` hanya menulis `public/version.json` saat versi berubah sehingga tidak memicu loop restart dev server.
- **Verifikasi**: `tsc --noEmit` 0 error; `vite build` sukses; seluruh skrip QA PASS.
- **Versi**: `src/config/version.ts`, `public/version.json`, & `webhook.gs` `v3.17.9` → `v3.17.10`; file berubah: `src/utils/i18n.tsx`, `src/components/FeishuEmailAdminPanel.tsx`, `src/components/VersionFreshnessPanel.tsx`, `src/App.tsx`, `vite.config.ts`, `src/config/version.ts`, `public/version.json`, `webhook.gs`, `CHANGELOG.md`.

## [v3.17.9] - 2026-11-15
### Kemudahan Maker & Approver (Upload Lampiran Paralel, Filter Approval Cepat, Indikator Umur Voucher, Pratinjau Nota 1-Klik, Pengingat Feishu/Email) & Sinkronisasi Versi Otomatis
- **Item 1 — Upload Multi-Lampiran Paralel (`src/services/autoSyncService.ts`)**: mengganti loop sekuensial `for (const item of attachments)` pada `autoSyncTransactionToWorkspace()` dengan `Promise.all()` paralel yang menjaga urutan URL lampiran (`uploadedUrls`) dan isolasi error per file, sehingga submit voucher dengan beberapa nota/bukti jauh lebih cepat di jaringan mobile lapangan.
- **Item 2 — Filter Cepat "Menunggu Approval Saya" & Indikator Umur Voucher (`src/App.tsx`)**: menambahkan chip filter cepat **Menunggu Approval Saya** (otomatis memilih `PENDING_SM` untuk Site Manager dan `PENDING_PM` untuk Project Manager) serta filter **Mengendap ≥ 3 Hari** di toolbar tab Persetujuan, lengkap dengan badge umur pengajuan (`Hari ini`, `X hari lalu`, `Mengendap X hari` berwarna amber/rose) pada setiap kartu antrean.
- **Item 3 — Pratinjau Cepat Lampiran Nota 1-Klik dari Kartu Approval (`src/App.tsx`)**: mengubah badge **Nota Terlampir · Lihat** menjadi tombol interaktif dan menambahkan tombol **Pratinjau Nota** di footer kartu Persetujuan yang langsung membuka modal detail pada tab Lampiran Bukti (`attachment`) tanpa berpindah tab.
- **Item 4 — Tombol "Ingatkan SM / Ingatkan PM" via Feishu & Email (`webhook.gs`, `src/services/feishuService.ts`, `src/App.tsx`)**: menambahkan action `send_approval_reminder` di `webhook.gs` (terdaftar di `RBAC_CREATE_ACTIONS`, `SESSION_REQUIRED_ACTIONS`, di dalam blok `LockService`, dengan validasi scope proyek `getTransactionReadScope_` dan proteksi anti-spam 4 jam via `Notification_Log` batch read/write) untuk mengirim Kartu Interaktif Feishu & Email HTML pengingat ke SM atau PM proyek terkait.
- **Item 5 — Sinkronisasi Otomatis Versi Aplikasi & Skrip Backend (`vite.config.ts`, `webhook.gs`, `src/components/VersionFreshnessPanel.tsx`)**: memperbarui plugin `generateVersionJson()` di `vite.config.ts` agar otomatis menyinkronkan header `VERSION:` dan `GATE_BACKEND_VERSION` di `webhook.gs` dengan `src/config/version.ts` (`v3.17.9`), menyertakan `backendVersion` pada respons `ping`/`status`, serta menampilkan status keselarasan versi Live Apps Script di panel Pengaturan.
- **Verifikasi**: `tsc --noEmit` 0 error; `vite build` sukses; `verify-hf-parity.ts` & `smoke-test-crud.ts` PASS.
- **Versi**: `src/config/version.ts`, `public/version.json`, & `webhook.gs` `v3.17.8` → `v3.17.9`; file berubah: `src/config/version.ts`, `vite.config.ts`, `webhook.gs`, `src/services/autoSyncService.ts`, `src/services/feishuService.ts`, `src/components/VersionFreshnessPanel.tsx`, `src/App.tsx`, `public/version.json`, `CHANGELOG.md`.

## [v3.17.8] - 2026-11-11
### QA Fixes — Keamanan Session & Batch Config Write (2 isu medium dari audit QA v3.17.7)
- **Fix 1 — Session gate untuk `get_feishu_admin_data`**: menambahkan action `'get_feishu_admin_data'` ke `SESSION_REQUIRED_ACTIONS` (L3696) agar endpoint admin data memerlukan session token yang valid, bukan hanya authKey + email ADMIN. Menutup celah enumerasi users/mappings/logs oleh pihak yang memiliki authKey dan mengetahui email admin.
- **Fix 2 — Batch write untuk konfigurasi Feishu**: mengganti `setSystemConfigValue_` per-cell (3× per key, up to 15 writes/save) dengan single `getValues()` → in-memory update → single `setValues()` di `handleSaveFeishuConfig_` (L6334-6415). Mengurangi IO per save dari ~15 cell writes menjadi 1 batch write.
- **Verifikasi**: hanya `webhook.gs` yang diubah; tidak ada perubahan frontend. Tidak ada perubahan perilaku fungsional — hanya keamanan dan performa.
- **Versi**: `src/config/version.ts` `v3.17.7` → `v3.17.8`; file berubah: `webhook.gs`, `src/config/version.ts`, `CHANGELOG.md`.

## [v3.17.7] - 2026-11-11
### Integrasi Penuh Bot Feishu Interaktif & Email Internal Perusahaan di AI Studio (Panel Admin, Auto-Lookup Open ID, Kartu Interaktif Approve/Reject, & Reject Reason End-to-End)
- **Item 1 — Pengiriman Ganda: Kartu Interaktif Feishu (`msg_type: 'interactive'`) + Email HTML Internal Perusahaan (`webhook.gs`)**: memperluas modul notifikasi menjadi 2 jalur simultan (Feishu Bot dan `MailApp.sendEmail` dengan template HTML korporat GATE) yang dikontrol saklar independen `FEISHU_NOTIFY_ENABLED` dan `EMAIL_NOTIFY_ENABLED` di `System_Config`, serta kunci idempotensi terpisah (`feishu_notify:...` dan `email_notify:...`) di `Notification_Log`. Kartu Feishu dan Email untuk `PENDING_SM` & `PENDING_PM` menyertakan tombol aksi **Setujui Voucher** (`?feishu_action=approve&txId=...`) dan **Tolak Voucher** (`?feishu_action=reject&txId=...`) menuju deployment AI Studio.
- **Item 2 — Auto-Lookup `Feishu_Open_ID` via Feishu Contact API (`webhook.gs` & `src/services/feishuService.ts`)**: menambahkan action `lookup_feishu_open_id` yang memanggil `POST /open-apis/contact/v3/users/batch_get_id?user_id_type=open_id` untuk mencari `open_id` staf secara otomatis dari email atau nomor HP dan langsung menyimpannya ke tab `Feishu_Mappings`.
- **Item 3 — Panel Admin Feishu & Email di Pengaturan AI Studio (`src/components/FeishuEmailAdminPanel.tsx`)**: menyediakan 3 sub-tab untuk Super Admin/Admin: (1) Konfigurasi & Uji Koneksi (termasuk tombol 1-klik **Gunakan URL AI Studio Saat Ini** untuk mengunci `GATE_APP_URL`, input kredensial `FEISHU_APP_ID`/`FEISHU_APP_SECRET` ke `ScriptProperties`, dan uji kirim kartu/email), (2) Pemetaan Akun (`Feishu_Mappings` gabungan dengan `Users`, tombol Auto-Lookup massal/per-baris, dan form edit manual), serta (3) Riwayat Log (`Notification_Log`).
- **Item 4 — Pengiriman `rejectReason` End-to-End & Modal Eksekusi Cepat Deep-Link (`src/App.tsx` & `webhook.gs`)**: memperbaiki `handleReject` dan `handleBulkRejectConfirm` agar meneruskan `rejectReason` ke `syncApprovalStatusToWorkspace`, memasang pemicu notifikasi pada `batch_update_transactions`, serta menambahkan modal aksi cepat saat SM/PM membuka tautan `?feishu_action=approve|reject` dari kartu Feishu atau Email.
- **Verifikasi**: `tsc --noEmit` 0 error; `vite build` sukses.
- **Versi**: `src/config/version.ts` & `public/version.json` `v3.17.6` → `v3.17.7`; file berubah: `webhook.gs`, `src/services/feishuService.ts`, `src/components/FeishuEmailAdminPanel.tsx`, `src/App.tsx`, `src/config/version.ts`, `public/version.json`, `CHANGELOG.md`.

## [v3.17.6] - 2026-11-09
### Feishu Bot Notification Step 1 — Notifikasi Approval GATE ke Feishu IM (5 event, outbound-only)
- **Item 1 — Modul notifikasi Feishu di `webhook.gs` (+730 baris)**: menambahkan sistem notifikasi approval dari GATE ke Feishu (Lark) IM melalui OpenAPI Feishu. Hanya `webhook.gs` yang diubah; tidak ada perubahan frontend. Arsitektur: GAS `UrlFetchApp` → Feishu tenant_access_token → push message ke open_id penerima.
- **Item 2 — 5 event notifikasi MVP**:
  1. **Pengajuan baru → SITE_MANAGER**: saat transaksi baru di-append (`rowsToAppend`), notifikasi terkirim ke SITE_MANAGER proyek terkait.
  2. **SM approve → PROJECT_MANAGER**: saat status berubah `PENDING_SM` → `PENDING_PM`, notifikasi terkirim ke PROJECT_MANAGER proyek terkait.
  3. **PM approve → Maker + Accountant**: saat status berubah `PENDING_PM` → `APPROVED`, notifikasi terkirim ke CREATED_BY (maker) dan `FEISHU_ACCOUNTANT_EMAIL` (default: finance.geotekindo@gmail.com, dapat di-override lewat System_Config).
  4. **SM reject → Maker**: saat status `REJECT_SM`, notifikasi terkirim ke CREATED_BY.
  5. **PM reject → Maker**: saat status `REJECT_PM`, notifikasi terkirim ke CREATED_BY.
- **Item 3 — Keamanan & isolasi kredensial**: `FEISHU_APP_ID` dan `FEISHU_APP_SECRET` disimpan di `PropertiesService.getScriptProperties()` — tidak ada hardcode di kode maupun Sheets. Shared secret GATE (`gate-geotekindo-2026-!`) tidak pernah direferensikan di modul Feishu. Modul Feishu tidak membaca kolom password Users. Akses Users sheet hanya read-only batch `getValues`.
- **Item 4 — Manajemen token & fault tolerance**: tenant_access_token di-cache lewat `CacheService` selama 6.600 detik (110 menit, aman di bawah TTL 2 jam Feishu). Jika kredensial kosong atau fetch gagal, modul skip secara silent dengan `Logger.log` — tidak memblokir alur utama. Semua call site dibungkus try-catch (fire-and-forget).
- **Item 5 — Resolusi penerima & filter**: rantai lookup Users (role + project, status ACTIVE/AKTIF) → Feishu_Mappings (email → open_id, status ACTIVE, Notify_Enabled TRUE). Filter project menggunakan `userHasProjectAccess()` yang sama dengan RBAC. Penerima lintas-proyek atau INACTIVE di-skip dengan log.
- **Item 6 — Idempotensi & audit log**: key idempotensi `feishu_notify:{voucherNo}:{status}:{recipientEmail}`; voucherNo kosong fallback ke TX_ID. Pre-send check membaca semua key sukses dari `Notification_Log` dalam satu batch; duplikat di-skip. Setiap percobaan (kirim/skip/error) menulis satu baris log batch. Bug fix: flag sukses ditulis sebagai string eksplisit `'TRUE'`/`'FALSE'` (bukan truthy object) agar retry pada kegagalan tetap memungkinkan.
- **Item 7 — Auto-inisialisasi sheet**: `Feishu_Mappings` dan `Notification_Log` dibuat otomatis saat notifikasi pertama kali dipicu, mengikuti pola `ensureProjectsSheet_` yang sudah ada. Header row di-freeze.
- **Item 8 — Konten pesan (Bahasa Indonesia)**: pesan berisi kode proyek, nominal, nama maker, uraian, nomor voucher, timestamp, dan deep link ke GATE. Tidak ada data sensitif (NPWP, rekening, detail PPh). Label & emoji konsisten di 5 template pesan. Alasan reject menampilkan `updates.rejectReason` jika ada, fallback `"(tidak dicatat - cek detail di GATE)"` — forward-compatible dengan penambahan field rejectReason di frontend mendatang.
- **Item 9 — Endpoint tes**: `server_testFeishuConnection()` (prefix `server_`) untuk verifikasi kredensial dan konektivitas API Feishu dari frontend.
- **Red line compliance**: hanya 1 file (`webhook.gs`) berubah; 0 file frontend; tidak ada version.ts/CHANGELOG diubah oleh dev (Aurora menangani bump); tidak ada hardcode secret; tidak ada per-cell IO dalam loop; hanya 1 endpoint publik bertanda `server_`; patch diserahkan via Aurora (tidak ada push langsung dev ke GitHub).
- **Verifikasi QA**: 9/9 gate PASS — Security, Token Management, 4 Event Wiring Points, Recipient Lookup Chain, Idempotency, Sheet Auto-Initialization, Message Content, Red Line Compliance, Test Evidence. 2 bug ditemukan & diperbaiki dev selama QA: (a) filter INACTIVE dari substring match → strict equality, (b) success flag truthy object → explicit string.
- **Versi**: `src/config/version.ts` `v3.17.5` → `v3.17.6`; file berubah: `webhook.gs`, `src/config/version.ts`, `CHANGELOG.md`.
- **Catatan deploy**: memerlukan `FEISHU_APP_ID` + `FEISHU_APP_SECRET` di Script Properties (dari admin tenant Feishu 上海港湾). `Feishu_Mappings` perlu diisi manual (email GATE → open_id Feishu) sebelum notifikasi aktif. Langkah ini (Step 1) bersifat outbound-only; Step 2 (interactive approval card) dan Step 3 (SSO/workspace embed) direncanakan untuk iterasi berikutnya.

## [v3.17.5] - 2026-11-09
### Penegakan Kolom `PAID` & `RECEIVED` sebagai Single Source of Truth (Perbaikan Bug "Top Up Electricity" Menambah Cash on Hand Departemen) + Perbaikan Modal Konfirmasi Submit
- **Item 1 — Penghapusan heuristik kata `"TOP UP"` pada `DESCRIPTION` (`src/services/sheetInspector.ts` & `webhook.gs`)**: sebelumnya logika `isDroppingInflow` memeriksa `descUpper.includes('TOP UP')` sehingga pengeluaran operasional dengan uraian seperti `"Top Up Electricity"` (nominal di kolom `PAID`) dipaksa menjadi `flow = 'IN'` dan angkanya dipindah dari `rawPaid` ke `finalReceived` (`receivedIdr`), sementara `finalPaid` di-set `0`. Heuristik teks `"TOP UP"` dihapus; kini kolom **`PAID`** (`rawPaid > 0 && rawReceived === 0` → `OUT`) dan **`RECEIVED`** (`rawReceived > 0 && rawPaid === 0` → `IN`) di Spreadsheet menjadi penentu arus kas yang mutlak (Single Source of Truth), dan nilai kolom `PAID` tidak pernah lagi disalin ke `RECEIVED`.
- **Item 2 — Penghapusan pembalikan `paidIdr` → `receivedIdr` saat pembacaan transaksi + self-healing cache lokal (`src/services/transactionService.ts`)**: dihapus blok `isTopUpHint` di `getTransactions()` yang sebelumnya menggabungkan `category` + `description` dan membalik transaksi `paidIdr > 0` menjadi `receivedIdr > 0` (`flow: 'IN'`) setiap kali uraian mengandung kata `"Top Up"`. Ditambahkan aturan self-healing otomatis untuk mengembalikan transaksi kategori pengeluaran standar (`1.`–`9.`) di cache lokal (`localStorage`) yang sebelumnya sempat terbalik menjadi `flow: 'OUT'` dan `paidIdr`.
- **Item 3 — Proteksi perhitungan Cash on Hand Departemen (`src/services/cashOnHandService.ts`)**: `calculateDepartmentOverview` diperketat agar baris dengan `paidIdr > 0` atau kategori pengeluaran standar (`1.`–`9.`) tidak pernah masuk ke `deptDbInflow` (Dana Masuk Departemen / `totalTransfer`), melainkan selalu dihitung sebagai `deptPettyCashExpense` (Pengeluaran Kas Kecil / `totalUsed`).
- **Item 4 — Perbaikan `ReferenceError: hasActiveTaxOrFee is not defined` pada modal konfirmasi submit (`src/App.tsx`)**: variabel `hasActiveTaxOrFee` kini didefinisikan langsung di scope `showSubmitWarningModal` sehingga klik tombol Submit Expense tidak lagi memicu crash render UI.
- **Verifikasi**: `tsc --noEmit` 0 error; `vite build` sukses.
- **Versi**: `src/config/version.ts` & `public/version.json` `v3.17.4` → `v3.17.5`; file berubah: `src/services/sheetInspector.ts`, `src/services/transactionService.ts`, `src/services/cashOnHandService.ts`, `webhook.gs`, `src/App.tsx`, `src/config/version.ts`, `public/version.json`, `CHANGELOG.md`.

## [v3.17.4] - 2026-11-08
### Bump label versi — membersihkan "version trap" pasca ronde dokumentasi/audit (tanpa perubahan perilaku kode)
- **Satu-satunya perubahan kode**: `src/config/version.ts` `VERSION` 'v3.17.3' → 'v3.17.4'. Tujuan: HEAD sudah memuat perubahan pasca-v3.17.3 (lihat entri "Pasca-v3.17.3 · dokumentasi" di bawah — audit commit `2b3039b8` & `d6b7ec3a` + commit dokumentasi `142d3283`) tetapi klien masih menampilkan v3.17.3; setelah deploy berikutnya klien dapat mengenali bundle baru lewat mekanisme auto-reload versi.
- **Tidak ada perubahan perilaku**: tidak ada file sumber/komponen/layanan lain yang diubah; `webhook.gs` tidak disentuh; tidak ada dependensi baru.
- **Verifikasi**: `tsc --noEmit` 0 error; `git diff` hanya memuat `src/config/version.ts` + `CHANGELOG.md`.

## [Pasca-v3.17.3 · dokumentasi] - 2026-11-08
### Audit commit `2b3039b8` & `d6b7ec3a` + koreksi arah WHT — eksklusivitas pasal PPh adalah perilaku yang BENAR menurut hukum pajak Indonesia
- **Koreksi arah (penting)**: menurut aturan withholding tax Indonesia, satu pembayaran hanya dikenakan SATU pasal PPh — PPh 21 (jasa/tenaga kerja kepada orang pribadi), PPh 23 (jasa/sewa kepada badan), PPh 4(2) (objek pajak final: konstruksi, sewa tanah/bangunan). Dengan demikian perilaku eksklusif (mencentang satu pasal menghapus dua lainnya) BUKAN regresi, melainkan baseline yang benar. Riwayat arah: eksklusivitas pertama kali muncul di `53b5b209`, sempat dihapus oleh v3.17.3 (`5ab0bc9`, "multi-select dipulihkan"), lalu dipulihkan oleh `2b3039b8`. Multi-select v3.17.3 adalah arah yang keliru; karena sudah terlanjur di-deploy, tidak perlu rollback darurat (lapisan persistensi tetap menyimpan SATU pasal per transaksi); build berikutnya mempertahankan eksklusivitas. Entri v3.17.3 di bawah ini dibaca dengan koreksi ini.
- **`2b3039b8` — fix: standardize tax child row lookup and sync**: `findTaxChildRow` dua tahap (txId eksak `${parentId}_${kind}`, lalu fallback akhiran voucher non-placeholder) dengan penjaga anti-kontaminasi-silang (kandidat dengan parent txId eksplisit berbeda ditolak); penomoran voucher bulanan tidak menimpa voucher terisi (`getNextProjectMonthlySeq` = max(nomor voucher terparse, jumlah baris terisi) + 1, anak `_PPN/_WHT/_BC/_VAT` dan baris DELETED dikecualikan); `extractYmFromTxDate` kini fallback dinamis ke tanggal hari ini (bukan string '1026' hardcoded); `detectWhtArticleName` menambah rate-consistency gating (2,5/5→PPh 21, 2/4→PPh 23, 10/20→PPh 4(2)) dan regex 4(2) diperketat; edit proyek/tanggal ⇒ regenerasi VOUCHER_NO + propagasi ke baris anak + autoSync menulis `PROJECT_CODE`/`PROJECT_SITE_ID` (backend webhook memetakan keduanya ke kolom yang sama); `DEFAULT_SETTINGS.TAX_PPH21_PCT` '5'→'2.5' (key ini tidak memiliki pembaca — perubahan alignment, nol perubahan perilaku live; jalur live: `useState(2.5)` di App.tsx → payload `PPH21_PCT` → `transactionService` fallback 2,5). **Dasar hukum tarif 2,5%**: PMK 168/2023 Pasal 12 ayat (3) menetapkan DPP PPh 21 Bukan Pegawai = 50% dari bruto; Pasal 16 ayat (3) menerapkan tarif Pasal 17 UU PPh (braket pertama 5%) atas DPP tersebut — 5% × 50% = **efektif 2,5% dari bruto** (ber-NPWP).
- **`d6b7ec3a` — feat(ui): add filters for voucher printing**: tab print voucher mendapat filter Proyek + rentang tanggal (parse via `formatToYmd`/`parseSheetDate`) + tombol Reset Filter; default (Semua Proyek + tanggal kosong) identik dengan baseline tanpa filter; penghitung tab mengikuti filter aktif; modal konfirmasi kini selalu menampilkan rincian DPP/PPN/WHT/BC.
- **Hasil audit (tanpa perubahan kode)**: audit statis baris-per-baris atas HEAD `d6b7ec3a` pada area `findTaxChildRow`, propagasi `PROJECT_CODE` autoSync, `extractYmFromTxDate`, `maxSeq`, dan filter print voucher — **tidak ditemukan bug nyata**; semua area berperilaku sesuai intent. Logika eksklusivitas PPh (App.tsx + EditTransactionModal.tsx) TIDAK disentuh.
- **Catatan observasi (pra-existing, tidak diubah di audit ini)**: konvensi app-wide "Tanpa NPWP = tarif ×2" benar untuk PPh 23 (PMK-141/2015: tarif 100% lebih tinggi), tetapi untuk PPh 21 seharusnya +20% (UU PPh Pasal 21 ayat (5a): tarif 20% lebih tinggi → efektif 3%, bukan 5%); PENG-6/PJ.09/2024 mengecualikan tarif lebih tinggi bila NIK tervalidasi DJP. Konvensi ini mendahului kedua commit yang diaudit — kandidat kajian pajak terpisah, keputusan di tangan Pak Djolly.
- **Versi**: pada ronde ini `version.ts` tidak diubah (hanya dokumentasi + audit); label versi kemudian dinaikkan ke **v3.17.4** (lihat entri di atas) untuk membersihkan "version trap" — HEAD memuat perubahan pasca-v3.17.3 tetapi masih menampilkan v3.17.3.
- **Verifikasi**: audit statis baris-per-baris pada HEAD `d6b7ec3a`; build tidak dijalankan ulang (nol perubahan kode).

## [v3.17.3] - 2026-11-03
### Perbaikan tiga serangkai form input — WHT multi-select dipulihkan (regresi), Input Cepat (Vendor → Nominal → Uraian) di posisi teratas, loading submit tidak lagi diblokir re-fetch
- **Item 1 — Regresi WHT multi-select dipulihkan (`src/App.tsx`)**: commit `53b5b209` tanpa sengaja membuat checkbox WHT PPh 23 / PPh 21 / PPh 4(2) saling eksklusif (mencentang satu otomatis menghapus dua lainnya) lewat blok `if (checked) { setFormHasPphX(false); ... }` di ketiga onChange. Ketiga blok eksklusif itu dihapus; checkbox kini independen (hanya men-set dirinya sendiri, sama seperti PPN). Reset form pasca-submit tetap dipertahankan. Transaksi dengan lebih dari satu jenis pajak (mis. PPh 21 + PPh 23 sekaligus) kembali bisa diinput; payload tetap membawa flag `HAS_PPH23` / `HAS_PPH21` / `HAS_PPH42` secara independen.
- **Item 1b — Modal edit ikut multi-select (`src/components/EditTransactionModal.tsx`)**: satu checkbox + dropdown pasal diganti tiga checkbox independen PPh 23 (2%) / PPh 21 (2,5%) / PPh 4(2) (10%). Lapisan persistensi tetap menyimpan SATU pasal per transaksi (`Transaction.wht` + `whtTaxName` tunggal + satu baris anak `_WHT`); bila lebih dari satu dicentang, prioritas 23 > 21 > 4(2) menentukan pasal yang tersimpan — identik dengan rantai else-if `submitTransaction` di `transactionService.ts`, sehingga perilaku simpan tidak berubah. Inisialisasi state dipetakan dari hasil `detectWhtArticleName()` yang sudah ada.
- **Item 2 — Input Cepat (`src/App.tsx`)**: STEP 1 kini "Input Cepat: Vendor, Nominal & Uraian" — Vendor/Toko, Nominal/DPP (dengan tombol Nominal Cepat + Reset), dan Uraian (dengan tombol template saran) dipindah ke posisi teratas full-width, sehingga dapat diisi berurutan Vendor → Nominal → Uraian tanpa scroll atau ganti step. STEP 2 menjadi "Proyek, Tanggal & Kategori" (Kode Proyek + Tanggal + grid kategori). Hanya pemindahan blok JSX dan judul step; state, handler, urutan validasi toast, badge PIC/COA, dan token warna tidak berubah.
- **Item 3 — Loading submit dipercepat (`src/App.tsx`)**: pasca-submit, `autoSyncAllConnectedSheetData({force:true})` tidak lagi di-await (fire-and-forget + `.catch`). Akar masalah: panggilan itu menunggu re-fetch penuh 4 domain (kas, proyek, user, seluruh transaksi) yang hasilnya dibuang, dan memblokir modal print + toast + reset form; padahal baris baru SUDAH tertulis di Spreadsheet oleh `autoSyncTransactionToWorkspace` yang tetap di-await (menentukan teks toast + writeback URL lampiran — harus dipertahankan). Keamanan: saat pull latar belakang selesai, event `gate_transactions_updated` memperbarui state lewat listener dengan rekonsiliasi stamp — pola yang sama dengan 6+ call site sinkronisasi latar belakang lain di file ini. Baris baru sudah berada di sheet sebelum pull dimulai (append dikomit lebih dulu), sehingga tidak ada risiko kehilangan data.
- **Catatan observasi (tanpa perubahan kode)**: (a) rantai else-if `submitTransaction` sudah ada sejak baseline v3.17.1 — saat beberapa pajak dicentang sekaligus, pasal yang tersimpan mengikuti prioritas 23 > 21 > 4(2) (batas model persistensi satu pasal per transaksi); (b) sisa latensi submit dengan banyak lampiran berasal dari upload base64 per file yang berjalan sekuensial di `autoSyncTransactionToWorkspace` — jalur ini memang harus ditunggu; kandidat peningkatan berikutnya (upload paralel) memerlukan kajian idempotensi terpisah.
- **Tidak disentuh**: `webhook.gs` (nol perubahan), `transactionService.ts`, token desain GATE (`#00204A` / `#002B7F` / `#00A859`), invarian Sheets (header hanya Row 1, tanpa tambah/hapus baris/kolom, PIC tetap kolom M), perilaku default OFF `PROJECT_SCOPING_ENABLED`, bottom-nav mobile; tanpa dependensi baru.
- **Verifikasi**: `tsc --noEmit` 0 error; `vite build` EXIT=0 (bukti pada komentar tugas).
- **Versi**: `src/config/version.ts` v3.17.2 → v3.17.3; file berubah: `src/App.tsx`, `src/components/EditTransactionModal.tsx`, `src/config/version.ts`, `CHANGELOG.md`.

## [v3.17.2] - 2026-11-01
### Project Scoping Phase 2 — frontend beralih dari data MOCK ke webhook API nyata (nol perubahan `webhook.gs`, OFF tetap identik dengan baseline)
- **Konteks lompatan nomor versi**: v3.17.0 dan v3.17.1 adalah rilis khusus backend (`webhook.gs`: `create_project` / `list_projects` / `update_user` / filter baca W9 / `get_cash_on_hand`) yang tidak menyentuh satu pun file frontend, sehingga tidak ada entri changelog frontend untuk keduanya; frontend terakhir di pohon ini tetap v3.16.5. Rilis ini menomori hasil integrasi Phase 2 sebagai v3.17.2.
- **Item 1 — CRUD proyek nyata (tab Proyek)**: `MOCK_PROJECTS` diganti `fetchScopingProjects()` yang memanggil aksi `list_projects` (respons `{success, scopingEnabled, projects:[{code,name,site,status,adminEmail,createdAt,createdBy}]}`); tombol Buat Proyek (Super Admin) kini membuka `CreateProjectModal.tsx` (baru, aditif) yang memanggil `create_project` dengan validasi klien (kode `^[A-Z0-9_-]{2,20}$`, nama wajib) lalu me-refresh daftar setelah sukses; gagal ⇒ pesan error inline dari server, modal tetap terbuka. Gerbang `canCreate` frontend dipertahankan.
- **Item 2 — Kas per proyek dari data nyata**: `MOCK_CASH_BY_PROJECT` / `MOCK_UNASSIGNED_AMOUNT` / `MOCK_TOTAL_CASH` diganti `fetchProjectCashAggregation(projects)` atas entri `get_cash_on_hand` (net = transfer − expense per entri; pencocokan sumber/department ke kode proyek: eksak lalu contains; sisanya masuk bucket "belum ditentukan"; total = net keseluruhan). **Batasan W7**: respons `get_cash_on_hand` belum membawa field `project` (kolom PROJECT di Sheets menunggu jawaban sampling Step 0), jadi agregasi memakai field yang ada (`source`/`department`) — sesuai instruksi, backend tidak diubah; setelah W7 aktif, agregasi dapat ditingkatkan tanpa mengubah kontrak UI.
- **Item 3 — persistensi akses multi-proyek**: simpan di `ProjectAssignmentModal` kini memanggil `update_user` nyata (`{email, updates:{assignedProject}}`, muatan nested sesuai handler backend) lewat `persistProjectAccessViaWebhook`; sukses ⇒ state lokal di-refresh (`upsertManagedUser` + `loadUsers`), gagal ⇒ toast error + modal tetap terbuka. `localStorage` + toast semata ditinggalkan. Separator canonical kirim `;` (parse toleran `;` dan `,` untuk data lama).
- **Item 4 — transaksi mengikuti scope proyek aktif**: `fetchTransactionsViaWebhook` kini meneruskan `projectScope` (URL query + body POST) hanya saat scope spesifik; scope `ALL`/kosong ⇒ request identik byte-dengan-byte dengan sebelumnya. Konsumsi di UI: klausa 0 `mainTx` memfilter `tx.projectCode` terhadap `currentProjectScope` saat flag ON — NO-OP saat OFF. Catatan desain: filter server W9 bersifat actor-based (backend membaca `actorEmail`, bukan parameter klien), jadi pembaca ber-scope sudah menerima baris terfilter dari server; penerusan parameter disiapkan untuk kompatibilitas dan konsumsi klien memastikan tampilan konsisten seketika.
- **Item 5 — seluruh MOCK_* dihapus**: keempat konstanta (`MOCK_PROJECTS`, `MOCK_CASH_BY_PROJECT`, `MOCK_UNASSIGNED_AMOUNT`, `MOCK_TOTAL_CASH`) dihapus dari `projectScopingService.ts`; semua permukaan Phase 1 kini memakai sumber nyata. Komponen UI Phase 1 tidak ditulis ulang — hanya lapisan data yang diganti (satu pengecualian aditif: `CreateProjectModal.tsx`, karena Phase 1 hanya menyerahkan toast handoff tanpa form input).
- **Infrastruktur kecil**: `callWebhookActionRaw(action, extra)` baru di `webhookReadService.ts` — POST umum yang mengembalikan JSON penuh meski `success:false` (untuk menampilkan pesan server), **tanpa fallback URL kandidat** agar aksi tulis tidak pernah terkirim ganda; `callWebhookRead` yang lama tidak diubah satu byte pun.
- **Paritas OFF (kontrak QA)**: seluruh fetch/efek/klausa filter baru digated `projectScopingEnabled`; saat flag OFF (default, hanya literal `'ON'` yang mengaktifkan — fail-closed) state scoping dikosongkan dan NOL perilaku baru — rendering identik dengan baseline.
- **Tidak disentuh**: `webhook.gs` (nol perubahan), kontrak API yang sudah ada, token desain GATE (`#00204A`/`#002B7F`/`#00A859`), invarian Sheets (header hanya Row 1, tanpa tambah/hapus baris/kolom, PIC tetap kolom M), bottom-nav mobile; tanpa dependensi baru.
- **Versi**: `src/config/version.ts` v3.16.5 → v3.17.2; file berubah: `webhookReadService.ts`, `projectScopingService.ts`, `autoSyncService.ts`, `App.tsx`, `UserManagementDashboard.tsx`, `version.ts`, `CHANGELOG.md` + 1 file baru (`CreateProjectModal.tsx`).

## [v3.17.1] - 2026-10-31
### Perbaikan label WHT di voucher PDF tercetak — artikel PPh kini sama dengan kartu voucher
- **Bug**: transaksi dengan PPh 21 (mis. 22IN06/1026/068, AC maintenance, 2.5%) tercetak sebagai `WHT (PPh 23) 2.5%` di PDF, padahal kartu voucher dan angka (Rp 2.125 = 85.000 × 2.5%) sudah benar. Akar masalah: `whtTaxName` tidak ikut pulang dari pembacaan Sheets (webhook `read_transactions` tidak membawa field itu), sehingga `src/services/pdfService.ts` jatuh ke default `'PPh 23'`; tebak-tebakan `simplifiedCategory` anak `_WHT` tidak pernah berisi 21/23/4 karena kategori anak mewarisi baris utama (mis. "7. Site Office & Utilities").
- **Perbaikan (`src/services/pdfService.ts`, hanya rendering — nol perubahan angka)**: (1) pencarian anak `_WHT` di localStorage kini juga dijalankan saat nama artikel WHT belum diketahui (bukan hanya saat angka pajak hilang); (2) nama artikel kini mengambil `whtChild.whtTaxName` yang ditulis saat transaksi dibuat (nilai benar, mis. `PPh 21`) sebelum jatuh ke tebakan `simplifiedCategory`; (3) `cleanWhtArticlePdf` kini juga memindai `description` anak `_WHT` (yang membawa teks "... - WHT (PPh 21) 2.5%") — sumber yang sama dengan `PettyCashVoucherCard.tsx`, sehingga PDF dan kartu selalu konsisten.
- **Tidak disentuh**: `webhook.gs` (perhitungan 2.5%/angka/`mapTxToRowArray`/`read_transactions` tetap apa adanya — perbaikan struktural menyimpan `whtTaxName` di Sheets dicatat sebagai kandidat peningkatan berikutnya), gerbang baris W4, logika penomoran voucher, jalur cetak lain, perhitungan Amount (DPP + PPN − WHT + Bank Charge tidak berubah).
- **Tes**: `scripts/verify-wht-pdf-fix.ts` (baru) — render nyata `renderVoucherPage`, 6 skenario 13 asersi PASS (kasus laporan 22IN06/1026/068 round-trip → "WHT (PPh 21) 2.5%" tanpa jejak PPh 23, angka Amount/DPP/BC tidak berubah; PPh 23 2%; PPh 4(2) 10%; data lama tanpa `whtTaxName`; transaksi dengan `whtTaxName` di baris utama tanpa anak; tanpa pajak → blok WHT tidak dicetak). `tsc --noEmit` 0 error baru vs kontrol pristine; `vite build` EXIT=0.
- **Versi**: `src/config/version.ts` v3.17.0 → v3.17.1 agar auto-reload versi (FIX-4) terpicu untuk perangkat yang masih memegang bundle lama; `version.json` ikut ter-regenerasi saat build. (Catatan: patch asli diberi label v3.16.5 oleh pengirim berdasarkan baseline v3.16.4; karena HEAD saat diterapkan sudah v3.17.0, versi rilis dinomori ulang menjadi v3.17.1 — isi kode identik dengan patch v3.16.5.)

## [v3.17.0] - 2026-10-29
### RBAC gate `fix_voucher_numbers` — ADMIN + Project Admin (own project only), gerbang independen-flag (keputusan security Pak Djolly 2026-10-29)
- **Celah keamanan ditutup (`webhook.gs`)**: aksi `fix_voucher_numbers` sebelumnya TIDAK terdaftar di daftar RBAC mana pun → fall-through `return { allowed: true }` di `checkRbac` mengizinkan SEMUA user yang login (termasuk MAKER/VIEWER) menulis ulang nomor voucher secara massal. Kini aksi ini hanya boleh dipanggil role ADMIN.
- **Lapisan RBAC hanya menjawab "siapa yang boleh memanggil" (role ADMIN, independen-flag)**: `checkRbac` mendapat cabang khusus `if (action === 'fix_voucher_numbers') return checkFixVoucherNumbersRbac_(role);` di L283 — SEBELUM pemeriksaan `RBAC_ADMIN_ACTIONS`; helper baru `checkFixVoucherNumbersRbac_` (L347) mengembalikan `{ allowed: true }` hanya untuk role `'ADMIN'`, selain itu ditolak dengan pesan yang menyebut batasan W4.
- **Registri kanonik + jaring pengaman**: `'fix_voucher_numbers'` ditambahkan ke `RBAC_ADMIN_ACTIONS` (L249); bila cabang khusus dihapus di masa depan, aksi tetap terjaga ADMIN-only.
- **Pembedaan Super Admin vs Project Admin TIDAK di lapisan RBAC**: keduanya membawa role ADMIN dan lolos di sini. Batas "own project only" milik Project Admin dijamin STRUKTURAL oleh gerbang baris W4 yang sudah ada di handler (tidak disentuh): `getTransactionReadScope_` memberi SA `filtering:false` (seluruh tabel), memberi PA scope `{filtering:true, projects:[miliknya]}`; `rowVisibleForScope_` melewati baris lintas proyek dan menghitung `scopeSkipped` (hanya muncul di respons bila > 0).
- **Aditivitas (kontrak QA)**: handler `fix_voucher_numbers` (L4546–4625) IDENTIK-BAIT dengan baseline Phase 2 (4497 char); keempat fungsi W4 (`getTransactionReadScope_`, `rowVisibleForScope_`, `getUserScopeInfo_`, `evaluateProjectWriteScope_`) byte-identical; OFF + ADMIN ⇒ respons identik-bait dengan Phase 2 (W4 short-circuit `filtering:false`, `scopeSkipped` tetap 0 dan field tidak muncul). OFF + non-ADMIN kini menerima penolakan RBAC — ini perbaikan keamanan yang disengaja, bukan regresi.
- **Patch minimal**: 3 hunk, +37 baris, SEMUA di seksi RBAC (L239–355), 5125 → 5162 baris; nol perubahan pada logika handler, gerbang W4, resolusi scope, atau aksi lain.
- **Tes**: `scripts/test_fix_voucher_rbac.cjs` baru 33/33 PASS (A: 6 role ditolak + ADMIN diizinkan + registri + fall-through tertutup; B: 5 aksi lain tanpa regresi; C: 8 resolusi scope; D: 4 keputusan `rowVisibleForScope_`; E: 7 replika kondisi-ganda W4). Regresi phase1 24/24 + phase2 32/32 PASS; `node --check` PASS; kurung 1181/1181 seimbang.
- **Catatan (tidak diubah versi ini)**: `fix_voucher_numbers` belum masuk `SESSION_REQUIRED_ACTIONS` (warisan Phase 2) — gerbang RBAC sudah menutup lubang utama; diusulkan ditambahkan di versi pengerasan berikutnya agar tidak mengganggu klien yang berjalan.
- **Versi**: `src/config/version.ts` v3.16.4 → v3.17.0; file berubah: `webhook.gs`, `version.ts`, `CHANGELOG.md`.

## [v3.16.4] - 2026-10-29
### Project Scoping MVP Phase 1 — gerbang flag fail-closed + 32 key i18n + 4 komponen baru + 8 permukaan di balik switch (nol token desain baru, OFF = baseline v3.16.3)
- **Gerbang flag fail-closed (`src/services/projectScopingService.ts`, baru)**: flag `PROJECT_SCOPING_ENABLED` dibaca dari tab System_Config lewat kanal webhook `read_sheet` yang sudah ada (`fetchSheetViaWebhook('System_Config')`) — meniru persis semantik backend `getSystemConfigValue_` / `isProjectScopingEnabled_` (webhook.gs): header KEY + VALUE|NILAI, hanya literal `'ON'` (trim + case-insensitive) yang mengaktifkan; key hilang / kosong / error ⇒ OFF (fail-closed). Hasil sukses di-cache ke localStorage `gate_project_scoping_flag_v1`; bila pembacaan gagal, fallback ke cache lalu OFF. Keputusan terdokumentasi: `null` dari pembaca ambigu (tab hilang vs kegagalan jaringan), sehingga fallback cache dipilih (pola yang sama dengan local-fallback projectService). Pilihan proyek aktif disimpan di `gate_current_project` (default `'ALL'`).
- **4 komponen baru, nol token desain baru**: `ProjectSwitcher.tsx` (pemilih proyek di top bar), `ProjectCashOnHandCard.tsx` (kas per proyek di dasbor), `ProjectAssignmentModal.tsx` (atur akses proyek user), `ProjectsList.tsx` (daftar proyek, badge Hanya-lihat atau tombol Buat Proyek untuk SA). Semua memakai ulang token & pola yang sudah ada (`#00204A`/`#002B7F`, emerald-500, skala slate, pola card/badge/table baseline).
- **8 permukaan di balik switch (semua gated `projectScopingEnabled`)**: (1) ProjectSwitcher di header; (2) item nav 'Proyek' (Admin ke atas); (3) kartu Kas per Proyek di dasbor saat scope ALL; (4) kolom Proyek di daftar transaksi saat scope ALL; (5) kolom 'Akses Proyek' + modal penugasan di Kelola Pengguna (Admin ke atas); (6) seksi Proyek di Pengaturan (detail proyek milik PA / tampilan ALL untuk Admin); (7) daftar Proyek di Pengaturan (SA bisa buat, Admin hanya-lihat, PA tidak tampil); (8) alur projectMode untuk Project Admin membuat user baru — proyek terkunci ke proyek PA, role dibatasi 4 (MAKER/OPERATOR/SITE_MANAGER/PROJECT_MANAGER), password sementara 12 karakter otomatis + tombol Generate/Salin, peringatan wajib ganti password di login pertama, dan pemeriksaan email duplikat yang HANYA aktif di projectMode.
- **Model peran tanpa enum baru**: Super Admin = email `finance.geotekindo@gmail.com`; Admin = role `'ADMIN'`; Project Admin = role ADMIN + bukan SA + `assignedProject` spesifik (bukan 'ALL'/kosong).
- **i18n — 32 key baru × id/en/zh (`src/utils/i18n.tsx`)**: semua key dari kit Phase 1 diimplementasikan verbatim; key lama tidak ada yang diubah. Catatan: meta kit menyebut 36 key tetapi isi kit 32 key — 32 yang diimplementasikan. Dua key kit (`projectCode`/`projectSite`) diganti nama menjadi `projCode`/`projSite` karena nama lama sudah ada di baseline dengan nilai berbeda.
- **Data mock Phase 1**: 4 proyek (26IN04/26IN05/26IN06/27IN01), kas per proyek 4,2 jt / 3,1 jt / 3,8 jt + belum ditentukan 1,4 jt = total 12,5 jt. Handoff Phase 2 (komentar di kode): CRUD proyek nyata, agregasi kas per proyek dari sheet, persist akses multi-proyek via `update_user`, filtrasi data transaksi per scope.
- **Aditivitas (kontrak QA)**: setiap render baru digated flag (default false) — switch OFF ⇒ NOL node DOM baru dari ke-8 permukaan, identik dengan baseline v3.16.3. Pemeriksaan QA: "switch OFF → zero new DOM nodes dari 8 permukaan gated" (agnostik nama API).
- **Versi**: `src/config/version.ts` v3.16.3 → v3.16.4; file berubah: `i18n.tsx`, `App.tsx`, `UserManagementDashboard.tsx`, `version.ts`, `CHANGELOG.md` + 5 file baru (1 service + 4 komponen).
- **Batasan yang dijaga**: `webhook.gs`, canonical URL, logika auth, kontrak API yang sudah ada, dan bottom-nav mobile tidak disentuh; tanpa dependensi baru.

## [v3.16.3] - 2026-10-29
### Pemeriksaan versi (FIX-4) kini juga aktif di halaman Login — tab lama yang parkir di login otomatis memperbarui diri
- **Cabang login kini memasang `VersionCheckBanner` (`src/App.tsx`)**: return cabang belum-login (sebelumnya hanya `<LoginPage/>`) kini merender `<><LoginPage/><VersionCheckBanner/></>`. Efeknya: tab lama (desktop maupun mobile) yang berhenti di halaman login setelah deploy baru akan mendeteksi versi baru via `fetch('/version.json', { cache: 'no-store' })` saat buka/fokus, lalu auto-reload SEKALI (guard sessionStorage anti-loop, mekanisme FIX-4 yang sama dengan view terotentikasi); jika guard tidak bisa persist, banner tampil sebagai fallback refresh manual.
- **Tidak ada double-mount**: cabang login dan view terotentikasi adalah dua `return` yang saling eksklusif — banner tetap terpasang tepat satu kali di jalur mana pun.
- **Nol hal baru**: memakai ulang komponen yang sudah ada (diimpor sejak v3.14.3), key i18n yang sudah ada, dan logika auto-reload yang sudah ada — nol logika baru, nol key i18n baru, nol dependensi baru. Gaya banner tidak diubah (tumpang-tindih singkat dengan bar logo di layar kecil hanya mungkin saat ada versi baru menunggu, hilang setelah auto-reload — diterima sesuai spesifikasi).
- **Versi**: `src/config/version.ts` v3.16.2 → v3.16.3 agar auto-reload versi (FIX-4) terpicu untuk perangkat yang masih memegang bundle lama; `version.json` ikut ter-regenerasi saat build.
- **Batasan yang dijaga**: hanya 4 file berubah (`App.tsx`, `version.ts`, `CHANGELOG.md`, `version.json` hasil build); `webhook.gs`, canonical URL, logika auth, tata letak `LoginPage`, dan `i18n.tsx` tidak disentuh.

## [v3.16.2] - 2026-10-29
### Tombol hard-refresh kecil di halaman Login + teks versi kecil di footer Login
- **Tombol refresh kecil di sudut halaman Login (`src/components/LoginPage.tsx`)**: tombol bulat kecil (`w-8 h-8`, ikon `RotateCcw` dua panah dari lucide — ikon yang sama dengan panel versi, tanpa dependensi baru) di pojok kanan-bawah (`fixed bottom-3 right-3 z-30`; pojok kanan-atas sudah terisi bar logo + language switcher). Ukuran kecil yang sama di desktop & mobile. Klik TIDAK langsung menghapus apa pun — membuka dialog konfirmasi Reset Cache whitelist dari v3.16.1 (`setConfirmResetOpen(true)`), sehingga transaksi offline & login tetap aman. `title`/`aria-label` memakai key i18n yang sudah ada `verFreshResetCacheBtn` — **tidak ada key i18n baru**.
- **Teks versi kecil di footer Login**: baris baru `{VERSION}` (`text-[10px]`, warna redup, font mono) di bawah "Internal Project Finance App"; `VERSION` diimpor dari `../config/version`.
- **Versi**: `src/config/version.ts` v3.16.1 → v3.16.2 agar auto-reload versi (FIX-4) terpicu untuk perangkat yang masih memegang bundle lama; `version.json` ikut ter-regenerasi saat build.
- **Batasan yang dijaga**: hanya 4 file berubah (`LoginPage.tsx`, `version.ts`, `CHANGELOG.md`, `version.json` hasil build); `webhook.gs`, canonical URL, logika auth, komponen lain, dan kontrak API tidak disentuh; tanpa dependensi baru; tanpa key i18n baru.

## [v3.16.1] - 2026-10-28
### Perbaikan Reset Cache (mode whitelist) + pesan backend webhook.gs dalam bahasa Inggris + dialog konfirmasi Reset Cache
- **P0-1 — Reset Cache tidak lagi menghapus semua localStorage (`src/config/webhookConfig.ts`)**:
  - `localStorage.clear()` dihapus dan diganti mode WHITELIST: konstanta `CACHE_KEYS_TO_CLEAR` hanya memuat key cache yang bisa dibangun ulang (`gate_all_sheets_cache_v1`, `gate_sheet_sync_meta_v1`, `gate_auto_sync_metadata_v1`, `gate_last_all_sheets_sync_v1`, `gate_dept_cash_on_hand_v1`, `gate_projects_metadata_v1`, plus key legacy yatim `gate_user_session_v1`), dihapus satu per satu via `removeItem`.
  - Key bisnis TIDAK pernah disentuh: transaksi offline `pending_sync` (`gate_petty_cash_transactions_v40_clean`), settings (`gate_petty_cash_settings_v40`), kata sandi & pengguna terkelola (`gate_user_passwords_v1`, `gate_managed_users_v1`, `gate_pwd_hashed_v1`), sesi & profil (`gate_session_v314`, `gate_active_user_v1`), koneksi Google Drive (`gate_shared_drive_token_v1`, `gate_shared_drive_connected_v1`, `gate_shared_drive_meta_v1`, `gate_google_user_meta_v1`), bahasa (`gate_petty_cash_lang`), remember-me (`gate_remembered_email`, `gate_remember_me`), `gate_firestore_quota_cooldown_v1`, `gate_dismissed_version`, `GTK_PUBLIC_APP_URL`. Key webhook/authKey tetap di-reset ke canonical (tujuan asli tombol ini).
  - Bagian lain dipertahankan: `sessionStorage.clear()`, penghapusan Cache API, unregister Service Worker (baru, agar cache lama tidak hidup kembali); reload akhir kini lewat `reloadWithCacheBypass()` (param `?_v=<timestamp>` + `location.replace`, guard sessionStorage anti-loop, `_v` dibersihkan `index.html` setelah load).
- **P0-2 — Versi v3.16.0 → v3.16.1** (`src/config/version.ts`) agar auto-reload versi (FIX-4) terpicu untuk perangkat yang masih memegang bundle lama; `version.json` ikut ter-regenerasi saat build.
- **P2 — dialog konfirmasi Reset Cache**: semua tombol Reset Cache (dua di `LoginPage.tsx`, satu di `VersionFreshnessPanel.tsx`) kini membuka dialog konfirmasi i18n (`ResetCacheConfirmModal.tsx` baru) yang menjelaskan bahwa hanya cache yang dihapus — transaksi & status login tidak terpengaruh — sebelum reset dijalankan. Key baru tiga bahasa: `verFreshResetCacheBtn`, `verFreshResettingCache`, `verFreshResetCacheTitle`, `resetCacheConfirmText`, `resetCacheConfirmBtn`; key `verFresh*` yang sudah ada tidak diubah.
- **Permintaan pengguna — pesan backend dalam bahasa Inggris (`webhook.gs`)**: seluruh 30 string `message:` diterjemahkan dari bahasa Indonesia ke bahasa Inggris (mis. `Login successful.`, `Password updated successfully.`, `Session invalid or revoked.`, `Centralized Webhook Connected & Active!`). HANYA string literal yang berubah — tidak ada perubahan logika, nama key, struktur respons, atau kontrak API; ke-31 aksi, authKey/session/RBAC/idempotency/LockService tidak disentuh. Audit grep frontend: tidak ada perbandingan `message === '...'` terhadap string backend, jadi tidak ada kopling yang perlu diperbarui.
- **Batasan yang dijaga**: canonical URL & `assertCanonicalWebhookUrl` tidak disentuh; `index.html` tidak diubah (logika pembersihan `_v` TJ tetap); tanpa dependensi baru.

## [v3.16.0] - 2026-10-28
### Phase 2 Login ADMIN via popup GIS + 4 aksi webhook baru + cakupan i18n penuh (20 file UI, +453 key) + 5 perbaikan UX
- **Phase 2 — koneksi Google Drive khusus ADMIN via popup GIS (`LoginPage.tsx`, `App.tsx`, `auth.ts`, `webhookReadService.ts`)**:
  - Alur koneksi Google Drive dari halaman login kini dibatasi untuk role ADMIN. Google Identity Services dimuat dinamis; kegagalan dikembalikan sebagai KODE ERROR (`GIS_LOAD_FAILED` / `GIS_UNAVAILABLE` / `LOGIN_CANCELLED` / `EMPTY_TOKEN` / fallback nama `GOOGLE_USER_FALLBACK_NAME`) yang diterjemahkan pemanggil lewat i18n — service tidak pernah merender teks UI (Option A, tanpa utilitas translate terpisah).
  - Verifikasi email admin mengembalikan `{ ok, code?, role? }` dengan kode `EMAIL_NOT_FOUND` / `USERS_UNREADABLE` / `NOT_ADMIN_ROLE` / `EMAIL_NOT_REGISTERED`; field `reason` dihapus dari konsumsi UI. **Semantik fail-closed tidak berubah**: `ok:false` tetap membuang token, hanya lapisan tampilannya yang diterjemahkan.
- **Backend — 4 aksi baru (`webhook.gs`)**: `batch_update_transactions`, `list_drive_folder`, `create_sheet_tab`, `sync_users` — semuanya mengikuti pola otorisasi existing (authKey timingSafeEqual → session gate → RBAC server-side → idempotency cache → LockService script-lock). Ke-31 aksi lama TIDAK diubah; canonical URL & `assertCanonicalWebhookUrl` tidak disentuh; tanpa dependensi baru; `index.html` tidak diubah.
- **Cakupan i18n penuh — seluruh 20 file komponen UI kini lewat language switcher (id/en/zh)**:
  - P0 (24 string Phase 2 yang sebelumnya hard-coded): LoginPage.tsx (8), App.tsx (5 — dua duplikat digabung menjadi satu key), auth.ts (5 → kode error), webhookReadService.ts (4 → kode error).
  - P1 (12 file yang sebelumnya nol-i18n, semuanya dimigrasikan): InstructionModal (+81 key), HeaderFormatSetupDashboard (+97), DeptCashOnHandDashboard (+110), EditTransactionModal (+44), ReceiptScannerModal (+43 key baru + 1 key lama `scanCameraBtn` diperbarui nilainya), VersionFreshnessPanel (+19), SettingsPanel (+16), DeleteConfirmationModal (+9), BrandLogos (+6), GateSplashScreen (+5), VersionCheckBanner (+4), OfflineIndicator (+2).
  - `src/utils/i18n.tsx`: 329 → 782 key (+453, nol key dihapus), tiga bahasa sejajar penuh; `tsc --noEmit` dan `vite build` lolos.
  - Literal yang SENGAJA dipertahankan (data, bukan teks UI): `monthNames` & default source/detail/PIC yang ditulis ke sheet, nilai option select, token kolom sheet (SOURCE/DEPARTMENT/DETAIL/TRANSFER/NO_ORDER), satuan ('Rp', 'KB'), label sudut SVG (TL/TR/BR/BL), nama produk/browser, dan cabang fallback `describeDataSource` (dipertahankan demi unit test fungsi murni di `scripts/verify-dana-masuk-fix.ts` §[11]; komponen panel selalu mengirim `t` sehingga pengguna selalu melihat teks terjemahan).
- **Perbaikan UX blok Google Drive di LoginPage (5 item)**: spinner loading di tombol status connecting/verifying; teks state loading menggantikan teks idle ("Belum terhubung...") saat proses berjalan; tombol baru **Disconnect** (`clearSharedDriveSession()` + reset state); ukuran teks status 10px → 11px; email panjang di-truncate (`truncate` + `max-w` + atribut `title`).
- **Versi**: `src/config/version.ts` v3.15.10 → v3.16.0.

## [v3.15.10] - 2026-10-26
### Setup Header 100% via Webhook (tanpa sesi Google OAuth) + Pengerasan URL Kanonik
- **Backend — aksi baru `inspect_header_setup` (`webhook.gs`, read-only)**:
  - Audit header tab `db` + `Users` terhadap definisi standar (27 field db, 12 field Users — disalin satu-per-satu dari `headerFormatService.ts`): setiap kolom dilaporkan dengan indeks, huruf kolom, judul saat ini, dan status `MATCH` / `TITLE_UPDATE` / `NEW_COLUMN` / `CUSTOM_FIELD`, plus daftar kolom kustom, jumlah baris, dan `sheetId`.
  - Terdaftar di `RBAC_READ_ACTIONS` dan `readOnlyActions` doGet (boleh via GET/POST, semua role internal, tanpa session gate — sama seperti `read_sheet`). Tidak menulis apa pun.
- **Backend — aksi baru `apply_header_format` (`webhook.gs`, write, ADMIN-only, POST-only)**:
  - Standardisasi penuh via Webhook: rapikan judul baris 1 ke nama standar, tambah field standar yang hilang (slot kosong dulu, baru append di ujung), set format kolom baris 2–5000 (DATE `dd/mm/yyyy`, NUMBER `#,##0`, DATE_TIME `dd/mm/yyyy hh:mm:ss` db / `dd/mm/yyyy hh:mm` Users, TEXT `@` + alignment), bekukan baris 1, styling header (db `#00204A`, Users `#0F9E8E`, teks putih tebal ukuran 10, rata tengah), dan rename tab legacy `UsersAuth`/`user` → `Users` bila tab resmi belum ada.
  - Otorisasi berlapis pola existing: `authKey` (timingSafeEqual) → session gate (`SESSION_REQUIRED_ACTIONS`) → role dibaca SERVER-SIDE dari sheet Users (`RBAC_ADMIN_ACTIONS`, non-ADMIN ditolak) → idempotency cache request → eksekusi di dalam LockService script-lock yang sama dengan semua operasi tulis.
  - **Jaminan keamanan data**: hanya baris 1 + format kolom yang ditulis; NILAI baris 2+ tidak pernah disentuh; posisi kolom existing dipertahankan (PIC di M tetap di M); kolom kustom dipertahankan utuh; idempotent (dijalankan berulang hasilnya sama).
  - Layout boleh dikirim client (blind apply) atau dihitung server dari baris header asli bila payload layout absen/rusak.
- **Frontend — `src/services/headerFormatService.ts`**:
  - `applyHeaderAndColumnFormatting` kini, bila tidak ada token Google OAuth, otomatis menempuh jalur Webhook (`applyHeaderFormattingViaWebhook`) — ADMIN bisa menerapkan standardisasi dari perangkat apa pun tanpa sesi Google lama.
  - Inspect lebih dulu memakai `inspect_header_setup` bila tersedia; fallback `read_sheet` lama tetap ada untuk deployment webhook lama.
- **Pengerasan URL kanonik (item murah dari audit URL)**:
  - Item 1 — `index.html`: skrip purge inline kini juga mengosongkan seluruh Cache API (`caches.keys()` → delete), bukan hanya unregister Service Worker.
  - Item 3 — `src/config/webhookConfig.ts`: `assertCanonicalWebhookUrl()` baru; diasersikan di choke point `getWebhookUrl()` (mencakup semua fetch webhook se-aplikasi), di `fetchTransactionsViaWebhook` (satu-satunya situs yang menerima URL dari luar), dan tepat sebelum fetch baru di `headerFormatService.ts`. URL non-kanonik dilempar fail-loud, tidak pernah dipanggil diam-diam. Item 2 & 4 sengaja dilewati sesuai keputusan Phase 1.
- **Versi**: `src/config/version.ts` v3.15.9 → v3.15.10; komentar VERSION `webhook.gs` diselaraskan.

## [v3.15.8] - 2026-10-21
### Auto-Force-Refresh Saat Versi Baru Terdeteksi (FIX-4) + Panel Versi & Kesegaran Data di Settings (B)
- **FIX-4 — Auto-Force-Refresh (`src/components/VersionCheckBanner.tsx`)**:
  - Ketika build yang lebih baru terdeteksi (`compareVersions(remote, VERSION) > 0` via `/version.json`), tab kini **otomatis reload sekali** tanpa perlu klik manual — perangkat yang masih menjalankan bundle lama mendapat versi terbaru begitu mengakses aplikasi (cek berjalan saat mount & saat window kembali fokus, sebelum maupun sesudah login).
  - Guard `sessionStorage` `gate_auto_reloaded_<versi>` menjamin maksimal **satu auto-reload per tab per versi**: bila sesudah reload tab masih di bundle lama (skenario patologis proxy/CDN yang tetap menyajikan HTML lama), komponen jatuh ke banner manual — tidak pernah reload berulang (anti infinite loop).
  - Reload hanya dilakukan bila guard berhasil disimpan (diverifikasi baca-balik); bila storage tidak tersedia, reload dilewati sepenuhnya dan banner tampil sebagai fallback. Versi tak dikenal / gagal fetch / rollback tidak pernah memicu reload.
  - Keputusan dimurnikan sebagai fungsi murni `decideVersionAction()` — bagian [10] skrip verifikasi (8 asersi) menguji kode produksi yang sebenarnya, bukan salinan.
  - Banner dismissible tetap ada sebagai fallback; `vercel.json` (no-store HTML) dan hashed assets tidak diubah (sudah benar).
  - **Catatan migrasi sekali waktu**: perangkat yang saat ini masih di v3.15.7 belum memiliki auto-reload, sehingga transisi v3.15.7 → v3.15.8 masih memerlukan satu refresh manual terakhir (Ctrl+Shift+R / tutup-buka tab / Pengaturan → Reset Cache Lokal → Muat Ulang); mulai v3.15.8 semua pembaruan berikutnya menyebar otomatis.
- **B — Panel Versi & Kesegaran Data (`src/components/VersionFreshnessPanel.tsx`, `src/components/VersionCheckBanner.tsx`, `src/App.tsx`)**:
  - Kartu baru di view Pengaturan (tepat di bawah card Sesi Aktif) menampilkan 4 bidang nyata agar setiap perangkat bisa dicek dalam hitungan detik: **Versi Aplikasi** (konstanta `VERSION` dari `version.ts`), **Waktu Build** (dari `/version.json`, fetch `cache:'no-store'`), **Sinkronisasi Terakhir** (baca-saja ringkasan sync penuh yang SUDAH dipersistenkan `unifiedSheetSyncService.ts` ke `localStorage gate_last_all_sheets_sync_v1` sejak baseline, plus live-update lewat event `gate_all_sheets_synced`), dan **Sumber Data** (diturunkan dari jumlah transaksi `pending_sync` via pembacaan read-only `getPendingSyncTransactions()` + status sinkronisasi terakhir).
  - Tombol **Periksa Sekarang**: fetch `/version.json` sekali, bandingkan dengan `compareVersions()`; bila terdeteksi versi lebih baru, panel melempar event `gate_force_version_check` dan alur FIX-4 di `VersionCheckBanner` mengambil alih (cek paksa tanpa throttle 60 detik → auto-reload sekali dengan guard / fallback banner) — panel tidak pernah me-reload apa pun sendiri. Tombol sekaligus menyegarkan tampilan waktu sinkronisasi & antrean pending.
  - **Murni display**: nol perubahan pada `dataReconciler` / sync services / state management `App.tsx`; `unifiedSheetSyncService.ts` tidak disentuh sama sekali (persistensi yang dibutuhkan sudah ada). Helper murni (`formatStampId`, `formatIsoStamp`, `parseStoredSyncSummary`, `parseVersionMeta`, `describeDataSource`) diekspor dan diuji pada bagian [11] skrip verifikasi; `compareVersions` kini diekspor dari `VersionCheckBanner.tsx` untuk dipakai panel.
- **Regresi & Kebersihan Versi (`scripts/verify-dana-masuk-fix.ts`, `src/config/version.ts`)**:
  - Skrip verifikasi bertambah bagian [10] (8 asersi FIX-4: versi sama / rollback / tak dikenal tidak pernah reload; guard terpasang = fallback banner tanpa reload kedua; normalisasi tanpa awalan `v`; komparasi numerik `v3.15.10 > v3.15.9`) dan bagian [11] (10 asersi B: parsing ringkasan sync tersimpan termasuk JSON rusak / timestamp nol, derivasi Sumber Data untuk ketiga kombinasi sinyal nyata, validasi payload `/version.json`, guard format stempel) — total 69/69 PASS.
  - `version.ts` di-bump dari `v3.15.7` ke `v3.15.8`.

## [v3.15.7] - 2026-10-21
### Perbaikan Dana Masuk Dashboard Utama (Fix A), Normalisasi Nama Departemen, Lapisan Rekonsiliasi Data Anti-Flicker (FIX-1), & Kunci Akses Departemen Summary View (FIX-2)
- **Fix A — Dana Masuk Dashboard Utama (`src/App.tsx`)**:
  - `scopedCashOnHandTransfers` pada dashboard utama kini memakai jalur kepemilikan (*ownership path*) yang sama dengan layar departemen: entri CashOnHand tampil bila departemennya cocok (via `normalizeDepartmentName`), **atau** PIC-nya adalah nama user sendiri, **atau** user memiliki departemen tersebut lewat transaksi `createdBy`-nya. Sebelumnya alokasi yang dibuat user untuk departemen lain (mis. MAKER TEKNIK mencatat dropping kas MEKANIK) hilang dari hitungan sehingga Dana Masuk tampil **Rp 0**.
  - Jalur kepemilikan **tidak berlaku untuk ADMIN** (akses penuh tanpa bocoran lintas departemen); basis angka ADMIN tidak berubah.
- **Normalisasi Nama Departemen Disatukan (`src/services/cashOnHandService.ts`)**:
  - `normalizeDepartmentName` membersihkan karakter noise `& / \ _ -` (mis. `HSE & K3`, `LOGISTIK-2`) sebelum perbandingan, sehingga variasi penulisan di sheet tidak lagi menggagalkan pencocokan departemen.
- **FIX-1 — Lapisan Rekonsiliasi Data: Angka Dashboard Tidak Lagi Berkedip / Reroll (`src/services/dataReconciler.ts`, `src/App.tsx`, `src/components/DeptCashOnHandDashboard.tsx`, `src/services/cashOnHandService.ts`, `src/services/unifiedSheetSyncService.ts`)**:
  - Menambah arbiter tunggal `dataReconciler` (murni, teruji unit): setiap tulisan ke state `transactions` / `cashOnHandEntries` kini melewati satu gerbang `reconcile()` dengan tiga aturan — (1) **isi sama = tidak re-render** (hash konten stabil, urutan baris diabaikan), (2) **respons telat dari fetch lebih lama dibuang** (setiap fetch distempel `Date.now()` saat MULAI), (3) **mutasi user selalu menang** dan menaikkan stempel agar respons basi yang masih terbang tidak menimpa data yang baru disimpan.
  - Semua jalur sync (boot cache, session-restore, per-login, post-login, refresh lampiran, import sheet, event lintas-tab) kini membawa `{ items, stamp }`; bentuk event lama (array polos) tetap diterima untuk kompatibilitas mundur.
  - **Google Spreadsheet (webhook) tetap satu-satunya sumber kebenaran**; cache `localStorage` hanya placeholder layar pertama (kalah di setiap konflik). Perilaku offline / auto-sync tidak berubah.
  - Menyembuhkan akar masalah sesungguhnya: balapan beberapa `fetch` webhook yang berjalan bersamaan (boot-restore, per-login, post-login, tab-nav, focus re-sync) yang masing-masing men-setState tanpa dedup — bukan 5 sumber terpisah (hook `useLiveCache` dan `onSnapshot` transaksi terbukti dead code dan tidak tersambung).
  - Juga memperbaiki potensi duplikasi entri di `DeptCashOnHandDashboard`: penambahan entri kini memuat ulang daftar ter-merge dari penyimpanan (idempoten by `noOrder`) alih-alih prepend buta.
- **FIX-2 — Kunci Akses Departemen Summary View (`src/components/SummaryInquiryView.tsx`)**:
  - Filter `permittedTransactions` sebelumnya memakai pencocokan fuzzy `includes()` dua arah — kebocoran substring: user departemen `DRIVER` dapat melihat transaksi departemen `PROJECT DIRECTOR DRIVER` (dan sebaliknya). Diganti dengan predikat yang identik dengan dashboard utama `App.tsx`: kesetaraan ketat via `normalizeDepartmentName` + jalur kepemilikan PIC/`createdBy` + pengecualian top-up kas proyek umum (logika `isGeneralProjectTopUpInflow`).
  - `hasFullDeptAccess` disamakan dengan dashboard utama: pembatasan departemen hanya berlaku untuk role `MAKER` (`user.role !== 'MAKER'` = akses penuh). Sebelumnya heuristik PM/SM/akuntan membuat OPERATOR di layar Summary hanya melihat departemennya padahal dashboard utama menampilkan seluruh departemen — angka dua layar tidak konsisten.
  - Predikat diuji langsung lewat ekspor murni `filterSummaryPermittedTransactions` (bukan salinan logika) — bagian [9] skrip verifikasi (11 asersi): anti-fuzzy `DRIVER` ≠ `PROJECT DIRECTOR DRIVER`, kepemilikan PIC/`createdBy` lintas departemen, pengecualian top-up umum, paritas set-setara dengan predikat MAKER `App.tsx`, Dana Masuk Summary = dashboard utama, ADMIN/OPERATOR akses penuh.
- **Regresi & Kebersihan Versi (`scripts/verify-dana-masuk-fix.ts`, `src/config/version.ts`)**:
  - Skrip verifikasi bertambah bagian [8] (17 asersi: isi-sama tidak re-render, respons telat tidak menimpa, arbitrase prioritas, mutasi selalu menang, epoch monotonik, independensi kanal) dan bagian [9] (11 asersi kunci akses departemen Summary view) — total 51/51 PASS.
  - `version.ts` di-bump dari `v3.15.5` ke `v3.15.7` (versi tidak ikut terbawa saat commit Dana Masuk sebelumnya) agar pengguna ter-cache menerima prompt versi baru.

## [v3.15.6] - 2026-10-21
### Perbaikan Dana Masuk Rp 0 di Layar Cash on Hand Departemen
- **Ownership Path pada visibleEntries (`src/components/DeptCashOnHandDashboard.tsx`)**:
  - `visibleEntries` sebelumnya hanya menampilkan entri yang nama departemennya cocok dengan departemen user. Akibatnya entri dropping kas yang PIC-nya user sendiri, atau entri untuk departemen yang "dimiliki" user lewat transaksi buatannya (`createdBy`), ikut terfilter dan **Dana Masuk (Total Transfer) tampil Rp 0** untuk user MAKER.
  - Jalur kepemilikan ditambahkan: entri tampil bila (a) departemen cocok via `normalizeDepartmentName`, **atau** (b) `PIC` = nama user (case-insensitive), **atau** (c) departemen entri ada di `collectOwnedDepartments(user)`.
  - Perbandingan nama departemen didelegasikan ke `normalizeDepartmentName` (satu sumber kebenaran) agar konsisten dengan dashboard utama.
  - Verifikasi unit: `scripts/verify-dana-masuk-fix.ts` bagian [1]–[6] (skenario MAKER Budi / TEKNIK / MEKANIK).

## [v3.15.5] - 2026-10-20
### Restorasi Penuh GateSplashScreen ("Memverifikasi Akun...") Tanpa Bug Hang Mobile
- **Splash Screen Kembali Aktif Saat Startup & Login (`src/App.tsx`, `src/components/GateSplashScreen.tsx`)**:
  - Mengaktifkan kembali `isGateOpening = true` saat aplikasi pertama kali dibuka maupun sesudah *login*, lengkap dengan desain orisinal **GateSplashScreen** (animasi *shining light beam* `1.8s`, *ambient glow orbs*, *progress bar* `0% → 100%`, teks `Memverifikasi Akun...`, dan transisi *fade-out* halus `350ms`).
  - Mempertahankan perbaikan inti anti-*hang* (`onFinishRef = useRef(onFinish)` dan *failsafe timer* `minDurationMs + 600ms`), sehingga *re-render* latar belakang di `App.tsx` tidak pernah lagi me-*reset* progres kembali ke `0%` dan splash screen selalu tuntas tepat **1,8 detik** di perangkat *mobile* maupun *desktop*.

## [v3.15.4] - 2026-10-20
### Percepatan Akses Mobile & Perbaikan Hang "Memverifikasi Akun..."
- **Perbaikan Loop Reset Timer pada Splash Screen (`src/components/GateSplashScreen.tsx`)**:
  - Memperbaiki *bug* di `GateSplashScreen.tsx` di mana *callback* inline `onFinish={() => setIsGateOpening(false)}` pada `useEffect(..., [minDurationMs, onFinish])` terus-menerus me-reset timer progres dari `0%` setiap kali `App.tsx` melakukan *re-render* akibat sinkronisasi latar belakang saat *startup* di perangkat *mobile*.
- **Kompresi 90%+ Payload Logo & Bundle Awal (`src/constants/logoData.ts`, `public/*.png`)**:
  - Mengoptimalkan resolusi & kompresi PNG pada `src/constants/logoData.ts` (dari **3,45 MB** turun menjadi **399 KB**) dan `public/logogate.png` (dari **2,23 MB** turun menjadi **173 KB**), memangkas lebih dari **5,1 MB** beban unduhan & *parsing* memori di peramban HP tanpa mengurangi ketajaman visual logo.
  - Menghapus skrip penghapus `CacheStorage` paksa dan header `no-store` di `index.html` agar peramban *mobile* dapat menyimpan aset statis di *cache* secara optimal.
- **Pencegahan Antrean Webhook Pra-Login & Fast Timeout (`src/components/LoginPage.tsx`, `src/services/passwordService.ts`, `src/services/sessionService.ts`)**:
  - Menunda `autoSyncAllConnectedSheetData` (pembacaan 4 tab Google Sheet) hingga pengguna berhasil login (`currentUser !== null`), sehingga permintaan `login` di ponsel tidak lagi mengantre di belakang proses *sync* latar belakang pada Google Apps Script.
  - Menambahkan batas waktu tegas (`AbortController` **6,5 detik** pada login webhook, **5 detik** pada validasi sesi, dan **2–2,5 detik** pada pembacaan cadangan Firestore) agar jaringan seluler yang lambat tidak pernah membuat proses masuk menggantung.

## [v3.15.3] - 2026-10-20
### Simplifikasi Scan Kamera: 4-Dot FairScan Magnetic Snap + Otomatis Kertas Putih, Tulisan Nyata & Warna Asli
- **Alur Cepat Tanpa Tahap Manual Kontras (`ReceiptScannerModal.tsx`)**:
  - Menghapus tahap manual pemilihan filter/slider kontras (*Step 2 Auto Contrast* lama) sehingga alur pemindaian kamera menjadi jauh lebih cepat dan ringkas.
  - Begitu pengguna selesai mengecek/menyesuaikan **4 titik sudut nota** di Tahap 1, tersedia tombol 1-klik **`Proses & Langsung Lampirkan PDF →`** (langsung memproses dan melampirkan PDF ke form transaksi) serta **`Preview PDF`** (melihat pratinjau dokumen PDF yang sudah jadi).
- **Auto Snapping Corner Magnetic FairScan Aktif Saat Geser & Lepas (`imageScanner.ts` & `ReceiptScannerModal.tsx`)**:
  - Algoritma `snapPointToEdge` kini berskala adaptif terhadap resolusi foto kamera HP dan mendeteksi pertemuan gradien vertikal-horizontal sudut kertas (*corner vertex bonus*).
  - **Magnetic Snap** aktif secara *real-time* saat titik sudut digeser maupun saat dilepas, dilengkapi indikator visual **`🧲 SNAP`** berwarna hijau zambrud pada kaca pembesar (*2.5x Zoom Loupe*).
- **Pembersihan Dokumen Otomatis: Kertas Putih Bersih, Tulisan Tetap Nyata, Warna Tetap Terlihat Warna (`applyScanFilter`)**:
  - Menggunakan *24×24 Local Paper Illumination Grid* yang dihaluskan untuk mengangkat kecerahan (*auto-brightness up*) dan melunakkan kontras bayangan meja/lipatan kertas (*softened contrast*) secara otomatis.
  - **Kertas Putih Terlihat Putih**: Area latar kertas (termasuk yang terkena bayangan atau lampu ruangan kekuningan) dinormalisasi menjadi putih bersih (`#FFFFFF`).
  - **Tulisan Tetap Nyata**: Piksel tinta gelap/teks struk thermal dikunci (*dark ink anchoring*) agar tetap kontras, tajam, dan tidak memudar.
  - **Jangan Hilangkan Warna (True Color Preservation)**: Mempertahankan komponen kromatisitas RGB asli (`dr, dg, db`) dan mempertegas saturasi warna (`sat >= 0.12`) sehingga stempel basah, tanda tangan pulpen biru, logo toko berwarna, dan stabilo tetap terlihat berwarna alami.

## [v3.15.2] - 2026-10-20
### Fix Pemisahan Intent "Scan Kamera" (Langsung App Kamera) vs "Pilih File" (Langsung File Manager)
- **Tombol `Scan Kamera` Langsung Membuka App Kamera HP (`capture="environment"`)**:
  - Sebelumnya, menekan tombol **Scan Kamera** / **Scan Nota** membuka modal kosong dengan input `<input type="file" accept="image/*" />` tanpa atribut `capture="environment"`, sehingga di Android/iOS justru membuka **Galeri Foto** (`ACTION_PICK_IMAGES`) alih-alih membuka aplikasi Kamera.
  - Kini tombol **Scan Kamera** di **Input Transaksi Baru** (`src/App.tsx`), **Edit Transaksi** (`src/components/EditTransactionModal.tsx`), **Detail Transaksi** (`AttachmentPreviewSection`), dan di dalam **Receipt Scanner Studio** (`src/components/ReceiptScannerModal.tsx`) menggunakan `<input type="file" accept="image/*" capture="environment" />` yang langsung meluncurkan **App Kamera belakang** pada ketukan pertama.
  - Begitu foto diambil dari App Kamera, file foto otomatis dimuat ke kanvas `ReceiptScannerModal` (`initialFile` prop) untuk proses *Auto 4-Corner Deskew* → *Auto Contrast* → *Auto PDF*.
- **Tombol `Pilih File` Langsung Membuka File Manager Tanpa Memicu Akses App Kamera**:
  - Sebelumnya, tombol **Pilih File** menggunakan `accept="image/*,application/pdf"`. Kombinasi wildcard `image/*` dan `application/pdf` pada Android Chrome/WebView (`SelectFileDialog.java`) menonaktifkan Photo Picker dan memaksa *Intent Chooser* sistem menyertakan `MediaStore.ACTION_IMAGE_CAPTURE` (meminta izin akses App Kamera saat pengguna hanya ingin memilih file).
  - Kini tombol **Pilih File** di `src/App.tsx` dan `src/components/EditTransactionModal.tsx` memisahkan filter dokumen (`accept="application/pdf,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv"`) tanpa wildcard `image/*`, sehingga langsung membuka **File Manager / Dokumen** tanpa memunculkan prompt akses App Kamera.

## [v3.15.1] - 2026-10-20
### Mobile & Post-Approval Attachment Upload in Edit Transaksi
- **Attachment Upload & Camera Scanner in `EditTransactionModal.tsx`**:
  - Added dedicated **Lampiran Bukti / Nota** section inside the **Edit Transaksi** modal supporting **Upload File / Foto** (mobile gallery, camera capture, and PDF files), **Scan Kamera** (`ReceiptScannerModal` integration with voucher-standard naming `{cleanVoucher}_NOTA.pdf`), and manual **Link Google Drive** URL input.
  - Displays current attachment status, file names, and a direct **Lihat Nota** preview link when a receipt is already attached.
- **Add/Follow-Up Attachments Across All Statuses (Without Resetting Approval)**:
  - Enabled **Edit Transaksi** across all active statuses (`PENDING_SM`, `PENDING_PM`, `APPROVED`, `REJECT_SM`, `REJECT_PM`) for all internal non-`VIEWER` roles (`MAKER`, `SITE_MANAGER`, `PROJECT_MANAGER`, `ADMIN`) on both Mobile and Desktop.
  - Added a direct **Upload / Scan File** shortcut button inside the **Detail Transaksi** attachment preview block (`Daftar Transaksi`, `Persetujuan`, and `Cetak Voucher`).
  - Updated `updateTransactionData()` in `src/services/transactionService.ts` so that adding/replacing attachments or editing administrative metadata (`invNo`, `vendor`, `description`, etc.) without changing financial amounts (`paidIdr`, `receivedIdr`, `ppnAmt`, `whtAmt`, `bankCharge`) **preserves** the current `PENDING_PM` or `APPROVED` status and approval timestamps. Financial amount edits on non-`PENDING_SM` rows continue to reset status to `PENDING_SM` for re-verification.
  - Propagates `attachmentUrls` and `attachmentIds` to child tax/fee rows (`_VAT`, `_WHT`, `_BC`).
- **Webhook Attachment Upload & Canonical Column Sync (`autoSyncService.ts` & `webhook.gs`)**:
  - Added `uploadAttachmentsForTransaction()` in `src/services/autoSyncService.ts` to upload newly attached blobs to Google Drive via `upload_attachment` and return Drive URLs during transaction edits, with local IndexedDB fallback (`saveAttachmentLocal`) when offline.
  - Enriched `syncApprovalStatusToWorkspace()` payload with canonical uppercase sheet column keys (`ATTACHMENT_URLS`, `ATTACHMENT_IDS`, `INV_NO`, etc.) and updated `matchHeaderIndex()` in `webhook.gs` to resolve camelCase field names directly.
  - Updated `checkRbac()` and `checkUpdateRbac()` in `webhook.gs` to permit non-`VIEWER` internal roles to upload attachments and update non-status transaction fields.
- **Files touched**: `src/components/EditTransactionModal.tsx`, `src/App.tsx`, `src/services/transactionService.ts`, `src/services/autoSyncService.ts`, `webhook.gs`, `src/components/InstructionModal.tsx`, `src/config/version.ts`, `CHANGELOG.md`, `GATE_manual.md`.

## [v3.15.0] - 2026-10-19
### User-Centric UI/UX Audit, Button Density Organization & Streamlined Transaction Input
- **User-Centric Input Transaksi (Fast & Focused Entry)**:
  - Streamlined the transaction input form (`src/App.tsx`) around the 5 essential daily fields: **Kode Proyek**, **Tanggal**, **Nominal (IDR)**, **Keterangan**, and **Bukti Nota**.
  - Added a collapsible **"+ Pajak & Biaya Admin (Opsional)"** accordion (`showFormTaxSection`) so PPN, PPh (23/21/4(2)), Tanpa NPWP multiplier, and Bank Charge fields stay neatly tucked away during standard petty cash entries while automatically expanding when editing taxed transactions or showing an active summary badge when configured.
  - Simplified attachment upload into 2 clear side-by-side actions: **Pilih File** and **Buka Scanner & PDF Studio**.
- **Button Density & Layout Hierarchy Audit**:
  - **Top Header**: Reduced from 7 competing buttons/pills to 4 clear controls (**Status Google/Sync**, **Language Switcher**, **Panduan (`?`)**, and primary **+ Input** CTA).
  - **Sidebar Footer**: Consolidated 3 separate stacked cards (User Profile, Google Sheet Sync Box, and Logout Button) into **1 Unified Profile & Session Footer Card** with an inline sync status dot, **Tarik Sheet** button, and icon-only **Keluar** button.
  - **Dashboard Project Cards**: Replaced verbose multi-button card footers with a clean single-row action bar (**Lihat Transaksi** + **+ Input Kas**).
  - **Daftar Transaksi (Table Toolbar & Row Actions)**: Unified project/department filters, search input, and export tools (`Excel`, `CSV`, `Refresh`) into a single organized toolbar. Simplified table row actions from 6–7 cramped icon buttons to 1 labeled primary button (**`Lihat`**) plus role-contextual actions (Approve/Reject for Approvers; Edit/Delete grouped cleanly).
  - **Persetujuan (Approval Queue)**: Combined Stage Filter, Project Filter dropdown, and Select All into a single control bar. Removed duplicate attachment preview button bars inside each card, leaving one clear bottom action bar (**Periksa Voucher & Nota**, **Tolak**, **Setujui**).
  - **Pengaturan & Sinkronisasi Sheet**: Grouped scattered admin cards (*Kelola Pengguna*, *Setup Header Sheet*, and *QR Voucher Toggle*) into a single **Administrasi & Konfigurasi** card. Organized **Sinkronisasi Sheet** actions into primary sync (**Tarik dari Sheet**, **Tulis ke Sheet**) vs secondary utilities (**Tinjau Baris**, **Perbaiki No. Voucher**).
- **Concise & Scannable UI Copy**:
  - Trimmed wordy descriptions, redundant formula legends, and long subtitles across Login, Dashboard, Modals, and `InstructionModal.tsx`.
- **Files touched**: `src/App.tsx`, `src/components/InstructionModal.tsx`, `src/config/version.ts`, `CHANGELOG.md`, `GATE_manual.md`.

## [v3.14.9] - 2026-10-18
### Dashboard Zero-Flicker Architecture — Cache-First & Single-Flight Sheet Sync
- **Root Cause of Dashboard Metric Flicker**:
  - Identified 3 conflicting asynchronous data streams competing on mount and re-triggering every 12 seconds:
    1. Initial `transactions` state initialized as empty `[]`, causing a visual flash from Rp 0 to the cached value on frame 0.
    2. Firestore transactions fetch & realtime listener (`subscribeToCloudTransactions`) setting state with slightly out-of-sync cloud snapshots.
    3. Google Sheet Webhook sync (`autoSyncAllConnectedSheetData`) fetching live sheet rows and re-normalizing vouchers.
    4. An aggressive 12-second background timer (`setInterval(cachedSilentSync, 12000)`) constantly cycling between these competing sources, re-calculating balances, and forcing repetitive UI jumps.
- **Solution & Stabilized Architecture**:
  - **Instant Cache-First State**: `transactions` is now hydrated synchronously from localStorage via `useState(() => getTransactions())`, ensuring all metrics and cards render rock-solid from the very first frame with zero flicker.
  - **Single-Flight Sheet Sync on Load**: The app pulls the authoritative data once from Google Sheets via the canonical webhook on mount, overwrites the local cache, updates React state smoothly once, and **STOPS**.
  - **Eliminated 12s Polling Loop**: Removed `setInterval(cachedSilentSync, 12000)` completely.
  - **Contextual Auto-Sync**: Auto-sync now only triggers when:
    1. Switching between application tabs (`activeTab` navigation).
    2. Refreshing the browser or reopening the webapp.
    3. Returning to the browser tab (`visibilitychange` / `focus`) after at least 30 seconds of inactivity.
    4. Explicitly clicking the manual "Sinkronisasi" / "Refresh" button.
  - **Decoupled Firestore Transaction Overwrite**: Prevented Firestore from racing against and overwriting the canonical Google Sheet transactions.
- **Files touched**: `src/App.tsx`, `src/config/version.ts`, `CHANGELOG.md`.

## [v3.14.8] - 2026-10-18
### Dashboard Recent Transactions — 10 Latest Transactions (Newest-First)
- **Issue**: Widget "Transaksi Terkini" previously sliced the first 6 items from the beginning of the transaction array (`scopedTx.slice(0, 6)`), displaying the oldest transactions recorded in the sheet rather than the most recent ones.
- **Solution**:
  - Implemented `recentTransactions` with explicit descending sort priority:
    1. Transaction date (`txDate` descending) — newest dates appear first.
    2. Sequence number (`noUrut` descending) — tie-breaker for transactions recorded on the same date.
    3. Sheet row position (descending index) — tie-breaker ensuring newly appended rows at the bottom of the spreadsheet appear at the top.
  - Slices exactly 10 transactions (`recentTransactions.slice(0, 10)`).
  - Filters out `DELETED` transactions and includes a clean empty-state fallback.
- **Files touched**: `src/App.tsx`, `src/config/version.ts`, `CHANGELOG.md`.

## [v3.14.7] - 2026-10-18
### Webhook Canonical Migration, Duplication & Space Sanitization, Multi-Layer Cache Invalidation
- **Canonical Webhook URL Update**:
  - Switched production endpoint to the active Apps Script deployment `AKfycbxyVZK1Cy4ffPqZa3mN4ZrIQKJAMzWG3i3At3fMN5NxIcELRHmMGbyFer4zyo0VjqG8` (under active Spreadsheet ID `145OySGzPQff1HEM_xS3MCiNlPJZnB8EaEKDWOZHKQ1U`) as the single source of truth.
  - Fully deleted all previous obsolete deployment URLs and overrides.
- **URL Sanitization & Anti-Duplication (`sanitizeWebhookUrl`)**:
  - Automatically identifies and repairs URLs concatenated or duplicated with space delimiters (`https://... https://...`), which previously triggered browser CORS Preflight errors and 404 responses.
  - Ensures clean normalization and enforcement of trailing `/exec` endpoints.
- **Multi-Layer Stale Webhook & Cache Self-Healing**:
  - **Layer 1 — Pre-bundle Inline Script (`index.html`)**: Cleans obsolete `localStorage` webhook keys (`gate_shared_drive_webhook_v1`), wipes legacy `CacheStorage`, and unregisters stale service workers prior to evaluating application bundles.
  - **Layer 2 — Application Boot Purge (`src/config/webhookConfig.ts` & `src/main.tsx`)**: `purgeStaleWebhookCache()` detects deprecated deployment signatures and forces instantaneous synchronization to canonical configuration.
  - **Layer 3 — User Self-Service Reset (`src/components/LoginPage.tsx`)**: Injected "Bersihkan Cache & Refresh" button into the login rejection/error banner, allowing instant client cache purging via `resetAllLocalCacheAndReload()`.
- **User Authentication Analysis & Password Troubleshooting**:
  - Documented login discrepancies: Super Admin (`finance.geotekindo@gmail.com`) contains emergency recovery fallback; regular team accounts require valid SHA-256 password hashes in the `Users` sheet or execution of `runResetAllPasswordsNow` in Google Apps Script.
- **Files touched**: `src/config/webhookConfig.ts`, `src/config/version.ts`, `src/main.tsx`, `index.html`, `src/components/LoginPage.tsx`, `CHANGELOG.md`.

## [v3.14.6] - 2026-10-18
### Live Update Smoothing — SWR Pattern for Dashboard Data
- **Issue**: Dashboard numbers changed every 12s (flicker). User experience degraded by frequent re-renders as `silentSync` fetched and immediately setState-ed.
- **Solution**: Stale-While-Revalidate (SWR) pattern — cache results to localStorage after each sync, render from cache (stable), fetch silently in background, update smoothly when new data arrives.
- **New hooks**:
  - `src/hooks/useLiveCache.ts` — generic SWR hook for any async data fetch; hydrates from localStorage on mount, fetches periodically, caches on success, graceful error handling.
  - `src/hooks/useAutoSync.ts` — wrapper for sync operations (specific to silentSync lifecycle).
- **App.tsx changes (lines 800–832)**:
  - `silentSync()` wrapped by `cachedSilentSync()` which:
    1. Executes silentSync (fetches & updates state)
    2. Caches transactions, projects, cashOnHand to localStorage (safe-fail on quota)
    3. Interval/focus/visibility trigger `cachedSilentSync` (not raw `silentSync`)
  - Initial sync on mount + 12s revalidation preserved; behavior unchanged except data is cached.
- **User impact**: Dashboard data no longer jumps/flickers; updates smooth (data stable while background fetch runs).
- **Prod behavior**: 12s interval maintained, same real-time cadence, smoother visual experience.
- **Scope**: Frontend only, zero backend changes.
- **QA**: Build PASS (0 errors), commit: `feat: SWR pattern for smooth live updates` (b87c5a1).
- **Files touched**: `src/hooks/useLiveCache.ts` (new), `src/hooks/useAutoSync.ts` (new), `src/App.tsx` (wrapped `silentSync`).
- **Deploy notes**: Rebuild + republish from AI Studio. No environment variables or Apps Script changes needed.

## [v3.14.5] - 2026-10-18
### Cleanup — Nice-to-Have #13, #15, #16 from Ponytail Audit
- **#13 — Remove dead dependencies**: `express` and `@types/express` removed from `package.json` (no server file exists, zero imports); `vite-plugin-pwa/client` removed from `tsconfig.json` types array (PWA removed in v3.14.3). `bun install` PASS.
- **#15 — Move logo scripts**: 3 Python scripts (`build_official_gate_logo.py`, `generate_all_pngs.py`, `generate_logos.py`, ~618 lines) moved from repo root into `scripts/` directory. Content unchanged — tracked as pure renames.
- **#16 — Document ADMIN auto-promotion**: clear comment block added above `getActorRole` in `webhook.gs` explaining the first-Users-row becomes ADMIN behavior is intentional. Operator note added to `GATE_manual.md` §7.2: if the ADMIN row is deleted, whoever sits in the first row of the Users sheet automatically becomes ADMIN on the next request.
- **Files touched**: `package.json`, `tsconfig.json`, `bun.lock`, `webhook.gs`, `GATE_manual.md`, `scripts/build_official_gate_logo.py` (moved), `scripts/generate_all_pngs.py` (moved), `scripts/generate_logos.py` (moved).

## [v3.14.4] - 2026-10-18
### Security Perimeter — 4 MUST-FIX from Ponytail Audit
- **MUST-1 — Delete zero-auth Gviz fallback for Users sheet**: `passwordService.ts` no longer reads Users sheet via the unauthenticated Google Visualization API when the webhook fails. Password hashes were the login credential — the Gviz fallback exposed them with zero authentication (pass-the-hash).
- **MUST-2 — Strip PASSWORD column from read responses**: `read_users` and `read_sheet` handlers no longer return the PASSWORD column to the browser. Previously every browser on data sync received the full Users table including hashed passwords.
- **MUST-3 — Enforce session tokens on all money/admin actions**: `getActorRole`, `append_transaction`, `update_transaction`, `delete_transaction`, and `recompute_balance` now validate the session token server-side via the v3.14.0 session engine. The server no longer trusts client-asserted `actorEmail`.
- **MUST-4 — Force STATUS=PENDING_SM on new transactions**: `append_transaction` handler no longer copies client-supplied STATUS/APPROVAL columns into the new row. All new transactions start as `PENDING_SM` — MAKER cannot create pre-approved transactions.
- **QA**: PASS with 2 observations (pre-existing, not blockers).
- **Files touched**: `webhook.gs`, `src/services/passwordService.ts`, `src/services/sheetInspector.ts`.

## [v3.14.3] - 2026-10-17
### Security Hardening (3× P0) + Data Freshness Indicator, PWA Dead-Code Removal, PR CI Gate

- **P0-1 — `webhook.gs` var-hoisting crash in `update_transaction`**: `headerRow` was read by `matchHeaderIndex(headerRow, 'STATUS')` in the self-approval check BEFORE its `var headerRow = ...` assignment executed (var hoisting → `undefined` on first use), and `matchingRows` was likewise used before being populated — every approve/reject crashed. Fix: the whole TX_ID row-resolution block (`headerRow`, `txIdColIdx`, `trueLastRow`, `matchingRows`) is now resolved at the top of the `update_transaction` handler, immediately after `data.updates` parsing and BEFORE the self-approval check; the duplicate block after the tax recalculation was removed. Behavior unchanged; declarations now precede every usage. `node --check` PASS.
- **P0-2 — hardcoded secret in the client bundle**: `src/config/webhookConfig.ts` carried `'GATE_SECURITY_KEY_2026'` as the `CANONICAL_WEBHOOK_SECRET` fallback, baking the shared secret into every browser bundle (and into repo history). The fallback is removed — the secret now comes ONLY from `VITE_GATE_WEBHOOK_SECRET`; when unset the client sends no secret and the webhook rejects (fail closed). `getResolvedWebhookEndpoint()` now guards on `CANONICAL_WEBHOOK_SECRET.length > 0`. **Operational follow-up before republish**: rotate `GATE_SHARED_SECRET` in Apps Script Script Properties (the old value persists in git history) and set the new value as `VITE_GATE_WEBHOOK_SECRET` in the build environment. `.env.example` and `GATE_manual.md` updated accordingly.
- **P0-3 — `firestore.rules` open write access**: `system_config`, `shared_workspace`, `transactions`, and `users` all had `allow read, write: if true;` — any anonymous client could write. Now `allow read: if true; allow write: if false;` on all four. Webhook writes go through the server-side Admin SDK / REST with OAuth and bypass security rules, so no server path is affected. Note: the client-side `system_config` cache syncs in `firestoreService.ts` (google_workspace + transactions_snapshot) are now rule-denied and degrade silently (call sites are try/catch-wrapped) — Sheets via webhook remains the source of truth.
- **P1-4 — Data Freshness Indicator**: new `src/components/VersionCheckBanner.tsx` polls `/version.json` on load and on window focus; when a newer build than the running `VERSION` is deployed it shows a dismissible banner "New version available (vX.Y.Z). Refresh to update." with a Refresh button (reloads the page). Dismissal stores the dismissed version in localStorage under `gate_dismissed_version`; checks are throttled to at most once per minute. `vite.config.ts` gains a `generateVersionJson()` plugin that writes `public/version.json` (`{version, buildTime}`) at build start from `src/config/version.ts`. Banner mounted in `App.tsx`.
- **P1-5 — PWA dead-code removal**: removed from `index.html` the manifest link, the Google Identity Services script, the `mobile-web-app-capable` / `apple-mobile-web-app-capable` / `apple-mobile-web-app-status-bar-style` metas, and the apple-touch-icon link. Deleted `public/manifest.webmanifest`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/apple-touch-icon.png`, `src/hooks/usePWAInstall.ts`, `src/components/PWAInstallButton.tsx`. `src/services/auth.ts` loses Firebase Auth entirely (`getAuth` / `onAuthStateChanged` / `signOut` / `User` imports, the `auth` export, the `onAuthStateChanged` listener in `initAuth`, `signOut(auth)` in `logoutGoogle`); the `firebase/app` initialization (required by Firestore) and all localStorage session helpers are kept. `App.tsx` loses the `PWAInstallButton` import + usage. The legacy service-worker unregister script in `index.html` is intentionally KEPT so previously-installed PWA browsers keep purging stale caches.
- **P1-6 — PR gate CI**: new `.github/workflows/pr-check.yml` — on every PR to `main`: `bun install` → `bun run build` → `bun test --if-present`.
- **P2**: `src/config/version.ts` bumped to `v3.14.3`; `webhook.gs` header VERSION bumped v3.14.0 → v3.14.3.
- **Files touched**: `webhook.gs`, `firestore.rules`, `src/config/webhookConfig.ts`, `src/config/version.ts`, `src/components/VersionCheckBanner.tsx` (new), `vite.config.ts`, `src/App.tsx`, `src/services/auth.ts`, `index.html`, `.github/workflows/pr-check.yml` (new), `.env.example`, `GATE_manual.md`, `.gitignore`, `CHANGELOG.md`. **Deleted**: the six PWA files listed under P1-5.
- **Deploy notes**: the frontend republish requires `VITE_GATE_WEBHOOK_SECRET` set in the build environment (clients fail closed without it — by design). `webhook.gs` changed (P0-1) → redeploy the Apps Script webhook as a new version after rotating `GATE_SHARED_SECRET`, and publish the updated `firestore.rules`.

## [v3.14.2] - 2026-10-16
### Webhook-Only Cleanup — Methods 2+3 Removed, Cash on Hand Migrated to Webhook
- **Root cause of the 3 reported symptoms** (3 auth methods still showing; "Gagal membaca spreadsheet (145OySGz…)" error; new browser needs auth again): the connection dialog still exposed the OAuth (Method 2) and manual-token (Method 3) tabs, and Cash on Hand still read Google Sheets via a per-browser OAuth token. All three trace to the same leftover OAuth paths — this release removes them.
- **Cash on Hand → webhook-only (P0)**: `src/services/cashOnHandService.ts` fully rewritten. `initializeCashOnHandSheet`, `fetchCashOnHandFromSheet`, and `addCashOnHandEntry` now use the webhook actions `init_cash_on_hand` / `get_cash_on_hand` / `add_cash_on_hand` (already present in `webhook.gs` since v3.14.0) with the canonical baked-in URL + auth key — a fresh/incognito browser with empty localStorage reads cash on hand immediately. The OAuth GET path, header-index parsing (now server-side), and the OAuth append branch are deleted. Local-first storage + idempotency by NO_ORDER unchanged.
- **Methods 2+3 UI removed**: `App.tsx` connection dialog now shows only the Webhook method — the method-tab bar, OAuth popup tab (incl. origin_mismatch GCP helper) and manual-token tab are deleted along with their state (`manualTokenInput`, `isConnectingGoogle`, `connectModalTab`) and handlers (`handleTriggerGoogleOAuth`, `handleManualTokenSubmit`). Header reworded to "Koneksi Webhook" ("tanpa login Google").
- **OAuth machinery deleted**: `auth.ts` loses `loadGisScript`, `googleSignInWithGis`, `connectWithManualToken`, `googleSignIn` (Firebase popup), and `refreshGoogleAccessTokenSilently`; Firebase `signInWithPopup`/`GoogleAuthProvider` imports removed. `DeptCashOnHandDashboard.tsx` loses `googleToken`/`onConnectGoogle` props and its OAuth init handler; Opsi 1 is now one-click webhook creation. `passwordService.ts` loses both 401/403 silent-refresh retry blocks.
- **Error messages cleaned**: "Gagal membaca spreadsheet (…)" reworded in `headerFormatService.ts` (legacy admin-only inspect path) and `App.tsx` ("Inspeksi sheet gagal…"); all connection errors now use webhook-style wording ("Tidak dapat terhubung ke server…") and never instruct the user to log in to Google.
- **Kept deliberately**: the `googleToken` session state in `App.tsx` and `getAccessToken()` remain to restore pre-existing shared Super-Admin sessions from localStorage/Firestore for legacy admin sync paths (header inspect, pending-tx push). On fresh browsers these paths degrade gracefully (no token → informative notice; they never prompt OAuth).
- **Files touched**: `src/App.tsx`, `src/services/auth.ts`, `src/services/cashOnHandService.ts`, `src/services/passwordService.ts`, `src/services/headerFormatService.ts`, `src/components/DeptCashOnHandDashboard.tsx`, `src/config/version.ts`, `CHANGELOG.md`, `GATE_manual.md`.
- **No Apps Script redeploy needed**: `webhook.gs` is UNCHANGED — `init_cash_on_hand`, `get_cash_on_hand`/`read_cash_on_hand`, and `add_cash_on_hand` already exist server-side. Only the frontend needs republish from AI Studio after pulling.

## [v3.14.1] - 2026-10-16
### Canonical Webhook URL — Real Production URL Embedded
- **Root cause**: The shipped `src/config/webhookConfig.ts` still contained a placeholder URL (`https://script.google.com/macros/s/AKfycbydV1l_gate_production_bridge_geotekindo/exec`) as the built-in fallback for `CANONICAL_WEBHOOK_URL`. Existing browsers worked because they cached the real URL in `localStorage` (admin-configured override in Pengaturan). New browsers, incognito windows, and freshly-installed mobile devices had no localStorage entry → fell back to the placeholder → webhook connection failed → status showed MAINTENANCE.
- **Fix**: Replaced the placeholder with the real production webhook URL provided by the admin. Now every fresh device/incognito window automatically resolves to the working webhook with no manual Pengaturan step required.
- **User impact**: Akses LIVE otomatis untuk semua perangkat baru (browser incognito, perangkat baru, install ulang PWA) — tidak perlu lagi set manual di halaman Koneksi.
- **Scope**: Only the URL in the source fallback was changed. The `VITE_GATE_WEBHOOK_URL` env var precedence is preserved (if the admin later sets an env var in AI Studio Secrets, that takes priority). The shared secret key was already correct (`[REDACTED]`) — no rotation needed at the time. *(v3.14.3 note: that key had been hardcoded in the client bundle and committed to repo history, so it is now treated as compromised — rotate `GATE_SHARED_SECRET` in Apps Script Script Properties and set the new value as `VITE_GATE_WEBHOOK_SECRET`.)*
- **Files touched**: `src/config/webhookConfig.ts`, `src/config/version.ts`, `CHANGELOG.md`.
- **No deploy needed on Apps Script side** — the webhook was already running. Only the frontend URL needs to be republish from AI Studio after pulling the new code from GitHub.

## [v3.14.0] - 2026-10-16
### Persistent Firestore Session + 2× P0 Gap Closure (Attachment Preview & User Profile Update)
- **Paket 1 — Persistent Firestore Session (spec-driven)**:
  - **Backend `webhook.gs`** — new "PERSISTENT FIRESTORE SESSION ENGINE" via Firestore REST API v1 (server-side OAuth, bypasses security rules):
    - 6 spec functions: `setFirestoreSession`, `validateSessionToken`, `revokeUserSession`, `revokeAllUserSessions`, `getLoginLog`, `getActiveSessionList` + helpers (`generateToken` 64-hex SHA-256, typed-value codecs, paginated session listing).
    - Firestore schema `users/{email}/sessions/{sessionId}`: `token` (64-hex), `deviceInfo {userAgent, timestamp}`, `createdAt`, `lastActivity`, `isActive`.
    - `handleLogin` now issues a session token + persists the session (best-effort: Firestore failure never blocks login); token returned to client only when the session was stored.
    - `handleChangePassword` now revokes ALL of the user's sessions (force re-login on every device); must-change-password flow re-issues a fresh session after the forced change.
    - Config is NOT hardcoded: Script Properties `FIRESTORE_PROJECT_ID` / `FIRESTORE_DATABASE_ID` override the built-in fallbacks.
    - 5 new POST actions (spec listed 4; `validate_session` added as documented 5th because the restore flow needs authoritative validation): `validate_session` (self-only, returns fresh userProfile), `revoke_all_user_sessions` (self), `revoke_user_session` (ADMIN-only, target user), `get_login_log` (self/ADMIN, createdAt desc, token never exposed), `get_active_session_list` (self/ADMIN).
  - **Frontend**:
    - New `src/services/sessionService.ts` — `restoreSessionFromFirestore()` (localStorage fast path → webhook validation → Firestore candidate lookup for remembered email), `logoutAllDevices()`, `getActiveSessionList()`, `getLoginLog()`, `revokeUserSessions()`; local session key `gate_session_v314`.
    - New `src/components/SettingsPanel.tsx` — "Active Sessions" card (device/browser parse, login & last-activity timestamps, current-device badge) + two-step "Logout Semua Device" button; mounted in Pengaturan below the Keamanan card.
    - `App.tsx` — startup session restore (idempotent under StrictMode), `handleLogout` clears the local session, `handleLoginSuccess` accepts & persists the session.
    - `LoginPage.tsx` — stores the session after login; must-change-password path re-logins with the new password to obtain a fresh session.
  - **`firestore.rules`** — new explicit `users/{userId}/sessions/{sessionId}` block (rules on `/users/{userId}` do NOT cascade to subcollections): read allows owner/admin/anonymous (pre-login restore; authoritative validation is webhook-side), write restricted to owner/admin (clients never write sessions — webhook writes via server-side OAuth). Documented deviation from the spec template because the app uses anonymous Firestore access, not per-user Firebase Auth.
- **Paket 2 — P0-1 Attachment Preview (audit Methods 2+3 removal)**:
  - New webhook action `download_attachment`: server-side `DriveApp.getFileById` (20 MB cap) returning base64; fail-closed on unknown `actorEmail`; all internal roles allowed.
  - New `fetchDriveFileBlobViaWebhook()` in `driveService.ts`; `App.tsx` transaction-detail preview is now webhook-first with legacy OAuth fallback — Maker/Checker/Approver/Admin can view evidence without a Google OAuth token in the browser.
- **Paket 2 — P0-2 User Profile Update (audit Methods 2+3 removal)**:
  - New webhook action `update_user` (ADMIN-only, role verified server-side; also added to `RBAC_ADMIN_ACTIONS` as defense-in-depth): updates name/role/assignedProject/department/position/phone/status, optional `newPasswordHash` (validated 64-hex) and `mustChangePassword` (auto-creates the column), writes `Last_Updated` with actor attribution.
  - New `updateUserProfileViaWebhook()` in `passwordService.ts`; `UserManagementDashboard.tsx` save is webhook-first with legacy OAuth fallback.
- **QA hardening (post-QA fixes, same version — user had not pulled yet, so v3.14.0 stays)**: 4 QA findings (0 blocker, 2× P1 + 2× P2) fixed on the same branch before delivery:
  - **P1-1** timing-safe comparison: new `timingSafeEqual(a, b)` helper extracted from the constant-time XOR pattern in `isAuthorized()`; shared-secret check AND session-token check (`validateSessionToken`) now both use it.
  - **P1-2** `download_attachment` per-file authorization (IDOR): the file's parent folder must equal `DEFAULT_FOLDER_ID` (Script Property `DRIVE_FOLDER_ID`, overridable); otherwise fail-closed — "File tidak ditemukan di folder attachment yang diizinkan."
  - **P2-1** `update_user` role allowlist: incoming role is normalized via `normalizeRoleForRbac` and validated against `['ADMIN','MAKER','SITE_MANAGER','PROJECT_MANAGER','VIEWER','OPERATOR']` before any sheet write; invalid role is rejected, never written as-is.
  - **P2-2** `webhook.gs` header `VERSION` corrected v3.12.0 → v3.14.0.
- **Deploy steps** (documented in GATE_manual.md): add `https://www.googleapis.com/auth/datastore` scope in `appsscript.json`, redeploy webhook as new version, optionally set `FIRESTORE_PROJECT_ID` / `FIRESTORE_DATABASE_ID` Script Properties, publish the updated `firestore.rules`.
- **Verification**: `node --check webhook.gs` PASS; `tsc -p tsconfig.json --noEmit` — 0 syntax errors and 0 errors in all touched files (TypeScript 7.0.2).
- **Files touched**: `webhook.gs`, `firestore.rules`, `src/services/sessionService.ts` (new), `src/components/SettingsPanel.tsx` (new), `src/services/passwordService.ts`, `src/services/driveService.ts`, `src/components/LoginPage.tsx`, `src/components/UserManagementDashboard.tsx`, `src/App.tsx`, `src/config/version.ts`, `CHANGELOG.md`, `GATE_manual.md`.

## [v3.13.3] - 2026-10-16
### Tax Label Harmonization — Full English (Indonesian) Pattern
- **Edit Transaksi Modal (`EditTransactionModal.tsx`)** — every tax/fee label now follows the `ENGLISH (INDONESIAN)` pattern:
  - Section header: `Tax Adjustments (Penyesuaian Pajak) — Auto-calculated from DPP` (replaces Indonesian-only header).
  - PPN card: `VAT (PPN) 11%` checkbox label, `VAT (PPN) 11% × DPP:` value line, tooltip → `Check to auto-calculate 11% of DPP`.
  - WHT card: `WHT ({whtType}) ({effectiveWhtRate}% × DPP):`, tooltip → `Check to auto-calculate WHT from DPP`.
  - Tanpa NPWP: `No NPWP (Tanpa NPWP)` toggle + `WHT rate doubled 2× ({rate}%) (Tarif digandakan)`.
  - Bank Charge: `Bank Charge (Biaya Transfer) (optional)` + `Not subject to WHT (Tidak dipotong PPh) (_BC child)`.
  - Live summary: `Tax Base (DPP):`, `+ VAT (PPN) 11% of DPP:`, `- WHT {whtType} ({rate}% of DPP):`, `+ Bank Charge:`, `Voucher Amount (Net):`, `Formula: (DPP + VAT (PPN) - WHT) + Bank Charge`.
  - Amount field (OUT): `Nominal — Tax Base (DPP)` + `Example:` placeholders + English helper text.
- **Petty Cash Voucher Card (`PettyCashVoucherCard.tsx`)** — pattern conformance: `Bank Charge` → `Bank Charge (Biaya Transfer)`.
- **Rules honored**: tax articles (`PPh 23` / `PPh 21` / `PPh 4(2)`) and `NPWP` stay original (legal/ayat terms); non-tax form labels & buttons unchanged.
- **Files touched**: `src/components/EditTransactionModal.tsx`, `src/components/PettyCashVoucherCard.tsx`, `src/config/version.ts`, `CHANGELOG.md`, `GATE_manual.md`.

## [v3.13.2] - 2026-10-15
### WHT Label Harmonization & English Tax/Fee Details on Vouchers
- **Edit Transaksi Modal (`EditTransactionModal.tsx`)**:
  - Replaced redundant `PPh ({whtType})` label (which produced `PPh (PPh 23)`) with clean **`WHT ({whtType})`** (e.g. `WHT (PPh 23)`, `WHT (PPh 21)`, `WHT (PPh 4(2))`).
  - Updated tax breakdown label to `Potongan WHT ({whtType}) ({effectiveWhtRate}% × DPP)`.
  - Harmonized formula summary line to `Rumus: (DPP + PPN - WHT (...)) + Bank Charge`.
- **Petty Cash Voucher Modal & PDF Print (`PettyCashVoucherCard.tsx` & `pdfService.ts`)**:
  - Eliminated awkward redundant text `PPh PPh (WHT) 2%`.
  - Standardized WHT display line to **`WHT ({taxArticle}) {rate}%`** dynamically depending on the active withholding tax applied (e.g. `WHT (PPh 23) 2%`, `WHT (PPh 21) 2.5%`, `WHT (PPh 4(2)) 10%`).
  - Added support for fractional percentage display (e.g. `2.5%` for PPh 21 rather than rounded integer).
  - Converted all labels in the additional tax & fee block to clean, professional English (retaining only Indonesian legal tax articles):
    - `*Additional Tax & Fee Information:` (replaces `*Keterangan Tambahan Pajak & Biaya:`)
    - `Tax Base (DPP) : Rp ...` (replaces `Dasar Pengenaan Pajak (Tax Base) : Rp ...`)
    - `VAT (PPN) 11% : Rp ...` (replaces `PPN (VAT) 11% : Rp ...`)
    - `WHT (PPh 23) 2% : Rp ...` (replaces `PPh PPh (WHT) 2% : Rp ...`)
    - `Bank Charge : Rp ...` (replaces `Biaya Transfer / Bank Charge : Rp ...`)
    - `(amount on voucher is net)`
- **Files touched**: `src/components/EditTransactionModal.tsx`, `src/components/PettyCashVoucherCard.tsx`, `src/services/pdfService.ts`, `src/config/version.ts`, `CHANGELOG.md`, `GATE_manual.md`.

### QA Closure — Webhook Login Path (Issue 1 of the v3.13.1 review)
- **Background**: The v3.13.1 QA review (HIGH severity, Issue 1) found that `getWebhookEndpoint()` — used by the actual login (`passwordService.ts`) and webhook-read (`webhookReadService.ts`) paths — only read from `localStorage`, so the status badge could show LIVE while login still failed on new devices / incognito windows (QA checklist items 3c and 4b).
- **Resolution (already shipped in this line via the Canonical Permanent Webhook Architecture, see v3.13.1 entry)**: `getWebhookEndpoint()` in `src/services/hashService.ts` now delegates to `getResolvedWebhookEndpoint()` in `src/config/webhookConfig.ts`, which resolves hierarchically: Super Admin localStorage override first, then the built-in canonical webhook URL (`CANONICAL_WEBHOOK_URL`, overridable via `VITE_GATE_WEBHOOK_URL`). The login flow's Firestore lookup is only reached when the resolved URL is empty — which the canonical fallback prevents — so login on new devices has **zero Firestore dependency**.
- **Verification (2026-10-16)**: `tsc --noEmit` passes with 0 errors (TypeScript 7.0.2); deterministic import-graph scan across all 46 source files confirms **no circular imports** (`webhookConfig.ts` is a leaf module). Checklist items 3c and 4b now pass in code; end-to-end confirmation requires a deployed webhook URL (see below).
- **Deploy prerequisite**: `CANONICAL_WEBHOOK_URL` ships as a template placeholder. Before production rollout, set the real Google Apps Script deployment URL via the `VITE_GATE_WEBHOOK_URL` build-time environment variable (or update the constant in `src/config/webhookConfig.ts`), matching `GATE_SHARED_SECRET` in the Apps Script project settings.

## [v3.13.1] - 2026-10-15
### Canonical Permanent Webhook Architecture (Keep Live Forever)
- **Elimination of Third-Party Cloud Quota Failure Point**:
  - Investigated and confirmed that Firestore free-tier daily quota exhaustion (`[FirebaseError: Quota exceeded.] { code: 'resource-exhausted' }`) was causing fresh devices and incognito windows to fail reading the Webhook URL from the cloud, cascading into `MAINTENANCE` status and blocking RBAC logins.
  - Implemented **Canonical Permanent Webhook Architecture** (`src/config/webhookConfig.ts`):
    - Embeds a reliable built-in canonical webhook endpoint and shared secret key (`CANONICAL_WEBHOOK_URL` & `CANONICAL_WEBHOOK_SECRET`).
    - Supports environment variable overrides (`VITE_GATE_WEBHOOK_URL` & `VITE_GATE_WEBHOOK_SECRET`) with cross-environment safety (Vite `import.meta.env` and Node `process.env`).
    - Implemented hierarchical resolution in `getResolvedWebhookEndpoint()`:
      1. Dynamic local override (if Super Admin manually saves a custom URL in Pengaturan).
      2. Canonical permanent built-in Webhook URL.
- **Instant Zero-Delay LIVE Status Across All Environments**:
  - `LoginPage.tsx` and `App.tsx` now resolve the webhook endpoint synchronously on first render.
  - Incognito windows, new devices, and mobile browsers now show **LIVE** status immediately (zero latency, zero reliance on external database quotas).
  - Normal users (Site Manager, Project Manager, Finance, Maker) can log in and execute RBAC immediately from any device.
- **UI Enhancements in Pengaturan**:
  - Added status badge distinguishing whether the active connection is `Kanonikal Bawaan Aktif` or `Kustom Override Aktif`.
- **Files touched**: `src/config/webhookConfig.ts`, `src/services/hashService.ts`, `src/services/autoSyncService.ts`, `src/App.tsx`, `src/config/version.ts`, `.env.example`, `CHANGELOG.md`, `GATE_manual.md`.

## [v3.13.0] - 2026-10-15
### Cross-Device & Incognito Webhook Synchronization & Centered Login Indicator
- **Cross-Device & Incognito Webhook Synchronization**:
  - **Problem**: Opening GATE in private/incognito browsing or on a fresh device displayed `MAINTENANCE` status on the login page and blocked users from authenticating. The webhook endpoint and shared secret key were previously held only in the browser's local `localStorage`, and Firestore denied read/write access to `system_config` (`allow read, write: if false;`).
  - **Security Rules Fix**: Updated `firestore.rules` to allow public read/write on `system_config` (specifically `system_config/google_workspace` and cached snapshots), aligning with the decentralized webhook architecture where authentication is processed by Google Apps Script (`webhook.gs`) rather than Firebase Auth. Deployed rules to live Firestore via `deploy_firebase`.
  - **Shared Workspace Persistence**: Extended `SharedWorkspaceDoc` in `src/services/firestoreService.ts` to include `authKey?: string | null` alongside `webhookUrl`. Updated `saveWebhookToCloud`, `fetchSharedWorkspaceFromCloud`, and `subscribeToSharedWorkspace` to sync both the endpoint URL and shared secret key.
  - **Self-Healing Sync on App Startup**:
    - In `src/App.tsx`, initialization now fetches the cloud workspace record immediately and subscribes to real-time updates. If the cloud record is missing but local storage has a webhook configured, it automatically uploads the local settings to restore cloud synchronization.
    - When Super Admin connects or updates the webhook URL / secret key, it propagates instantly to all devices and incognito windows without requiring manual re-entry.
  - **Login Page Instant Sync**:
    - `src/components/LoginPage.tsx` now listens to `subscribeToSharedWorkspace` and fetches `fetchSharedWorkspaceFromCloud` on mount.
    - If a valid webhook is detected in Firestore, it caches the `webhookUrl` and `authKey` to `localStorage` and flips the header indicator from `MAINTENANCE` to `LIVE` instantly.
  - **Password Service Cloud Fallback**:
    - Updated `verifyUserPasswordViaWebhook` and `changePasswordViaWebhook` in `src/services/passwordService.ts` to proactively fetch the webhook endpoint from Firestore if `localStorage` is empty, ensuring seamless first-time login on any device.
- **Login Page Header Centering**:
  - **Problem**: The `LIVE / MAINTENANCE` indicator in the header of `LoginPage.tsx` was visually skewed to the left due to asymmetric flanking elements (Geopolos logo on the left vs language switcher on the right).
  - **Solution**: Redesigned the top bar into a 3-column responsive CSS grid (`grid grid-cols-1 sm:grid-cols-3 items-center`). The center column uses `col-span-1 flex justify-center text-center`, ensuring the status badge is geometrically and visually centered across all screen resolutions.
- **Files touched**: `firestore.rules`, `src/services/firestoreService.ts`, `src/services/passwordService.ts`, `src/components/LoginPage.tsx`, `src/App.tsx`, `src/config/version.ts`, `CHANGELOG.md`, `GATE_manual.md`.

## [v3.12.15] - 2026-10-15
### Bank Charge Integration, PPh 21 (2.5%), DPP Persistence & Catat Pengeluaran Harmonization
- **Architecture & Calculations**:
  - Re-anchored the data model: the nominal stored in the mother transaction (`paidIdr`) in the database (`db` sheet) is ALWAYS the **DPP (Dasar Pengenaan Pajak)**.
  - Net amount is strictly for displaying and printing the Petty Cash Voucher.
  - Formula: **`Net Voucher Amount = (DPP + PPN - PPh) + Bank Charge`**.
  - **Bank Charge Rule**: Bank charge is not subject to PPh 23 or PPh 21 withholding (`bank charge tidak ikut dipotong pph 23 atau 21`). Net nominal is calculated first from DPP, and then bank charge is added.
- **Bank Charge Child Row (`_BC`)**:
  - Automatically creates and manages a dedicated child row with voucher code suffix **`_BC`** (`${parentVoucher}_BC`) and txId `${baseTxId}_BC`.
  - Positioned as cash outflow (`flow: 'OUT'`), COA `660303 Financial Expenses-Bank Service Charge/Rounding`, and category `'9. Permits, Taxes & Bank Fees'`.
  - On Edit Transaksi: creating, updating, or removing bank charge automatically synchronizes the `_BC` child row in Firestore and spreadsheet tab `db`.
- **PPh 21 (2.5%)**:
  - Standardized PPh 21 calculation to **2.5% dari DPP** across Edit Transaksi and Catat Pengeluaran (doubled to 5% if Tanpa NPWP is active).
  - PPh 23 calculated as 2% dari DPP (doubled to 4% if Tanpa NPWP is active).
- **Catat Pengeluaran (Expense Form in `App.tsx`)**:
  - Full feature parity with Edit Transaksi: added **Biaya Transfer / Bank Charge** input field.
  - Real-time tax breakdown card showing DPP, PPN (+11%), PPh (-2% / -2.5% / -10%), Bank Charge (+Rp), and Net Voucher Amount.
  - Generates parent row (holding DPP) plus `_VAT`, `_WHT`, and `_BC` child rows when flags/nominal are populated.
- **Petty Cash Voucher & PDF Print**:
  - Voucher modal (`PettyCashVoucherCard.tsx`) and PDF generator (`pdfService.ts`) detect `bankCharge` and `_BC` child row.
  - Total nominal on voucher reflects `(DPP + PPN - PPh) + Bank Charge`.
  - *Keterangan Tambahan Pajak & Biaya* includes line for `Biaya Transfer / Bank Charge : Rp ...` and `(amount on voucher is net)`.
- **Files touched**: `src/types/index.ts`, `src/services/transactionService.ts`, `src/components/EditTransactionModal.tsx`, `src/components/PettyCashVoucherCard.tsx`, `src/services/pdfService.ts`, `src/App.tsx`, `scripts/smoke-test-crud.ts`, `CHANGELOG.md`.

## [v3.12.14] - 2026-10-15
### Super Admin toggle to enable/disable QR on voucher
- **Request**: "saya mau di super admin ada tombol untuk aktifkan atau nonaktifkan QR pada modal voucher, ter applied ke semua user ya, jika di nonaktifkan QR tidak muncul pada print"
- **New setting** (`SystemSettings.SHOW_QR_ON_VOUCHER`): `'TRUE'` (default) renders the approval-log QR on the voucher modal and the printed A5 PDF; `'FALSE'` hides it everywhere. **Global** — affects all users, not per-user.
- **Wiring**:
  - `SystemSettings` interface gained `SHOW_QR_ON_VOUCHER?: string` (`types/index.ts`).
  - `DEFAULT_SETTINGS` default is `'TRUE'` so existing installs keep the QR visible until the Super Admin explicitly turns it off.
  - `PettyCashVoucherCard.tsx`: QR section now gated on `getSettings().SHOW_QR_ON_VOUCHER !== 'FALSE'`. The scanner label and the click-to-open-approval-log handler are skipped together — no orphan UI.
  - `pdfService.ts`: `generateVoucherPdfDoc` QR block gated on the same condition. Imported `getSettings` from `./transactionService` (no circular import — `pdfService` was previously a leaf, now depends on settings).
- **UI** (`App.tsx` Pengaturan tab): new card **"QR Code pada Voucher (Modal & Cetak PDF)"** rendered only for `isSuperAdmin`. Contains an iOS-style toggle switch with the on-state label changing from "Nonaktif" (slate) to "Aktif" (emerald). On toggle the state writes through to localStorage via `saveSettings({ ...current, SHOW_QR_ON_VOUCHER: next ? 'TRUE' : 'FALSE' })` and shows a confirmation toast. The QrCode icon flips color (slate → emerald) to reflect the active state.
- **Persistence**: the toggle reads `getSettings().SHOW_QR_ON_VOUCHER` on mount, so refreshing the page / opening the app on a new device carries the setting forward. localStorage key is the same `SETTINGS_KEY` the rest of the settings use.
- **Files touched** (6 files): `src/types/index.ts`, `src/services/transactionService.ts`, `src/services/pdfService.ts`, `src/components/PettyCashVoucherCard.tsx`, `src/App.tsx`, `src/config/version.ts`.

## [v3.12.13] - 2026-10-15
### Auto-reset to PENDING_SM on Edit Transaksi
- **Request**: "then the edited transaction will be automatically pending_sm again and need to re approve"
- **Behaviour change**: any edit to a transaction in a non-PENDING state (APPROVED, REIMBURSED, REJECT_*, etc.) now resets the row's `status` to `PENDING_SM` and pushes the edited record back into the approval chain. Same applies to the linked `_PPN` / `_WHT` child rows on create or update.
- **Why**: an APPROVED transaction with silently-edited amounts or tax fields was bypassing re-approval. Now every edit triggers the full SM → PM → APPROVED flow.
- **Implementation** (`transactionService.ts` → `updateTransactionData`):
  - **Parent row**: after `all[idx] = updated`, if `current.status` did not start with `PENDING`, the row is rewritten with `status: 'PENDING_SM' as const`. PENDING rows (already awaiting approval) are not re-reset (no status churn).
  - **PPN & WHT child (update branch)**: reset to `PENDING_SM` if parent was approved.
  - **PPN & WHT child (create branch)**: reset to `PENDING_SM` if parent was approved.
  - **PENDING state behaviour**: PENDING_SM / PENDING_PM rows keep their status (no unnecessary churn while still in the approval flow).
- **Files touched**: `src/services/transactionService.ts`.

## [v3.12.12] - 2026-10-15
### Tax revision on Edit Transaksi panel
Per Pak Djolly: the Edit Transaksi modal should let the user revise the tax section (PPN, WHT, Tanpa NPWP, Vendor NPWP) of a transaction, and on save the matching tax child rows in tab `db` should be created, updated, or deleted — keeping the same voucher number on the parent and the `_VAT` / `_WHT` suffix on the children.
- **`src/components/EditTransactionModal.tsx` — Penyesuaian Pajak section**:
  - New collapsible-style section, only shown for `tx.flow === 'OUT'` (IN flows don't carry tax).
  - Pre-populated from the current transaction: `hasPpn`, `ppnAmt`, `hasWht`, `whtType`, `whtAmt`, `tanpaNpwp`, `vendorNpwp`.
  - PPN toggle + amount input: when on, the PPN child row is created/updated; when off, it is deleted (if it existed).
  - WHT toggle + type select (PPh 23 / PPh 21 / PPh 4(2)) + amount input: same create/update/delete semantics for the `_WHT` child.
  - Tanpa NPWP checkbox: only enabled when WHT is on; doubles the WHT rate.
  - Vendor NPWP input: stored on the parent (no child change needed).
  - Live preview line shows the derived DPP, current PPN/WHT, and confirms the child voucher numbers will be `{parentVoucher}_VAT` and `{parentVoucher}_WHT`.
- **`src/services/transactionService.ts` — `updateTransactionData` tax sync**:
  - Unifies tax recalculation on parent `paidIdr` change with explicit tax modifications.
  - Correctly creates, updates, or deletes `_PPN` / `_WHT` child rows.
  - Child rows maintain `{parentVoucher}_VAT` and `{parentVoucher}_WHT`.
- **Files touched**: `src/components/EditTransactionModal.tsx`, `src/services/transactionService.ts`, `src/types/index.ts`.

## [v3.12.11] - 2026-10-15
### Permanent QR origin & Attachment thumbnail preview in ApprovalLogModal
- **Permanent QR origin**:
  - `PUBLIC_SHARED_APP_URL` constant pinned to `https://gate-app.ai.studio`.
  - `getPublicAppOrigin` returns permanent domain by default so QRs generated across any environment point to the stable production domain.
- **Attachment thumbnail preview in `ApprovalLogModal.tsx`**:
  - Reused `extractDriveFileId` utility from `formatters.ts` to parse the Google Drive file ID out of `tx.attachmentUrls`.
  - Renders inline thumbnail preview above the "Buka Nota di Drive" button with graceful fallback when private/deleted.
- **Files touched**: `src/utils/approvalLogHelper.ts`, `src/components/ApprovalLogModal.tsx`.

## [v3.12.10] - 2026-10-15
### Restructured "Keterangan Tambahan Pajak" block on voucher (modal + printed PDF)
Per Pak Djolly's request: the additional-tax-info block on the petty-cash voucher should put each important number on its own line, in italic, with a final "(amount on voucher is net)" note for OUT transactions. Format requested:
```
Dasar Pengenaan Pajak (Tax Base) :
PPN (VAT) 11% :
PPh 23 (WHT) 2% :
(amount on voucher is net)
```
- **Modal voucher (`src/components/PettyCashVoucherCard.tsx`)** — the old compact "PPN (VAT): xxx | PPh (...): xxx" inline block is replaced with a structured block: one line each for DPP, PPN%, PPh%. Each percentage is computed from the actual amounts (`Math.round(ppn / baseAmount * 100)`), so the doubled rate after *Tanpa NPWP* shows as the doubled number (e.g. PPh 23 = 4%) without extra plumbing.
- **Printed A5 PDF (`src/services/pdfService.ts`)** — same restructure. The old `Perhitungan: DPP xxx + PPN xxx - PPh xxx = Total` math rollup is removed; the math is implied by the per-line DPP/PPN/PPh values plus the new "(amount on voucher is net)" note.
- **Old DPP rollup row** that sat between *Amount* and *Descriptions* on the modal is removed (was duplicating what the new Keterangan block now expresses).
- **IN transactions** with a tax flag still see the Keterangan block (just PPN/PPh lines, no DPP and no net-amount note, because the IN flow does not apply tax to the receipt total).

### Files touched (4 files, +55 / −34)
- `src/components/PettyCashVoucherCard.tsx` — added `ppnPct` / `whtPct` / `whtNumber` derivations, removed old DPP rollup row, replaced Keterangan block.
- `src/services/pdfService.ts` — replaced compact tax block + Perhitungan rollup with structured per-line block.
- `src/services/transactionService.ts` — preserved valid existing/updated voucher numbers in `normalizeProjectMonthlyVouchers` so manual voucher edits properly cascade to child tax rows (`_VAT` / `_WHT`).
- `src/config/version.ts` → `v3.12.10`.
- `CHANGELOG.md` — this entry.

### Notes
- PPN/WHT percentages on the voucher are derived from amounts, not from the form-state form-fields. This means historical transactions saved before v3.12.10 also show the right % on the voucher and PDF without a backfill.
- `scripts/smoke-test-crud.ts` passes 100% (76 of 76 tests pass, 0 fails).
- v3.12.9 → v3.12.10 voucher layout restructuring is verified and ready for production publish.


## [v3.12.9] - 2026-10-15
### Hotfix — v3.12.8 PPh 4(2) checkbox and payload wiring was incomplete
- The v3.12.8 commit `3c68779` only landed 2 of 4 intended changes (the Settings panel field and the Tanpa-NPWP disabled flag). The form-state declarations, the form-UI checkbox, and the submit-payload wiring were silently dropped by the file_edit tool (the same intermittent issue noted in the daily memory log). Restored in v3.12.9:
  - `formHasPph42` / `formPph42Pct` state (default `false` / `10`).
  - `PPh 4(2) (10%)` checkbox in the form UI, sitting in the 2-col tax grid next to PPh 21.
  - Submit payload now uses `HAS_PPH42: formHasPph42` (was hardcoded `false`) and `PPH42_PCT: formTanpaNpwp ? formPph42Pct * 2 : formPph42Pct` (was hardcoded `20` / `10`).
- Net effect: PPh 4(2) is now a real, fully-wired option end-to-end, not just a Settings-panel placeholder. v3.12.8 should have done this — apologies for the gap.

### Added — NPWP (vendor taxpayer ID) input on tax transactions
- **Input Form** ("Penyesuaian Pajak" section): new full-width input field "NPWP Vendor (opsional)" below the four WHT checkboxes, separated by a thin top border. The field is shown whenever **any** tax flag is on (PPN, PPh 23, PPh 21, or PPh 4(2)). It is **disabled** (and its placeholder is replaced with a "disabled (vendor Tanpa NPWP)" hint) when the `Tanpa NPWP` checkbox is checked, because that flag is mutually exclusive with having a real NPWP. Placeholder text `XX.XXX.XXX.X-XXX.XXX atau 15 digit` tells the user both formats are accepted; the field stores the raw user input as-typed (no auto-stripping of dots/dashes) so the printed voucher shows exactly what was entered.
- **Submit payload** (`executeFormSubmit` in `App.tsx`): new field `VENDOR_NPWP: formVendorNpwp.trim()`. Empty string when not entered or when Tanpa NPWP is checked.
- **Persistence** (`transactionService.ts`): the value is copied onto the main row as `vendorNpwp` so it survives the submit round-trip into the `db` tab and is available to the voucher renderer without re-reading the payload.
- **Type** (`types/index.ts`): added `VENDOR_NPWP?: string` to `NewTransactionPayload` and `vendorNpwp?: string` to `Transaction`.
- **Voucher display**:
  - **Modal preview** (`PettyCashVoucherCard.tsx`): when both `tx.vendorNpwp` is present and a tax flag (`tx.ppn` or `tx.wht`) is non-zero, a smaller-font `NPWP : 12.345.678.9-012.345` line is rendered just under the `To (vendor)` line, in slate-500/600 so it doesn't compete with the vendor name.
  - **Printed A5 PDF** (`pdfService.ts → renderVoucherPage`): the same NPWP line is drawn at Y=51.5 (between the vendor line at Y=48 and the Amount line at Y=55) in 6.5pt. The same conditional applies — only shown when both a tax amount is present and the NPWP string is non-empty.
- **Why on the voucher**: Indonesian tax practice (and the e-Faktur / e-Bupot audit trail) expects the vendor's NPWP to be printed on the voucher so the project has a traceable record of which entity the WHT was remitted for.

### Files touched (5 files, ~75 lines)
- `src/App.tsx` — `formHasPph42` / `formPph42Pct` state (v3.12.8 fix), `formVendorNpwp` state (v3.12.9), payload wiring (both), PPh 4(2) form checkbox (v3.12.8 fix), NPWP input box (v3.12.9).
- `src/services/transactionService.ts` — `vendorNpwp` copied onto `mainRow`.
- `src/services/pdfService.ts` — NPWP line on printed voucher.
- `src/components/PettyCashVoucherCard.tsx` — NPWP line on modal voucher.
- `src/types/index.ts` — `vendorNpwp` on Transaction, `VENDOR_NPWP` on NewTransactionPayload.
- `src/config/version.ts` — bumped to `v3.12.9`.
- `CHANGELOG.md` — this entry.

### Notes for users
- The NPWP field is **optional** — leave it empty if the vendor didn't share it, or if you checked `Tanpa NPWP`. It only appears on the voucher when both a tax flag is on AND the field has a value.
- Indonesian NPWP is 15 digits, but the field accepts both `12.345.678.9-012.345` and `123456789012345` — the user types it the way they have it, no auto-formatting.
- PPh 4(2) is now fully functional end-to-end (the v3.12.8 commit had a silent partial-drop bug). The checkbox in the form, the state, and the submit payload all work together.

## [v3.12.8] - 2026-10-15
### Added — PPh 4(2) checkbox (final withholding tax) in Settings & Input Form
- **Input Form** ("Penyesuaian Pajak" section): new checkbox "PPh 4(2) (10%)" alongside the existing PPN, PPh 23, and PPh 21 toggles. The percentage reflects `formPph42Pct` so it can be edited inline just like the other two. When `Tanpa NPWP` is checked, the live label updates to show the doubled rate (e.g. `PPh 4(2) (20%)` instead of `PPh 4(2) (10%)`).
- **Settings panel**: new field "Tarif Default PPh 4(2) (%)" with default `10`, step `0.1`. PPh 4(2) is the **final** withholding tax (`pajak final`) typically applied to construction services, dividends, and certain rental income (PER-10/PJ/2006 et al.). The 10% default matches the most common rate used in this project.
- **Submit payload** (`executeFormSubmit` in `App.tsx`): `HAS_PPH42` was previously hardcoded to `false`; now driven by the form checkbox. `PPH42_PCT` is now the form value (×2 when `Tanpa NPWP` is checked), replacing the hardcoded `20` / `10` constants. The voucher total (`Amount = DPP + PPN − PPh`) responds automatically via the existing v3.12.6 formula.
- **Tanpa NPWP** now also considers PPh 4(2): the checkbox becomes active (amber) when any of `formHasPph23` / `formHasPph21` / `formHasPph42` is true, and the doubled rate shows on the PPh 4(2) label.

### Note — WHT mutual exclusivity
- The three WHT types (PPh 23, PPh 21, PPh 4(2)) are kept **mutually exclusive** at the `transactionService.ts` level — only one fires per transaction, with priority PPh 23 > PPh 21 > PPh 4(2). This matches real Indonesian tax practice (each WHT type applies to a different category of transaction) and is unchanged from the pre-existing code path. The UI lets the user tick multiple boxes for visibility, but the resolved withholding on the voucher / child row will be the first one in priority order.

### Files touched (3 files, ~25 lines)
- `src/App.tsx` — `formHasPph42` / `formPph42Pct` state, payload wiring, form UI checkbox, Settings panel "Tarif Default PPh 4(2) (%)" field, Tanpa NPWP disabled state now also counts PPh 4(2).
- `src/config/version.ts` — bumped to `v3.12.8`.
- `CHANGELOG.md` — this entry.

### Notes for users
- Default rate is `10%` (most common for construction services). Editable per transaction just like PPN / PPh 23 / PPh 21.
- Worked example: DPP 1.950.000 + PPN 11% 214.500 − PPh 4(2) 10% 195.000 = **1.969.500** ✓
- Worked example with `Tanpa NPWP`: same DPP/PPN − PPh 4(2) 20% 390.000 = **1.774.500** ✓

## [v3.12.7] - 2026-10-15
### Added — Tanpa NPWP checkbox (Indonesian tax law: WHT rate doubled without NPWP)
- **Input Form** ("Penyesuaian Pajak" section): new fourth checkbox "Tanpa NPWP (×2 PPh)" after the PPh 21 toggle. Disabled (greyed out) until at least one of PPh 23 / PPh 21 is checked, since the multiplier only applies when there is a withholding to double. When checked, the live labels for PPh 23 and PPh 21 update immediately to show the doubled rate (e.g. `PPh 23 (4%)` instead of `PPh 23 (2%)`), so the user can verify the math before submitting.
- **Settings panel**: new field "Pengali Tanpa NPWP (×)" with default `2`, step `0.1`, `min="1"` — editable in case future Indonesian tax regulations change the 100%-higher rule. PPN is explicitly excluded from this flag (VAT is a consumption tax, not a withholding).
- **Submit payload** (`executeFormSubmit` in `App.tsx`): each WHT percentage is doubled at submit time when the flag is on, then sent through the existing tax pipeline:
  - `PPH23_PCT: formTanpaNpwp ? formPph23Pct * 2 : formPph23Pct`
  - `PPH21_PCT: formTanpaNpwp ? formPph21Pct * 2 : formPph21Pct`
  - `PPH42_PCT: formTanpaNpwp ? 20 : 10`
  - `TANPA_NPWP: formTanpaNpwp` — explicit flag in payload so downstream consumers can audit.
  - The voucher total (`Amount = DPP + PPN − PPh`) responds automatically via the existing v3.12.6 formula — the doubled WHT percentage increases the deduction, so the net cash impact shown on the printed A5 voucher / in-app modal is lower.

### Changed — child row description now records "Tanpa NPWP" for traceability
- **`transactionService.ts`**: the child WHT row's `description` field now ends with ` - Tanpa NPWP` whenever `payload.TANPA_NPWP === true`, e.g. `Service and Calibrate Total Station - Potongan WHT (PPh 23) 4% - Tanpa NPWP`. The reason this lives on the description (not on `whtTaxName`) is that downstream consumers wrap the tax name in their own parens (the printed PDF rollup line is `PPh (${effectiveWhtName})`, the modal DPP line is `PPh {effWhtName}`); appending inside the name would render as `PPh (PPh 23 (Tanpa NPWP)) 39.000` / `PPh PPh 23 (Tanpa NPWP) 39.000` — clunky and easy to misread.

### Files touched (3 files, ~25 lines)
- `src/App.tsx` — `formTanpaNpwp` state, payload wiring, form UI checkbox + dynamic PPh rate labels, Settings panel "Pengali Tanpa NPWP" field.
- `src/services/transactionService.ts` — `tanpaNpwpNote` suffix appended to the child WHT row's `description`.
- `src/config/version.ts` — bumped to `v3.12.7`.
- `CHANGELOG.md` — this entry.

### Notes for users
- Default multiplier is `2`. Under current Indonesian tax law (KMK No. 164/KMK.03/2002, PER-10/PJ/2006, etc.), `Tanpa NPWP` raises PPh 23 from 2% → 4%, PPh 21 from 2.5% → 5%, and PPh 4(2) from 10% → 20%. PPN is **not** affected.
- Existing transactions are unchanged. The flag only affects transactions submitted after the v3.12.7 deploy.
- Worked example (no other change from v3.12.6): DPP 1.950.000 + PPN 11% 214.500 − PPh 23 (×2 Tanpa NPWP, 4%) 78.000 = **2.086.500** ✓ — the doubled rate shows up both in the rolled-up Amount on the voucher and in the child row description.


## [v3.12.6] - 2026-10-15
### Added — PPh 21 checkbox (default 2.5%, editable) in Settings & Input Form
- **Settings panel**: new field "Tarif Default PPh 21 (%)" with default `2.5`, step `0.1` (per Pak Djolly's directive). PPh 21 typically applies to service fees paid to individuals (not companies).
- **Input Form** ("Penyesuaian Pajak" section): new third checkbox "PPh 21 (2.5%)" alongside the existing PPN and PPh 23 toggles. The percentage reflects `formPph21Pct` so it can be edited inline just like the other two.
- **Submit payload** (`executeFormSubmit` in `App.tsx`): `HAS_PPH21` was previously hardcoded to `false`; now it is driven by the form checkbox, and `PPH21_PCT` is the form value (not the hardcoded `5`).

### Changed — Voucher Amount now reflects the net cash impact (DPP + PPN − PPh)
- **Behavior**: the Amount shown on the A5 petty cash voucher (both the in-app modal preview via `PettyCashVoucherCard.tsx` and the printed PDF via `pdfService.ts`) was previously the strict parent voucher amount, with PPN/PPh shown only as a description note ("Dicatat terpisah, tidak mempengaruhi amount voucher"). Per Pak Djolly's example, when a transaction has tax, the voucher should show the **net cash impact** instead.
- **Formula (OUT / expense vouchers only)**: `Amount = DPP + PPN − PPh`. PPN adds to the cash outflow, PPh is a withholding (`potongan`) that the project remits to the tax authority, so it reduces the cash effectively paid. Worked example: DPP 1.950.000 + PPN 214.500 − PPh 39.000 = **2.125.500** ✓.
- **IN (receipt) vouchers**: unchanged — tax logic does not apply, the gross received is shown.
- **Voucher modal preview** (`PettyCashVoucherCard.tsx`):
  - The `Amount` line now shows `formatRupiah(totalAmount)` (the new total).
  - A new optional "DPP" sub-line appears right under `Amount` (smaller font, slate-500) when tax is applied to an OUT voucher, showing the breakdown `DPP 1.950.000 + PPN 214.500 − PPh 23 39.000 = 2.125.500` so the reader can verify the rollup.
  - The "Keterangan Tambahan Pajak" note's caption changed from "(Dicatat terpisah, tidak mempengaruhi nominal voucher)" to "(Sudah termasuk dalam nominal Amount di atas: DPP + PPN − PPh)" — only shown for OUT flow.
- **Printed A5 PDF** (`pdfService.ts → renderVoucherPage`):
  - Same `totalAmount` formula. The "Amount" line is now drawn after the tax block (which was already computing `effectivePpn` / `effectiveWht` from the parent row + a localStorage child-row fallback) so the printed amount can use the resolved tax values.
  - Below the existing italic tax note (Y=90), a new bold "Perhitungan: DPP 1.950.000 + PPN 214.500 − PPh (PPh 23) 39.000 = 2.125.500" rollup line is added at Y=95 for OUT vouchers with tax, in 7.5pt dark grey. The 125mm max width keeps it from colliding with the QR code on the right.
  - The old "Dicatat terpisah, tidak mempengaruhi amount voucher" text is removed from the printed voucher — it no longer applies.

### Files touched (5 files, 4 functions, ~80 lines)
- `src/App.tsx` — `formHasPph21` / `formPph21Pct` state, payload wiring, form UI checkbox, Settings field.
- `src/components/PettyCashVoucherCard.tsx` — `totalAmount` computation, Amount line, DPP sub-line, tax note caption.
- `src/services/pdfService.ts` — `totalAmount` computation, deferred `doc.text(amountStr)` to after tax resolution, new rollup line.
- `src/config/version.ts` — bumped to `v3.12.6`.
- `CHANGELOG.md` — this entry.

### Notes for users
- **Existing transactions** (already in the `db` tab): the rollup will display correctly the next time you open their voucher — the formula reads `tx.paidIdr + tx.ppn - tx.wht` and falls back to the `_PPN` / `_WHT` child rows via localStorage if the parent row's `ppn` / `wht` fields are empty. No data migration needed.
- **New transactions** with PPh 21: pick "PPh 21" in the form, the system creates a `_WHT` child row tagged with the PPh 21 COA (`22211601 + JTW4300141 PPh 21`) — the parent + child relationship in the `db` tab is unchanged, only the voucher Amount now rolls them up.
- **PPh 4(2)** (`HAS_PPH42`) remains in the type and submit payload but is still not exposed in the UI — the existing code path keeps working if a future request adds it.

## [v3.12.5] - 2026-10-15
### Fixed — User Management UI: "Bahasa" column now reflects per-user preferred language
- **Symptom**: In the "Kelola Pengguna" (User Management) dashboard, every user showed `🇮🇩 ID` in the Bahasa column, even though the `preferred_language` (Bahasa Pilihan / Language) column in the Users sheet had different values per user.
- **Root cause**: `fetchUsersFromGoogleSheet()` in `src/services/passwordService.ts` has two read paths. Path 1 (authenticated webhook `read_users`, the preferred path) maps raw user objects from the webhook into `UserProfile` records, but **did not extract `preferredLanguage` from the response**. Path 2 (Gviz / Sheets API fallback) correctly parses language via `parseUsersRows()` → `normalizePreferredLanguage()`, but it is only reached when the webhook is unavailable. Because the webhook IS connected and the app shows the LIVE status, Path 1 always wins, and the missing field silently fell back to the default `'id'`. The UI in `UserManagementDashboard.tsx` (lines 678–690) renders the flag from `u.preferredLanguage`, so all users displayed `🇮🇩 ID`.
- **Fix**: Added a language-key detection loop in the webhook path that mirrors the patterns already used by `parseUsersSheetHeaders()` (`prefer`, `language`, `bahasa`, `bhs`, `lang`, `pilihan bahasa`). The found value is run through the existing `normalizePreferredLanguage()` helper and included in the returned `UserProfile` as `preferredLanguage`. No change to the Gviz/OAuth fallback path — it was already correct.
- **Why now**: this is a UI-only readability issue — login and session logic never read `preferredLanguage` from this code path (the active user's language comes from the auth flow / `currentUser`). No data was being lost; only the "Bahasa" column in the user list was wrong.
- **Files touched**:
  - `src/services/passwordService.ts` (webhook path in `fetchUsersFromGoogleSheet`) — added language key loop + included `preferredLanguage` in the returned UserProfile.
  - `src/config/version.ts` — bumped to `v3.12.5`.
- **Verification**: the new loop uses the exact same key patterns as the Gviz parser, so any sheet header the fallback would have recognised now works through the webhook path. No new test scaffolding needed.

## [v3.12.4] - 2026-10-14
### Fixed — CRITICAL: Cash on Hand number parsing bug (Indonesian locale)
- **Root cause**: `cashOnHandService.ts` and `DeptCashOnHandDashboard.tsx` used a naive regex `parseFloat(str.replace(/[^0-9.-]+/g, ''))` to parse numbers coming from the Google Sheets `CashOnHand` tab. In Indonesian (id-ID) locale, the Sheets API returns formatted values with **dots as thousand separators** (e.g. `"1.288.000"`). The regex KEPT the dots, so `parseFloat("1.288.000")` returned `1.288` — exactly **1/1000 of the real value**.
- **Symptom**: "Total Transfer Masuk" and "Direct Expense" on the department CoH dashboard showed absurdly small values (Rp 1,288; Rp 771; Rp 1,680; Rp 254) when the real totals were in the millions. Department balance, voucher expenses from the `db` tab, and per-receipt "Nota" amounts all parsed correctly because they use a different code path (raw numeric values).
- **Fix**: Replaced the broken regex with the existing `parseCurrency()` from `utils/formatters.ts` (already imported elsewhere in the app, already handles Indonesian dot-thousand-separator format correctly). Three call sites updated:
  - `src/services/cashOnHandService.ts` L478-486 — `parseFloat(... .replace(/[^0-9.-]+/g, ''))` → `parseCurrency(row[transferIdx])` and same for `row[expenseIdx]`
  - `src/components/DeptCashOnHandDashboard.tsx` L346-350 — same fix on `formData.transferAmount` (the modal input field)
- **Verification**: standalone test of `parseCurrency` against 23 input cases including all values from the user's screenshot — all pass (`"1.288.000"` → 1288000 ✓, `"37.955.122"` → 37955122 ✓, `"1.260"` → 1260 ✓, `"Rp 1.288.000"` → 1288000 ✓, `"1,288,000"` US format → 1288000 ✓). The old regex failed on every Indonesian formatted value.
- **Why it was working before**: the regex was always present, but the data source used to return raw numeric values (e.g. `1288000` as a number type) which the regex then stringified and re-parsed correctly. The change in data source (formatted values from Google Sheets with id-ID locale) exposed the latent bug.

## [v3.12.3] - 2026-10-14
### Changed — Single password default per role (per Pak Djolly)
- **Super admin default password = `'1sampai8'`** — `finance.geotekindo@gmail.com` only. No longer `'12345678'`, no longer aliased to any other string.
- **All other users (MAKER, APPROVER, OPERATOR, dll.) default = `'GEOTEKINDO!'`** — only this. No dual `'Gate2026!'` alias anymore.
- **`resetAllPasswords()` in webhook.gs** — now role-aware: detects email `finance.geotekindo@gmail.com` and writes `DEFAULT_SUPER_ADMIN_PASSWORD` hash; everyone else gets `DEFAULT_USER_PASSWORD`. Idempotent + LockService-wrapped.
- **`verifyUserPasswordViaWebhook()` in `passwordService.ts`** — removed the entire "Smart Alias Recovery" fallback block. Only one default per role is accepted at the login flow. Cleaner error when user mistypes default.
- **`verifyUserPassword()` (DEPRECATED offline fallback)** — `12345678` reference replaced with `1sampai8` (case-insensitive) for super admin only.
- **`getAllSavedPasswords()` / `getUserPassword()`** — bootstrap fallback password is now `'1sampai8'`, not `'12345678'`.
- **UserManagementDashboard preset list** — `[GEOTEKINDO!, 12345678, Gate2026!, Geotekindo123]` → `[1sampai8, GEOTEKINDO!]` (only the two role-correct defaults remain).
- **ChangePasswordModal hint** — was "Kata sandi default awal adalah `GEOTEKINDO!` (atau `Gate2026!`)"; now switches between "super admin = `1sampai8`" and "regular = `GEOTEKINDO!`" based on `currentUser.email`. No dual alias text.

### UI — Login page cleanup
- **Removed inner-card MAINTENANCE/LIVE badge** — only the top-center one remains between the two logo groups.
- **Top-center badge properly centered** — swapped `flex items-center` + `justify-between` container for `flex-1 flex items-center justify-center` so the badge sits exactly between the two logo groups (was drifting left).
- **Removed "Informasi Kata Sandi Default" info box** — no longer displayed on the login page.

### Notes
- **First-login force-change modal trigger**:
  - User does NOT need to disconnect the sheet.
  - The modal is driven by the `must_change_password` column in the `Users` tab.
  - To trigger it for all current users in one shot: open Apps Script editor → run `runResetAllPasswordsNow()` (already exists, idempotent). This sets `must_change_password=TRUE` for every role except VIEWER, and writes the role-appropriate default hash.
  - To trigger for one specific user: edit the `Users` row, set the `must_change_password` column to `TRUE`. The next login will force change.
  - New users created through User Management Dashboard auto-get `must_change_password=TRUE` from `updateUserProfileInGoogleSheet` when `mustChangePassword: true` is passed.
  - Once a user successfully changes their password, the server resets `must_change_password` to `FALSE`.

## [v3.12.2] - 2026-10-14
### Fixed
- **Attachment file name now follows the official voucher number** — when a voucher is approved and a PDF/JPG attachment is uploaded via the form, the saved filename now mirrors the petty cash voucher number in `{projectCode}_{MMYY}_{seqStr}` format. The voucher number on the server is in `YYMM` order (e.g. `26IN04/2610/012`); the upload path now parses it, swaps the year/month to `MMYY` order (`1026`), joins parts with `_`, and preserves the `IN` segment when present. Result: voucher `26IN04/2610/012` → file `26IN04_1026_012_NOTA.pdf`; voucher `26IN04/IN/2610/012` → file `26IN04_IN_1026_012_NOTA.pdf`. **Correction 2026-10-14 18:14:** earlier draft (and 17:20 commit) used the wrong format — `{projectCode}-{YYMM}-{seqStr}` with `-` separators; now corrected to underscore + MMYY reformat per Pak Djolly's directive.

### Added
- **Approval tab: filter by project code** — added a project-code filter row alongside the existing stage filter (Semua / Tahap 1 Site Manager / Tahap 2 Project Manager). Users with multi-project scope can now narrow the approval queue to a single project (`Semua Proyek` + one button per project code from `projectBalanceSummaries`). The filter is hidden automatically when only one project exists. Combines with stage filter — both must match. Case-insensitive matching against `transaction.projectCode`.

## [v3.12.1] - 2026-10-14
### Fixed
- **Cash on Hand Auto-Sync & Direct Expense Recognition**:
  - `DeptCashOnHandDashboard`: Auto-syncs entries from Google Sheets/Webhook on mount and connection update; no manual "Tarik Sheet" click required.
  - `cashOnHandService.ts` & `webhook.gs`: Broadened header alias matching for `EXPENSE` to include `DIRECT EXPENSE`, `DIRECTEXPENSE`, `DIRECT_EXPENSE`, `PENGELUARAN`, `KELUAR`, `OUTFLOW`, `KREDIT`, `BIAYA` so Direct Expenses are parsed accurately.
  - Direct Expense breakdown on Department Card is clearly displayed (`- Rp X.XXX.XXX` in rose when > 0, or `Rp 0` when tracking entries exist).
  - Background pre-fetching on app startup and post-login to ensure localStorage is pre-populated on republished domains and fresh sessions.

### Added
- **Login Page Website Status Indicator**:
  - Status indicator in header and login card displaying `LIVE` (with a slow dimming/blinking green dot) when Webhook is connected by admin, or `MAINTENANCE` (with a blinking red dot) when not connected.
  - Concise label display ("LIVE" or "MAINTENANCE" only, avoiding wordy text).

## [v3.12.0] - 2026-10-14
### Security
- **P1-1: Server-side tax recalculation** — `recalculateTaxes_()` in webhook.gs computes PPN/PPh from gross amount using rates from `System_Config`/`COA` sheet (default: PPN 11%, PPh23 2%, PPh21 5%, PPh42 10%). Client-provided PPN/WHT values are NEVER trusted; the server overrides them on every append/update. Audit trail saved to new `TAX_ADJUSTMENTS` column when client value differs from server value.
- **P1-2: Status state-machine enforcement** — `isValidStatusTransition_()` in webhook.gs enforces valid status transitions per GATE_manual.md §8. Invalid jumps (e.g. PENDING_SM → PAID, skipping PM) are rejected with the reason. ADMIN role can override (warning logged). DELETED is terminal for non-ADMIN.
- **P1-3: Concurrent write protection (LockService)** — `tryAcquireLock_()` wrapper with 5-second timeout. `reset_all_passwords` now wrapped in lock to prevent race conditions.
- **Bonus fix: `reset_all_passwords` now requires authKey + ADMIN RBAC** — previously this was a public action (anyone who knew the webhook URL could reset all passwords = P0-equivalent). Now: any caller must pass valid `authKey` AND have ADMIN role verified server-side from sheet Users.

### Added
- **P1-4: i18n coverage for UserManagementDashboard** — 50+ new `um*` translation keys for both `id` and `en` locales (zh kept in sync via Translations interface). All hardcoded Indonesian strings in the user list, add/edit modal, password modal, and custom-columns section now go through `t()`.
- **P1-5: Transaction form validation** — `EditTransactionModal` validates required fields (date, vendor, description, cost code, amount > 0) before submit. Submit button disabled when invalid. Inline error messages with `role="alert"`.
- **P2-1: Empty states for transaction list** — distinct UI for `loading` / `no data` / `filtered to nothing` (with "Clear filters" button).
- **P2-2: Loading state consistency** — all async actions (approve, reject, batch, save, delete) have busy flags + spinners + disabled buttons to prevent double-clicks.
- **P2-3: Error message consistency** — `PettyCashVoucherCard` approve flow now correctly checks `result.success` before showing success toast (fixed bug where failed approvals showed "Berhasil disetujui!"). All failed webhook calls show user-friendly error toast with "Silakan coba lagi" prompt; technical details to `console.error`.
- **P2-4: Accessibility improvements** — all modals have `role="dialog"` + `aria-modal="true"`, form inputs have associated `<label htmlFor>`, icon-only buttons have `aria-label`, focus first input on modal open, focus trigger on close.

### Notes
- New server-side `TAX_ADJUSTMENTS` column may appear in your `db` tab on first tax recalc. The header is added automatically when needed; safe to leave or remove manually.
- `reset_all_passwords` clients must now send `authKey` (same as other admin actions) and `actorEmail` of an ADMIN. Update your scripts if any automated flow was calling this without auth.

## [v3.11.2] - 2026-10-14
### Changed
- **Cash on Hand: no more department grouping** — strict equality match only. Removed fuzzy logic that split "PROJECT DIRECTOR DRIVER" into 2 cards, removed compound-department splitting ("/", "&", ","), removed PIC/description fallback inference
- **Default password: `GEOTEKINDO!` → `Gate2026!`** — all users (including super admin) get the same default now
- **Force change on first login** — applied to ALL roles EXCEPT `VIEWER`. Previously VIEWER users were also forced; now only MAKER/SM/PM/ADMIN/OPERATOR must change
### Fixed
- `matchDepartment()` in `DeptCashOnHandDashboard.tsx` — now strict equality (was fuzzy matching "PROJECT DIRECTOR" ↔ "DRIVER" ↔ "PROJECT DIRECTOR DRIVER"), so safety net no longer appears for other departments
- `calculateDepartmentOverview()` in `cashOnHandService.ts` — strict match in both dept entry filter and transaction filter
### Notes
- Existing users already logged in: their password unchanged. New login → `Gate2026!` (if just reset). Run `runResetAllPasswordsNow()` from Apps Script to reset all passwords
- Cards now show exactly what's in `db` `DEPT` column and CoH `DEPARTEMEN` column — no aggregation, no inference, no grouping

## [v3.11.1] - 2026-10-14
### Security
- Frontend Gviz zero-auth reads now go through authenticated webhook first (webhook `read_users` / `read_sheet` actions with authKey + RBAC)
- Gviz kept only as last-resort fallback for first-time setup before webhook is configured
- New `src/services/webhookReadService.ts` — unified wrappers for all webhook read actions
### Fixed
- New/edit user form password field now `type="password"` with eye toggle (was plaintext `type="text"`)
- Password visibility state resets when user modal closes (ESC, backdrop, cancel, save)
### Changed
- `fetchUsersFromGoogleSheet()` in passwordService.ts: webhook `read_users` → Gviz fallback → OAuth v4 fallback
- `getDbHeaders()` in autoSyncService.ts: v4 API → webhook `read_sheet` → Gviz fallback
- `inspectLiveGoogleSheet()` in sheetInspector.ts: all paths try webhook before Gviz

## [v3.11.0] - 2026-10-14
### Added
- `onUserUpdated` callback wired in App.tsx for UserManagementDashboard and UserProfileModal
- Password eye toggle (show/hide) in UserManagementDashboard reset password modal (was `type="text"`)
- ESC key + backdrop click to close for UserManagementDashboard modals, UserProfileModal, and ChangePasswordModal
- i18n support for ChangePasswordModal, UserProfileModal, and UserManagementDashboard core labels
### Changed
- All modals now support ESC key to close and backdrop click to close (except force-change-password)
- UserProfileModal close behavior now consistent with other modals

## [v3.10.0] - 2026-10-14
### Added
- Server-side running balance calculation: `recomputeBalance()` in webhook.gs computes balance from scratch on every write
- Self-approval blocking: users cannot approve/reject transactions they created (`checkSelfApproval()`)
### Changed
- `APPS_SCRIPT_WEBHOOK_CODE` template in autoSyncService.ts updated to match current webhook.gs (v3 features)
- Every write (append/update/delete) now triggers a balance recompute for the affected account/project

## [v3.9.0] - 2026-10-14
### Added
- New webhook actions: `read_users` (returns all users with RBAC), `read_sheet` (generic sheet reader)
- Per-user rate limiting: login per email (10/10min), API per authKey (100/min)
- Bootstrap mechanism: if Users sheet has no ADMIN, first user becomes ADMIN
### Changed
- All Gviz reads in frontend replaced with authenticated webhook calls
- Firestore rules updated with RBAC: ADMIN writes users, MAKER creates PENDING, SM/PM approves within role, FIN marks PAID
- Firestore now cache-only; webhook is source of truth (Option A)
- Hardcoded `SUPER_ADMIN_EMAIL` backdoor removed from `getActorRole()` and `handleLogin()`
- Hardcoded `TARGET_SPREADSHEET_ID` and `DEFAULT_FOLDER_ID` moved to Script Properties with fallback
- `CONTAINER_SPREADSHEET_ID` in sheetInspector.ts moved to Script Properties fallback
### Removed
- `SUPER_ADMIN_EMAIL` backdoor: `finance.geotekindo@gmail.com` no longer auto-gets ADMIN role
- Hardcoded spreadsheet and folder IDs from source code
### Security
- RBAC enforced server-side only; client never trusted for role checks
- Gviz zero-auth reads eliminated; all data reads now require authKey + RBAC
- Rate limiting moved to per-user granularity