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
15. [Troubleshooting](#15-troubleshooting)
16. [Changelog](#16-changelog)
17. [v3.14.0 — Persistent Session & Deployment](#17-v3140--persistent-session--deployment)
18. [v3.15.0 — Audit UI/UX User-Centric & Penataan Kepadatan Tombol](#18-v3150--audit-uiux-user-centric--penataan-kepadatan-tombol)
19. [v3.15.1 — Tambah & Susulkan Lampiran Nota di Edit Transaksi (Mobile & Lintas Status)](#19-v3151--tambah--susulkan-lampiran-nota-di-edit-transaksi-mobile--lintas-status)
20. [v3.15.2 — Perbaikan Intent Mobile: Scan Kamera vs Pilih File](#20-v3152--perbaikan-intent-mobile-scan-kamera-vs-pilih-file)
21. [v3.15.3 — Simplifikasi Scan Kamera: FairScan Magnetic Snap & Auto White Paper True Color](#21-v3153--simplifikasi-scan-kamera-fairscan-magnetic-snap--auto-white-paper-true-color)
22. [v3.15.4 & v3.15.5 — Percepatan Akses Mobile & Perbaikan Hang Splash Screen "Memverifikasi Akun..."](#22-v3154--v3155--percepatan-akses-mobile--perbaikan-hang-splash-screen-memverifikasi-akun)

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
| **Frontend** | React 19 + TypeScript + Vite 8 | PWA dengan vite-plugin-pwa |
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
| `SPREADSHEET_ID` | ID spreadsheet target | `145OySGzPQff1HEM_xS3MCiNlPJZnB8EaEKDWOZHKQ1U` (fallback) |
| `DRIVE_FOLDER_ID` | ID folder Drive untuk lampiran | `1oymhFS4_1a_UIjGgoX8c6dqEMoBSWDBP` (fallback) |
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

## 13. Deployment

### 13.1 Webhook (Apps Script)

1. Buka spreadsheet → Extensions → Apps Script
2. Paste/update `webhook.gs`
3. Set Script Properties:
   - `GATE_SHARED_SECRET` = shared secret key
   - (Opsional) `SPREADSHEET_ID` = ID spreadsheet
   - (Opsional) `DRIVE_FOLDER_ID` = ID folder Drive
4. Deploy → New version
   - Execute as: **Me (super admin)**
   - Who has access: **Anyone**
5. Copy Web App URL

### 13.2 Frontend (React)

```bash
git pull
npm install
npm run build
# Deploy folder dist/ ke hosting (Vercel, Firebase, Netlify, dll.)
```

### 13.3 Post-Deployment Setup

1. Buka app di browser
2. Masukkan webhook URL + authKey di Settings
3. Jalankan `runMigrationNow` dari Apps Script editor (jika pertama kali)
4. Jalankan `runResetAllPasswordsNow` (jika perlu reset semua password)
5. Test login dengan super admin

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

### 14.2 Praktik Aman yang Sudah Diterapkan

- ✅ Password di-hash SHA-256 (tidak plaintext)
- ✅ Shared secret untuk webhook auth
- ✅ Rate limiting login (per email)
- ✅ Idempotency key untuk semua write
- ✅ RBAC server-side di webhook
- ✅ Change password butuh verifikasi password lama

---

## 15. Troubleshooting

### 15.1 Tidak Bisa Login

**Gejala:** "Email atau kata sandi salah."

**Cek:**
1. Apakah password di Users sheet sudah di-hash? (harus 64 karakter hex)
   - Jika belum: jalankan `runMigrationNow`
2. Apakah webhook URL sudah benar dan ter-deploy versi terbaru?
3. Apakah status user "active"?
4. Apakah kena rate limit? (tunggu 10 menit)

### 15.2 "Webhook belum terhubung" / Tampilan MAINTENANCE di Browser Baru & Incognito

**Gejala:** Halaman login menampilkan status `MAINTENANCE`, atau muncul pesan error "Webhook belum terhubung" saat mencoba login di browser baru, tab incognito, atau perangkat lain.

**Penyebab & Solusi (v3.13.0+):**
- **Sistem Baru (Otomatis)**: Di v3.13.0+, webhook URL dan authKey disinkronisasikan ke Firestore `system_config/google_workspace`. Begitu Super Admin menghubungkan webhook sekali dari menu Pengaturan di perangkat manapun, seluruh browser dan tab incognito akan otomatis membaca endpoint tersebut dan menampilkan status `LIVE` dalam hitungan detik.
- **Jika masih MAINTENANCE**:
  1. Pastikan Super Admin sudah login di salah satu perangkat dan telah menyimpan Webhook URL + Auth Key di Pengaturan (`App.tsx`).
  2. Periksa apakah aturan Firestore (`firestore.rules`) telah di-deploy (mengizinkan read pada `system_config`).
  3. Cek koneksi internet untuk memastikan perangkat dapat mengakses Firestore.
  4. Bila perlu, Super Admin dapat mengklik tombol "Simpan & Hubungkan" ulang di tab Pengaturan untuk mentrigger self-healing push ke cloud.

### 15.3 Transaksi Tidak Muncul

**Gejala:** Transaksi yang dibuat tidak muncul di list.

**Cek:**
1. Apakah filter sesuai? (status, tanggal, proyek)
2. Cek Execution log webhook apakah ada error
3. Cek sheet DB apakah baris sudah masuk

### 15.4 Idempotency Error

**Gejala:** "Transaksi dengan idempotency key ini sudah ada."

**Solusi:** Refresh halaman atau generate idempotency key baru.

---

## 16. Changelog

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

## 17. v3.14.0 — Persistent Session & Deployment

### 17.1 Arsitektur Sesi Persisten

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

### 17.2 Deviasi Terdokumentasi dari Spec

1. **Action ke-5 `validate_session`** — spec menyebut 4 action POST, namun alur restore membutuhkan validasi otoritatif; ditambahkan sebagai action kelima (self-only).
2. **`firestore.rules` anonymous-read pada sesi** — aplikasi memakai akses Firestore ANONYMOUS (tanpa Firebase Auth per-user), sehingga `request.auth == null` di browser. Read diizinkan untuk anonymous agar restore pra-login berfungsi; write dibatasi owner/admin. Validasi sesungguhnya di webhook.
3. **Granularitas revoke** — `revokeUserSession` mencabut SEMUA sesi user target (per-user), sesuai fungsi backend di spec; UI "Logout Semua Device" memakai `revoke_all_user_sessions` (self).

### 17.3 Langkah Deployment (WAJIB untuk sesi persisten)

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

### 17.4 Penutupan Gap P0 (Audit Methods 2+3 Removal)

| Gap | Solusi v3.14.0 |
|---|---|
| **P0-1 Attachment preview** (semua role tidak bisa lihat bukti transaksi setelah OAuth dihapus) | Action `download_attachment`: `DriveApp.getFileById` server-side, batas 20 MB, respons base64 → `fetchDriveFileBlobViaWebhook()` di `driveService.ts`; preview detail transaksi kini webhook-first + fallback OAuth. |
| **P0-2 User profile update** (Super Admin tidak bisa ubah role/proyek/nama user) | Action `update_user` ADMIN-only (role diverifikasi server-side): name/role/assignedProject/department/position/phone/status + `newPasswordHash` (divalidasi 64-hex) + `mustChangePassword` (kolom dibuat otomatis bila belum ada), tulis `Last_Updated` dengan atribusi aktor; frontend `updateUserProfileViaWebhook()` webhook-first + fallback legacy. |

---

## 18. v3.15.0 — Audit UI/UX User-Centric & Penataan Kepadatan Tombol

### 18.1 Kemudahan Input Transaksi (Fast & Focused Entry)
- **Fokus 5 Input Utama**: Form **Input Transaksi** kini memprioritaskan pengisian cepat untuk **Kode Proyek**, **Tanggal**, **Nominal (IDR)**, **Keterangan Pengeluaran**, dan **Bukti Nota**.
- **Panel Lipat Pajak & Biaya Admin (`+ Pajak & Biaya Admin (Opsional)`)**: Pengaturan PPN, PPh (23 / 21 / 4(2)), Pengali Tanpa NPWP, dan Biaya Admin Bank disimpan dalam panel *accordion* yang tertutup secara default agar form tidak penuh bagi penginput kas kecil harian, namun otomatis terbuka saat mengedit transaksi yang memiliki pajak atau menampilkan ringkasan nominal bersih saat aktif.
- **Unggah & Scan Nota Ringkas**: Area lampiran menyediakan 2 tombol aksi berdampingan: **Pilih File** (unggah langsung) dan **Buka Scanner & PDF Studio** (auto-crop, perspektif, dan konversi PDF A4/A5).

### 18.2 Hierarki & Kepadatan Tombol (Button Density Organization)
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

## 19. v3.15.1 — Tambah & Susulkan Lampiran Nota di Edit Transaksi (Mobile & Lintas Status)

### 19.1 Latar Belakang Masalah
Sebelumnya, pengguna di perangkat **Mobile** (maupun Desktop) tidak dapat menambahkan file foto/PDF lampiran nota melalui menu **Edit Transaksi** karena:
1. Komponen `EditTransactionModal.tsx` belum memiliki kontrol unggah file atau pemindai kamera (hanya tersedia saat input transaksi baru).
2. Tombol **Edit** dikunci begitu transaksi masuk ke tahap `PENDING_PM` atau `APPROVED`, sehingga pengguna tidak bisa menyusulkan foto nota fisik yang baru diterima setelah transaksi disetujui.

### 19.2 Solusi & Alur Penggunaan Baru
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

## 20. v3.15.2 — Perbaikan Intent Mobile: Scan Kamera vs Pilih File

### 20.1 Penyebab Masalah di Perangkat Mobile (Android & iOS)
1. **Mengapa `Pilih File` memunculkan akses App Kamera?**
   - Pada versi sebelumnya, input `Pilih File` menggunakan `accept="image/*,application/pdf"`.
   - Di Android Chrome/WebView (`SelectFileDialog.java`), pencampuran `image/*` dan `application/pdf` dalam satu elemen `<input type="file">` membuat browser gagal menggunakan *Photo Picker* dan beralih ke *Intent Chooser* lama yang secara otomatis menyuntikkan intent `MediaStore.ACTION_IMAGE_CAPTURE` (sehingga memunculkan permintaan izin akses Kamera / opsi App Kamera).
2. **Mengapa `Scan Kamera` malah membuka Galeri, bukan App Kamera?**
   - Pada versi sebelumnya, input di dalam `ReceiptScannerModal.tsx` hanya menggunakan `<input type="file" accept="image/*" />` **tanpa** atribut `capture="environment"`.
   - Di Android 13+ dan iOS, `<input type="file" accept="image/*" />` tanpa `capture` selalu diarahkan ke **Photo Picker / Galeri Foto** (`ACTION_PICK_IMAGES`), bukan ke aplikasi Kamera.

### 20.2 Solusi di v3.15.2
1. **Tombol `Scan Kamera` (`accept="image/*" capture="environment"`)**:
   - Menekan tombol **Scan Kamera** di **Input Transaksi Baru** (`App.tsx`), **Edit Transaksi** (`EditTransactionModal.tsx`), **Detail Transaksi** (`AttachmentPreviewSection`), maupun di dalam **Receipt Scanner Studio** (`ReceiptScannerModal.tsx`) kini langsung memicu `<input type="file" accept="image/*" capture="environment" />`.
   - Sistem operasi ponsel langsung membuka **App Kamera belakang**. Setelah foto diambil, file otomatis diteruskan melalui prop `initialFile` ke `ReceiptScannerModal` untuk perataan 4 sudut (*Auto Deskew*), *Auto Contrast*, dan konversi *Auto PDF*.
2. **Tombol `Pilih File` (Tanpa Wildcard `image/*`)**:
   - Menggunakan `accept="application/pdf,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv"`.
   - Karena tidak mengandung wildcard `image/*` dan tanpa atribut `capture`, Android & iOS langsung membuka **File Manager / Dokumen** tanpa pernah meminta izin kamera atau menampilkan opsi App Kamera.

---

## 21. v3.15.3 — Simplifikasi Scan Kamera: FairScan Magnetic Snap & Auto White Paper True Color

### 21.1 Alur Cepat Tanpa Tahap Manual Kontras
- Sebelumnya, `ReceiptScannerModal.tsx` mengharuskan pengguna melewati 3 tahap (*1. Deskew 4-Dot → 2. Pilih Kontras/Brightness Manual → 3. Auto PDF*).
- Mulai **v3.15.3**, tahap manual pemilihan filter/kontras dihapus dan diotomatiskan sepenuhnya:
  1. **Tahap 1 — Sesuaikan 4 Sudut (`Magnetic Snap` Aktif)**:
     - Saat foto kamera dimuat, `autoDetectReceiptQuad` mendeteksi 4 sudut nota dan langsung menguncinya ke tepi kertas menggunakan `snapPointToEdge`.
     - Saat pengguna menggeser salah satu dari 4 titik sudut, **Live FairScan Magnetic Corner Snapping** secara aktif menarik titik ke sudut/tepi kertas terdekat (dengan indikator **`🧲 SNAP`** hijau pada kaca pembesar *2.5x Loupe*).
  2. **Otomatisasi Pasca 4-Dot (1-Klik)**:
     - Pengguna dapat langsung menekan **`Proses & Langsung Lampirkan PDF →`** (1-klik selesai dan kembali ke form) atau **`Preview PDF`** untuk melihat hasil dokumen PDF terlebih dahulu.

### 21.2 Algoritma Otomatis: Kertas Putih, Tulisan Nyata, Warna Tetap Terlihat Warna
- Fungsi `applyScanFilter` di `src/utils/imageScanner.ts` menggunakan **24×24 Local Paper Illumination Grid** (estimasi pencahayaan kertas lokal dengan *box-blur smoothing* 2-pass):
  - **Naik Brightness & Turunkan Kontras Bayangan**: Bayangan tangan/meja atau pencahayaan ruangan yang tidak merata pada kertas diangkat secara halus (*softened midtone gamma curve*) tanpa *clipping* kasar.
  - **Kertas Putih Terlihat Putih**: Area kertas (`normLum >= 0.78`) dinormalisasi menuju putih bersih (`236..255`) dan *color cast* kuning/abu-abu lampu ruangan dinetralkan.
  - **Tulisan Tetap Nyata**: Area tinta/tulisan (`normLum < 0.44`) dipertahankan kepekatannya agar huruf struk thermal maupun tulisan pulpen tetap tajam dan jelas terbaca.
  - **Warna Tetap Terlihat Warna**: Komponen kromatisitas RGB (`dr = r - lum`, `dg = g - lum`, `db = b - lum`) dipertahankan sepenuhnya dengan penguatan saturasi halus (`1.15x` pada area berwarna), sehingga cap stempel basah, tanda tangan biru, dan logo berwarna tetap tampil hidup di atas kertas putih.

---

## 22. v3.15.4 & v3.15.5 — Percepatan Akses Mobile & Perbaikan Hang Splash Screen "Memverifikasi Akun..."

### 22.1 Akar Masalah Hang di Perangkat Mobile
1. **Loop Reset pada `GateSplashScreen.tsx` (`"Memverifikasi Akun..."`)**:
   - Komponen `GateSplashScreen.tsx` menampilkan teks `"Memverifikasi Akun..."` dan sebelumnya memasukkan prop `onFinish` ke dalam *dependency array* `useEffect([minDurationMs, onFinish])`.
   - Karena `App.tsx` melewatkan fungsi *inline* `onFinish={() => setIsGateOpening(false)}`, setiap kali `App.tsx` mengalami *re-render* saat *startup* (dipicu oleh pembacaan *cloud workspace*, sinkronisasi proyek, transaksi, dll.), `useEffect` di `GateSplashScreen` terus-menerus membatalkan interval dan mengulang timer dari `0%`.
2. **Beban Unduhan Awal ~5,7 MB (`logoData.ts` + `public/logogate.png`) Tanpa Cache**:
   - File `src/constants/logoData.ts` menyimpan string Base64 mentah sebesar **3,45 MB** dan favicon `public/logogate.png` sebesar **2,23 MB**, ditambah skrip di `index.html` yang menghapus `CacheStorage` di setiap kunjungan. Pada jaringan seluler, peramban harus mengunduh ulang hampir 6 MB aset gambar di setiap pembukaan halaman.
3. **Antrean Ganda ke Google Apps Script Saat Login**:
   - Sebelum pengguna masuk, `App.tsx` dan `LoginPage.tsx` langsung menjalankan `autoSyncAllConnectedSheetData()` (4 request paralel ke Google Sheets/Webhook), sehingga saat pengguna menekan tombol **Masuk**, request `login` tertahan di belakang antrean pembacaan sheet.
4. **URL Akses AI Studio di Perangkat Mobile (`ais-dev` vs `ais-pre`)**:
   - Jika membuka tautan internal `https://ais-dev-...run.app` di ponsel, proxy Google AI Studio juga melakukan verifikasi akun sesi developer yang sering tertahan oleh pemblokiran *third-party cookie* di Safari/Chrome HP. Untuk akses di ponsel, gunakan **Shared App URL (`https://ais-pre-...run.app`)** atau deploy langsung ke Cloud Run / Vercel.

### 22.2 Solusi di v3.15.4 & v3.15.5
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
