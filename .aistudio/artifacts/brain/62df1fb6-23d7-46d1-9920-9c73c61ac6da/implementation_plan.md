# Integrasi Penuh Bot Feishu Interaktif & Email Internal Perusahaan (Deploy di AI Studio)

Menyambungkan aplikasi GATE yang berjalan di **AI Studio** dengan **Feishu (Lark) Bot Interaktif** dan **Email Internal Perusahaan** secara simultan melalui jembatan backend Google Apps Script, lengkap dengan Panel Admin Mapping, Auto-Lookup Open ID, pengiriman alasan penolakan (`rejectReason`), serta kartu interaktif Approve/Reject.

## User Review & Critical Decisions

> [!IMPORTANT]
> Rencana ini disusun berdasarkan pilihan yang telah Anda konfirmasi agar aplikasi tetap 100% di-deploy di **AI Studio** tanpa kendala CORS maupun eksposur kredensial rahasia di sisi browser.

- **Confirmed Decision 1 — Jalur Komunikasi Ganda (Feishu + Email Internal)**: Setiap event persetujuan (Submit Baru, Approve SM, Approve PM, Reject SM, Reject PM) dapat mengirim **Kartu Interaktif Feishu** sekaligus **Email HTML Resmi Perusahaan** (melalui layanan email Google Apps Script sebagai pendamping maupun *fallback* otomatis bila user belum memiliki akun Feishu).
- **Confirmed Decision 2 — Resolusi Akun Feishu (Auto-Lookup + Edit Manual)**: Super Admin dapat melakukan *Auto-Lookup* `Feishu_Open_ID` secara otomatis dari alamat email atau nomor HP staf melalui API Feishu (`contact/v3/users/batch_get_id`), sekaligus tetap bisa menambah atau mengedit `Feishu_Open_ID` secara manual di Panel Admin GATE.
- **Confirmed Decision 3 — Kelengkapan Fitur di AI Studio**:
  1. **Panel Admin Feishu & Email di Pengaturan**: Mengelola konfigurasi saklar Feishu/Email, sinkronisasi tabel `Feishu_Mappings`, pemantauan riwayat `Notification_Log`, dan tombol uji kirim pesan.
  2. **Sinkronisasi Otomatis `GATE_APP_URL`**: Tombol satu klik untuk mengunci URL AI Studio aktif (`window.location.origin`) ke `System_Config` agar seluruh tautan di Feishu dan Email mengarah tepat ke deployment AI Studio.
  3. **Pengiriman Alasan Penolakan (`rejectReason`) End-to-End**: Meneruskan alasan penolakan dari modal tolak tunggal maupun massal ke backend agar tampil jelas di pesan Feishu dan Email.
  4. **Kartu Interaktif Feishu dengan Tombol Approve & Reject**: Pesan notifikasi dikirim sebagai *Feishu Interactive Card* (`msg_type: 'interactive'`) yang dilengkapi tombol **Setujui** dan **Tolak**; ketika diklik di aplikasi Feishu (HP/Desktop), user langsung diarahkan ke **Modal Konfirmasi Cepat (Quick Action Modal)** untuk voucher tersebut di AI Studio.

---

## 1. Overview & Core Concept

- **What It Does**: Menghubungkan alur persetujuan pengeluaran kas kecil (Petty Cash) GATE di AI Studio secara *real-time* ke aplikasi chat **Feishu** dan **Email Internal Perusahaan**, serta menyediakan pusat kendali penuh bagi Super Admin langsung dari antarmuka web GATE.
- **Target Audience / Persona**:
  - **Maker (Staf Lapangan)**: Menerima notifikasi instan di Feishu & Email saat pengajuan disetujui PM atau ditolak (lengkap dengan alasan penolakan dan tautan perbaikan).
  - **Site Manager (SM) & Project Manager (PM)**: Menerima kartu interaktif di Feishu dan email ringkasan berisi rincian proyek, nominal, pengaju, dan tombol aksi cepat **Setujui / Tolak**.
  - **Finance / Accountant & Super Admin**: Menerima notifikasi voucher siap bayar (`APPROVED`) serta mengelola pemetaan akun Feishu staf, log pengiriman, dan konfigurasi URL AI Studio tanpa perlu membuka editor kode atau Spreadsheet.
- **Key Value**: Mempercepat siklus persetujuan lapangan dari hitungan hari menjadi menit, menghilangkan kebutuhan input manual `open_id` di Spreadsheet, dan menjamin pesan tetap sampai via Email Internal meskipun staf belum memetakan akun Feishu.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Setup & Auto-Sync URL AI Studio (Super Admin)**:
     - Super Admin membuka menu **Pengaturan (Settings)** $\rightarrow$ bagian **Integrasi Notifikasi Feishu & Email Internal**.
     - Sistem mendeteksi URL AI Studio saat ini dan menyediakan tombol **Gunakan URL AI Studio Saat Ini** untuk menyimpan `GATE_APP_URL` ke `System_Config`.
     - Super Admin dapat menguji koneksi Token Feishu & pengiriman pesan/email uji coba dengan satu klik.
  2. **Pemetaan User Feishu (Auto-Lookup & Manual)**:
     - Pada tab **Pemetaan Akun Feishu**, Super Admin melihat daftar seluruh pengguna GATE dari sheet `Users` beserta status pemetaan Feishu mereka.
     - Klik **Cari Open ID Otomatis** akan memindai email pengguna terhadap API Direktori Feishu dan mengisi `Feishu_Open_ID` secara otomatis, atau Admin dapat mengetik/mengubah `Feishu_Open_ID` (`ou_...`), mengaktifkan/menonaktifkan saklar notifikasi per pengguna, lalu menyimpan perubahan.
  3. **Alur Persetujuan & Penolakan dengan Alasan (`rejectReason`)**:
     - Saat SM atau PM menekan tombol **Tolak**, modal input alasan penolakan mewajibkan pengisian catatan, lalu mengirimkan catatan tersebut bersama pembaruan status ke backend.
     - Backend mengirimkan **Kartu Interaktif Feishu** dan **Email Internal** yang memuat nama penolak, jabatan, serta alasan penolakan secara spesifik.
  4. **Aksi Cepat dari Kartu Interaktif Feishu (Quick Approval Deep-Link)**:
     - Kartu pesan di Feishu menampilkan rincian terstruktur (Proyek, Nominal dalam format tabular, Pengaju, Nomor Voucher) beserta tombol **Setujui Voucher** dan **Tolak Voucher**.
     - Saat SM/PM menekan salah satu tombol di Feishu, aplikasi GATE di AI Studio terbuka dan langsung menampilkan **Modal Eksekusi Cepat Voucher** untuk menyetujui atau menolak transaksi tersebut dalam satu ketukan.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Mengikuti bahasa desain korporat **GATE (Geotekindo Accounting & Transaction Engine)** yang bersih, berwibawa, dan berorientasi data finansial.
  - *Color Palette & Mood*:
    - Kanvas netral bersih (`#F8FAFC` / `#FFFFFF`) dengan struktur permukaan berbatas halus (`border-slate-200`).
    - Aksen utama **Deep Navy (`#00204A`)**, **Royal Blue (`#002B7F`)**, dan **Emerald Action (`#00A859`)** untuk status aktif/setuju, serta **Crimson (`#DC2626`)** untuk penolakan/error.
  - *Typography & Hierarchy*:
    - Tipografi bersih dengan kontras tinggi untuk judul panel dan label kontrol satu baris (`whitespace-nowrap`).
    - Seluruh angka nominal, kode voucher, `open_id`, dan stempel waktu di tabel log menggunakan angka tabular/monospace (`font-mono tabular-nums`) agar sejajar vertikal.
  - *Component Styling & Layout*:
    - Panel Admin menggunakan permukaan *single-elevation* dengan navigasi sub-tab bersegmen (**Konfigurasi & Tes**, **Pemetaan Akun (`Feishu_Mappings`)**, dan **Riwayat Log (`Notification_Log`)**).
    - Status pengiriman di tabel log ditampilkan dengan teks semantik dan ikon indikator yang jelas tanpa dekorasi berlebihan.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Eksekusi API Feishu & Email Melalui Proxy Backend Apps Script**:
  - *Chosen Approach*: Aplikasi React di AI Studio memanggil action terautentikasi pada Google Apps Script (`doPost`), lalu Apps Script yang menghubungi OpenAPI Feishu (`UrlFetchApp`) dan mengirim Email Internal (`MailApp`).
  - *Why*: Browser di dalam lingkungan preview/deployment AI Studio memiliki kebijakan CORS ketat dan tidak boleh menyimpan `FEISHU_APP_SECRET`. Dengan menempatkan eksekusi di Apps Script, aplikasi dapat di-deploy di AI Studio dengan aman dan bebas blokir CORS.
  - *Alternatives Considered*: Memanggil API Feishu langsung dari browser (ditolak karena diblokir CORS oleh server Feishu dan membocorkan `app_secret` di sisi klien).

- **Decision 2 — Kartu Interaktif Feishu dengan Deep-Link Action ke AI Studio**:
  - *Chosen Approach*: Mengirim pesan Feishu berformat `msg_type: 'interactive'` (Card JSON) dengan tombol URL aksi terarah (`?feishu_action=approve&txId=...` / `?feishu_action=reject&txId=...`) yang ditangani langsung oleh aplikasi AI Studio setelah verifikasi sesi login pengguna.
  - *Why*: Callback webhook langsung dari Feishu Card (`card.action.trigger`) memerlukan endpoint publik yang merespons dalam `< 3 detik` tanpa HTTP 302 redirect (sementara Google Apps Script selalu melakukan redirect `302` ke `script.googleusercontent.com` yang sering ditolak oleh validator callback kartu Feishu). Dengan *Authenticated Deep-Link Action* ke AI Studio, tombol di dalam kartu Feishu bekerja 100% reliabel di mobile & desktop serta tetap melewati gerbang keamanan sesi dan RBAC GATE.

- **Decision 3 — Pengiriman Ganda (Dual-Channel Feishu + Email Internal) dengan Idempotensi Terpisah**:
  - *Chosen Approach*: Mencatat kunci idempotensi per kanal (`feishu_notify:{voucher}:{status}:{email}` dan `email_notify:{voucher}:{status}:{email}`) di `Notification_Log`.
  - *Why*: Memastikan jika pengiriman Feishu belum terpetakan untuk seorang staf, Email Internal tetap terkirim dengan aman tanpa saling memblokir, dan tidak pernah terjadi pengiriman ganda saat sinkronisasi ulang.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture & Component Diagram**:

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                     AI STUDIO FRONTEND (React + TypeScript)                  │
│                                                                              │
│  ┌────────────────────────────┐  ┌─────────────────────┐  ┌───────────────┐  │
│  │ FeishuEmailAdminPanel      │  │ RejectReasonModal   │  │ QuickAction   │  │
│  │ - Config & GATE_APP_URL    │  │ - Single & Bulk     │  │ DeepLink      │  │
│  │ - Mapping Table & Lookup   │  │   Reject Note Input │  │ Handler       │  │
│  │ - Notification Log Viewer  │  │ - Passes reason to  │  │ (?feishu_     │  │
│  │ - Connection & Send Tester │  │   syncApproval      │  │  action=...)  │  │
│  └─────────────┬──────────────┘  └──────────┬──────────┘  └───────┬───────┘  │
└────────────────┼────────────────────────────┼─────────────────────┼──────────┘
                 │                            │                     │
                 ▼ (HTTPS POST / RBAC + Session Token)              ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                  GOOGLE APPS SCRIPT BACKEND (webhook.gs)                     │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │ Webhook Action Router (handlePayload)                                  │  │
│  │ - get_feishu_admin_data / save_feishu_config                           │  │
│  │ - upsert_feishu_mapping / lookup_feishu_open_id / test_feishu_notify   │  │
│  │ - append_transaction / update_transaction / batch_update_transactions  │  │
│  └──────────────────┬───────────────────────────────────┬─────────────────┘  │
│                     │                                   │                    │
│                     ▼                                   ▼                    │
│  ┌────────────────────────────────────┐  ┌────────────────────────────────┐  │
│  │ Feishu Interactive Card Dispatcher │  │ Internal Email Dispatcher      │  │
│  │ - Tenant Token Cache (110m)        │  │ - HTML Email Template (GATE)   │  │
│  │ - Card JSON (Approve/Reject CTAs)  │  │ - MailApp.sendEmail            │  │
│  │ - Contact API OpenID Auto-Lookup   │  │ - Independent Idempotency Key  │  │
│  └──────────────────┬─────────────────┘  └──────────────┬─────────────────┘  │
└─────────────────────┼───────────────────────────────────┼────────────────────┘
                      │                                   │
                      ▼                                   ▼
       ┌─────────────────────────────┐     ┌─────────────────────────────┐
       │ Feishu OpenAPI (IM/Contact) │     │ Perusahaan / Workspace Mail │
       └─────────────────────────────┘     └─────────────────────────────┘
```

- **Data Model & State**:
  - **`System_Config` (Google Sheets)**:
    - `FEISHU_NOTIFY_ENABLED` (`ON` / `OFF`)
    - `EMAIL_NOTIFY_ENABLED` (`ON` / `OFF`)
    - `FEISHU_ACCOUNTANT_EMAIL` (email akuntan penerima notifikasi voucher `APPROVED`)
    - `GATE_APP_URL` (URL aplikasi AI Studio untuk tautan tombol kartu Feishu & Email)
  - **`Feishu_Mappings` (Google Sheets)**:
    - Menyimpan relasi `GATE_Email` $\leftrightarrow$ `Feishu_Open_ID`, `Feishu_Name`, `Feishu_Email`, `Mapping_Status` (`ACTIVE` / `INACTIVE`), dan `Notify_Enabled` (`TRUE` / `FALSE`).
  - **`Notification_Log` (Google Sheets)**:
    - Menyimpan riwayat pengiriman baik kanal `feishu_notify:...` maupun `email_notify:...` beserta status keberhasilan, ID pesan, dan pesan diagnostik jika di-skip/gagal.

- **Interactive Component & State Mapping**:
  1. **Panel Admin Notifikasi Feishu & Email (di halaman Pengaturan Super Admin)**:
     - **Tab 1 — Konfigurasi & Uji Koneksi**: Mengatur saklar aktif Feishu & Email, email akuntan, tombol "Set Otomatis ke URL AI Studio Saat Ini", serta tombol uji koneksi Token Feishu & kirim pesan tes ke Open ID / Email pilihan.
     - **Tab 2 — Tabel Pemetaan Pengguna (`Feishu_Mappings`)**: Menampilkan seluruh user GATE, tombol **Auto-Lookup Open ID dari Email** (memanggil endpoint `contact/v3/users/batch_get_id` di Feishu), form tambah/edit manual `Feishu_Open_ID`, dan toggle aktif/nonaktif per baris.
     - **Tab 3 — Log Pengiriman (`Notification_Log`)**: Tabel riwayat notifikasi terbaru dengan filter status (`Terkirim` / `Dilewati & Gagal`) dan tombol muat ulang.
  2. **Alasan Penolakan (`rejectReason`) pada Alur Approval**:
     - Memperbaiki pengiriman payload `syncApprovalStatusToWorkspace` pada `handleReject` (penolakan tunggal) dan `handleBulkRejectConfirm` (penolakan massal) agar selalu menyertakan field `rejectReason` ke backend.
     - Memasang pemicu notifikasi juga pada `batch_update_transactions` di backend agar persetujuan/penolakan massal ikut mengirimkan notifikasi Feishu & Email.
  3. **Kartu Interaktif Feishu & Modal Eksekusi Cepat (Deep-Link Handler)**:
     - Mengirimkan kartu interaktif Feishu (`msg_type: 'interactive'`) dengan header berwarna sesuai jenis event (Biru untuk Pengajuan Baru/Menunggu PM, Hijau untuk Disetujui, Merah untuk Ditolak) dan tombol aksi **Setujui** / **Tolak**.
     - Saat aplikasi AI Studio dibuka melalui tautan tombol kartu (`?feishu_action=approve&txId=...` atau `?feishu_action=reject&txId=...`), aplikasi otomatis membuka modal konfirmasi untuk transaksi tersebut sehingga SM/PM dapat langsung menyelesaikan persetujuan atau mengisi alasan penolakan.
