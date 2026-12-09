# GATE — Petty Cash Management System

> **Dokumen Panduan Lengkap** — untuk handover antar AI dan referensi user.
> **Versi:** v3.15.8 (Oktober 2026)
> **Repo:** `financegeotekindo-new/GATE`

---

## Daftar Isi

1. [Arsitektur Umum](#1-arsitektur-umum)
2. [Stack Teknologi](#2-stack-teknologi)
3. [Data Model & Mapping Kolom](#3-data-model--mapping-kolom)
4. [Sheet Google Spreadsheet](#4-sheet-google-spreadsheet)
5. [Firestore (Cache)](#5-firestore-cache)
6. [Webhook Backend](#6-webhook-backend)
7. [Autentikasi & Otorisasi (RBAC)](#7-autentikasi--otorisasi-rbac)
8. [Workflow Transaksi](#8-workflow-transaksi)
9. [Cash On Hand](#9-cash-on-hand)
10. [Perpajakan (PPN & PPh)](#10-perpajakan-ppn--pph)
11. [Lampiran & Drive](#11-lampiran--drive)
12. [Frontend Architecture](#12-frontend-architecture)
13. [Deployment](#13-deployment)
14. [Keamanan](#14-keamanan)
15. [Operasional (Backup, Restore, & Log)](#15-operasional-backup-restore--log)
16. [Troubleshooting](#16-troubleshooting)
17. [Changelog](#17-changelog)
18. [v3.14.0 — Persistent Session & Deployment](#18-v3140--persistent-session--deployment)
19. [v3.15.0 — Audit UI/UX User-Centric & Penataan Kepadatan Tombol](#19-v3150--audit-uiux-user-centric--penataan-kepadatan-tombol)
20. [v3.15.1 — Tambah & Susulkan Lampiran Nota di Edit Transaksi (Mobile & Lintas Status)](#20-v3151--tambah--susulkan-lampiran-nota-di-edit-transaksi-mobile--lintas-status)
21. [v3.15.2 — Perbaikan Intent Mobile: Scan Kamera vs Pilih File](#21-v3152--perbaikan-intent-mobile-scan-kamera-vs-pilih-file)
22. [v3.15.3 — Simplifikasi Scan Kamera: FairScan Magnetic Snap & Auto White Paper True Color](#22-v3153--simplifikasi-scan-kamera-fairscan-magnetic-snap--auto-white-paper-true-color)
23. [v3.15.4 & v3.15.5 — Percepatan Akses Mobile & Perbaikan Hang Splash Screen "Memverifikasi Akun..."](#23-v3154--v3155--percepatan-akses-mobile--perbaikan-hang-splash-screen-memverifikasi-akun)

---

## 1. Arsitektur Umum

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React)                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │  Login Page  │  │  Dashboard   │  │  User Management     │  │
│  │  (email+pw)  │  │  Transactions│  │  (Admin only)       │  │
│  └──────┬───────┘  └──────┬───────┘  └──────────┬───────────┘  │
│         │                 │                       │              │
│         └─────────────────┴───────────────────────┘              │
│                           │                                      │
│                    hashService.ts                                │
│                    (SHA-256 client-side)                        │
└───────────────────────────┼──────────────────────────────────────┘
                            │
                     HTTPS POST (JSON)
                            │
┌───────────────────────────▼──────────────────────────────────────┐
│              WEBHOOK (Google Apps Script)                        │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  doPost() → handlePayload()                              │  │
│  │  ├─ authKey validation (GATE_SHARED_SECRET)              │  │
│  │  ├─ Rate limiting (CacheService)                         │  │
│  │  ├─ RBAC check (per action)                              │  │
│  │  └─ Action handlers (login, read, write, approve, dll.)  │  │
│  └───────────────────────┬───────────────────────────────────┘  │
│                          │                                      │
│         ┌────────────────┼────────────────┐                     │
│         ▼                ▼                ▼                     │
│  ┌───────────┐   ┌─────────────┐  ┌─────────────┐              │
│  │  Users    │   │  DB / Kas   │  │  CashOnHand │              │
│  │  Sheet    │   │  Besar Sheet│  │  Sheet      │              │
│  └───────────┘   └─────────────┘  └─────────────┘              │
│                    Google Spreadsheet                           │
│                          │                                      │
│                    ┌─────┴──────┐                               │
│                    ▼            ▼                               │
│              Google Drive   Print PDF                           │
│              (attachments)                                      │
└─────────────────────────────────────────────────────────────────┘
```

### Prinsip Arsitektur

1. **Satu autentikasi Google** — hanya super admin yang auth Google (untuk webhook). User lain login dengan email + password biasa.
2. **Webhook = sumber kebenaran** — semua operasi tulis harus lewat webhook dan divalidasi server-side.
3. **RBAC server-side** — pengecekan peran dilakukan di webhook, bukan cuma di frontend.
4. **Spreadsheet = database utama** — Firestore hanya cache untuk offline/kecepatan.
5. **Idempotent writes** — setiap operasi tulis punya idempotency key untuk mencegah duplikat.

---

## 2. Stack Teknologi

| Layer | Teknologi | Catatan |
|---|---|---|
| **Frontend** | React 19 + TypeScript + Vite 8 | PWA: manifest + service worker di-generate pada saat build (bukan via vite-plugin-pwa) |
| **State** | React useState + useContext | Tanpa Redux |
| **Backend** | Google Apps Script (webhook.gs) | Dijalankan sebagai super admin |
| **Database Utama** | Google Sheets | Sumber kebenaran |
| **Cache / Realtime** | Firebase Firestore | Cache lokal, bisa di-resync |
| **Auth** | SHA-256 password hashing + shared secret | Tanpa OAuth per-user |
| **Storage** | Google Drive | Lampiran transaksi |
| **i18n** | Custom i18n system | Bahasa: Indonesia, Inggris |
| **Styling** | CSS Modules + Design System | Palet Geotekindo |
| **Hosting** | Static hosting (Vercel / Firebase Hosting / dll.) | Build output: `dist/` |

---

## 3. Data Model & Mapping Kolom

### 3.1 Transaction (Transaksi)

Tipe utama: `Transaction` (didefinisikan di `src/types/index.ts`)

| Field Frontend | Kolom Sheet | Alias Sheet | Tipe | Keterangan |
|---|---|---|---|---|
| `txId` | TX_ID | `txId`, `transactionId`, `idTransaksi` | string | ID unik transaksi |
| `voucherNo` | VOUCHER_NO | `voucherNo`, `noVoucher`, `nomorVoucher` | string | Nomor voucher |
| `txDate` | DATE | `date`, `txDate`, `tanggal`, `tgl` | string (YYYY-MM-DD) | Tanggal transaksi |
| `vendor` | VENDOR | `fromTo`, `vendor`, `to`, `dibayarKepada`, `penerima`, `toko`, `rekanan` | string | Pihak ketiga / vendor |
| `costCode` | COST_CODE | `costCode`, `kodeAkun`, `coa`, `akun`, `kodeCoa` | string | Kode akun / COA |
| `description` | DESCRIPTION | `description`, `uraian`, `keterangan`, `desc`, `keperluan` | string | Uraian transaksi |
| `receivedIdr` | RECEIVED_IDR | `receivedIdr`, `received`, `masuk`, `kasMasuk`, `penerimaan`, `debet`, `debit`, `topup` | number | Jumlah masuk (debit) |
| `paidIdr` | PAID_IDR | `paidIdr`, `paid`, `keluar`, `kasKeluar`, `pengeluaran`, `kredit`, `nominal`, `jumlah`, `amount`, `biaya` | number | Jumlah keluar (kredit) |
| `balance` | BALANCE | `balance`, `saldo`, `sisaSaldo`, `sisa` | number | Saldo berjalan |
| `invNo` | INV_NO | `invNo`, `invoice`, `noNota`, `nota`, `noInvoice` | string | Nomor nota / invoice |
| `pic` | PIC | `pic`, `penanggungJawab`, `pelaksana`, `nama` | string | Penanggung jawab |
| `dept` | DEPT | `dept`, `departemen`, `department`, `divisi`, `bagian` | string | Departemen |
| `type` | TYPE | `type`, `jenis`, `tipe` | string | Jenis transaksi |
| `noUrut` | NO_URUT | `noUrut`, `nomorUrut`, `urut`, `urutan` | number | Nomor urut |
| `approvalSm` | APPROVAL_SM | `approvalSm`, `setujuSm`, `smApproval`, `approvedBySm`, `siteManager` | string | Nama approver SM |
| `smApproveTime` | SM_APPROVE_TIME | `smApproveTime`, `smApprovedAt`, `waktuSm`, `smTime`, `tglApproveSm` | string | Waktu approval SM |
| `approvalPm` | APPROVAL_PM | `approvalPm`, `setujuPm`, `pmApproval`, `approvedByPm`, `projectManager` | string | Nama approver PM |
| `pmApproveTime` | PM_APPROVE_TIME | `pmApproveTime`, `pmApprovedAt`, `waktuPm`, `pmTime`, `tglApprovePm` | string | Waktu approval PM |
| `status` | STATUS | `status`, `statusPersetujuan`, `approvalStatus` | enum | Status approval (lihat §8) |
| `createdBy` | CREATED_BY | `createdBy`, `maker`, `dibuatOleh`, `pembuat` | string | Email pembuat |
| `projectCode` | PROJECT_CODE | `projectSiteId`, `projectCode`, `kodeProyek`, `proyek`, `project`, `site` | string | Kode proyek |
| `flow` | FLOW | `flow`, `arus`, `arusKas`, `typeFlow`, `cashFlow`, `inOut` | 'IN' \| 'OUT' | Arus kas |
| `simplifiedCategory` | SIMPLIFIED_CATEGORY | `simplifiedCategory`, `kategori`, `category` | string | Kategori sederhana |
| `wht` | WHT | `wht`, `whtNumber`, `potonganWht`, `whtNo`, `nominalWht`, `pph`, `whtAmount` | number | Jumlah PPh |
| `ppn` | PPN | `ppn`, `ppnNumber`, `vat`, `ppnNo`, `nominalPpn`, `ppnAmount`, `vatNumber` | number | Jumlah PPN |
| `attachmentIds` | ATTACHMENT_IDS | `attachmentIds`, `namaFile`, `namaFile_Nota`, `fileNota`, `buktiNota`, `notaFile`, `fileName` | string | ID file lampiran (comma-separated) |
| `attachmentUrls` | ATTACHMENT_URLS | `attachmentUrls`, `attachmentUrl`, `attachment`, `pdfLink`, `linkPdf`, `urlPdf`, `linkNota`, `linkDrive`, `driveUrl`, `lampiran`, `bukti`, `buktiBayar`, `fileUrl`, `link`, `url` | string | URL lampiran (comma-separated) |

**Catatan Penting:**
- Webhook menggunakan **fuzzy header matching** melalui `HEADER_ALIASES` (lihat `webhook.gs` baris 305-332). Nama kolom bisa dalam Bahasa Indonesia atau Inggris, kapital atau tidak.
- Pencocokan kolom: **nama lengkap persis dulu**, baru kemudian alias. Ini untuk menghindari salah cocok (misal "NO" tidak ketangkap sebagai "NO_URUT").
- `cleanKey()` membersihkan nama kolom: uppercase + hapus semua karakter non-alfanumerik.

### 3.2 User Profile

| Field Frontend | Kolom Sheet | Tipe | Keterangan |
|---|---|---|---|
| `email` | Email | string | Email user (unique, lowercase) |
| `name` | Nama | string | Nama lengkap |
| `role` | Role | AppRole | Peran user (lihat §7) |
| `department` | Dept / Departemen | string | Departemen user |
| `assignedProject` | Project / Proyek | string | Kode proyek atau "ALL" |
| `status` | Status | string | "active" / "inactive" |
| `mustChangePassword` | must_change_password | boolean | Flag ganti password wajib |
| `password` | Password | string (SHA-256 hash) | Hash SHA-256 dari `email:password` |

---

## 4. Sheet Google Spreadsheet

### 4.1 Daftar Sheet

| Nama Sheet | Fungsi | Dibuat oleh |
|---|---|---|
| **Users** | Daftar user + role + password | Manual / User Management |
| **DB / Kas Besar** (atau nama dinamis) | Transaksi utama | Manual / init_cash_on_hand |
| **CashOnHand** (atau nama per-proyek) | Saldo kas per proyek | init_cash_on_hand action |
| **COA** | Daftar kode akun (Chart of Accounts) | Manual |
| **Settings / Konfigurasi** | Pengaturan sistem | Manual |

### 4.2 Users Sheet

**Kolom yang dibaca oleh `handleLogin()` (webhook.gs:595-637):**

| Kolom | Wajib? | Deteksi |
|---|---|---|
| Email | ✅ | `email` / `surel` / `mail` |
| Password | ✅ | `pass` / `sandi` (exclude: `log`, `update`, `tanggal`) |
| Role | ❌ | `role` / `peran` / `level` / `akses` |
| Nama | ❌ | `nama` / `name` / `nama lengkap` |
| Project | ❌ | `proj` / `proyek` |
| Dept | ❌ | `dept` / `departemen` |
| Status | ❌ | `status` |
| must_change_password | ❌ | `must_change` / `ganti_password` / `ubah_sandi` / `force_change` |

**Password format:** SHA-256 hex 64 karakter lowercase dari `email.toLowerCase() + ":" + password`.

### 4.3 DB / Kas Besar Sheet

Sheet transaksi utama. Kolom mengikuti `HEADER_ALIASES` di `webhook.gs:305-332`.

**Baris pertama = header.** Data mulai dari baris 2.

### 4.4 CashOnHand Sheet

| Kolom | Keterangan |
|---|---|
| Tanggal | Tanggal saldo |
| Keterangan | Uraian |
| Masuk | Jumlah masuk |
| Keluar | Jumlah keluar |
| Saldo | Saldo berjalan |
| PIC | Penanggung jawab |

---

## 5. Firestore (Cache & Cross-Device Sync)

> **Firestore = cache & bridge sinkronisasi cross-device, bukan sumber kebenaran data keuangan.** Sumber kebenaran = Google Sheets via Apps Script webhook.

### 5.1 Collections & Documents

| Collection / Path | Isi | Kegunaan |
|---|---|---|
| `system_config/google_workspace` | `webhookUrl`, `authKey`, `isConnected`, `userMeta`, `updatedAt` | **Cross-device & Incognito Sync (v3.13.0+)**: Begitu Super Admin menghubungkan webhook sekali, URL dan authKey tersimpan di sini. Semua perangkat, tab incognito, dan user baru otomatis tersinkronisasi saat membuka halaman tanpa setup manual. |
| `system_config/transactions_snapshot` | Snapshot seluruh transaksi & timestamp | Cache berkecepatan tinggi agar tampilan transaksi instan saat load awal. |
| `transactions/{txId}` | Dokumen transaksi individual | Cache transaksi real-time. |
| `users/{userId}` | Profil user | Cache daftar user untuk validasi cepat. |

### 5.2 Firestore Security Rules (`firestore.rules`)

**Arsitektur v3.13.0+:**
- Karena autentikasi user dilakukan via webhook Apps Script (SHA-256 password) dan bukan Firebase Auth (`request.auth == null` di sisi client), koleksi `system_config` diizinkan **read & write publik**.
- Dokumen `system_config/google_workspace` dapat dibaca oleh `LoginPage` dan `App.tsx` pada semua browser/incognito sehingga status `LIVE` dan endpoint webhook langsung aktif.
- Dokumen cache `transactions_snapshot` dan koleksi `transactions`/`users` juga terbuka untuk sinkronisasi cache berkecepatan tinggi.
- Proteksi mutlak integritas data keuangan tetap ditegakkan di Google Sheets dan backend Google Apps Script (`webhook.gs`) melalui validasi `authKey` (shared secret) dan server-side RBAC.

---

## 6. Webhook Backend

### 6.1 Entry Point

```
doPost(e) → handlePayload(e) → action handlers
doGet(e)  → redirect to documentation / status page
```

### 6.2 Alur handlePayload

```
1. Parse JSON body
2. Generate requestId
3. Cek action = ping/status → return langsung (public)
4. Cek action = login → rate limit per email → handleLogin() (public)
5. Cek action = change_password → rate limit → handleChangePassword() (public)
6. Cek action = reset_all_passwords → butuh authKey + ADMIN role
7. Untuk semua action lain:
   a. Validasi authKey (GATE_SHARED_SECRET)
   b. Global rate limiting
   c. Ambil actorEmail dari data
   d. Dapatkan role via getActorRole()
   e. RBAC check via checkRbac()
   f. Jalankan action handler
8. Return JSON response + idempotencyKey
```

### 6.3 Daftar Action Webhook

| Action | Auth? | RBAC | Keterangan |
|---|---|---|---|
| `ping` / `test` | ❌ | - | Test koneksi |
| `status` | ❌ | - | Status webhook |
| `login` | ❌ | - | Login user (email + passwordHash) |
| `change_password` | ❌ | - | Ganti password user sendiri |
| `get_headers` | ✅ | READ | Baca header sheet |
| `get_transactions` / `read_transactions` / `read` / `list` | ✅ | READ | Baca data transaksi |
| `read_users` | ✅ | ADMIN | Baca daftar user (v3.9.0) |
| `read_sheet` | ✅ | READ | Baca sheet apapun by name (v3.9.0) |
| `upload_attachment` | ✅ | CREATE | Upload lampiran ke Drive |
| `append_transaction` / `batch_append` | ✅ | CREATE | Tambah transaksi baru |
| `update_transaction` | ✅ | UPDATE (per role) | Update transaksi (approve/reject/edit) |
| `delete_transaction` | ✅ | ADMIN | Hapus transaksi |
| `migrate_passwords` | ✅ | ADMIN | Migrasi password plaintext ke hash |
| `reset_all_passwords` | ✅ | ADMIN | Reset semua password ke default |
| `init_cash_on_hand` | ✅ | ADMIN | Inisialisasi sheet CashOnHand |
| `get_cash_on_hand` / `read_cash_on_hand` | ✅ | READ | Baca data CashOnHand |
| `add_cash_on_hand` | ✅ | ADMIN | Tambah entri CashOnHand |
| `user_create` / `user_update` / `user_delete` | ✅ | ADMIN | Manajemen user via webhook |
| `validate_session` | ✅ | SELF | v3.14.0: validasi token sesi persisten (64-hex) + kembalikan userProfile segar |
| `revoke_all_user_sessions` | ✅ | SELF | v3.14.0: logout semua device milik sendiri |
| `revoke_user_session` | ✅ | ADMIN | v3.14.0: cabut semua sesi user target (audit/admin) |
| `get_login_log` | ✅ | SELF/ADMIN | v3.14.0: riwayat sesi (createdAt desc, token tidak dikembalikan) |
| `get_active_session_list` | ✅ | SELF/ADMIN | v3.14.0: daftar sesi aktif (isActive=true) |
| `download_attachment` | ✅ | semua role internal | v3.14.0 P0-1: preview bukti transaksi (DriveApp server-side, maks 20 MB, base64) |
| `update_user` | ✅ | ADMIN | v3.14.0 P0-2: ubah profil/role/proyek/password user dari UserManagementDashboard |

### 6.4 Script Properties yang Digunakan

| Property | Kegunaan | Default |
|---|---|---|
| `GATE_SHARED_SECRET` | Kunci autentikasi webhook | Diset di Script Properties (nilai dirahasiakan, tidak ditulis di repo sejak v3.14.3) |
| `SPREADSHEET_ID` | ID spreadsheet target | Tidak ada default. Jika kosong: dipakai spreadsheet tempat script dibuat (container-bound). Untuk script standalone **WAJIB** diisi. *(ID yang sama juga dipakai frontend untuk link deep-link Dashboard — lihat `spreadsheetId` di `gate.config.json`)* |
| `DRIVE_FOLDER_ID` | ID folder Drive untuk lampiran | **Tidak ada default — WAJIB diisi.** Jika tidak diset, upload lampiran akan gagal dengan error jelas. Harus diisi dengan ID folder Drive milik site sendiri. |
| `FIRESTORE_PROJECT_ID` | v3.14.0: proyek Firebase untuk sesi persisten | `brave-synthesis-2mn89` (fallback) |
| `FIRESTORE_DATABASE_ID` | v3.14.0: database ID Firestore untuk sesi | `ai-studio-gate-62df1fb6-23d7-46d1-9920-9c73c61ac6da` (fallback) |

### 6.5 Arsitektur Canonical Permanent Webhook (v3.13.1)

Untuk menjamin aplikasi **TETAP LIVE SELAMANYA** di seluruh perangkat, browser baru, dan jendela incognito tanpa pernah terkendala kuota database cloud pihak ketiga (seperti kuota harian Firestore):
- **Modul Konfigurasi Pusat (`src/config/webhookConfig.ts`)**:
  - `CANONICAL_WEBHOOK_URL`: Menyimpan URL endpoint Google Apps Script resmi secara bawaan.
  - `CANONICAL_WEBHOOK_SECRET`: Menyimpan shared secret key otentikasi.
  - Variabel Lingkungan: Mendukung override via `VITE_GATE_WEBHOOK_URL` & `VITE_GATE_WEBHOOK_SECRET`.
- **Hierarki Resolusi (`getResolvedWebhookEndpoint`)**:
  1. *Priority 1 (Custom Override)*: Jika Super Admin menginput URL khusus di tab Pengaturan, URL tersebut disimpan di `localStorage` dan diprioritaskan.
  2. *Priority 2 (Canonical Permanent)*: Jika `localStorage` kosong (seperti pada tab incognito atau perangkat baru), sistem otomatis menggunakan `CANONICAL_WEBHOOK_URL`.
- **Hasil**:
  - Status halaman login langsung berstatus **LIVE** sejak detik pertama (tanpa jeda, tanpa flicker `MAINTENANCE`).
  - Seluruh pengguna (Site Manager, Project Manager, Finance, Maker) dapat langsung login dan menjalankan fungsi RBAC secara penuh dari perangkat manapun.

---

## 7. Autentikasi & Otorisasi (RBAC)

### 7.1 Autentikasi

**Login flow:**
1. User masukkan email + password di frontend
2. Frontend hash password dengan SHA-256: `hash = sha256(email.toLowerCase() + ":" + password)`
3. Frontend kirim `{ action: 'login', email, passwordHash }` ke webhook
4. Webhook cari email di Users sheet
5. Webhook bandingkan stored hash dengan provided hash
6. Jika cocok → return `userProfile` + `mustChangePassword` flag

**Hash algorithm:**
```
SHA-256(email.toLowerCase() + ":" + password) → lowercase hex (64 chars)
```
- Client: WebCrypto API (`crypto.subtle.digest`) di `hashService.ts`
- Server: `Utilities.computeDigest(Utilities.DigestAlgorithm.MD5_SHA_256, ...)` di `webhook.gs`

**Rate limiting login:** 10 percobaan gagal per email per 10 menit (via CacheService).

### 7.2 Role (Peran)

| Role | Nama Lengkap | Level Akses |
|---|---|---|
| `ADMIN` | Admin / Finance | Full access — semua aksi diizinkan |
| `PROJECT_MANAGER` | Project Manager (PM) | Approve level 2 (PENDING_PM → APPROVED), reject level 2 |
| `SITE_MANAGER` | Site Manager (SM) | Approve level 1 (PENDING_SM → PENDING_PM), reject level 1 |
| `MAKER` | Maker / Pembuat | Buat transaksi, edit transaksi sendiri yang status PENDING |
| `VIEWER` | Viewer / Audit | Hanya baca |
| `OPERATOR` | Operator | - (jarang dipakai) |

**Normalisasi role** (fungsi `normalizeRoleForRbac()`):
- Mengandung "ADMIN" / "SUPER" / "FINANCE" → `ADMIN`
- Mengandung "OPERATOR" / "OPR" / "OPERASIONAL" → `OPERATOR`
- Mengandung "SITE" / "SM" / "L1" / "COMMERCIAL" → `SITE_MANAGER`
- Mengandung "PROJECT" / "PM" / "L2" / "LEAD" → `PROJECT_MANAGER`
- Mengandung "VIEW" / "DEMO" / "TAMU" / "GUEST" / "AUDIT" → `VIEWER`
- Selainnya → `MAKER` (default)

> ⚠️ **Catatan keamanan:** Normalisasi pakai `indexOf` → risiko substring privilege escalation. Misal role "SITE_ADMIN" akan ketangkap sebagai ADMIN (karena mengandung "ADMIN").

> ℹ️ **ADMIN auto-promotion (bootstrap) — perilaku DISENGAJA, bukan bug:** Jika sheet Users belum punya satu pun ADMIN (misalnya tepat setelah deploy pertama), user di **baris pertama** sheet Users otomatis diberi role `ADMIN` pada request pertamanya — supaya sistem tidak terkunci (lockout) tanpa ADMIN sama sekali.
>
> **Penting untuk operator:** jika baris ADMIN terhapus (sengaja maupun tidak), user yang saat itu berada di **baris pertama** sheet Users akan otomatis menjadi ADMIN lagi pada request berikutnya. Jadi selalu pastikan baris pertama sheet Users adalah orang yang memang boleh memegang akses ADMIN.

### 7.3 RBAC Matrix

| Action | ADMIN | PM | SM | MAKER | VIEWER |
|---|---|---|---|---|---|
| Login | ✅ | ✅ | ✅ | ✅ | ✅ |
| Read transactions | ✅ | ✅ | ✅ | ✅ | ✅ |
| Create transaction | ✅ | ✅ | ✅ | ✅ | ❌ |
| Upload / tambah lampiran nota | ✅ | ✅ | ✅ | ✅ | ❌ |
| Update (edit fields / lampiran) | ✅ | ✅* | ✅* | ✅* | ❌ |
| Approve L1 (PENDING_SM → PENDING_PM) | ✅ | ❌ | ✅ | ❌ | ❌ |
| Approve L2 (PENDING_PM → APPROVED) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Reject L1 | ✅ | ❌ | ✅ | ❌ | ❌ |
| Reject L2 | ✅ | ✅ | ❌ | ❌ | ❌ |
| Mark PAID / REIMBURSED | ✅ | ❌ | ❌ | ❌ | ❌ |
| Delete transaction | ✅ | ❌ | ❌ | ❌ | ❌ |
| User management | ✅ | ❌ | ❌ | ❌ | ❌ |
| Reset passwords | ✅ | ❌ | ❌ | ❌ | ❌ |
| Init CashOnHand | ✅ | ❌ | ❌ | ❌ | ❌ |

\* Seluruh role internal non-`VIEWER` dapat membuka **Edit Transaksi** untuk menambahkan/menyusulkan lampiran nota atau melengkapi data administrasi (seperti No. Invoice). Jika hanya lampiran atau info non-nominal yang diubah, status `PENDING_PM` / `APPROVED` tetap terjaga. Jika nominal uang diubah pada transaksi non-`PENDING_SM`, status otomatis kereset ke `PENDING_SM` untuk verifikasi ulang.

---

## 8. Workflow Transaksi

### 8.1 Alur Persetujuan (Approval Flow)

```
MAKER buat transaksi
       │
       ▼
  PENDING_SM  ──────►  REJECT_SM (SM tolak)
       │
       │ SM approve
       ▼
  PENDING_PM  ──────►  REJECT_PM (PM tolak)
       │
       │ PM approve
       ▼
   APPROVED
       │
       │ Finance bayar (ADMIN)
       ▼
  REIMBURSED / PAID
```

### 8.1.1 Filter Antrian Persetujuan (v3.12.2)

Tab **Approval** memiliki dua filter yang bekerja kombinasi (kedua filter harus match):

| Filter | Opsi | Sumber | |
|---|---|---|---|
| Stage | Semua / Tahap 1 (Site Manager) / Tahap 2 (Project Manager) | `approvalStageFilter` | Status transaksi |
| Proyek | Semua Proyek / `<projectCode>` per proyek aktif | `selectedApprovalProjectFilter` | `projectBalanceSummaries` |

**Aturan:**
- Filter Proyek disembunyikan jika `projectBalanceSummaries.length <= 1` (hanya satu proyek aktif → filter tidak relevan).
- Matching bersifat case-insensitive dan trim whitespace terhadap `transaction.projectCode`.
- Kombinasi: `stage filter + project filter`. Transaksi lolos hanya jika **kedua** filter terpenuhi.
- Default: keduanya `ALL` → seluruh antrian persetujuan.

**Lokasi kode:** `src/App.tsx` — state declaration (≈ baris 343-344), filter logic di `pendingApprovals` (≈ baris 1772-1779), UI di tab Approval (≈ baris 4447-4514).

### 8.2 Status Transaksi

| Status | Keterangan | Bisa diubah oleh |
|---|---|---|
| `PENDING_SM` | Menunggu approval Site Manager | SM → approve/reject; Non-VIEWER → edit & tambah lampiran |
| `PENDING_PM` | Menunggu approval Project Manager | PM → approve/reject; Non-VIEWER → susulkan lampiran (tanpa reset status) atau edit nominal (reset ke `PENDING_SM`) |
| `APPROVED` | Sudah disetujui PM, menunggu pembayaran | ADMIN → mark PAID/REIMBURSED; Non-VIEWER → susulkan lampiran/no. nota (tanpa reset status) |
| `REJECT_SM` | Ditolak SM | MAKER / Non-VIEWER → edit & resubmit (otomatis ke `PENDING_SM`) |
| `REJECT_PM` | Ditolak PM | MAKER / Non-VIEWER → edit & resubmit (otomatis ke `PENDING_SM`) |
| `DELETED` | Dihapus (soft delete) | ADMIN |
| `REIMBURSED` / `PAID` | Sudah dibayar | ADMIN |

### 8.3 Self-Approval

**v3.10.0+:** Sudah ada pengecekan self-approval di `checkSelfApproval()`. User tidak bisa approve/reject transaksi yang dibuat sendiri. Berlaku untuk SM approval, PM approval, dan payment marking. ADMIN role **tidak** dikecualikan.

MAKER masih bisa edit transaksi sendiri yang statusnya PENDING_SM atau REJECT_SM (edit bukan approval).

---

## 9. Cash On Hand

### 9.1 Konsep

Cash On Hand (CoH) = saldo kas per proyek / per rekening. Setiap proyek punya sheet CoH sendiri.

### 9.2 Struktur Sheet CoH

| Kolom | Keterangan |
|---|---|
| Tanggal | Tanggal transaksi CoH |
| Keterangan | Uraian |
| Masuk | Jumlah uang masuk |
| Keluar | Jumlah uang keluar |
| Saldo | Saldo berjalan |
| PIC | Penanggung jawab |

### 9.3 Actions Terkait

| Action | Kegunaan |
|---|---|
| `init_cash_on_hand` | Buat sheet CoH baru (idempotent) |
| `get_cash_on_hand` | Baca data CoH |
| `add_cash_on_hand` | Tambah entri CoH |

### 9.4 Running Balance

**v3.10.0+:** Webhook menghitung ulang running balance secara server-side setiap kali ada transaksi baru/ubah/hapus (`recomputeBalance()`). Client balance hanya untuk display, tidak dipercaya untuk penulisan.

**Algoritma:**
1. Baca semua transaksi dari sheet
2. Urutkan berdasarkan tanggal + no_urut
3. Hitung balance berjalan dari baris pertama
4. Tulis kembali balance ke setiap baris
5. Update CashOnHand sheet dengan saldo terbaru

**Sebelum v3.10.0:** Balance dikirim oleh client dan langsung ditulis webhook tanpa perhitungan ulang.

---

## 10. Perpajakan (VAT & WHT) dan Biaya Transfer / Bank Charge

### 10.1 Jenis Pajak & Biaya Terkait (v3.13.3)

| Pajak / Biaya | Field Frontend | Default Rate | Aturan Dasar | Suffix Anak Baris | COA |
|---|---|---|---|---|---|
| **VAT (PPN)** | `hasPpn`, `ppnAmt` | 11% | Ditambahkan ke pengeluaran dari DPP | `_VAT` | `110801 Advance Tax - PPN Masukan` |
| **WHT (PPh 23)** | `whtType: 'PPH_23'`, `whtAmt` | 2% | Dipotong dari DPP (menjadi 4% jika *Tanpa NPWP*) | `_WHT` | `210202 Accrued Expense - PPh 23 Payable` |
| **WHT (PPh 21)** | `whtType: 'PPH_21'`, `whtAmt` | 2.5% | Dipotong dari DPP (menjadi 5% jika *Tanpa NPWP*) | `_WHT` | `210201 Accrued Expense - PPh 21 Payable` |
| **WHT (PPh 4(2))** | `whtType: 'PPH_4_2'`, `whtAmt` | 10% | Sewa tanah/bangunan atau jasa konstruksi | `_WHT` | `210203 Accrued Expense - PPh 4(2) Payable` |
| **Bank Charge (Biaya Transfer)** | `bankCharge` | Nominal (Rp) | Biaya admin transfer antarbank / fee kliring | `_BC` | `660303 Financial Expenses-Bank Service Charge/Rounding` |

### 10.2 Formula & Aturan Perhitungan

1. **Nominal Utama Transaksi (`paidIdr`) Selalu DPP (Dasar Pengenaan Pajak)**:
   - Data transaksi induk yang tersimpan di sheet `db` dan Firestore pada field `paidIdr` selalu mencerminkan nilai **DPP**.
2. **Aturan Khusus Bank Charge**:
   - **Bank charge TIDAK ikut dipotong PPh 23 maupun PPh 21**.
   - Perhitungan nominal bersih (net) dilakukan terlebih dahulu dari DPP, baru kemudian biaya transfer/bank charge ditambahkan.
3. **Formula Nominal Bersih Voucher (Petty Cash Voucher)**:
   $$\text{Net Voucher Amount} = (\text{DPP} + \text{PPN} - \text{PPh}) + \text{Bank Charge}$$
   *Contoh:*
   - DPP: Rp 1.000.000
   - PPh 21 (2.5%): Rp 25.000
   - Bank Charge: Rp 6.500
   - Net Voucher: $(1.000.000 - 25.000) + 6.500 = \text{Rp } 981.500$.

### 10.3 Anak Transaksi (Child Transactions: `_VAT`, `_WHT`, `_BC`)

Setiap transaksi pengeluaran (`flow: 'OUT'`) yang memiliki PPN, PPh, atau Bank Charge akan secara otomatis mengelola baris anak (*child rows*) di database sheet `db`:
- **`_VAT`**: Mencatat PPN masukan dengan nominal kredit/keluar sebesar `ppnAmt`.
- **`_WHT`**: Mencatat utang PPh dengan nominal debet/masuk sebesar `whtAmt` (mengurangi kas keluar voucher).
- **`_BC`**: Mencatat beban biaya transfer/bank charge dengan nominal kredit/keluar sebesar `bankCharge`, COA `660303`, dan kategori `'9. Permits, Taxes & Bank Fees'`.
- **Nomor Voucher Anak**: Mengikuti nomor voucher induk dengan suffix:
  - `${voucherInduk}_VAT`
  - `${voucherInduk}_WHT`
  - `${voucherInduk}_BC`
- **Sinkronisasi Otomatis**:
  - Pada **Catat Pengeluaran (`App.tsx`)**, form otomatis membuat baris induk beserta seluruh baris anak yang aktif.
  - Pada **Edit Transaksi (`EditTransactionModal.tsx`)**, menambah, mengubah, atau menghapus nominal pajak maupun bank charge akan langsung membuat, memperbarui, atau menghapus baris anak terkait di sheet dan Firestore.

### 10.4 Tampilan Voucher Modal & Cetak PDF

- Pada modal voucher (`PettyCashVoucherCard.tsx`) dan cetak PDF (`pdfService.ts`), nilai total voucher adalah **Net Voucher Amount**.
- Di bagian rincian pajak & biaya (*Additional Tax & Fee Information*), seluruh teks menggunakan bahasa Inggris standar (kecuali penyebutan pasal/ayat pajak Indonesia), dengan format rapi per komponen:
  ```text
  *Additional Tax & Fee Information:
  Tax Base (DPP) : Rp 1,000,000
  VAT (PPN) 11% : Rp 110,000
  WHT (PPh 23) 2% : Rp 20,000
  Bank Charge (Biaya Transfer) : Rp 6,500
  (amount on voucher is net)
  ```
  *Catatan*: Label WHT menyesuaikan secara dinamis jenis pajak yang dikenakan (`WHT (PPh 23) 2%`, `WHT (PPh 21) 2.5%`, atau `WHT (PPh 4(2)) 10%`).

---

## 11. Lampiran & Drive

### 11.1 Alur Upload (Input Baru & Edit Transaksi)

1. User menekan **`Scan Kamera`** (langsung membuka App Kamera HP via `accept="image/*" capture="environment"`, lalu masuk ke `ReceiptScannerModal` dengan fitur **4-Dot FairScan Magnetic Snap** aktif dan pemrosesan otomatis **Kertas Putih + Teks Nyata + Warna Asli + Auto PDF**) atau menekan **`Pilih File`** (langsung membuka File Manager dokumen tanpa memicu akses App Kamera) di form **Input Transaksi**, modal **Edit Transaksi** (`EditTransactionModal.tsx`), maupun **Detail Transaksi**.
2. Frontend me-rename file sesuai nomor voucher standar (`{cleanVoucher}_NOTA.pdf`) dan menyimpan salinan lokal di IndexedDB (`saveAttachmentLocal`).
3. Frontend convert file ke base64 dan kirim ke webhook via `upload_attachment` action (`uploadAttachmentsForTransaction`).
4. Webhook decode base64, simpan ke Google Drive, dan return `fileId` + `fileUrl`.
5. Frontend menyimpan `attachmentIds` dan `attachmentUrls` di transaksi induk beserta baris anak (`_VAT`, `_WHT`, `_BC`), lalu menyinkronkannya ke Google Sheets via `update_transaction`.

### 11.1.1 Penamaan File Mengikuti Nomor Voucher (v3.12.2)

**Aturan:** File attachment yang di-upload dari form transaksi **wajib** mengikuti nomor voucher resmi dengan format `{projectCode}_{MMYY}_{seqStr}`.

- **Sumber kebenaran:** `transaction.voucherNo`. Format mentah dari server:
  - **OUT** (pengeluaran): `${projectCode}/${YYMM}/${seqStr}` — contoh `26IN04/2610/012`
  - **IN** (pemasukan): `${projectCode}/IN/${YYMM}/${seqStr}` — contoh `26IN04/IN/2610/012`
- **Reformat ke MMYY:** Bagian `YYMM` (misal `2610` = tahun 26, bulan 10) dibalik urutannya menjadi `MMYY` (`1026`). Hasil: `26IN04/2610/012` → `26IN04_1026_012`.
- **IN tetap ada di filename:** Jika voucher mengandung segment `IN`, segment itu dipertahankan sebagai `_IN_` (contoh: `26IN04/IN/2610/012` → `26IN04_IN_1026_012`).
- **Pemisah:** Garis-bawah `_` (bukan `-`).
- **Fallback:** Jika `voucherNo` tidak bisa di-parse (tidak ada segment `YYMM`), pakai `txId` dengan separator chars (`/`, `\`, `:`, spasi) diganti `_`.
- **Format lengkap filename:** `{cleanVoucher}_NOTA.pdf` (untuk 1 file) atau `{cleanVoucher}_NOTA_{n}.pdf` (untuk multi-file). Contoh: `26IN04_1026_012_NOTA.pdf`.

**Lokasi kode:** `src/App.tsx` — `handleSubmit()` upload path (≈ baris 1037-1060). Parser regex `/^\d{4}$/` memvalidasi segment `YYMM`. Pattern sanitasi `pdfService.ts:274` tetap menggunakan `/-/` (untuk PDF download visual) dan **tidak** diubah agar tidak mengganggu layout PDF.

### 11.2 Folder Drive

- Default folder ID: disimpan di Script Properties `DRIVE_FOLDER_ID`
- Bisa di-override per request dengan `folderId` parameter

---

## 12. Frontend Architecture

### 12.1 Struktur File

```
src/
├── components/
│   ├── App.tsx                    # Main app (monolithic, ~6500 lines)
│   ├── LoginPage.tsx              # Login page
│   ├── UserManagementDashboard.tsx # User management (admin)
│   ├── UserProfileModal.tsx       # Profile + change password
│   └── ... (lainnya)
├── services/
│   ├── passwordService.ts         # Auth + user management
│   ├── hashService.ts             # SHA-256 client-side hashing + webhook endpoint
│   ├── webhookReadService.ts      # Authenticated webhook read wrappers (v3.11.1)
│   ├── autoSyncService.ts         # Auto-sync sheet ↔ Firestore
│   ├── sheetInspector.ts          # Google Sheet reading (Gviz + v4 API)
│   └── ... (lainnya)
├── types/
│   └── index.ts                   # TypeScript type definitions
├── i18n/                          # Translations
├── config/
│   └── version.ts                 # Version constant
└── main.tsx                       # Entry point
```

### 12.2 State Management

- Menggunakan React `useState` + `useContext`
- Tidak pakai Redux / Zustand
- State utama ada di `App.tsx`

### 12.3 Komponen Penting

| Komponen | Fungsi |
|---|---|
| `LoginPage` | Form login + force password change modal |
| `App.tsx` | Main app container, routing, state global |
| `UserManagementDashboard` | Kelola user (tambah/edit/hapus/reset password) — ADMIN only |
| `UserProfileModal` | Lihat & edit profil sendiri, ganti password |
| `TransactionForm` | Form buat transaksi baru |
| `TransactionList` | Daftar transaksi dengan filter |
| `TransactionDetail` | Detail transaksi + approval actions |

### 12.4 Live Update Smoothing — SWR Pattern (v3.14.6)

**Problem**: Dashboard data (transactions, projects, cashOnHand) refreshed every 12s via `silentSync()`. Each fetch + setState caused visible flicker (numbers jumping).

**Solution**: Stale-While-Revalidate (SWR) pattern:
1. **Render from cache** — UI reads from localStorage (stable, instant).
2. **Fetch silently** — `silentSync()` runs in background without blocking UI.
3. **Update smoothly** — When new data arrives, cache updates and UI re-renders (smooth transition).

**Implementation**:
- `src/hooks/useLiveCache.ts` — Generic SWR hook (hydrate → periodic fetch → silent cache).
- `src/hooks/useAutoSync.ts` — Sync-specific wrapper for `silentSync` lifecycle.
- `src/App.tsx` (lines 800–832) — `cachedSilentSync()` wraps `silentSync()`, caches result to localStorage after each fetch.

**Behavior**:
- 12s revalidation interval preserved (same real-time cadence).
- Data stable between updates (no flicker).
- Graceful error handling (keeps showing cached data on fetch failure).

**localStorage keys**:
- `gate_transactions_cache_v1`
- `gate_projects_cache_v1`
- `gate_cash_on_hand_cache_v1`

### 12.5 i18n (Internasionalisasi)

- Bahasa yang didukung: Indonesia (`id`), Inggris (`en`)
- Default: Indonesia
- Beberapa komponen baru belum full i18n (UserManagementDashboard, UserProfileModal)

---

## 13. Deployment (Panduan untuk Admin Site Non-IT)

> **Versi:** v3.18.1 — Panduan ini ditulis dengan memeriksa langsung kode sumber asli (bukan berdasarkan laporan lama). Setiap langkah sudah diverifikasi terhadap `webhook.gs`, `vite.config.ts`, `gate.config.json`, dan file frontend.

---

### 13.1 Membuat Google Spreadsheet dari Nol

Sistem GATE menggunakan **8 tab (sheet)** di dalam satu Google Spreadsheet sebagai database utama. Bukan 5 seperti panduan lama.

> ⚠️ **Penting:** Backend mencocokkan kolom berdasarkan **nama header** (baris pertama), bukan urutan kolom. Nama header harus tepat ejaannya (besar-kecil tidak masalah, tapi nama lengkap harus cocok). Jangan ubah nama kolom yang tercantum di bawah ini.

| No | Nama Tab | Fungsi | Header (Kolom) yang WAJIB | Keterangan |
|---|---|---|---|---|
| 1 | **Users** | Daftar user + role + password | `Email`, `Password`, `Role`, `Nama`, `Project`, `Dept`, `Status`, `must_change_password` | Kolom Email & Password WAJIB. Password disimpan sebagai hash SHA-256 64 karakter lowercase dari `email:password`. |
| 2 | **db** (atau `database` / `transaksi`) | Data transaksi utama | Lihat §3.1 untuk daftar lengkap kolom (30+ kolom) | Nama tab bisa "db", "database", atau "transaksi" — sistem akan mencarinya secara fleksibel. |
| 3 | **CashOnHand** | Saldo kas per proyek | `Tanggal`, `Keterangan`, `Masuk`, `Keluar`, `Saldo`, `PIC` | Bisa dibuat otomatis dengan action `init_cash_on_hand`. |
| 4 | **System_Config** | Pengaturan sistem (key-value) | `KEY`, `VALUE`, `UPDATED_AT`, `UPDATED_BY` | Contoh key: `PROJECT_SCOPING_ENABLED`, `SUPER_ADMIN_EMAILS`, `FEISHU_NOTIFY_ENABLED`, `EMAIL_NOTIFY_ENABLED`. |
| 5 | **COA** | Daftar kode akun + rate pajak | Bebas, dibaca sebagai key-value (kolom 1=nama, kolom 2=nilai) | Digunakan sebagai fallback untuk rate pajak bila System_Config belum ada. |
| 6 | **Projects** | Daftar proyek (registry) | `PROJECT_CODE`, `PROJECT_NAME`, `SITE`, `STATUS`, `PROJECT_ADMIN_EMAIL`, `CREATED_AT`, `CREATED_BY` | 7 kolom tepat. Dibuat otomatis saat pertama kali membuat proyek dari aplikasi. |
| 7 | **Feishu_Mappings** | Mapping email GATE ↔ Open ID Feishu | `GATE_Email`, `Feishu_Open_ID`, `Feishu_User_ID`, `Feishu_Name`, `Feishu_Email`, `Mapping_Status`, `Notify_Enabled`, `Last_Synced_At`, `Created_At`, `Created_By` | 10 kolom. Dibuat otomatis saat notifikasi Feishu pertama kali dijalankan. |
| 8 | **Notification_Log** | Log pengiriman notifikasi | `idempotency_key`, `voucher_no`, `status`, `recipient_email`, `sent_at`, `feishu_message_id`, `success`, `error` | 8 kolom. Dibuat otomatis saat notifikasi pertama. |

**Cara cepat buat spreadsheet baru:**
1. Buat spreadsheet kosong di Google Drive
2. Buat 8 tab dengan nama persis seperti di kolom "Nama Tab" di atas
3. Isi baris pertama setiap tab dengan header yang sesuai
4. Di tab **Users**, isi baris pertama (setelah header) dengan email super admin dan password default (lihat §13.3)

---

### 13.2 Deploy Backend (Google Apps Script / Webhook)

#### 13.2.1 Langkah Deploy

1. Buka spreadsheet Anda → menu **Extensions** (Ekstensi) → **Apps Script**
2. Hapus isi file default (`Code.gs`), lalu **tempel seluruh isi `webhook.gs`**
3. Klik **Project Settings** (⚙️ ikon roda gigi di kiri) → **Script Properties** → tambahkan properti berikut:

| Nama Properti | Wajib? | Keterangan |
|---|---|---|
| `GATE_SHARED_SECRET` | ✅ **WAJIB** | Kunci rahasia untuk otentikasi antara frontend dan backend. Buat string acak panjang (min. 32 karakter). Nilai ini HARUS SAMA dengan `webhookSecret` di `gate.config.json`. |
| `SPREADSHEET_ID` | ⚠️ WAJIB (standalone) / Opsional (bound) | ID spreadsheet target. **Untuk deployment bound** (Extensions → Apps Script dari spreadsheet): opsional, otomatis pakai spreadsheet induk. **Untuk deployment standalone**: WAJIB diisi — jika tidak, webhook akan error dengan pesan jelas. |
| `DRIVE_FOLDER_ID` | ✅ **WAJIB** | ID folder Google Drive untuk menyimpan lampiran. **⚠️ SETIAP SITE HARUS PAKAI FOLDER SENDIRI.** HARUS sama dengan `attachmentFolderId` di `gate.config.json` — jika beda, upload lampiran akan GAGAL dengan error "Attachment folder mismatch". (Lihat §13.8) |
| `FIRESTORE_PROJECT_ID` | ❌ Opsional | ID project Firebase untuk Firestore (cache & sinkronisasi cross-device). Jika tidak diisi, Firestore dilewatkan secara diam-diam — login tetap berjalan, hanya sync cross-device yang tidak aktif. (Lihat §13.7) |
| `FIRESTORE_DATABASE_ID` | ❌ Opsional | ID database Firestore. Hanya dibutuhkan jika `FIRESTORE_PROJECT_ID` diisi. |
| `FEISHU_APP_ID` | ❌ Opsional | App ID Feishu untuk notifikasi. Hanya dibutuhkan jika fitur notifikasi Feishu diaktifkan. |
| `FEISHU_APP_SECRET` | ❌ Opsional | App Secret Feishu. |

4. Klik **Deploy** (Terapkan) → **New deployment** (Penerapan Baru):
   - Klik ikon ⚙️ → pilih **Web app** (Aplikasi Web)
   - **Description:** isi bebas (misal "GATE Webhook v3.18.1")
   - **Execute as** (Jalankan sebagai): **Me** (Saya) — ⚠️ HARUS pilih "Me", artinya webhook berjalan atas nama akun yang deploy
   - **Who has access** (Yang memiliki akses): **Anyone** (Siapa saja) — ⚠️ WAJIB pilih "Anyone", karena frontend memanggil webhook dari browser user
5. Klik **Deploy** → izinkan akses (otorisasi) → salin **Web App URL** yang berakhiran `/exec`

#### 13.2.2 Update Versi Webhook (URL Tetap Sama)

Untuk update kode tanpa mengubah URL webhook:
1. Buka Apps Script → edit kode
2. Klik **Deploy** → **Manage deployments** (Kelola penerapan)
3. Klik ikon ✏️ (Edit) pada deployment yang aktif → **Version** → pilih **New version**
4. Klik **Deploy**

> ✅ **URL `/exec` TIDAK BERUBAH** saat Anda update versi (edit deployment yang sama). URL hanya berubah jika Anda membuat deployment BARU.

---

### 13.3 Login Pertama Kali & Super Admin

#### 13.3.1 Membuat Akun Super Admin Pertama

Ada dua cara membuat akun super admin pertama:

**Cara 1: Auto-bootstrap (direkomendasikan)**
1. Di tab **Users** spreadsheet, isi satu baris:
   - `Email`: `finance.geotekindo@gmail.com` (atau email Anda)
   - `Password`: **KOSONGKAN** (biarkan sel kosong)
   - `Role`: `ADMIN`
   - `Nama`: isi nama lengkap
   - `Project`: `ALL`
2. Buka aplikasi GATE → login dengan email tersebut dan **password default**:
   - Untuk super admin (email `finance.geotekindo@gmail.com`): `1sampai8`
   - Untuk user biasa: `GEOTEKINDO!`
3. Setelah login berhasil, password otomatis di-hash SHA-256 dan disimpan ke spreadsheet. Flag `must_change_password` juga otomatis di-set `true` sehingga user diminta ganti password di login berikutnya.

**Cara 2: Manual hash**
1. Generate hash SHA-256 dari `email:password` (lowercase)
2. Tempel hash 64 karakter ke kolom `Password` di tab Users

#### 13.3.2 Apa itu `runMigrationNow`?

`runMigrationNow` adalah fungsi satu-kali yang dijalankan **manual dari editor Apps Script** untuk **meng-upgrade password plaintext menjadi hash SHA-256**.

- **Fungsi:** Membaca semua baris di tab Users, dan untuk setiap password yang masih plaintext (bukan 64 hex), menghitung hash SHA-256 dan menulisnya kembali ke sel.
- **Idempoten:** Aman dijalankan berulang kali — baris yang sudah ber-hash akan dilewati.
- **Kapan butuh:** Hanya jika Anda meng-upgrade dari versi GATE lama (sebelum v3.12) yang masih pakai password plaintext. Untuk deploy baru, Anda tidak perlu menjalankannya karena auto-bootstrap sudah menangani.

Cara menjalankan:
1. Buka Apps Script editor
2. Di dropdown fungsi (bagian atas), pilih `runMigrationNow`
3. Klik ▶️ Run
4. Lihat hasil di **Execution log**

---

### 13.4 Build Frontend Sendiri (Per-Site Configuration)

> ⚠️ **PENTING:** Mulai v3.18.0, semua konfigurasi per-site (webhook URL, secret, nama app, warna, folder lampiran) disimpan di **SATU file**: `gate.config.json`. File ini di-repo sebagai **template dengan placeholder** (`REPLACE_ME`). Jika Anda build langsung tanpa mengisi, build akan **GAGAL** — ini disengaja untuk mencegah site baru diam-diam mengirim data ke endpoint orang lain.

#### 13.4.1 Cara 1: File Override Lokal (Direkomendasikan)

Buat file `gate.config.local.json` di root repo (file ini **tidak akan masuk Git** karena sudah di-`.gitignore`). Isi dengan nilai asli site Anda:

```json
{
  "siteId": "namasite-anda",
  "appName": "GATE - Site Anda",
  "appShortName": "GATE",
  "appTitle": "GATE - Approval Tracking Expenses",
  "webhookUrl": "https://script.google.com/macros/s/DEPLOYMENT_ID_ANDA/exec",
  "webhookSecret": "shared_secret_anda_yang_panjang",
  "attachmentFolderId": "ID_FOLDER_DRIVE_ANDA",
  "spreadsheetId": "ID_SPREADSHEET_ANDA",
  "deployBase": "./",
  "themeColor": "#00204A",
  "backgroundColor": "#00204A",
  "firebase": null
}
```

File ini **selalu diprioritaskan** di atas `gate.config.json` jika ada. Template `gate.config.json` di repo tetap bersih dengan placeholder — nilai asli Anda (secret, webhook URL, folder ID) tidak pernah ter-push ke Git.

> ✅ **Aturan penting:** `gate.config.json` di repo adalah **template placeholder** (`REPLACE_ME`). Jangan edit file itu dengan nilai asli — selalu pakai `gate.config.local.json` untuk build lokal.

> 📌 **Tentang `spreadsheetId` (opsional / disarankan):** Field ini hanya dipakai **frontend untuk fallback** (link "buka spreadsheet" di Dashboard + pembacaan gviz cadangan). **Webhook response tetap menjadi sumber kebenaran.** Jika dikosongkan: fallback dinonaktifkan (tidak akan pernah membaca sheet orang lain). Isi dengan ID spreadsheet Anda sendiri (bagian tengah URL `/d/<ID>/edit`). Tidak mengisi tidak akan merusak aplikasi, tapi tombol "buka spreadsheet" di Dashboard dan beberapa pembacaan fallback akan tidak berfungsi — **disarankan diisi untuk semua site.**

#### 13.4.2 Cara 2: GitHub Actions (Repository Variables & Secrets)

Untuk deploy otomatis via GitHub Pages, gunakan repository variables dan secrets — build akan merender `gate.config.json` dari nilai-nilai ini SEBELUM menjalankan `npm run build`.

**Repository Variables** (Settings → Secrets and variables → Actions → Variables):
- `GATE_SITE_ID` — ID site (misal "geotekindo")
- `GATE_APP_NAME` — Nama app lengkap
- `GATE_APP_SHORT_NAME` — Nama pendek (untuk icon home screen)
- `GATE_APP_TITLE` — Title browser
- `GATE_WEBHOOK_URL` — URL webhook Apps Script /exec
- `GATE_ATTACHMENT_FOLDER_ID` — ID folder Google Drive untuk lampiran (HARUS sama dengan `DRIVE_FOLDER_ID` di Script Properties)
- `GATE_SPREADSHEET_ID` — (Opsional) ID spreadsheet untuk link Dashboard dan fallback reads frontend. Sama nilai dengan `SPREADSHEET_ID` di Script Properties.

**Repository Secrets**:
- `GATE_WEBHOOK_SECRET` — Shared secret (cocok dengan `GATE_SHARED_SECRET` di Script Properties)
- `GATE_FIREBASE_JSON` — (Opsional) JSON konfigurasi Firebase

#### 13.4.3 Arti `deployBase` / `base`

`deployBase` menentukan **path dasar** tempat aplikasi di-host:

| Nilai | Kapan Pakai | Contoh URL |
|---|---|---|
| `./` | Deploy di root domain / Vercel / custom domain | `https://gate.example.com/` |
| `/nama-repo/` | Deploy di GitHub Pages (bukan user/org site) | `https://username.github.io/nama-repo/` |
| `/` | Deploy di root GitHub Pages (user/org site) | `https://username.github.io/` |

> ✅ Workflow `deploy-pages.yml` otomatis menghitung `deployBase` dari nama repo — Anda tidak perlu mengaturnya manual untuk GitHub Pages.

---

### 13.5 Deploy ke GitHub Pages

1. **Push repo ke GitHub** (private atau public)
2. **Set Variables & Secrets** (lihat §13.4.2)
3. **Aktifkan Pages:**
   - Settings → Pages
   - **Source:** pilih **GitHub Actions** (bukan "Deploy from a branch")
4. **Trigger deploy:** push ke branch `main` (atau jalankan manual via Actions → Deploy GATE to GitHub Pages → Run workflow)
5. Setelah selesai, site Anda tersedia di `https://<username>.github.io/<repo>/`

#### Hal-hal yang perlu diketahui:

- **Deep link (404):** GitHub Pages tidak mendukung rewrite server-side. Aplikasi ini menangani dengan menyalin `index.html` menjadi `404.html` pada saat build — jadi jika user membuka link dalam seperti `/transactions/123`, Pages akan menampilkan `404.html` (yang isinya sama dengan app), lalu JavaScript akan meroute ke halaman yang benar. ✅ **Sudah otomatis.**
- **`_redirects` dan `vercel.json` TIDAK BERFUNGSI di GitHub Pages.** File-file itu hanya untuk Netlify / Vercel. Di Pages, deep link hanya lewat mekanisme `404.html` di atas.
- **`.nojekyll`:** File `public/.nojekyll` sudah ada — ini memberitahu GitHub Pages untuk tidak memproses file dengan Jekyll (agar folder yang dimulai dengan `_` tidak diabaikan).
- **Free plan:** GitHub Pages di repositori **private** membutuhkan paket Pro/Team/Enterprise. Repo publik bisa pakai Pages secara gratis.

---

### 13.6 PWA — Instal ke Home Screen

GATE adalah **Progressive Web App (PWA)** yang bisa diinstal ke layar utama ponsel seperti app native.

| Platform | Cara Instal |
|---|---|
| **Android (Chrome)** | Saat pertama kali membuka app, akan muncul **banner "Install app"** satu-ketuk. Tekan "Install" → app muncul di home screen. |
| **iPhone / iPad (Safari)** | **TIDAK ada prompt otomatis.** User harus manual: tekan tombol **Share** (kotak dengan panah ke atas) → gulir ke bawah → pilih **"Add to Home Screen"** (Tambah ke Layar Utama) → Add. |
| **Desktop Chrome / Edge** | Tombol install muncul di kanan address bar. |

> 💡 **Tips untuk iOS:** Aplikasi akan menampilkan hint panduan khusus untuk user iOS agar tahu cara "Add to Home Screen". Hint ini hanya muncul sekali per versi.

---

### 13.7 Firestore (Cache & Sinkronisasi)

Firestore adalah **cache opsional** untuk sinkronisasi cross-device dan real-time updates. **BUKAN sumber kebenaran data** — sumber kebenaran tetap Google Sheets via webhook.

#### Hal-hal KRITIS yang harus diketahui:

1. **Firestore TIDAK wajib.** Aplikasi bisa berjalan normal tanpa Firestore. Jika `firebase: null` di config (default), semua fitur inti (login, input transaksi, approval) tetap berjalan — hanya fitur sinkronisasi real-time cross-device yang tidak aktif.

2. **⚠️ JIKA TIDAK DIKONFIGURASI, FIRESTORE "DIAM-DIAM" DILEWATKAN — TIDAK ADA ERROR.**
   - Login TETAP BERHASIL (session disimpan di Apps Script native storage).
   - Tidak ada pesan error di UI yang bisa dilihat admin.
   - Bahaya: admin mengira Firestore berjalan padahal tidak, sehingga fitur cross-device sync tidak bekerja tanpa ada yang menyadari.
   - **Cara memverifikasi Firestore berfungsi:** Login dari dua perangkat berbeda dengan akun sama → buka Pengaturan → card "Sesi Aktif" → kedua perangkat harus muncul. Jika hanya muncul satu perangkat, Firestore tidak terkonfigurasi benar.

3. **⚠️ JANGAN PERNAH mengarahkan `FIRESTORE_PROJECT_ID` ke project milik site / perusahaan lain.** Setiap site harus punya project Firebase sendiri. Berbagi project Firestore antar site berarti data user dan session site A bisa diakses oleh site B.

4. **Cara menonaktifkan Firestore dengan aman:** Set `firebase: null` di `gate.config.json`. Ini adalah default deployment yang valid.

---

### 13.8 Folder Lampiran Google Drive

> ⚠️ **PENTING SEKURITAS:** Setiap site **WAJIB** menggunakan folder Drive SENDIRI untuk lampiran transaksi. Jangan pernah berbagi folder Drive antar site yang berbeda perusahaan.

#### 13.8.1 Dua Tempat Konfigurasi — HARUS SAMA

Sejak v3.18.1, ID folder lampiran dikonfigurasi di **dua tempat** dan **keduanya HARUS bernilai sama**:

| Tempat | Dimana | Keterangan |
|---|---|---|
| **Frontend** | `attachmentFolderId` di `gate.config.json` (atau `gate.config.local.json`) | Build-time gate — jika masih `REPLACE_ME`, build GAGAL. |
| **Backend** | `DRIVE_FOLDER_ID` di Script Properties Apps Script | Server-side validation — jika client kirim folderId yang berbeda, upload DITOLAK dengan error jelas. |

**Kenapa dua tempat?** Ini adalah lapisan keamanan ganda:
- Frontend memastikan Anda tidak lupa set folder ID (build gagal jika placeholder).
- Backend memastikan client tidak bisa memaksa upload ke folder lain (misal folder site lain).

#### 13.8.2 Jika Tidak Sama — Apa yang Terjadi?

Jika `attachmentFolderId` di frontend **berbeda** dengan `DRIVE_FOLDER_ID` di backend:
- Upload lampiran akan **GAGAL** dengan pesan error yang jelas: *"Attachment folder mismatch"*.
- Transaksi tetap bisa disimpan (data transaksi tidak hilang), hanya lampiran yang tidak terupload.
- Ini disengaja — **lebih baik gagal dengan jelas daripada diam-diam upload ke folder salah**.

#### 13.8.3 Langkah Setup

1. Buat folder di Google Drive akun site Anda sendiri (misal "GATE Attachments - Site X")
2. Copy ID folder dari URL (bagian setelah `folders/`)
3. Masukkan ke `attachmentFolderId` di `gate.config.local.json` (atau `gate.config.json` jika build via Actions)
4. Masukkan nilai **SAMA PERSIS** ke `DRIVE_FOLDER_ID` di Script Properties Apps Script
5. Test: upload satu lampiran dari aplikasi → cek apakah file muncul di folder Drive Anda

> ✅ **Tips:** Jika upload gagal dengan pesan "Attachment folder mismatch", berarti kedua nilai tidak cocok. Periksa kembali `attachmentFolderId` di config frontend dan `DRIVE_FOLDER_ID` di Script Properties — pastikan sama persis (tidak ada spasi, tidak ada karakter tambahan).

---

### 13.9 Troubleshooting

| Masalah | Cara Cek | Solusi |
|---|---|---|
| **Webhook 404** | Buka URL webhook langsung di browser — jika muncul "Script function not found" atau halaman error, URL salah | Pastikan URL berakhiran `/exec` dan deployment sudah di-publish dengan benar. Cek juga deployment ID-nya. |
| **Webhook 403 (Forbidden)** | Cek "Who has access" di deployment settings | Harus diset ke **"Anyone"**. Jika sudah "Anyone" tapi masih 403, coba buat deployment baru (bukan edit yang lama). |
| **CORS error** | Buka DevTools → Console / Network → lihat error CORS | CORS error biasanya berarti webhook URL salah / tidak merespons. Cek: (1) URL tepat, (2) deployment sukses, (3) tidak ada error eksekusi. Coba buka URL webhook langsung di tab baru. |
| **Login gagal tanpa pesan jelas** | Buka DevTools → Network → klik request login → lihat response | Cek apakah response `success: false` dengan `error` tertentu. Atau cek execution log di Apps Script. |
| **Eksekusi webhook error / timeout** | Apps Script → **Executions** (di sidebar kiri) | Lihat baris mana yang error. Batas eksekusi Apps Script adalah **6 menit** per eksekusi. Jika transaksi sangat banyak, operasi baca/tulis besar bisa timeout — coba operasi yang lebih kecil. |
| **Quota Apps Script habis** | Apps Script → Executions → lihat ada error "Service invoked too many times" | Ada batas kuota harian (baca/tulis sheet, Drive API, UrlFetch). Tunggu sampai kuota reset ( tengah malam waktu Pacific). |
| **Lampiran tidak terupload (error "Attachment folder mismatch")** | Buka DevTools → Network → lihat response upload | Berarti `attachmentFolderId` di config frontend **tidak sama** dengan `DRIVE_FOLDER_ID` di Script Properties. Pastikan kedua nilai SAMA PERSIS. (Lihat §13.8) |
| **Lampiran tidak terupload (error lain)** | Cek `DRIVE_FOLDER_ID` di Script Properties dan pastikan akun yang deploy punya akses ke folder itu | Jika folder ID salah atau tidak ada izin, webhook akan return error jelas. Pastikan folder ada dan akun deploy punya izin edit. |
| **Error: "SPREADSHEET_ID Script Property wajib diisi"** | Webhook menolak request dengan pesan ini | Berarti `SPREADSHEET_ID` tidak diset di Script Properties dan script berjalan sebagai standalone (tidak terikat spreadsheet). Cara perbaiki: (1) Buka Apps Script → Project Settings → Script Properties → tambah `SPREADSHEET_ID` dengan ID spreadsheet Anda, ATAU (2) Jika Anda deploy dari spreadsheet (Extensions → Apps Script), pastikan script terikat ke spreadsheet yang benar. |
| **Sinkronisasi cross-device tidak jalan** | Login dari dua device → Pengaturan → Sesi Aktif. Jika hanya muncul 1 device, Firestore tidak berfungsi. | Cek `FIRESTORE_PROJECT_ID` dan `FIRESTORE_DATABASE_ID` di Script Properties. Pastikan project Firebase Anda sendiri. Ingat: **Firestore yang gagal TIDAK menampilkan error di UI** — ini normal, bukan bug. |

---

## 14. Keamanan

### 14.1 Daftar Temuan Keamanan

| # | Temuan | Severity | Status | Versi Fix |
|---|---|---|---|---|
| 1 | Users sheet bisa dibaca publik via Gviz (zero-auth) | P0 | ✅ Fixed (webhook-first, Gviz fallback only) | v3.11.1 |
| 2 | Firestore rules masih permissive | P1 | ✅ Updated with RBAC | v3.9.0 |
| 3 | SUPER_ADMIN_EMAIL backdoor hardcoded | P0 | ✅ Removed from auth flow | v3.9.0 |
| 4 | Hardcoded spreadsheet ID & folder ID | P1 | ✅ Script Properties + fallback | v3.9.0 |
| 5 | authKey disimpan di localStorage | P1 | ⚠️ Known — XSS risk | - |
| 6 | Role normalization pakai indexOf (substring risk) | P2 | ⚠️ Known — admin-controlled role names | - |
| 7 | Self-approval possible | P0 | ✅ checkSelfApproval() added | v3.10.0 |
| 8 | Client-trusted running balance | P0 | ✅ Server-side recomputeBalance() | v3.10.0 |
| 9 | Password field plaintext di user form | P1 | ✅ type="password" + eye toggle | v3.11.1 |
| 10 | onUserUpdated callback tidak ter-wiring | P1 | ✅ Wired di App.tsx | v3.11.0 |
| 11 | Per-user rate limiting login | P1 | ✅ 10/10min per email | v3.9.0 |
| 12 | Modal tidak bisa close dengan ESC/backdrop | P2 | ✅ ESC + backdrop close | v3.11.0 |
| 13 | Session tidak pernah expire (permanen) | P1 | ✅ Fixed — TTL 12 jam, non-sliding | v3.18.6 |
| 14 | authKey + email bisa impersonate user mana saja | P0 | ✅ Fixed — hanya session token yang valid | v3.18.6 |
| 15 | delete_transaction tidak dibatasi scope project | P1 | ✅ Fixed — project-scoped seperti action lain | v3.18.6 |

### 14.2 Praktik Aman yang Sudah Diterapkan

- ✅ Password di-hash SHA-256 (tidak plaintext)
- ✅ Shared secret untuk webhook auth
- ✅ Rate limiting login (per email)
- ✅ Idempotency key untuk semua write
- ✅ RBAC server-side di webhook
- ✅ Change password butuh verifikasi password lama
- ✅ Session TTL 12 jam (tidak permanen) — otomatis logout setelah 12 jam. Saat expired, user melihat pesan: "Sesi berakhir (12 jam), silakan login kembali" dan diarahkan ke halaman login.
- ✅ Tidak ada shortcut impersonasi via authKey + email — identitas hanya dari session token
- ✅ delete_transaction dibatasi scope project — tidak bisa cross-project delete

---

## 15. Operasional (Backup, Restore, & Log)

### 15.1 Instalasi Backup Otomatis

Backup harian **tidak diaktifkan otomatis** saat deploy — Anda harus menjalankan satu kali instalasi manual. Ini disengaja agar tidak membuat file di Drive Anda tanpa persetujuan eksplisit.

**Langkah instalasi:**
1. Buka Apps Script → pilih file `webhook.gs`
2. Di dropdown fungsi ( sebelah tombol ▶️ Run), pilih **`installDailyBackupTrigger`**
3. Klik **Run** (▶️)
4. Saat dialog authorization muncul → **Review permissions** → pilih akun Anda → **Allow**
5. Jika ada peringatan "Google hasn't verified this app" → **Advanced** → **Go to ... (unsafe)** → Allow

**Apa yang terjadi setelah instalasi:**
- Trigger harian dibuat pada pukul **02:00** setiap hari
- Trigger bersifat **idempoten**: jika Anda jalankan `installDailyBackupTrigger` berulang kali, tidak akan ada trigger ganda
- Untuk mematikan backup: buka Apps Script → menu **Edit** → **All your triggers** → hapus trigger `runDailyBackup`

> ⚠️ **Penting:** Backup berjalan di akun Google Anda sendiri. Sampai Anda jalankan instalasi di atas, **tidak ada backup** yang berjalan.

### 15.2 Output Backup & Retensi

Setiap malam pukul 02:00, sistem:
1. Membuat **salinan utuh spreadsheet** (semua sheet)
2. Menyimpannya di folder **`GATE Backups`** (folder terpisah dari folder lampiran — dibuat otomatis jika belum ada)
3. Memberi nama file dengan format: `GATE-Backup-YYYY-MM-DD.xlsx`
4. **Menghapus backup tertua** jika total melebihi **14 file** (retensi 14 hari / 2 minggu)

> 💡 **Catatan:** 14 hari adalah nilai trade-off — cukup untuk recovery dari kesalahan beberapa hari lalu, tapi tidak memakan kuota Drive berlebihan.

### 15.3 Tabel `Backup_Log`

Setiap backup (berhasil atau gagal) dicatat di sheet **`Backup_Log`** (dibuat otomatis jika belum ada):

| Kolom | Isi |
|---|---|
| `Timestamp` | Waktu backup dijalankan |
| `FileId` | ID file backup di Drive (jika berhasil) |
| `FileName` | Nama file backup |
| `SizeBytes` | Ukuran file dalam byte |
| `Status` | `SUCCESS` atau `ERROR` |
| `Message` | Pesan detail (error message jika gagal) |

**Jika Status = ERROR:**
1. Cek `Message` kolom untuk penyebabnya
2. Penyebab umum: kuota Drive penuh, folder dihapus, atau izin Apps Script dicabut
3. Perbaiki penyebabnya, lalu jalankan `runDailyBackup` secara manual dari Apps Script untuk memverifikasi

### 15.4 Restore Drill (Wajib Setiap Kuartal)

> ⚠️ **Aturan emas:** Backup yang belum pernah di-restore bukan backup — itu cuma harapan.

**Jalankan restore drill setiap 3 bulan sekali:**

1. Buka folder **`GATE Backups`** di Drive
2. Pilih backup dari 1–2 hari yang lalu (buka file)
3. Buka sheet **db** → hitung jumlah baris transaksi bulan ini
4. Buka sheet **CashOnHand** → catat saldo akhir project aktif
5. Bandingkan dengan spreadsheet utama Anda — angka harus cocok
6. Di sheet **`Backup_Log`**, tambahkan catatan di kolom `Message` baris backup yang Anda test: *"Restore drill OK — [tanggal drill]"*

**Jika angka tidak cocok:** jangan panik — backup adalah snapshot di waktu tertentu. Bandingkan dengan kondisi pada saat backup dibuat (bukan hari ini).

### 15.5 Tabel `Error_Log`

Sheet **`Error_Log`** mencatat **exception (kecelakaan) backend** yang tidak tertangani — yaitu error yang membuat webhook berhenti bekerja dan tidak bisa mengembalikan response normal. Dibuat otomatis jika belum ada.

| Kolom | Isi |
|---|---|
| `Timestamp` | Waktu error terjadi |
| `Version` | Versi backend saat itu |
| `Action` | Action webhook yang gagal (misal `save_transaction`, `login`) |
| `UserEmail` | Email user yang sedang login saat error |
| `Message` | Pesan error |
| `Stack` | Stack trace (dipotong max 500 karakter) |

**Apa yang dicatat:**
- JSON payload yang tidak bisa di-parse
- Spreadsheet tidak bisa dibuka / tidak ditemukan
- Exception yang tidak tertangani (unhandled error)

**Apa yang TIDAK dicatat (dan alasannya):**
- Salah password / login gagal
- Izin ditolak (tidak punya akses ke project ini)
- Session expired
- Validasi input salah (format tanggal, amount negatif, dll)
- Penolakan aturan bisnis (self-approval, melebihi batas, dll)

> 💡 **Alasan:** Error di atas **sudah langsung ditampilkan ke user di layar** pada saat terjadi. Jika semuanya ditulis ke log, crash yang sebenarnya penting akan tertimbun di antara ratusan baris "salah password" — jadi kita sengaja hanya catat hal yang user tidak bisa lihat sendiri.

**Saat melaporkan bug:**
- Sebutkan **waktu error** (tanggal + jam)
- Sebutkan **baris mana** di `Error_Log` yang berkaitan
- Jika user melihat pesan error di layar tapi Error_Log kosong — itu normal, berarti errornya termasuk kategori "tidak dicatat" di atas
- Tanpa info ini, debugging jadi tebakan — dengan `Error_Log`, penyebab crash biasanya ketemu dalam 5 menit

### 15.6 Catatan Kapasitas Drive

- Setiap backup adalah salinan spreadsheet utuh — ukuran biasanya 50–200 KB
- 14 backup = ~1–3 MB total (sangat kecil dibandingkan kuota Drive)
- File backup masuk ke **Recycle Bin** saat dihapus otomatis oleh retensi — Recycle Bin juga pakai kuota
- Jika kuota Drive hampir penuh: pertimbangkan turunkan retensi atau pindahkan backup ke akun Drive terpisah

---

## 16. Troubleshooting

### 16.1 Tidak Bisa Login

**Gejala:** "Email atau kata sandi salah."

**Cek:**
1. Apakah password di Users sheet sudah di-hash? (harus 64 karakter hex)
   - Jika belum: jalankan `runMigrationNow`
2. Apakah webhook URL sudah benar dan ter-deploy versi terbaru?
3. Apakah status user "active"?
4. Apakah kena rate limit? (tunggu 10 menit)

### 16.2 "Webhook belum terhubung" / Tampilan MAINTENANCE di Browser Baru & Incognito

**Gejala:** Halaman login menampilkan status `MAINTENANCE`, atau muncul pesan error "Webhook belum terhubung" saat mencoba login di browser baru, tab incognito, atau perangkat lain.

**Penyebab & Solusi (v3.13.0+):**
- **Sistem Baru (Otomatis)**: Di v3.13.0+, webhook URL dan authKey disinkronisasikan ke Firestore `system_config/google_workspace`. Begitu Super Admin menghubungkan webhook sekali dari menu Pengaturan di perangkat manapun, seluruh browser dan tab incognito akan otomatis membaca endpoint tersebut dan menampilkan status `LIVE` dalam hitungan detik.
- **Jika masih MAINTENANCE**:
  1. Pastikan Super Admin sudah login di salah satu perangkat dan telah menyimpan Webhook URL + Auth Key di Pengaturan (`App.tsx`).
  2. Periksa apakah aturan Firestore (`firestore.rules`) telah di-deploy (mengizinkan read pada `system_config`).
  3. Cek koneksi internet untuk memastikan perangkat dapat mengakses Firestore.
  4. Bila perlu, Super Admin dapat mengklik tombol "Simpan & Hubungkan" ulang di tab Pengaturan untuk mentrigger self-healing push ke cloud.

### 16.3 Transaksi Tidak Muncul

**Gejala:** Transaksi yang dibuat tidak muncul di list.

**Cek:**
1. Apakah filter sesuai? (status, tanggal, proyek)
2. Cek Execution log webhook apakah ada error
3. Cek sheet DB apakah baris sudah masuk

### 16.4 Idempotency Error

**Gejala:** "Transaksi dengan idempotency key ini sudah ada."

**Solusi:** Refresh halaman atau generate idempotency key baru.

---

## 17. Changelog

Untuk changelog lengkap, lihat file **[CHANGELOG.md](./CHANGELOG.md)** di repo.

### Ringkasan Versi

| Versi | Tanggal | Perubahan Utama |
|---|---|---|
| **v3.15.8** | Okt 2026 | **Auto-Force-Refresh (FIX-4)**: `VersionCheckBanner.tsx` kini **otomatis reload sekali** saat versi baru terdeteksi di `/version.json` — perangkat yang masih menjalankan bundle lama ter-update otomatis begitu mengakses aplikasi, tanpa klik manual. Keputusan dimurnikan di fungsi murni `decideVersionAction()` + guard `sessionStorage gate_auto_reloaded_<versi>` (maksimal satu auto-reload per tab per versi; bila sesudah reload masih di bundle lama → fallback banner manual, tidak pernah reload berulang); reload hanya bila guard tersimpan; versi tak dikenal / rollback tidak pernah memicu reload. Banner dismissible tetap sebagai fallback; `vercel.json` & hashed assets tidak diubah. **Migrasi sekali waktu**: perangkat di v3.15.7 masih butuh satu refresh manual terakhir (Ctrl+Shift+R / Reset Cache Lokal → Muat Ulang); mulai v3.15.8 pembaruan menyebar otomatis. **Panel Versi & Kesegaran Data (B)**: kartu baru di Pengaturan (di bawah Sesi Aktif) menampilkan **Versi Aplikasi**, **Waktu Build**, **Sinkronisasi Terakhir**, dan **Sumber Data** + tombol **Periksa Sekarang** (cek versi manual; bila ada versi baru, alur auto-refresh FIX-4 mengambil alih). Murni display — tidak mengubah jalur data apa pun. Verifikasi 69/69 PASS (`scripts/verify-dana-masuk-fix.ts`). |
| **v3.15.7** | Okt 2026 | **Lapisan Rekonsiliasi Data Anti-Flicker (FIX-1) + Fix A Dana Masuk Dashboard Utama + Kunci Akses Departemen Summary View (FIX-2)**: arbiter tunggal `dataReconciler.ts` — isi data sama = tidak re-render, respons telat dari fetch lebih lama dibuang (stempel `Date.now()` saat fetch mulai), mutasi user selalu menang; semua jalur sync kini membawa `{ items, stamp }` (bentuk event lama tetap kompatibel); Google Spreadsheet tetap satu-satunya sumber kebenaran, cache lokal hanya placeholder layar pertama. Plus: `scopedCashOnHandTransfers` dashboard utama memakai jalur kepemilikan (PIC / `createdBy` / owned-dept) dan normalisasi `DEPT_NOISE_CHARS`; **FIX-2** `SummaryInquiryView` memakai predikat yang identik dengan dashboard utama — kesetaraan ketat `normalizeDepartmentName` (kebocoran fuzzy `DRIVER` ≠ `PROJECT DIRECTOR DRIVER`) + kepemilikan PIC/`createdBy` + pengecualian top-up kas proyek umum, dan akses penuh untuk semua role non-MAKER (OPERATOR tidak lagi dibatasi di layar Summary); `version.ts` dibersihkan ke `v3.15.7`; verifikasi 51/51 PASS (`scripts/verify-dana-masuk-fix.ts`). |
| **v3.15.6** | Okt 2026 | **Perbaikan Dana Masuk Rp 0 di Layar Cash on Hand Departemen**: `visibleEntries` di `DeptCashOnHandDashboard.tsx` mendapat jalur kepemilikan — entri tampil bila departemen cocok (via `normalizeDepartmentName`), **atau** PIC = nama user, **atau** departemen dimiliki user lewat transaksi `createdBy`-nya; MAKER yang mencatat dropping kas ke departemen lain tidak lagi melihat Total Transfer Rp 0. |
| **v3.15.5** | Okt 2026 | **Restorasi Penuh GateSplashScreen Tanpa Bug Hang**: mengaktifkan kembali *splash screen* kebanggaan GATE (`isGateOpening = true`, durasi animasi *shining beam* `1.8s` + *fade-out* `350ms`, teks `"Memverifikasi Akun..."`) saat *startup* & *login*, dengan penguncian `onFinishRef = useRef(onFinish)` sehingga *re-render* latar belakang `App.tsx` tidak pernah me-reset progres dan layar selalu selesai mulus dalam 1,8 detik. Lihat [Section 22](#22-v3154--v3155--percepatan-akses-mobile--perbaikan-hang-splash-screen-memverifikasi-akun). |
| **v3.15.4** | Okt 2026 | **Percepatan Akses Mobile & Perbaikan Hang "Memverifikasi Akun..."**: memperbaiki *bug* reset `useEffect` di `GateSplashScreen.tsx`; memangkas ukuran `logoData.ts` + `public/logogate.png` sebesar **>5,1 MB (90%+)**; menunda *auto-sync* 4 tab Google Sheet hingga sesudah login agar tidak menyumbat antrean Apps Script saat proses masuk; menambahkan *timeout* `AbortController` 6,5 detik pada login & 2–2,5 detik pada Firestore. Lihat [Section 22](#22-v3154--v3155--percepatan-akses-mobile--perbaikan-hang-splash-screen-memverifikasi-akun). |
| **v3.15.3** | Okt 2026 | **Simplifikasi Scan Kamera (FairScan Magnetic Snap + Auto White Paper & True Color)**: penghapusan tahap manual pilih kontras/slider; begitu 4 titik sudut selesai disesuaikan (dengan *live magnetic corner snapping* & *2.5x Loupe*), sistem otomatis menaikkan *brightness*, melunakkan kontras bayangan sehingga kertas putih terlihat putih bersih, tulisan tetap nyata, dan warna asli (stempel/logo/tanda tangan) tetap terlihat warna, lalu langsung menghasilkan PDF. Lihat [Section 21](#21-v3153--simplifikasi-scan-kamera-fairscan-magnetic-snap--auto-white-paper-true-color). |
| **v3.15.2** | Okt 2026 | **Perbaikan Intent Mobile (`Scan Kamera` vs `Pilih File`)**: tombol **Scan Kamera** kini menggunakan `accept="image/*" capture="environment"` yang langsung meluncurkan **App Kamera HP** pada ketukan pertama lalu memuat foto ke `ReceiptScannerModal`; tombol **Pilih File** dihapus dari wildcard `image/*` agar langsung membuka **File Manager** tanpa memunculkan prompt akses App Kamera. Lihat [Section 20](#20-v3152--perbaikan-intent-mobile-scan-kamera-vs-pilih-file). |
| **v3.15.1** | Okt 2026 | **Tambah & Susulkan Lampiran Nota di Edit Transaksi (Mobile & Lintas Status)**: fitur **Upload File / Foto**, **Scan Kamera**, dan **Link Google Drive** langsung di dalam `EditTransactionModal.tsx`; tombol **Edit** & pintasan **Upload / Scan File** tersedia untuk semua status (`PENDING_SM`, `PENDING_PM`, `APPROVED`) di Mobile & Desktop; menambah/mengganti lampiran tanpa mengubah nominal uang **tidak mereset** status persetujuan (`PENDING_PM` / `APPROVED` tetap aman). Lihat [Section 19](#19-v3151--tambah--susulkan-lampiran-nota-di-edit-transaksi-mobile--lintas-status). |
| **v3.15.0** | Okt 2026 | **Audit UI/UX User-Centric & Penataan Kepadatan Tombol**: form input transaksi difokuskan ke 5 kolom inti + accordion pajak opsional; konsolidasi tombol di Header, Sidebar Footer, Kartu Proyek, Daftar Transaksi, Antrian Persetujuan, dan Pengaturan Admin. Lihat [Section 18](#18-v3150--audit-uiux-user-centric--penataan-kepadatan-tombol). |
| **v3.14.9** | Okt 2026 | **Dashboard Zero-Flicker Architecture**: state transaksi diinisialisasi langsung dari cache lokal (`getTransactions()`), single-flight sync ke Google Sheet saat muat awal, penghapusan polling 12 detik yang menyebabkan angka melompat. |
| **v3.14.8** | Okt 2026 | **Dashboard Recent Transactions (10 Terbaru)**: pengurutan eksplisit berdasarkan tanggal terbaru (`txDate` desc), `noUrut` desc, dan indeks baris sheet. |
| **v3.14.7** | Okt 2026 | **Webhook Canonical Migration & Multi-Layer Cache Self-Healing**: sanitasi URL duplikat/spasi (`sanitizeWebhookUrl`), pembersihan cache otomatis pra-bundle & tombol reset cache mandiri di halaman login. |
| **v3.14.6** | Okt 2026 | **Live Update Smoothing (SWR Pattern)**: caching hasil sinkronisasi di `localStorage` untuk mencegah kedipan visual saat pembaruan latar belakang. |
| **v3.14.5** | Okt 2026 | **Cleanup Audit (#13, #15, #16)**: penghapusan dependensi tak terpakai, pemindahan skrip logo ke `scripts/`, dan dokumentasi promosi otomatis ADMIN baris pertama. |
| **v3.14.4** | Okt 2026 | **Security Perimeter (4× MUST-FIX)**: penghapusan fallback Gviz tanpa autentikasi untuk sheet Users, pembersihan kolom PASSWORD dari respons baca, validasi token sesi server-side, dan pemaksaan `PENDING_SM` saat buat transaksi baru. |
| **v3.14.3** | Okt 2026 | **Security Hardening (3× P0) + Data Freshness Indicator**: perbaikan var-hoisting `update_transaction`, penghapusan fallback secret hardcoded, penguncian write `firestore.rules`, dan banner cek versi baru (`VersionCheckBanner.tsx`). |
| **v3.14.2** | Okt 2026 | **Webhook-Only Cleanup (penuntasan Methods 2+3 removal)**: dialog koneksi tinggal 1 metode (Webhook) — tab OAuth & Token Manual dihapus total; Cash on Hand (`cashOnHandService.ts`) migrasi penuh ke webhook (`init/get/add_cash_on_hand`) sehingga browser baru/incognito langsung membaca data tanpa OAuth; seluruh mesin OAuth dihapus dari `auth.ts` (`googleSignIn`, `googleSignInWithGis`, `connectWithManualToken`, `refreshGoogleAccessTokenSilently`, `loadGisScript`); pesan error "Gagal membaca spreadsheet" diganti dengan pesan netral webhook. **Tidak perlu redeploy Apps Script** (`webhook.gs` tidak berubah). |
| **v3.14.1** | Okt 2026 | **Canonical Webhook URL — URL produksi asli di-embed** sebagai fallback bawaan di `src/config/webhookConfig.ts`; browser/incognito/perangkat baru otomatis LIVE tanpa setup manual di Pengaturan. Hanya frontend; tanpa redeploy Apps Script. |
| **v3.14.0** | Okt 2026 | **Persistent Firestore Session + 2× P0 Closure**: sesi login persisten lintas perangkat (`users/{email}/sessions/{sessionId}`, token 64-hex, restore otomatis saat aplikasi dibuka, "Logout Semua Device", ganti sandi mencabut semua sesi); P0-1 `download_attachment` (preview bukti transaksi semua role tanpa OAuth); P0-2 `update_user` (ADMIN ubah profil/role/proyek user via webhook). Lihat [Section 17](#17-v3140--persistent-session--deployment). |
| **v3.13.3** | Okt 2026 | **Full English (Indonesian) Tax Labels**: Seluruh label pajak & biaya di Edit Transaksi & Voucher mengikuti pola `ENGLISH (INDONESIAN)` — `VAT (PPN)`, `WHT (PPh 23)`, `Tax Base (DPP)`, `Bank Charge (Biaya Transfer)`, `No NPWP (Tanpa NPWP)`; keterangan & tooltip sepenuhnya bahasa Inggris; pasal pajak (`PPh 23/21/4(2)`) tetap asli. |
| **v3.13.2** | Okt 2026 | **WHT & English Voucher Details**: Standarisasi label `WHT ({whtType})` di modal edit transaksi, perbaikan teks redundant `PPh PPh (WHT)` menjadi `WHT ({ayatPajak}) {rate}%` dinamis, konversi seluruh keterangan tambahan pajak & biaya voucher ke bahasa Inggris standar (`*Additional Tax & Fee Information:`, `Tax Base (DPP)`, `VAT (PPN)`, `Bank Charge`). |
| **v3.13.1** | Okt 2026 | **Canonical Permanent Webhook**: Eliminasi ketergantungan kuota harian Firestore, arsitektur Webhook Kanonikal bawaan (`src/config/webhookConfig.ts`), jaminan status **LIVE** permanen di incognito & perangkat baru, RBAC langsung aktif tanpa setup manual. |
| **v3.13.0** | Okt 2026 | **Cross-Device & Incognito Sync**: Sinkronisasi otomatis webhook URL & authKey via Firestore `system_config`, penyesuaian `firestore.rules`, self-healing push, perbaikan alignment status LIVE/MAINTENANCE login page ke posisi center sempurna. |
| **v3.12.15** | Okt 2026 | **Bank Charge & PPh 21 (2.5%)**: Dukungan biaya transfer/bank charge di Edit Transaksi & Catat Pengeluaran, pembuatan anak transaksi `_BC`, DPP persisten, formula net voucher `(DPP + PPN - PPh) + Bank Charge`. |
| **v3.12.14** | Okt 2026 | **QR Voucher Toggle**: Fitur Super Admin untuk mengaktifkan/menonaktifkan QR code pada modal voucher & cetak PDF. |
| **v3.12.13** | Okt 2026 | **Auto-reset Approval**: Transaksi non-PENDING yang diedit otomatis reset ke status `PENDING_SM` untuk approval ulang. |
| **v3.12.12** | Okt 2026 | **Revisi Pajak di Edit Transaksi**: Modifikasi PPN, WHT (PPh 23/21/4(2)), Tanpa NPWP dengan sinkronisasi anak transaksi `_VAT` & `_WHT`. |
| v3.11.1 | Okt 2026 | Security patch: Gviz→webhook authenticated reads, password field eye toggle |
| v3.11.0 | Okt 2026 | Phase 3 Frontend: onUserUpdated wired, modal ESC/backdrop, i18n user management |
| v3.10.0 | Okt 2026 | Phase 2 Data Integrity: server-side balance, self-approval block, webhook template cleanup |
| v3.9.0 | Okt 2026 | Phase 1 Security: webhook read actions, Firestore RBAC rules, remove backdoor, rate limiting |
| v3.8.21 | Okt 2026 | Default password reset + force change on first login |
| v3.8.20 | Okt 2026 | SHA-256 password hashing + webhook login |
| v3.8.x | Sep 2026 | Auto-sync Users sheet via Gviz, RBAC server-side |
| v3.7.x | Sep 2026 | React frontend + Firebase |
| v3.6.x | Ags 2026 | Google Apps Script web app (versi awal) |

---

## 18. v3.14.0 — Persistent Session & Deployment

### 18.1 Arsitektur Sesi Persisten

Sesi login kini disimpan di Firestore sehingga user tetap login setelah restart browser / pindah perangkat:

```
users/{encodeURIComponent(email)}/sessions/{sessionId}
  token        : string 64-hex (SHA-256 dari entropy UUID+time+random)
  deviceInfo   : { userAgent, timestamp }
  createdAt    : timestamp ISO
  lastActivity : timestamp ISO (di-refresh saat validateSessionToken)
  isActive     : boolean
```

- **Penulisan & pencabutan sesi dilakukan SERVER-SIDE** oleh `webhook.gs` melalui Firestore REST API v1 + OAuth token proyek (melewati security rules). Client tidak pernah menulis dokumen sesi.
- **Validasi otoritatif token** = action `validate_session` di webhook (bukan Firestore rules). Token 64-hex adalah kredensial; rules hanya pelapis tambahan.
- Alur **restore** saat aplikasi dibuka (`restoreSessionFromFirestore`):
  1. Fast path: sesi lokal (`gate_session_v314`) → validasi via webhook.
  2. Slow path: bila ada `gate_remembered_email` → query Firestore sesi `isActive=true` (lastActivity terbaru) → validasi tokennya via webhook → simpan ulang lokal.
- **Ganti kata sandi** (`change_password`) otomatis mencabut SEMUA sesi user → semua perangkat wajib login ulang; flow must-change-password me-reissue sesi baru setelah sandi diganti.
- Konfigurasi TIDAK hard-coded: Script Properties `FIRESTORE_PROJECT_ID` / `FIRESTORE_DATABASE_ID` meng-override fallback bawaan.

### 18.2 Deviasi Terdokumentasi dari Spec

1. **Action ke-5 `validate_session`** — spec menyebut 4 action POST, namun alur restore membutuhkan validasi otoritatif; ditambahkan sebagai action kelima (self-only).
2. **`firestore.rules` anonymous-read pada sesi** — aplikasi memakai akses Firestore ANONYMOUS (tanpa Firebase Auth per-user), sehingga `request.auth == null` di browser. Read diizinkan untuk anonymous agar restore pra-login berfungsi; write dibatasi owner/admin. Validasi sesungguhnya di webhook.
3. **Granularitas revoke** — `revokeUserSession` mencabut SEMUA sesi user target (per-user), sesuai fungsi backend di spec; UI "Logout Semua Device" memakai `revoke_all_user_sessions` (self).

### 18.3 Langkah Deployment (WAJIB untuk sesi persisten)

1. **Scope Firestore di Apps Script** — tambahkan pada `appsscript.json` (Project Settings → Show "appsscript.json" manifest file in editor):
   ```json
   "oauthScopes": [
     "https://www.googleapis.com/auth/script.external_request",
     "https://www.googleapis.com/auth/spreadsheets",
     "https://www.googleapis.com/auth/drive",
     "https://www.googleapis.com/auth/datastore"
   ]
   ```
   (tambah `datastore` ke daftar scope yang sudah ada; authorize ulang saat deploy).
2. **Script Properties** (opsional, override fallback): `FIRESTORE_PROJECT_ID`, `FIRESTORE_DATABASE_ID`.
3. Salin isi `webhook.gs` v3.14.0 ke Apps Script → **Deploy → Manage deployments → Edit → New version** (URL `/exec` yang sudah dipasang di GATE tetap berlaku bila deployment di-update, bukan dibuat baru).
4. Publish `firestore.rules` terbaru (Firebase Console → Firestore → Rules), pastikan blok `users/{userId}/sessions/{sessionId}` ikut ter-deploy.
5. Verifikasi: login dari dua perangkat → buka Pengaturan → card "Sesi Aktif" menampilkan kedua perangkat; klik "Logout Semua Device" → perangkat lain ter-logout saat refresh/aksi berikutnya.

### 18.4 Penutupan Gap P0 (Audit Methods 2+3 Removal)

| Gap | Solusi v3.14.0 |
|---|---|
| **P0-1 Attachment preview** (semua role tidak bisa lihat bukti transaksi setelah OAuth dihapus) | Action `download_attachment`: `DriveApp.getFileById` server-side, batas 20 MB, respons base64 → `fetchDriveFileBlobViaWebhook()` di `driveService.ts`; preview detail transaksi kini webhook-first + fallback OAuth. |
| **P0-2 User profile update** (Super Admin tidak bisa ubah role/proyek/nama user) | Action `update_user` ADMIN-only (role diverifikasi server-side): name/role/assignedProject/department/position/phone/status + `newPasswordHash` (divalidasi 64-hex) + `mustChangePassword` (kolom dibuat otomatis bila belum ada), tulis `Last_Updated` dengan atribusi aktor; frontend `updateUserProfileViaWebhook()` webhook-first + fallback legacy. |

---

## 19. v3.15.0 — Audit UI/UX User-Centric & Penataan Kepadatan Tombol

### 19.1 Kemudahan Input Transaksi (Fast & Focused Entry)
- **Fokus 5 Input Utama**: Form **Input Transaksi** kini memprioritaskan pengisian cepat untuk **Kode Proyek**, **Tanggal**, **Nominal (IDR)**, **Keterangan Pengeluaran**, dan **Bukti Nota**.
- **Panel Lipat Pajak & Biaya Admin (`+ Pajak & Biaya Admin (Opsional)`)**: Pengaturan PPN, PPh (23 / 21 / 4(2)), Pengali Tanpa NPWP, dan Biaya Admin Bank disimpan dalam panel *accordion* yang tertutup secara default agar form tidak penuh bagi penginput kas kecil harian, namun otomatis terbuka saat mengedit transaksi yang memiliki pajak atau menampilkan ringkasan nominal bersih saat aktif.
- **Unggah & Scan Nota Ringkas**: Area lampiran menyediakan 2 tombol aksi berdampingan: **Pilih File** (unggah langsung) dan **Buka Scanner & PDF Studio** (auto-crop, perspektif, dan konversi PDF A4/A5).

### 19.2 Hierarki & Kepadatan Tombol (Button Density Organization)
- **Top Header**: Disederhanakan menjadi 4 kontrol inti: indikator **Status Google/Sync**, **Pemilih Bahasa (ID/EN/ZH)**, tombol **Panduan (`?`)**, dan CTA utama **+ Input**.
- **Sidebar Footer Terpadu**: Menggabungkan informasi profil user, indikator koneksi Google Sheets, tombol **Tarik Sheet**, dan tombol ikon **Keluar** ke dalam satu kartu ringkas di bagian bawah sidebar.
- **Daftar Transaksi**:
  - **Bilah Filter & Ekspor Terpadu**: Filter Proyek, Filter Departemen, Pencarian, dan tombol ekspor (`Excel`, `CSV`, `Refresh`) disatukan dalam satu baris kontrol.
  - **Aksi Baris Kontekstual**: Setiap baris menampilkan tombol utama **`Lihat`** (membuka modal pratinjau 2-in-1 Voucher & Nota), didampingi tombol kontekstual sesuai peran (Setujui/Tolak untuk Approver, serta ikon Edit/Hapus).
- **Antrian Persetujuan (Approval)**:
  - Filter Tahap (Semua / Tahap 1 SM / Tahap 2 PM), dropdown Proyek, dan tombol **Pilih Semua** disatukan dalam satu bilah alat.
  - Menghapus duplikasi tombol pratinjau lampiran di tengah kartu; setiap kartu kini hanya memiliki satu baris aksi di bagian bawah: **Periksa Voucher & Nota**, **Tolak**, dan **Setujui**.
- **Pengaturan & Sinkronisasi Sheet (Admin)**:
  - Pintasan admin (*Kelola Pengguna*, *Setup Header Sheet*, dan *Toggle QR Voucher*) dikonsolidasikan dalam satu kartu **Administrasi & Konfigurasi**.
  - Halaman **Sinkronisasi Sheet** memisahkan tombol sinkronisasi utama (**Tarik dari Sheet**, **Tulis ke Sheet**) dari tombol utilitas pemeriksaan (**Tinjau Baris**, **Perbaiki No. Voucher**).

---

## 20. v3.15.1 — Tambah & Susulkan Lampiran Nota di Edit Transaksi (Mobile & Lintas Status)

### 20.1 Latar Belakang Masalah
Sebelumnya, pengguna di perangkat **Mobile** (maupun Desktop) tidak dapat menambahkan file foto/PDF lampiran nota melalui menu **Edit Transaksi** karena:
1. Komponen `EditTransactionModal.tsx` belum memiliki kontrol unggah file atau pemindai kamera (hanya tersedia saat input transaksi baru).
2. Tombol **Edit** dikunci begitu transaksi masuk ke tahap `PENDING_PM` atau `APPROVED`, sehingga pengguna tidak bisa menyusulkan foto nota fisik yang baru diterima setelah transaksi disetujui.

### 20.2 Solusi & Alur Penggunaan Baru
1. **Bagian "Lampiran Bukti / Nota" di `EditTransactionModal.tsx`**:
   - **Upload File / Foto**: Membuka pemilih file/kamera HP (`image/*,application/pdf`), mendukung unggah banyak file sekaligus.
   - **Scan Kamera**: Membuka `ReceiptScannerModal` untuk foto nota langsung dari kamera HP, memotong otomatis, dan menghasilkan PDF standar bernama `{cleanVoucher}_NOTA.pdf`.
   - **Link Google Drive (Opsional)**: Input URL manual tetap tersedia dan terisi otomatis dengan URL lampiran yang sudah ada.
2. **Dapat Menyusulkan Lampiran di Semua Status (`PENDING_SM`, `PENDING_PM`, `APPROVED`)**:
   - Seluruh pengguna internal (selain `VIEWER`) dapat menekan tombol **Edit** pada kartu transaksi mobile, tabel desktop, maupun tombol **Upload / Scan File** di dalam modal **Detail Transaksi**.
   - **Proteksi Status Persetujuan (`updateTransactionData`)**:
     - Jika perubahan **hanya** berupa penambahan/penggantian lampiran nota atau metadata non-finansial (No. Invoice, Vendor, Keterangan, Kategori), maka status `PENDING_PM` atau `APPROVED` beserta waktu & nama approver **tetap dipertahankan** (tidak kereset ke `PENDING_SM`).
     - Jika nominal finansial (`paidIdr`, `receivedIdr`, `ppnAmt`, `whtAmt`, `bankCharge`) diubah pada transaksi yang sudah lewat tahap awal, status otomatis direset ke `PENDING_SM` agar diverifikasi ulang.
3. **Sinkronisasi Otomatis ke Google Drive & Sheets**:
   - Saat menekan **Simpan Perubahan**, file baru disimpan ke cache lokal IndexedDB dan langsung diunggah ke Google Drive via action webhook `upload_attachment` (`uploadAttachmentsForTransaction`), lalu URL Drive diperbarui ke kolom `ATTACHMENT_URLS` & `ATTACHMENT_IDS` pada baris induk dan baris anak pajak (`_VAT`, `_WHT`, `_BC`).

---

## 21. v3.15.2 — Perbaikan Intent Mobile: Scan Kamera vs Pilih File

### 21.1 Penyebab Masalah di Perangkat Mobile (Android & iOS)
1. **Mengapa `Pilih File` memunculkan akses App Kamera?**
   - Pada versi sebelumnya, input `Pilih File` menggunakan `accept="image/*,application/pdf"`.
   - Di Android Chrome/WebView (`SelectFileDialog.java`), pencampuran `image/*` dan `application/pdf` dalam satu elemen `<input type="file">` membuat browser gagal menggunakan *Photo Picker* dan beralih ke *Intent Chooser* lama yang secara otomatis menyuntikkan intent `MediaStore.ACTION_IMAGE_CAPTURE` (sehingga memunculkan permintaan izin akses Kamera / opsi App Kamera).
2. **Mengapa `Scan Kamera` malah membuka Galeri, bukan App Kamera?**
   - Pada versi sebelumnya, input di dalam `ReceiptScannerModal.tsx` hanya menggunakan `<input type="file" accept="image/*" />` **tanpa** atribut `capture="environment"`.
   - Di Android 13+ dan iOS, `<input type="file" accept="image/*" />` tanpa `capture` selalu diarahkan ke **Photo Picker / Galeri Foto** (`ACTION_PICK_IMAGES`), bukan ke aplikasi Kamera.

### 21.2 Solusi di v3.15.2
1. **Tombol `Scan Kamera` (`accept="image/*" capture="environment"`)**:
   - Menekan tombol **Scan Kamera** di **Input Transaksi Baru** (`App.tsx`), **Edit Transaksi** (`EditTransactionModal.tsx`), **Detail Transaksi** (`AttachmentPreviewSection`), maupun di dalam **Receipt Scanner Studio** (`ReceiptScannerModal.tsx`) kini langsung memicu `<input type="file" accept="image/*" capture="environment" />`.
   - Sistem operasi ponsel langsung membuka **App Kamera belakang**. Setelah foto diambil, file otomatis diteruskan melalui prop `initialFile` ke `ReceiptScannerModal` untuk perataan 4 sudut (*Auto Deskew*), *Auto Contrast*, dan konversi *Auto PDF*.
2. **Tombol `Pilih File` (Tanpa Wildcard `image/*`)**:
   - Menggunakan `accept="application/pdf,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv"`.
   - Karena tidak mengandung wildcard `image/*` dan tanpa atribut `capture`, Android & iOS langsung membuka **File Manager / Dokumen** tanpa pernah meminta izin kamera atau menampilkan opsi App Kamera.

---

## 22. v3.15.3 — Simplifikasi Scan Kamera: FairScan Magnetic Snap & Auto White Paper True Color

### 22.1 Alur Cepat Tanpa Tahap Manual Kontras
- Sebelumnya, `ReceiptScannerModal.tsx` mengharuskan pengguna melewati 3 tahap (*1. Deskew 4-Dot → 2. Pilih Kontras/Brightness Manual → 3. Auto PDF*).
- Mulai **v3.15.3**, tahap manual pemilihan filter/kontras dihapus dan diotomatiskan sepenuhnya:
  1. **Tahap 1 — Sesuaikan 4 Sudut (`Magnetic Snap` Aktif)**:
     - Saat foto kamera dimuat, `autoDetectReceiptQuad` mendeteksi 4 sudut nota dan langsung menguncinya ke tepi kertas menggunakan `snapPointToEdge`.
     - Saat pengguna menggeser salah satu dari 4 titik sudut, **Live FairScan Magnetic Corner Snapping** secara aktif menarik titik ke sudut/tepi kertas terdekat (dengan indikator **`🧲 SNAP`** hijau pada kaca pembesar *2.5x Loupe*).
  2. **Otomatisasi Pasca 4-Dot (1-Klik)**:
     - Pengguna dapat langsung menekan **`Proses & Langsung Lampirkan PDF →`** (1-klik selesai dan kembali ke form) atau **`Preview PDF`** untuk melihat hasil dokumen PDF terlebih dahulu.

### 22.2 Algoritma Otomatis: Kertas Putih, Tulisan Nyata, Warna Tetap Terlihat Warna
- Fungsi `applyScanFilter` di `src/utils/imageScanner.ts` menggunakan **24×24 Local Paper Illumination Grid** (estimasi pencahayaan kertas lokal dengan *box-blur smoothing* 2-pass):
  - **Naik Brightness & Turunkan Kontras Bayangan**: Bayangan tangan/meja atau pencahayaan ruangan yang tidak merata pada kertas diangkat secara halus (*softened midtone gamma curve*) tanpa *clipping* kasar.
  - **Kertas Putih Terlihat Putih**: Area kertas (`normLum >= 0.78`) dinormalisasi menuju putih bersih (`236..255`) dan *color cast* kuning/abu-abu lampu ruangan dinetralkan.
  - **Tulisan Tetap Nyata**: Area tinta/tulisan (`normLum < 0.44`) dipertahankan kepekatannya agar huruf struk thermal maupun tulisan pulpen tetap tajam dan jelas terbaca.
  - **Warna Tetap Terlihat Warna**: Komponen kromatisitas RGB (`dr = r - lum`, `dg = g - lum`, `db = b - lum`) dipertahankan sepenuhnya dengan penguatan saturasi halus (`1.15x` pada area berwarna), sehingga cap stempel basah, tanda tangan biru, dan logo berwarna tetap tampil hidup di atas kertas putih.

---

## 23. v3.15.4 & v3.15.5 — Percepatan Akses Mobile & Perbaikan Hang Splash Screen "Memverifikasi Akun..."

### 23.1 Akar Masalah Hang di Perangkat Mobile
1. **Loop Reset pada `GateSplashScreen.tsx` (`"Memverifikasi Akun..."`)**:
   - Komponen `GateSplashScreen.tsx` menampilkan teks `"Memverifikasi Akun..."` dan sebelumnya memasukkan prop `onFinish` ke dalam *dependency array* `useEffect([minDurationMs, onFinish])`.
   - Karena `App.tsx` melewatkan fungsi *inline* `onFinish={() => setIsGateOpening(false)}`, setiap kali `App.tsx` mengalami *re-render* saat *startup* (dipicu oleh pembacaan *cloud workspace*, sinkronisasi proyek, transaksi, dll.), `useEffect` di `GateSplashScreen` terus-menerus membatalkan interval dan mengulang timer dari `0%`.
2. **Beban Unduhan Awal ~5,7 MB (`logoData.ts` + `public/logogate.png`) Tanpa Cache**:
   - File `src/constants/logoData.ts` menyimpan string Base64 mentah sebesar **3,45 MB** dan favicon `public/logogate.png` sebesar **2,23 MB**, ditambah skrip di `index.html` yang menghapus `CacheStorage` di setiap kunjungan. Pada jaringan seluler, peramban harus mengunduh ulang hampir 6 MB aset gambar di setiap pembukaan halaman.
3. **Antrean Ganda ke Google Apps Script Saat Login**:
   - Sebelum pengguna masuk, `App.tsx` dan `LoginPage.tsx` langsung menjalankan `autoSyncAllConnectedSheetData()` (4 request paralel ke Google Sheets/Webhook), sehingga saat pengguna menekan tombol **Masuk**, request `login` tertahan di belakang antrean pembacaan sheet.
4. **URL Akses AI Studio di Perangkat Mobile (`ais-dev` vs `ais-pre`)**:
   - Jika membuka tautan internal `https://ais-dev-...run.app` di ponsel, proxy Google AI Studio juga melakukan verifikasi akun sesi developer yang sering tertahan oleh pemblokiran *third-party cookie* di Safari/Chrome HP. Untuk akses di ponsel, gunakan **Shared App URL (`https://ais-pre-...run.app`)** atau deploy langsung ke Cloud Run / Vercel.

### 23.2 Solusi di v3.15.4 & v3.15.5
- **Splash Screen Orisinal Tetap Aktif & Bebas Hang (`isGateOpening = true` + `onFinishRef`)**:
  - Desain **GateSplashScreen** (`"Memverifikasi Akun..."`, animasi *shining light beam* `1.8s`, *ambient glow orbs*, dan *fade-out* `350ms`) tetap ditampilkan dengan utuh saat pertama kali membuka aplikasi maupun sesudah login.
  - Callback `onFinish` kini disimpan di dalam `useRef(onFinish)` (bukan di *dependency array* timer `useEffect`) ditambah *failsafe timer* (`minDurationMs + 600ms`), sehingga *re-render* `App.tsx` tidak pernah lagi me-*reset* progres dan splash screen dijamin selesai tepat waktu (**1,8 detik**).
- **Pemangkasan >5,1 MB Aset Logo**: `src/constants/logoData.ts` dikompresi dari **3,45 MB → 399 KB** dan `public/logogate.png` dari **2,23 MB → 173 KB** dengan tetap mempertahankan kualitas visual logo asli.
- **Penundaan Auto-Sync Pra-Login & Fast Timeout**: Sinkronisasi 4 sheet hanya dijalankan setelah pengguna terautentikasi (`currentUser !== null`), dan proses login dilengkapi `AbortController` timeout **6,5 detik** (serta **2–2,5 detik** untuk Firestore) agar tidak pernah menggantung di jaringan seluler.

---

## Lampiran

### A. HEADER_ALIASES Lengkap

Lihat `webhook.gs` baris 305-332 untuk daftar alias lengkap setiap kolom.

### B. Daftar Action Webhook Lengkap

Lihat §6.3 di atas.

### C. Referensi File Penting

| File | Fungsi |
|---|---|
| `webhook.gs` | Backend Apps Script (1500+ baris) |
| `src/services/passwordService.ts` | Auth + user management |
| `src/services/hashService.ts` | SHA-256 hashing client-side |
| `src/types/index.ts` | Type definitions |
| `src/components/App.tsx` | Main app container |
| `src/components/LoginPage.tsx` | Login page |
| `src/components/UserManagementDashboard.tsx` | User management |
| `firestore.rules` | Firestore security rules |
| `firebase-blueprint.json` | Firestore schema blueprint |
| `CHANGELOG.md` | Changelog |

---

*Dokumen ini dibuat untuk memudahkan handover antar AI dan sebagai panduan user. Selalu cross-check dengan kode terbaru di repo.*
