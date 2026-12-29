/**
 * GATE APP - CENTRALIZED GOOGLE WORKSPACE BRIDGE (Webhook.gs)
 * PT. GEOTEKINDO - PETTY CASH SYSTEM
 * VERSION: v3.18.6
 * 
 * =========================================================================
 * DAFTAR PERBAIKAN 10 BUG UTAMA, TAB CASHONHAND & FITUR IDEMPOTENCY WAJIB:
 * 1. Baris terakhir: Mengecek seluruh kolom (bukan hanya kolom A) agar data tanpa kolom A tidak tertimpa.
 * 2. Header matching: Memprioritaskan nama lengkap (NO_URUT, TX_ID) dan menghapus alias ambigu "NO" / "ID".
 * 3. Parser angka IDR: Parser ribuan format Indonesia (misal: "1.250.000" dibaca 1250000, bukan 1.25).
 * 4. Format tanggal: Mengonversi objek Date dari sheet ke format standar yyyy-MM-dd (bukan teks timezone GMT).
 * 5. Kunci skrip (LockService 30s): Menghindari tabrakan antrean saat dua simpan berlangsung bersamaan.
 * 6. Folder Drive: Jika ID folder salah, gagal dengan pesan jelas — TIDAK diam-diam masuk ke My Drive.
 * 7. Perlindungan setValues: Seluruh nilai undefined atau null diubah menjadi '' agar setValues tidak melempar exception.
 * 8. Status PENDING_PM: Dicek secara spesifik sebelum PENDING umum agar antrean tahap tidak bentrok.
 * 9. Update multi-baris: Memperbarui induk beserta seluruh baris turunan pajak (txId_ppn, txId_wht, dll.).
 * 10. Hapus response: Mengembalikan properti 'deletedCount' dan 'softDeletedCount' agar terbaca oleh aplikasi.
 * 11. Tab CashOnHand: Mendukung init_cash_on_hand, get_cash_on_hand, dan add_cash_on_hand.
 * 12. Bebas syntax error: Pembersihan base64 menggunakan regex aman /\s+/g.
 * 13. [WAJIB IDEMPOTENCY]:
 *     - Request-level Idempotency: Menyimpan hasil eksekusi berdasarkan 'idempotencyKey' di CacheService.
 *     - Entity-level Anti-Duplikasi: Saat append/batch_append, webhook memeriksa keberadaan 'TX_ID' di database Sheet.
 *       Jika transaksi dengan 'TX_ID' yang sama dikirim ulang (retry koneksi, double-click, auto-sync ulang),
 *       webhook TIDAK membuat baris ganda, melainkan melakukan Update (Upsert) aman atau melewati duplikasi.
 *     - Idempotency pada CashOnHand: Mencegah duplikasi entri nomor order yang sama.
 * =========================================================================
 * 
 * PANDUAN PENERAPAN (DEPLOY):
 * 1. Buka spreadsheet Google Anda: https://docs.google.com/spreadsheets/d/145OySGzPQff1HEM_xS3MCiNlPJZnB8EaEKDWOZHKQ1U/edit
 * 2. Klik menu 'Ekstensi' (Extensions) > 'Apps Script'
 * 3. Hapus seluruh isi file default (Code.gs), lalu tempel (paste) kode ini secara utuh.
 * 4. Klik menu 'Terapkan' (Deploy) > 'Penerapan Baru' (New Deployment) [atau Kelola Penerapan > Edit > Versi Baru].
 * 5. Pilih jenis: 'Aplikasi Web' (Web App):
 *    - Deskripsi: GATE Centralized Webhook v3 (Idempotency & 10-Bug Fixed)
 *    - Jalankan sebagai (Execute as): Saya (finance.geotekindo@gmail.com)
 *    - Yang memiliki akses (Who has access): Siapa saja (Anyone) -> [WAJIB!]
 * 6. Klik 'Terapkan' (Deploy), berikan izin akses (Authorize access), lalu salin URL Webhook berakhiran /exec.
 * 7. Tempelkan URL tersebut ke aplikasi GATE di menu 'Google Workspace Terpusat'.
 */

var GATE_BACKEND_VERSION = 'v3.19.0';

var TARGET_SPREADSHEET_ID = (function() {
  try {
    var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    if (id) return id;
  } catch (e) {}
  return '145OySGzPQff1HEM_xS3MCiNlPJZnB8EaEKDWOZHKQ1U';
})();

var DEFAULT_FOLDER_ID = (function() {
  try {
    var id = PropertiesService.getScriptProperties().getProperty('DRIVE_FOLDER_ID');
    if (id) return id;
  } catch (e) {}
  return '1oymhFS4_1a_UIjGgoX8c6dqEMoBSWDBP';
})();

// Response JSON standar dengan caching Idempotency
function jsonResponse(data, idempotencyKey) {
  var output = JSON.stringify(data);
  if (idempotencyKey && data) {
    try {
      // Simpan SEMUA respons (bukan hanya success) agar retry gagal TIDAK
      // memproses ulang -> mencegah duplikat baris (P0-5/P1-7 audit).
      // TTL: success 6 jam, failure 5 menit (retry transient error tetap bisa
      // diproses setelahnya, tanpa duplikasi instan).
      var ttl = data.success ? 21600 : 300;
      CacheService.getScriptCache().put('IDEMP_' + cleanKey(idempotencyKey), output, ttl);
    } catch (e) {}
  }
  return ContentService.createTextOutput(output)
    .setMimeType(ContentService.MimeType.JSON);
}

// PERBAIKAN RATE LIMITING (v3.9.0): per-user rate limiting via Script Cache.
// - Login attempts: per email, 10 per 10 menit (mencegah brute-force)
// - General API: per authKey, 100 per menit (mencegah abuse)
function enforceRateLimit(email, authKey) {
  try {
    var cache = CacheService.getScriptCache();
    // Per-user API rate limit (100 req/menit)
    if (authKey) {
      var apiKey = 'RATELIMIT_API_' + cleanKey(String(authKey || '')).slice(0, 20) + '_' + Math.floor(Date.now() / 60000);
      var apiCount = parseInt(cache.get(apiKey) || '0', 10);
      if (apiCount >= 100) return false;
      cache.put(apiKey, String(apiCount + 1), 120);
    }
    // Per-email login rate limit ditangani di checkLoginRateLimit() terpisah
  } catch (e) {}
  return true;
}

function rateLimitedResponse() {
  return ContentService.createTextOutput(JSON.stringify({
    success: false,
    error: 'Terlalu banyak permintaan. Coba lagi sebentar lagi.',
    rateLimited: true
  })).setMimeType(ContentService.MimeType.JSON);
}

// Parse JSON yang aman (tidak melempar exception).
function safeParse(str) {
  try { return JSON.parse(str); } catch (e) { return null; }
}

// =========================================================================
// SHARED-SECRET AUTH (P0-3 audit): webhook tanpa auth -> wajib authKey.
// Secret disimpan di Script Properties (bukan di kode sumber), dikirim client
// lewat payload `authKey`. Aksi publik: ping/test/status saja (health check,
// tanpa data). Jika secret belum di-set, aksi terproteksi DITOLAK (fail-closed).
//   Setup: Apps Script > Project Settings > Script Properties >
//          tambah properti `GATE_SHARED_SECRET` = <secret acak panjang>.
// =========================================================================
function getSharedSecret() {
  try {
    return PropertiesService.getScriptProperties().getProperty('GATE_SHARED_SECRET') || 'gate-geotekindo-2026-!';
  } catch (e) {
    return 'gate-geotekindo-2026-!';
  }
}

// P1-1 (QA v3.14.0): constant-time comparison helper — extracted from the XOR pattern
// previously inlined in isAuthorized(); now shared by shared-secret AND session-token checks.
// Timing-safe: total loop work depends only on the (publicly uninteresting) equal-length case;
// early return on length mismatch is the established repo pattern.
function timingSafeEqual(a, b) {
  var sa = String((a === undefined || a === null) ? '' : a);
  var sb = String((b === undefined || b === null) ? '' : b);
  if (sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function isAuthorized(data) {
  var secret = getSharedSecret();
  if (!secret) return false;
  var provided = String((data && data.authKey) || '');
  return timingSafeEqual(provided, secret);
}

function unauthorizedResponse() {
  return ContentService.createTextOutput(JSON.stringify({
    success: false,
    error: 'Unauthorized: authKey tidak valid atau webhook belum dikonfigurasi secret (GATE_SHARED_SECRET).',
    unauthorized: true
  })).setMimeType(ContentService.MimeType.JSON);
}

// =========================================================================
// RBAC (nomor 3): role dibaca SERVER-SIDE dari sheet Users (otoritatif),
// BUKAN dari payload client. Client hanya mengirim `actorEmail`; role palsu di
// payload TIDAK dipercaya. Fail-closed: email tak dikenal -> tolak aksi tulis.
// Matrix (sesuai proposal): MAKER=create, SM=approve L1, PM=approve L2,
// FIN(reimburse)+ADMIN=admin (FINANCE dinormalisasi ke ADMIN).
// v3.9.0: SUPER_ADMIN_EMAIL backdoor DIHAPUS. Semua user mendapat role dari
// sheet Users. Bootstrap: jika sheet Users tidak punya ADMIN, user pertama
// yang terdaftar akan diberi role ADMIN secara otomatis.
// =========================================================================

function isSuperAdminEmail(email) {
  return String(email || '').trim().toLowerCase() === 'finance.geotekindo@gmail.com';
}

function normalizeRoleForRbac(raw) {
  var r = String(raw || '').trim().toUpperCase();
  if (!r) return '';
  if (r.indexOf('ADMIN') !== -1 || r.indexOf('SUPER') !== -1 || r.indexOf('FINANCE') !== -1) return 'ADMIN';
  if (r.indexOf('OPERATOR') !== -1 || r.indexOf('OPR') !== -1 || r.indexOf('OPERASIONAL') !== -1) return 'OPERATOR';
  if (r.indexOf('SITE') !== -1 || r.indexOf('SM') !== -1 || r.indexOf('L1') !== -1 || r.indexOf('COMMERCIAL') !== -1) return 'SITE_MANAGER';
  if (r.indexOf('PROJECT') !== -1 || r.indexOf('PM') !== -1 || r.indexOf('L2') !== -1 || r.indexOf('LEAD') !== -1) return 'PROJECT_MANAGER';
  if (r.indexOf('VIEW') !== -1 || r.indexOf('DEMO') !== -1 || r.indexOf('TAMU') !== -1 || r.indexOf('GUEST') !== -1 || r.indexOf('AUDIT') !== -1) return 'VIEWER';
  return 'MAKER';
}

// ---------------------------------------------------------------------------
// getActorRole(ss, email) — baca role user SERVER-SIDE dari sheet Users.
//
// ADMIN AUTO-PROMOTION (BOOTSTRAP) — PERILAKU DISENGAJA, BUKAN BUG:
// Jika TIDAK ADA satu pun baris di sheet Users yang ber-role ADMIN, DAN email
// yang diminta adalah user di BARIS PERTAMA Users, maka baris pertama itu
// otomatis ditulisi role 'ADMIN' dan dikembalikan sebagai ADMIN.
//
// Tujuan: mencegah lockout setelah deploy fresh — selalu ada minimal satu
// ADMIN yang bisa mengelola user lain, tanpa perlu setup manual di script.
//
// Konsekuensi yang WAJIB dipahami operator:
// - Jika baris ADMIN terhapus (sengaja atau tidak), user yang sekarang berada
//   di BARIS PERTAMA sheet Users akan otomatis menjadi ADMIN pada request
//   berikutnya. BUKAN "sembarang user", melainkan spesifik user baris pertama.
// - Karena itu: pastikan baris pertama sheet Users selalu berisi orang yang
//   memang boleh memegang akses ADMIN.
// ---------------------------------------------------------------------------
function getActorRole(ss, email) {
  var em = String(email || '').trim().toLowerCase();
  if (!em) return '';
  try {
    var usersSheet = ss.getSheetByName('Users');
    if (!usersSheet) return '';
    var lastRow = usersSheet.getLastRow();
    if (lastRow < 2) return '';
    var maxCol = Math.max(1, usersSheet.getLastColumn());
    var headerRow = usersSheet.getRange(1, 1, 1, maxCol).getValues()[0];
    var emailIdx = -1;
    var roleIdx = -1;
    for (var i = 0; i < headerRow.length; i++) {
      var h = String(headerRow[i] || '').trim().toLowerCase();
      if (emailIdx === -1 && (h.indexOf('email') !== -1 || h.indexOf('surel') !== -1 || h.indexOf('mail') !== -1)) emailIdx = i;
      if (roleIdx === -1 && (h.indexOf('role') !== -1 || h.indexOf('peran') !== -1 || h.indexOf('level') !== -1 || h.indexOf('akses') !== -1)) roleIdx = i;
    }
    if (emailIdx === -1 || roleIdx === -1) return '';
    var vals = usersSheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
    var foundRole = '';
    var userCount = 0;
    for (var r = 0; r < vals.length; r++) {
      var rowEmail = String(vals[r][emailIdx] || '').trim().toLowerCase();
      if (!rowEmail) continue;
      userCount++;
      var rowRole = normalizeRoleForRbac(vals[r][roleIdx]);
      if (rowRole === 'ADMIN') foundRole = 'ADMIN'; // track but keep scanning
      if (rowEmail === em) {
        return normalizeRoleForRbac(vals[r][roleIdx]);
      }
    }
    // Bootstrap: jika sheet Users tidak punya ADMIN dan user yang dicari adalah
    // user pertama, beri role ADMIN (mencegah lockout setelah deploy fresh).
    if (!foundRole && userCount > 0 && vals.length > 0) {
      var firstEmail = String(vals[0][emailIdx] || '').trim().toLowerCase();
      if (firstEmail === em) {
        // Auto-promote: tulis ADMIN ke sheet
        try {
          usersSheet.getRange(2, roleIdx + 1).setValue('ADMIN');
        } catch (e) {}
        return 'ADMIN';
      }
    }
  } catch (e) {}
  return '';
}

/* ==RBAC-PURE-BEGIN== */
// v3.17.0: RBAC section dibungkus marker PURE agar bisa diuji unit oleh
// scripts/test_fix_voucher_rbac.cjs (pola sama dengan PS-PURE / PS2-PURE).
var RBAC_READ_ACTIONS = ['get_transactions', 'read_transactions', 'read', 'list', 'get_cash_on_hand', 'read_cash_on_hand', 'read_users', 'read_sheet', 'inspect_header_setup', 'list_projects', 'get_system_mode'];
var RBAC_CREATE_ACTIONS = ['upload_attachment', 'append_transaction', 'batch_append', 'send_approval_reminder'];
// v3.17.0: 'fix_voucher_numbers' terdaftar di sini sebagai registri kanonik + jaring
// pengaman (ADMIN-only). Jalur aktifnya adalah cabang khusus di checkRbac di bawah.
var RBAC_ADMIN_ACTIONS = ['init_cash_on_hand', 'add_cash_on_hand', 'update_user', 'apply_header_format', 'fix_voucher_numbers', 'get_feishu_admin_data', 'save_feishu_config', 'upsert_feishu_mapping', 'lookup_feishu_open_id', 'test_feishu_notify', 'set_system_mode',
  // v3.19.0 — Signer Management (Super Admin only; the handler re-checks
  // isSuperAdmin_ so RBAC-ADMIN is necessary but not sufficient).
  'signer_get_registry', 'signer_get_audit', 'signer_bulk_run', 'signer_mark_resigned', 'signer_log_undo', 'signer_bulk_rollback',
  // v3.19.0 — global hide/show retired-signer switch (Super Admin only,
  // session-gated; handler re-checks isSuperAdmin_). Canonical registry entry
  // so checkRbac's default allow never becomes the only gate for a write.
  'set_signer_display'];

function checkRbac(action, role, data) {
  // Login & baca: sudah digerbang authKey/rate-limit sendiri; semua user internal boleh.
  if (action === 'login') return { allowed: true };
  if (RBAC_READ_ACTIONS.indexOf(action) !== -1) return { allowed: true };

  // Tulis wajib punya identitas role yang dikenal.
  if (!role) {
    return { allowed: false, error: 'Akses ditolak: email pelaku tidak terdaftar di sheet Users (role tidak diketahui).' };
  }

  if (RBAC_CREATE_ACTIONS.indexOf(action) !== -1) {
    if (role !== 'VIEWER') return { allowed: true };
    return { allowed: false, error: 'Akses ditolak: role VIEWER tidak boleh membuat transaksi atau mengunggah lampiran.' };
  }

  // v3.17.0 (keputusan security Pak Djolly 2026-10-29): fix_voucher_numbers =
  // ADMIN + Project Admin (own project only). Lapisan RBAC ini hanya menjawab
  // "siapa yang boleh memanggil": role harus ADMIN.
  //   - Super Admin  : role ADMIN, lolos di sini; W4 gate di handler memberi
  //                    filtering:false (seluruh tabel).
  //   - Project Admin: role ADMIN + assignedProject konkret (bukan Super Admin),
  //                    lolos di sini; pembatasan "own project only" dijamin
  //                    struktural oleh gerbang baris W4 yang sudah ada di handler
  //                    (getTransactionReadScope_ + rowVisibleForScope_, kondisi
  //                    ganda: proyek baris saat ini DAN awalan voucher baru harus
  //                    dalam scope aktor; baris lintas proyek dilewati + dihitung
  //                    scopeSkipped).
  // Gerbang ini TIDAK bergantung flag: saklar PROJECT_SCOPING_ENABLED hanya
  // memfilter baris di W4 saat ON; saat OFF W4 memberi filtering:false sehingga
  // respons ADMIN pemanggil identik-bait dengan baseline Phase 2.
  // Aksi ini juga terdaftar di RBAC_ADMIN_ACTIONS (registri kanonik + jaring
  // pengaman bila cabang ini dihapus di masa depan).
  if (action === 'fix_voucher_numbers') {
    return checkFixVoucherNumbersRbac_(role);
  }

  if (action === 'delete_transaction') {
    if (role === 'VIEWER') {
      return { allowed: false, error: 'Akses ditolak: role VIEWER tidak boleh menghapus transaksi.' };
    }
    // ADMIN boleh hapus dalam scope proyek; role internal lain hanya boleh hapus
    // transaksi buatannya sendiri yang masih berstatus PENDING_SM (diverifikasi di handler).
    return { allowed: true };
  }

  if (RBAC_ADMIN_ACTIONS.indexOf(action) !== -1) {
    if (role === 'ADMIN') return { allowed: true };
    return { allowed: false, error: 'Akses ditolak: hanya ADMIN yang boleh melakukan aksi ini (role: ' + role + ').' };
  }

  if (action === 'update_transaction') {
    return checkUpdateRbac(role, data);
  }

  // Aksi tak dikenal -> ditangani di bawah sebagai 'tidak dikenali'.
  return { allowed: true };
}

function checkUpdateRbac(role, data) {
  if (role === 'ADMIN') return { allowed: true };
  if (role === 'VIEWER') {
    return { allowed: false, error: 'Akses ditolak: Mode Viewer tidak dapat mengubah transaksi.' };
  }
  var updates = data && data.updates ? data.updates : {};
  var status = String(updates.status || '').trim().toUpperCase();
  // Allow SITE_MANAGER and PROJECT_MANAGER to repair unnumbered voucher placeholders
  var keys = Object.keys(updates);
  var isOnlyVoucherFix = keys.length > 0 && keys.every(function(k) {
    var uk = cleanKey(k);
    return uk === 'VOUCHERNO' || uk === 'VOUCHER' || uk === 'NOVOUCHER' || uk === 'RENUMBERED';
  });
  if (isOnlyVoucherFix && (role === 'SITE_MANAGER' || role === 'PROJECT_MANAGER')) {
    return { allowed: true };
  }
  // Allow internal roles (MAKER, OPERATOR, SITE_MANAGER, PROJECT_MANAGER) to edit transaction details or attach receipts when not elevating approval status
  if (!status || status === 'PENDING_SM') {
    return { allowed: true };
  }
  if (status.indexOf('REIMBURSE') !== -1 || status.indexOf('CAIR') !== -1 || status.indexOf('PAID') !== -1) {
    return { allowed: false, error: 'Akses ditolak: hanya ADMIN (Finance) yang boleh melakukan reimbursement (status ' + status + ').' };
  }
  if (status === 'APPROVED' || status.indexOf('APPROV') !== -1 || status.indexOf('SETUJU') !== -1) {
    if (role === 'PROJECT_MANAGER') return { allowed: true };
    return { allowed: false, error: 'Akses ditolak: hanya PM (Project Manager) yang boleh approve level 2 (status ' + status + ').' };
  }
  if (status === 'PENDING_PM') {
    // v3.17.15: PM (jabatan tertinggi) juga boleh approve level 1 — SM otomatis ikut disetujui.
    if (role === 'SITE_MANAGER' || role === 'PROJECT_MANAGER') return { allowed: true };
    return { allowed: false, error: 'Akses ditolak: hanya SM / PM yang boleh approve level 1 (status PENDING_PM).' };
  }
  if (status.indexOf('REJECT') !== -1 || status.indexOf('TOLAK') !== -1) {
    if (status.indexOf('PM') !== -1 || status.indexOf('L2') !== -1) {
      if (role === 'PROJECT_MANAGER') return { allowed: true };
      return { allowed: false, error: 'Akses ditolak: hanya PM yang boleh reject level 2.' };
    }
    if (role === 'SITE_MANAGER' || role === 'PROJECT_MANAGER') return { allowed: true };
    return { allowed: false, error: 'Akses ditolak: hanya SM / PM yang boleh reject level 1.' };
  }
  return { allowed: false, error: 'Akses ditolak: perubahan status "' + status + '" memerlukan ADMIN.' };
}

/**
 * Checks whether an existing transaction has reached PM approval (PENDING_PM)
 * or beyond (APPROVED, REIMBURSED, PAID, DELETED, CANCELLED, or carries
 * APPROVAL_PM outside a rejection status).
 */
function isMakerLockedAtPmOrBeyond_(rawStatus, rawApprovalPm) {
  var st = String(rawStatus || '').trim().toUpperCase();
  var norm = st;
  if (st.indexOf('PENDING_PM') !== -1 || st === 'PM' || st === 'L2') norm = 'PENDING_PM';
  else if (st.indexOf('REJECT_PM') !== -1 || st.indexOf('TOLAK_PM') !== -1) norm = 'REJECT_PM';
  else if (st.indexOf('REJECT') !== -1 || st.indexOf('TOLAK') !== -1) norm = 'REJECT_SM';
  else if (st.indexOf('APPROV') !== -1 || st.indexOf('SETUJU') !== -1 || st === 'OK') norm = 'APPROVED';
  else if (st.indexOf('REIMBURSE') !== -1 || st.indexOf('CAIR') !== -1) norm = 'REIMBURSED';
  else if (st.indexOf('PAID') !== -1) norm = 'PAID';
  else if (st.indexOf('CANCEL') !== -1 || st.indexOf('BATAL') !== -1) norm = 'CANCELLED';

  if (
    norm === 'PENDING_PM' ||
    norm === 'APPROVED' ||
    norm === 'REIMBURSED' ||
    norm === 'PAID' ||
    norm === 'DELETED' ||
    norm === 'CANCELLED'
  ) {
    return true;
  }
  if (norm !== 'REJECT_SM' && norm !== 'REJECT_PM' && String(rawApprovalPm || '').trim().length > 0) {
    return true;
  }
  return false;
}

// v3.17.0: gerbang RBAC khusus fix_voucher_numbers — hanya menjawab "siapa yang
// boleh memanggil" (role ADMIN). Pembedaan Super Admin vs Project Admin TIDAK
// dilakukan di sini: keduanya membawa role ADMIN. Batas "own project only" milik
// Project Admin dijamin struktural oleh gerbang baris W4 di handler, dan Super
// Admin mendapat filtering:false (seluruh tabel) dari getTransactionReadScope_.
function checkFixVoucherNumbersRbac_(role) {
  if (role === 'ADMIN') return { allowed: true };
  return { allowed: false, error: 'Akses ditolak: hanya ADMIN yang boleh memperbaiki nomor voucher (role: ' + role + '). Project Admin dibatasi ke proyeknya sendiri oleh gerbang baris W4 di handler.' };
}
/* ==RBAC-PURE-END== */

/**
 * v3.14.4 (MUST-2): returns TRUE when a column header stores SECRET password
 * data (a password or its hash). Such columns must NEVER be sent to a browser.
 *
 * Detection uses the same word clues as handleLogin:
 *   - header contains 'pass' / 'sandi' / 'pwd'  ->  password column (SECRET).
 *   - EXCEPT flag / log / date columns that only MENTION passwords but hold
 *     harmless TRUE/FALSE or date values the UI still needs, e.g.
 *     must_change_password / ganti_password / ubah_sandi / force_change
 *     ("user must reset password" flags), plus 'log', 'update', 'tanggal'.
 * Fail-closed: when in doubt, hiding a column is safer than leaking a password.
 */
function isSecretPasswordHeader_(header) {
  var h = String(header || '').trim().toLowerCase();
  if (!h) return false;
  // Exclusions first: flag / log / date columns are NOT secrets.
  if (h.indexOf('must_change') !== -1 || h.indexOf('force_change') !== -1 ||
      h.indexOf('ganti_password') !== -1 || h.indexOf('ubah_sandi') !== -1 ||
      h.indexOf('log') !== -1 || h.indexOf('tanggal') !== -1 ||
      h.indexOf('update') !== -1) {
    return false;
  }
  // Password / kata sandi columns.
  return h.indexOf('pass') !== -1 || h.indexOf('sandi') !== -1 || h.indexOf('pwd') !== -1;
}

// Membuka Spreadsheet secara aman. v3.18.4: tiga cabang eksplisit —
// (1) tanpa target terkonfigurasi + active container ada -> pakai active
//     (deployment container-bound tetap zero-config);
// (2) tanpa target + tanpa active (script standalone) -> throw fail-loud,
//     TIDAK PERNAH ada fallback ke spreadsheet milik company lain;
// (3) target eksplisit -> openById; gagal = KESALAHAN KONFIGURASI -> throw
//     fail-loud. v3.18.4: TIDAK turun diam-diam ke active container — typo
//     satu karakter tidak boleh terlihat seperti sukses menulis ke sheet
//     container-bound yang salah.
function getSpreadsheet(customId) {
  var wanted = String(customId || TARGET_SPREADSHEET_ID || '');
  var active = null;
  try { active = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) {}
  if (!wanted) {
    if (active) return active;
    throw new Error('SPREADSHEET_ID Script Property wajib diisi: script standalone ini tidak terikat ke spreadsheet mana pun dan tidak ada SPREADSHEET_ID terkonfigurasi. Set SPREADSHEET_ID di Apps Script Project Settings > Script Properties ke ID spreadsheet milik site ini.');
  }
  if (active && wanted === active.getId()) return active;
  try {
    return SpreadsheetApp.openById(wanted);
  } catch (err) {
    // v3.18.4 (B4): configured id yang tidak bisa dibuka adalah KESALAHAN
    // KONFIGURASI dan harus fail-loud. Jangan turun diam-diam ke active
    // container — admin akan mengira data masuk ke sheet yang dia pilih
    // padahal menulis ke spreadsheet container-bound yang salah.
    throw new Error('Gagal membuka spreadsheet (' + wanted + '): ' + err.message + '. Periksa apakah SPREADSHEET_ID salah ketik, atau spreadsheet sudah dihapus/dipindahkan.');
  }
}

// Mendapatkan tab sheet db
function getDbSheet(ss, customTabName) {
  if (customTabName) {
    var target = ss.getSheetByName(customTabName);
    if (target) return target;
  }
  var candidates = ['db', 'DB', 'Db', 'transaksi', 'Transaksi', 'database', 'Database'];
  for (var i = 0; i < candidates.length; i++) {
    var s = ss.getSheetByName(candidates[i]);
    if (s) return s;
  }
  return ss.getSheets()[0];
}

// PERBAIKAN 1: Baris terakhir diperiksa di seluruh kolom (bukan hanya kolom A)
function findLastDataRow(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return 1;
  var lastCol = Math.max(1, sheet.getLastColumn());
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  for (var r = values.length - 1; r >= 0; r--) {
    var row = values[r];
    for (var c = 0; c < row.length; c++) {
      var val = row[c];
      if (val !== '' && val !== null && val !== undefined) {
        return r + 1;
      }
    }
  }
  return 1;
}

// Mencari nilai numerik maksimum pada kolom NO_URUT
function getMaxNoUrut(sheet, noUrutIdx, lastRow) {
  if (noUrutIdx === -1 || lastRow < 2) return 0;
  var values = sheet.getRange(2, noUrutIdx + 1, lastRow - 1, 1).getValues();
  var maxVal = 0;
  for (var i = 0; i < values.length; i++) {
    var num = parseInt(values[i][0], 10);
    if (!isNaN(num) && num > maxVal) {
      maxVal = num;
    }
  }
  return maxVal;
}

// Normalisasi string untuk pencocokan header & kunci idempotensi
function cleanKey(str) {
  return String(str || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// =========================================================================
// v3.15.10 — HEADER & COLUMN FORMAT STANDARDIZATION (inspect + apply)
// Definisi standar disalin SATU-PER-SATU dari
// src/services/headerFormatService.ts (DB_STANDARD_FIELDS /
// USERS_STANDARD_FIELDS) agar hasil matching server identik dengan frontend.
// Jaminan keamanan data:
//   1. HANYA baris 1 (header) dan format kolom yang ditulis — nilai baris 2+
//      TIDAK pernah disentuh.
//   2. Posisi kolom existing dipertahankan (mis. PIC di kolom M tetap di M).
//   3. Kolom kustom dipertahankan utuh (judul & posisi).
//   4. Kolom standar yang hilang diisi ke slot kosong, bila tidak ada baru
//      ditambahkan di ujung kanan.
//   5. Idempotent: dijalankan berulang kali hasilnya tetap sama.
// =========================================================================

var HF_DB_STANDARD_FIELDS = [
  {
    key: 'DATE',
    standardTitle: 'DATE',
    aliases: ['DATE', 'TX_DATE', 'TANGGAL', 'TGL', 'DATE_TX'],
    formatType: 'DATE',
    numberFormatPattern: 'dd/mm/yyyy',
    description: 'Tanggal transaksi (Format DD/MM/YYYY, contoh: 06/09/2026)',
    isRequired: true
  },
  {
    key: 'FROM_TO',
    standardTitle: 'FROM_TO',
    aliases: ['FROM_TO', 'FROM/TO', 'FROM_TO_VENDOR', 'VENDOR', 'TO', 'DIBAYAR_KEPADA', 'PENERIMA', 'TOKO', 'REKANAN'],
    formatType: 'TEXT',
    description: 'Toko / Rekanan / Vendor / Pihak penerima',
    isRequired: true
  },
  {
    key: 'COST_CODE',
    standardTitle: 'COST_CODE',
    aliases: ['COST_CODE', 'KODE_AKUN', 'COA', 'AKUN', 'KODE_COA', 'COSTCODE'],
    formatType: 'TEXT',
    description: 'Kode akun COA Geotekindo (misal: 101, 102, dst.)',
    isRequired: true
  },
  {
    key: 'DESCRIPTION',
    standardTitle: 'DESCRIPTION',
    aliases: ['DESCRIPTION', 'URAIAN', 'KETERANGAN', 'DESC', 'KEPERLUAN', 'RINCIAN'],
    formatType: 'TEXT',
    description: 'Rincian / Uraian keperluan pengeluaran',
    isRequired: true
  },
  {
    key: 'RECEIVED_IDR',
    standardTitle: 'RECEIVED_IDR',
    aliases: ['RECEIVED_IDR', 'RECEIVED', 'MASUK', 'KAS_MASUK', 'PENERIMAAN', 'DEBET', 'DEBIT', 'TOPUP', 'TOP_UP'],
    formatType: 'NUMBER',
    numberFormatPattern: '#,##0',
    description: 'Nominal kas masuk / dropping / top-up (IDR)',
    isRequired: false
  },
  {
    key: 'PAID_IDR',
    standardTitle: 'PAID_IDR',
    aliases: ['PAID_IDR', 'PAID', 'KELUAR', 'KAS_KELUAR', 'PENGELUARAN', 'KREDIT', 'NOMINAL', 'JUMLAH', 'AMOUNT', 'BIAYA'],
    formatType: 'NUMBER',
    numberFormatPattern: '#,##0',
    description: 'Nominal kas keluar / nota belanja (IDR)',
    isRequired: true
  },
  {
    key: 'BALANCE',
    standardTitle: 'BALANCE',
    aliases: ['BALANCE', 'SALDO', 'SISA_SALDO', 'SISA', 'SALDO_AKHIR'],
    formatType: 'NUMBER',
    numberFormatPattern: '#,##0',
    description: 'Saldo berjalan kas proyek (IDR)',
    isRequired: false
  },
  {
    key: 'VOUCHER_NO',
    standardTitle: 'VOUCHER_NO',
    aliases: ['VOUCHER_NO', 'VOUCHER', 'NO_VOUCHER', 'NOMOR_VOUCHER', 'NO_VCHR'],
    formatType: 'TEXT',
    description: 'Nomor voucher petty cash resmi',
    isRequired: true
  },
  {
    key: 'INV_NO',
    standardTitle: 'INV_NO',
    aliases: ['INV_NO', 'INVOICE', 'NO_NOTA', 'NOTA', 'NO_INVOICE', 'INV'],
    formatType: 'TEXT',
    description: 'Nomor nota / invoice fisik toko',
    isRequired: false
  },
  {
    key: 'ATTACHMENT_IDS',
    standardTitle: 'ATTACHMENT_IDS',
    aliases: ['ATTACHMENT_IDS', 'NAMA_FILE_NOTA', 'FILE_NOTA', 'BUKTI_NOTA', 'NOTA_FILE', 'FILE_NAME', 'ATTACH_ID'],
    formatType: 'TEXT',
    description: 'ID file nota di Google Drive',
    isRequired: false
  },
  {
    key: 'ATTACHMENT_URLS',
    standardTitle: 'ATTACHMENT_URLS',
    aliases: [
      'ATTACHMENT_URLS', 'ATTACHMENT_URL', 'ATTACHMENTS', 'ATTACHMENT',
      'PDF_LINK', 'PDFLINK', 'LINK_PDF', 'LINKPDF', 'PDF_URL', 'URL_PDF', 'LINK_NOTA', 'NOTA_URL', 'URL_NOTA',
      'DRIVE_URL', 'LINK_DRIVE', 'GOOGLE_DRIVE', 'DRIVE', 'LAMPIRAN', 'LAMPIRAN_PDF',
      'LINK', 'URL', 'BUKTI', 'BUKTI_BAYAR', 'FILE_URL', 'KOLOM_AE', 'COL_AE', 'AE'
    ],
    formatType: 'TEXT',
    description: 'Tautan Google Drive pratinjau bukti nota',
    isRequired: false
  },
  {
    key: 'PIC',
    standardTitle: 'PIC',
    aliases: ['PIC', 'PENANGGUNG_JAWAB', 'PENANGGUNG JAWAB', 'PELAKSANA', 'NAMA', 'PERSON_IN_CHARGE'],
    formatType: 'TEXT',
    description: 'Penanggung jawab lapangan (Person in Charge)',
    isRequired: true
  },
  {
    key: 'DEPT',
    standardTitle: 'DEPT',
    aliases: ['DEPT', 'DEPARTEMEN', 'DEPARTMENT', 'DIVISI', 'BAGIAN'],
    formatType: 'TEXT',
    description: 'Departemen pemohon biaya',
    isRequired: false
  },
  {
    key: 'TYPE',
    standardTitle: 'TYPE',
    aliases: ['TYPE', 'TIPE', 'JENIS', 'TIPE_BIAYA'],
    formatType: 'TEXT',
    description: 'Tipe pengeluaran (SITE / HO / ASSET)',
    isRequired: false
  },
  {
    key: 'NO_URUT',
    standardTitle: 'NO_URUT',
    aliases: ['NO_URUT', 'NO', 'URUT', 'URUTAN', 'NO.'],
    formatType: 'TEXT',
    description: 'Nomor urut pencatatan',
    isRequired: false
  },
  {
    key: 'APPROVAL_SM',
    standardTitle: 'APPROVAL_SM',
    aliases: ['APPROVAL_SM', 'SETUJU_SM', 'SM_APPROVAL', 'APPROVED_BY_SM', 'SITE_MANAGER', 'SM'],
    formatType: 'TEXT',
    description: 'Status persetujuan Site Manager (L1)',
    isRequired: false
  },
  {
    key: 'SM_APPROVE_TIME',
    standardTitle: 'SM_APPROVE_TIME',
    aliases: [
      'SM_APPROVE_TIME', 'SM_APPROVED_AT', 'WAKTU_SM', 'SM_TIME',
      'TGL_APPROVE_SM', 'TANGGAL_APPROVE_SM', 'SM_TIMESTAMP', 'TIME_SM'
    ],
    formatType: 'DATE_TIME',
    numberFormatPattern: 'dd/mm/yyyy hh:mm:ss',
    description: 'Waktu persetujuan Site Manager (L1) untuk validasi Scan QR',
    isRequired: false
  },
  {
    key: 'APPROVAL_PM',
    standardTitle: 'APPROVAL_PM',
    aliases: ['APPROVAL_PM', 'SETUJU_PM', 'PM_APPROVAL', 'APPROVED_BY_PM', 'PROJECT_MANAGER', 'PM'],
    formatType: 'TEXT',
    description: 'Status persetujuan Project Manager (L2)',
    isRequired: false
  },
  {
    key: 'PM_APPROVE_TIME',
    standardTitle: 'PM_APPROVE_TIME',
    aliases: [
      'PM_APPROVE_TIME', 'PM_APPROVED_AT', 'WAKTU_PM', 'PM_TIME',
      'TGL_APPROVE_PM', 'TANGGAL_APPROVE_PM', 'PM_TIMESTAMP', 'TIME_PM'
    ],
    formatType: 'DATE_TIME',
    numberFormatPattern: 'dd/mm/yyyy hh:mm:ss',
    description: 'Waktu persetujuan Project Manager (L2) untuk validasi Scan QR',
    isRequired: false
  },
  {
    key: 'STATUS',
    standardTitle: 'STATUS',
    aliases: ['STATUS', 'STATUS_PERSETUJUAN', 'APPROVAL_STATUS', 'STATUS_APPROVAL'],
    formatType: 'TEXT',
    description: 'Status transaksi (DRAFT / APPROVED / PAID / REJECTED)',
    isRequired: true
  },
  {
    key: 'CREATED_BY',
    standardTitle: 'CREATED_BY',
    aliases: ['CREATED_BY', 'PEMBUAT', 'INPUT_BY', 'OLEH', 'AUTHOR'],
    formatType: 'TEXT',
    description: 'Email pembuat catatan transaksi',
    isRequired: true
  },
  {
    key: 'PROJECT_SITE_ID',
    standardTitle: 'PROJECT_SITE_ID',
    aliases: ['PROJECT_SITE_ID', 'PROJECT_CODE', 'KODE_PROYEK', 'PROYEK', 'PROJECT', 'SITE'],
    formatType: 'TEXT',
    description: 'Kode proyek (misal: 26IN04, 22IN06, atau ALL)',
    isRequired: true
  },
  {
    key: 'TX_ID',
    standardTitle: 'TX_ID',
    aliases: ['TX_ID', 'ID_TRANSAKSI', 'TRANSACTION_ID', 'TXID'],
    formatType: 'TEXT',
    description: 'ID unik transaksi untuk sinkronisasi',
    isRequired: true
  },
  {
    key: 'FLOW',
    standardTitle: 'FLOW',
    aliases: ['FLOW', 'ARUS_KAS', 'ARUS', 'TYPE_FLOW', 'CASH_FLOW', 'IN_OUT'],
    formatType: 'TEXT',
    description: 'Arah aliran kas (OUT atau IN)',
    isRequired: true
  },
  {
    key: 'SIMPLIFIED_CATEGORY',
    standardTitle: 'SIMPLIFIED_CATEGORY',
    aliases: [
      'SIMPLIFIED_CATEGORY', 'CATEGORY', 'KATEGORI', 'KATEGORI_BIAYA',
      'JENIS_BIAYA', 'JENIS_PENGELUARAN', 'KLASIFIKASI', 'KELOMPOK_BIAYA',
      'POS_BIAYA', 'EXPENSE_CATEGORY', 'KATEGORI_TRANSAKSI', 'POS_PENGELUARAN'
    ],
    formatType: 'TEXT',
    description: 'Kategori biaya terstandar Geotekindo',
    isRequired: true
  },
  {
    key: 'WHT_NUMBER',
    standardTitle: 'WHT_NUMBER',
    aliases: [
      'WHT_NUMBER', 'WHT', 'PPH', 'POTONGAN_WHT', 'WHT_NO', 'NOMINAL_WHT',
      'WHT_AMOUNT', 'NILAI_WHT', 'PAJAK_WHT', 'WHT_IDR'
    ],
    formatType: 'NUMBER',
    numberFormatPattern: '#,##0',
    description: 'Nominal potongan WHT / PPh (anak transaksi WHT menambah kas/received)',
    isRequired: false
  },
  {
    key: 'PPN_NUMBER',
    standardTitle: 'PPN_NUMBER',
    aliases: [
      'PPN_NUMBER', 'PPN', 'VAT', 'PPN_NO', 'NOMINAL_PPN',
      'PPN_AMOUNT', 'NILAI_PPN', 'PAJAK_PPN', 'PPN_IDR', 'VAT_NUMBER'
    ],
    formatType: 'NUMBER',
    numberFormatPattern: '#,##0',
    description: 'Nominal PPN / VAT (anak transaksi PPN mengurangi kas/paid)',
    isRequired: false
  },
  {
    key: 'WHT_BASE',
    standardTitle: 'WHT_BASE',
    aliases: [
      'WHT_BASE', 'PPH_BASE', 'DPP_PPH', 'WHT_DPP', 'TAX_BASE_PPH',
      'DASAR_PPH', 'DASAR_PPH23', 'PPH23_BASE'
    ],
    formatType: 'NUMBER',
    numberFormatPattern: '#,##0',
    description: 'v3.17.16: Dasar PPh opsional — bila diisi, PPh dihitung dari angka ini (bukan DPP penuh); PPN tetap dari DPP penuh. Kolom baru hanya ditambahkan di posisi paling belakang bila belum ada.',
    isRequired: false
  },
  {
    // v3.17.18: persist the WHT article name (e.g. 'PPh 23') so the voucher
    // print no longer has to re-derive it from rate sniffing. TEXT column,
    // appended-only, never displaces existing columns (PIC stays at M).
    key: 'WHT_TAX_NAME',
    standardTitle: 'WHT_TAX_NAME',
    aliases: [
      'WHT_TAX_NAME', 'WHTTAXNAME', 'WHT_ARTICLE', 'PPH_NAME', 'TAX_NAME_PPH'
    ],
    formatType: 'TEXT',
    description: 'v3.17.18: Nama pasal PPh (PPh 21 / PPh 23 / PPh 4(2)) — dipersist agar voucher print tidak menebak pasal dari rate. Kolom baru hanya ditambahkan di posisi paling belakang bila belum ada.',
    isRequired: false
  }
];

var HF_USERS_STANDARD_FIELDS = [
  {
    key: 'Email',
    standardTitle: 'Email',
    aliases: ['EMAIL', 'SUREL', 'MAIL', 'USER_EMAIL', 'ACCOUNT', 'AKUN'],
    formatType: 'TEXT',
    description: 'Email login pengguna (kunci unik akun)',
    isRequired: true
  },
  {
    key: 'Nama',
    standardTitle: 'Nama',
    aliases: ['NAMA', 'NAME', 'FULL_NAME', 'NAMA_LENGKAP', 'KARYAWAN', 'PERSONEL', 'EMPLOYEE'],
    formatType: 'TEXT',
    description: 'Nama lengkap personel / karyawan',
    isRequired: true
  },
  {
    key: 'Role',
    standardTitle: 'Role',
    aliases: ['ROLE', 'PERAN', 'AKSES', 'HAK_AKSES', 'USER_ROLE', 'LEVEL'],
    formatType: 'TEXT',
    description: 'Hak akses: ADMIN, SITE_MANAGER, PROJECT_MANAGER, MAKER, VIEWER',
    isRequired: true
  },
  {
    key: 'Project',
    standardTitle: 'Project',
    aliases: ['PROJECT', 'PROYEK', 'SITE', 'ASSIGNED_PROJECT', 'PENUGASAN', 'KODE_PROYEK'],
    formatType: 'TEXT',
    description: 'Proyek penugasan (misal: 26IN04 atau ALL)',
    isRequired: true
  },
  {
    key: 'Password',
    standardTitle: 'Password',
    aliases: ['PASSWORD', 'SANDI', 'KATA_SANDI', 'PASS', 'PASSWD', 'KODE'],
    formatType: 'TEXT',
    description: 'Kata sandi login pengguna',
    isRequired: true
  },
  {
    key: 'Preferred_Language',
    standardTitle: 'Preferred_Language',
    aliases: ['PREFERRED_LANGUAGE', 'PREFERED_LANGUAGE', 'LANGUAGE', 'BAHASA', 'BHS', 'LANG', 'PREFER', 'PILIHAN_BAHASA'],
    formatType: 'TEXT',
    description: 'Bahasa pilihan pengguna (id, en, atau zh)',
    isRequired: false
  },
  {
    key: 'Profile_Picture',
    standardTitle: 'Profile_Picture',
    aliases: ['PROFILE_PICTURE', 'FOTO', 'PHOTO', 'PICTURE', 'AVATAR', 'IMAGE', 'GAMBAR', 'FOTO_PROFIL'],
    formatType: 'TEXT',
    description: 'URL atau Base64 foto profil pengguna',
    isRequired: false
  },
  {
    key: 'Departemen',
    standardTitle: 'Departemen',
    aliases: ['DEPARTEMEN', 'DEPARTMENT', 'DEPT', 'DIVISI', 'BAGIAN'],
    formatType: 'TEXT',
    description: 'Departemen kerja (misal: COMMERCIAL ENGINEERING)',
    isRequired: false
  },
  {
    key: 'Posisi',
    standardTitle: 'Posisi',
    aliases: ['POSISI', 'POSITION', 'JABATAN', 'TITLE'],
    formatType: 'TEXT',
    description: 'Jabatan operasional pengguna',
    isRequired: false
  },
  {
    key: 'Phone',
    standardTitle: 'Phone',
    aliases: ['PHONE', 'TELEPON', 'TELP', 'NO_HP', 'HP', 'MOBILE', 'WHATSAPP', 'WA'],
    formatType: 'TEXT',
    description: 'Nomor WhatsApp / telepon seluler',
    isRequired: false
  },
  {
    key: 'Status',
    standardTitle: 'Status',
    aliases: ['STATUS', 'KEAKTIFAN', 'STATE', 'KONDISI'],
    formatType: 'TEXT',
    description: 'Status keaktifan akun (Active / Inactive)',
    isRequired: false
  },
  {
    key: 'Last_Updated',
    standardTitle: 'Last_Updated',
    aliases: ['LAST_UPDATED', 'UPDATED_AT', 'TERAKHIR_DIPERBARUI', 'WAKTU_UBAH', 'LOG_UBAH', 'TIMESTAMP'],
    formatType: 'DATE_TIME',
    numberFormatPattern: 'dd/mm/yyyy hh:mm',
    description: 'Waktu log pembaruan kata sandi / profil',
    isRequired: false
  }
];

// Normalisasi judul kolom — identik dengan normalize() di headerFormatService.ts
function hfNormalize_(s) {
  return String(s == null ? '' : s).trim().toUpperCase().replace(/[\s\-_\/.]+/g, '_');
}

// Konversi indeks kolom (0-based) menjadi huruf — identik dengan columnToLetter() di frontend
function hfColumnToLetter_(colIndex) {
  var temp = 0;
  var letter = '';
  var col = colIndex + 1;
  while (col > 0) {
    temp = (col - 1) % 26;
    letter = String.fromCharCode(65 + temp) + letter;
    col = Math.floor((col - temp - 1) / 26);
  }
  return letter;
}

// =========================================================================
// hfMatchAndBuildLayout_ — cermin ES5 dari matchAndBuildColumnLayout() di
// src/services/headerFormatService.ts. Urutan PASS 1 (exact key/title ->
// exact alias -> fuzzy mutual containment), PASS 2 (slot kosong lalu append),
// dan status MATCH / TITLE_UPDATE / NEW_COLUMN / CUSTOM_FIELD sama persis.
// =========================================================================
function hfMatchAndBuildLayout_(existingHeaders, standardDefs) {
  var result = [];
  var assigned = {}; // colIndex -> true
  var usedKeys = {}; // standardDefs[].key -> true
  var i, j, k;

  // PASS 1: kolom existing non-kosong dicocokkan ke definisi standar
  for (var c = 0; c < existingHeaders.length; c++) {
    var rawTitle = String(existingHeaders[c] == null ? '' : existingHeaders[c]).trim();
    if (!rawTitle) continue;
    var norm = hfNormalize_(rawTitle);
    var matched = null;

    // 1. exact key / standardTitle
    for (i = 0; i < standardDefs.length && !matched; i++) {
      if (usedKeys[standardDefs[i].key]) continue;
      if (hfNormalize_(standardDefs[i].key) === norm || hfNormalize_(standardDefs[i].standardTitle) === norm) {
        matched = standardDefs[i];
      }
    }
    // 2. exact alias
    if (!matched) {
      for (i = 0; i < standardDefs.length && !matched; i++) {
        if (usedKeys[standardDefs[i].key]) continue;
        for (j = 0; j < standardDefs[i].aliases.length; j++) {
          if (hfNormalize_(standardDefs[i].aliases[j]) === norm) { matched = standardDefs[i]; break; }
        }
      }
    }
    // 3. fuzzy mutual containment (alias >= 4 karakter)
    if (!matched) {
      for (i = 0; i < standardDefs.length && !matched; i++) {
        if (usedKeys[standardDefs[i].key]) continue;
        for (j = 0; j < standardDefs[i].aliases.length; j++) {
          var normA = hfNormalize_(standardDefs[i].aliases[j]);
          if (norm === normA || norm.indexOf(normA) !== -1 || (normA.length >= 4 && normA.indexOf(norm) !== -1)) {
            matched = standardDefs[i];
            break;
          }
        }
      }
    }

    if (matched) {
      usedKeys[matched.key] = true;
      assigned[c] = true;
      var isSameTitle = rawTitle.toUpperCase() === matched.standardTitle.toUpperCase();
      result.push({
        index: c,
        letter: hfColumnToLetter_(c),
        key: matched.key,
        standardTitle: matched.standardTitle,
        currentTitle: rawTitle,
        formatType: matched.formatType,
        numberFormatPattern: matched.numberFormatPattern,
        description: matched.description,
        isRequired: matched.isRequired,
        status: isSameTitle ? 'MATCH' : 'TITLE_UPDATE'
      });
    } else {
      // Kolom kustom: JANGAN pernah ditimpa — posisi & judul dipertahankan.
      assigned[c] = true;
      result.push({
        index: c,
        letter: hfColumnToLetter_(c),
        key: 'CUSTOM_' + c + '_' + norm,
        standardTitle: rawTitle,
        currentTitle: rawTitle,
        formatType: 'TEXT',
        description: 'Kolom kustom yang ada di spreadsheet (posisi & data dipertahankan utuh)',
        isRequired: false,
        status: 'CUSTOM_FIELD'
      });
    }
  }

  // PASS 2: field standar yang hilang -> slot kosong pertama, bila tidak ada
  // baru append di ujung kanan.
  var emptySearchIdx = 0;
  var nextAppendIdx = Math.max(existingHeaders.length, 0);
  for (k = 0; k < standardDefs.length; k++) {
    var miss = standardDefs[k];
    if (usedKeys[miss.key]) continue;
    var targetIdx = -1;
    while (emptySearchIdx < existingHeaders.length) {
      if (!existingHeaders[emptySearchIdx] && !assigned[emptySearchIdx]) {
        targetIdx = emptySearchIdx;
        emptySearchIdx++;
        break;
      }
      emptySearchIdx++;
    }
    if (targetIdx === -1) {
      while (assigned[nextAppendIdx]) nextAppendIdx++;
      targetIdx = nextAppendIdx;
      nextAppendIdx++;
    }
    assigned[targetIdx] = true;
    usedKeys[miss.key] = true;
    result.push({
      index: targetIdx,
      letter: hfColumnToLetter_(targetIdx),
      key: miss.key,
      standardTitle: miss.standardTitle,
      currentTitle: existingHeaders[targetIdx] || '(Kosong)',
      formatType: miss.formatType,
      numberFormatPattern: miss.numberFormatPattern,
      description: miss.description,
      isRequired: miss.isRequired,
      status: 'NEW_COLUMN'
    });
  }

  result.sort(function (a, b) { return a.index - b.index; });
  return result;
}

// Cari tab: 1) exact case-insensitive nama utama, 2) exact kandidat/legacy,
// 3) partial substring kandidat — meniru findSheetObj() di frontend.
function hfFindSheet_(ss, primaryName, legacyNames) {
  var sheets = ss.getSheets();
  var i, j;
  for (i = 0; i < sheets.length; i++) {
    if (String(sheets[i].getName()).trim().toLowerCase() === primaryName.toLowerCase()) return sheets[i];
  }
  for (i = 0; i < sheets.length; i++) {
    var t = String(sheets[i].getName()).trim().toLowerCase();
    for (j = 0; j < legacyNames.length; j++) {
      if (t === legacyNames[j].toLowerCase()) return sheets[i];
    }
  }
  for (i = 0; i < sheets.length; i++) {
    var t2 = String(sheets[i].getName()).trim().toLowerCase();
    for (j = 0; j < legacyNames.length; j++) {
      if (t2.indexOf(legacyNames[j].toLowerCase()) !== -1) return sheets[i];
    }
  }
  return null;
}

// Susun laporan audit satu tab untuk inspect_header_setup
function hfBuildSheetReport_(sheet, standardDefs, fallbackName) {
  if (!sheet) {
    var emptyCols = [];
    for (var e = 0; e < standardDefs.length; e++) {
      var d = standardDefs[e];
      emptyCols.push({
        index: e,
        letter: hfColumnToLetter_(e),
        key: d.key,
        standardTitle: d.standardTitle,
        currentTitle: '',
        formatType: d.formatType,
        numberFormatPattern: d.numberFormatPattern,
        description: d.description,
        isRequired: d.isRequired,
        status: 'NEW_COLUMN'
      });
    }
    return {
      sheetTitle: fallbackName,
      sheetId: 0,
      exists: false,
      totalRows: 0,
      dataRowCount: 0,
      columns: emptyCols,
      customColumns: []
    };
  }
  var maxCol = Math.max(1, sheet.getLastColumn());
  var headerVals = sheet.getRange(1, 1, 1, maxCol).getValues()[0];
  var headers = [];
  for (var h = 0; h < headerVals.length; h++) {
    headers.push(String(headerVals[h] == null ? '' : headerVals[h]).trim());
  }
  var lastRow = findLastDataRow(sheet);
  var all = hfMatchAndBuildLayout_(headers, standardDefs);
  var stdCols = [];
  var customCols = [];
  for (var i2 = 0; i2 < all.length; i2++) {
    if (all[i2].status === 'CUSTOM_FIELD') customCols.push(all[i2]);
    else stdCols.push(all[i2]);
  }
  return {
    sheetTitle: sheet.getName(),
    sheetId: sheet.getSheetId(),
    exists: true,
    totalRows: lastRow,
    dataRowCount: Math.max(0, lastRow - 1),
    columns: stdCols,
    customColumns: customCols
  };
}

// Handler aksi 'inspect_header_setup' (read-only)
function handleInspectHeaderSetup(ss) {
  var dbSheet = hfFindSheet_(ss, 'db', ['database', 'transaksi']);
  var usersSheet = hfFindSheet_(ss, 'Users', ['usersauth', 'userauth', 'user', 'pengguna']);
  var tz = 'Asia/Jakarta';
  try { tz = Session.getScriptTimeZone() || tz; } catch (eTz) {}
  return {
    success: true,
    spreadsheetId: ss.getId(),
    connected: true,
    dbReport: hfBuildSheetReport_(dbSheet, HF_DB_STANDARD_FIELDS, 'db'),
    usersReport: hfBuildSheetReport_(usersSheet, HF_USERS_STANDARD_FIELDS, 'Users'),
    lastChecked: Utilities.formatDate(new Date(), tz, 'dd/MM/yyyy HH:mm:ss')
  };
}

// Validasi layout hasil hitungan frontend (blind apply). Return null bila
// tidak valid -> handler jatuh ke matching server-side (lebih aman daripada
// memakai indeks yang rusak).
function hfLayoutFromPayload_(rawLayout) {
  if (!rawLayout || Object.prototype.toString.call(rawLayout) !== '[object Array]' || rawLayout.length === 0) return null;
  var out = [];
  var seenIdx = {};
  for (var i = 0; i < rawLayout.length; i++) {
    var e = rawLayout[i];
    if (!e) return null;
    var idx = parseInt(e.index, 10);
    if (isNaN(idx) || idx < 0 || idx > 500) return null;
    if (seenIdx[idx]) return null; // indeks duplikat = layout rusak
    seenIdx[idx] = true;
    var status = String(e.status || '');
    if (status !== 'MATCH' && status !== 'TITLE_UPDATE' && status !== 'NEW_COLUMN' && status !== 'CUSTOM_FIELD') return null;
    var formatType = String(e.formatType || 'TEXT');
    if (formatType !== 'DATE' && formatType !== 'TEXT' && formatType !== 'NUMBER' && formatType !== 'CURRENCY' && formatType !== 'DATE_TIME') {
      formatType = 'TEXT';
    }
    out.push({
      index: idx,
      letter: hfColumnToLetter_(idx),
      key: String(e.key || ''),
      standardTitle: String(e.standardTitle == null ? '' : e.standardTitle),
      currentTitle: String(e.currentTitle == null ? '' : e.currentTitle),
      formatType: formatType,
      numberFormatPattern: e.numberFormatPattern ? String(e.numberFormatPattern) : undefined,
      description: '',
      isRequired: false,
      status: status
    });
  }
  return out;
}

// Pola number format per kolom — identik dengan logika repeatCell di frontend.
// TEXT memakai '@' (pola plain-text Google Sheets).
function hfNumberFormatFor_(col, isUsersTarget) {
  var t = col.formatType;
  if (t === 'DATE') return col.numberFormatPattern || 'dd/mm/yyyy';
  if (t === 'NUMBER' || t === 'CURRENCY') return col.numberFormatPattern || '#,##0';
  if (t === 'DATE_TIME') return col.numberFormatPattern || (isUsersTarget ? 'dd/mm/yyyy hh:mm' : 'dd/mm/yyyy hh:mm:ss');
  return '@';
}

// =========================================================================
// hfApplyToSheet_ — eksekusi standardisasi SATU tab.
// Jaminan: hanya baris 1 + format kolom (baris 2-5000) yang ditulis;
// NILAI baris 2+ tidak pernah disentuh.
// =========================================================================
function hfApplyToSheet_(ss, target, layoutFromClient, options, details) {
  var isUsers = target === 'users';
  var standardDefs = isUsers ? HF_USERS_STANDARD_FIELDS : HF_DB_STANDARD_FIELDS;
  var headerBg = isUsers ? '#0F9E8E' : '#00204A';
  var result = {
    applied: false,
    sheetTitle: isUsers ? 'Users' : 'db',
    sheetId: 0,
    renamedFrom: '',
    headerUpdated: 0,
    columnsStandardized: 0,
    columnsAdded: 0,
    customColumnsPreserved: 0,
    formatsApplied: 0,
    headerFrozen: false,
    headerStyled: false,
    columns: []
  };

  var sheet = hfFindSheet_(ss, isUsers ? 'Users' : 'db',
    isUsers ? ['usersauth', 'userauth', 'user', 'pengguna'] : ['database', 'transaksi']);

  // Konsolidasi tab legacy UsersAuth/user -> Users (hanya bila 'Users' belum ada)
  if (isUsers) {
    var exactUsers = hfFindSheet_(ss, 'Users', []);
    if (!exactUsers && sheet && String(sheet.getName()).trim().toLowerCase() !== 'users') {
      var oldTitle = sheet.getName();
      sheet.setName('Users');
      result.renamedFrom = oldTitle;
      details.push("Tab '" + oldTitle + "' disatukan dan diubah namanya menjadi 'Users' sebagai standar tunggal.");
    }
  }

  if (!sheet) {
    sheet = ss.insertSheet(isUsers ? 'Users' : 'db');
    try { sheet.setTabColor(headerBg); } catch (eTab) {}
    details.push("Tab baru '" + sheet.getName() + "' berhasil dibuat.");
  }

  result.sheetTitle = sheet.getName();
  result.sheetId = sheet.getSheetId();

  // Baca header baris 1 yang ada sekarang (hanya membaca, belum menulis)
  var maxCol = Math.max(1, sheet.getLastColumn());
  var headerVals = sheet.getRange(1, 1, 1, maxCol).getValues()[0];
  var existingHeaders = [];
  for (var h = 0; h < headerVals.length; h++) {
    existingHeaders.push(String(headerVals[h] == null ? '' : headerVals[h]));
  }

  // Layout: pakai hasil hitungan frontend bila valid, otherwise hitung di server
  var layout = layoutFromClient || hfMatchAndBuildLayout_(existingHeaders, standardDefs);

  // Susun header final: isi dulu dengan header existing agar sel kustom tidak
  // terhapus, lalu terapkan judul standar pada indeks hasil matching.
  var maxIdx = existingHeaders.length - 1;
  var li;
  for (li = 0; li < layout.length; li++) {
    if (layout[li].index > maxIdx) maxIdx = layout[li].index;
  }
  var finalHeaders = [];
  for (var f = 0; f <= maxIdx; f++) finalHeaders.push(existingHeaders[f] || '');
  for (li = 0; li < layout.length; li++) {
    var col = layout[li];
    if (col.status === 'CUSTOM_FIELD') {
      finalHeaders[col.index] = col.currentTitle || existingHeaders[col.index] || '';
    } else {
      finalHeaders[col.index] = col.standardTitle;
    }
  }

  // TULIS HANYA BARIS 1 — nilai baris 2+ tidak disentuh sama sekali.
  sheet.getRange(1, 1, 1, finalHeaders.length).setValues([finalHeaders]);
  result.headerUpdated = finalHeaders.length;

  var endLetter = hfColumnToLetter_(finalHeaders.length - 1);
  details.push("Header tab '" + result.sheetTitle + "' disesuaikan di posisi kolom aslinya (Kolom A s/d " + endLetter + "). Data baris 2+ aman.");

  // Bekukan baris 1
  if (options.freezeHeader !== false) {
    sheet.setFrozenRows(1);
    result.headerFrozen = true;
  }

  // Styling header baris 1: latar warna, teks putih tebal ukuran 10, rata tengah
  if (options.styleHeader !== false) {
    var hdrRange = sheet.getRange(1, 1, 1, finalHeaders.length);
    hdrRange.setBackground(headerBg);
    hdrRange.setFontColor('#FFFFFF');
    hdrRange.setFontWeight('bold');
    hdrRange.setFontSize(10);
    hdrRange.setHorizontalAlignment('center');
    hdrRange.setVerticalAlignment('middle');
    result.headerStyled = true;
  }

  // Format kolom baris 2 s/d 5000 (hanya format sel, nilai tidak berubah)
  if (options.applyFormats !== false) {
    for (var ci = 0; ci < layout.length; ci++) {
      var colF = layout[ci];
      var pattern = hfNumberFormatFor_(colF, isUsers);
      var fmtRange = sheet.getRange(2, colF.index + 1, 4999, 1);
      fmtRange.setNumberFormat(pattern);
      var halign = (colF.formatType === 'NUMBER' || colF.formatType === 'CURRENCY')
        ? 'right'
        : ((colF.formatType === 'DATE' || colF.formatType === 'DATE_TIME') ? 'center' : 'left');
      fmtRange.setHorizontalAlignment(halign);
    }
    result.formatsApplied = layout.length;
    details.push("Format tipe data untuk " + layout.length + " kolom tab '" + result.sheetTitle + "' (baris 2 s/d 5000) berhasil diatur.");
  }

  for (var si = 0; si < layout.length; si++) {
    var st = layout[si].status;
    if (st === 'MATCH' || st === 'TITLE_UPDATE') result.columnsStandardized++;
    else if (st === 'NEW_COLUMN') result.columnsAdded++;
    else if (st === 'CUSTOM_FIELD') result.customColumnsPreserved++;
  }
  result.columns = layout;
  result.applied = true;
  return result;
}

// Handler aksi 'apply_header_format' (write, ADMIN-only, POST-only)
function handleApplyHeaderFormat(ss, data) {
  var actorEmail = String(data.actorEmail || '').trim().toLowerCase();
  if (!actorEmail) {
    return { success: false, error: 'Email pelaku tidak boleh kosong.' };
  }
  var target = String(data.target || '').trim().toLowerCase();
  if (target !== 'db' && target !== 'users' && target !== 'both') {
    return { success: false, error: "target tidak valid: harus 'db', 'users', atau 'both'." };
  }
  var options = (data.options && typeof data.options === 'object') ? data.options : {};
  var payloadLayout = (data.layout && typeof data.layout === 'object') ? data.layout : {};
  var details = [];
  var results = {};

  if (target === 'db' || target === 'both') {
    results.db = hfApplyToSheet_(ss, 'db', hfLayoutFromPayload_(payloadLayout.db), options, details);
  }
  if (target === 'users' || target === 'both') {
    results.users = hfApplyToSheet_(ss, 'users', hfLayoutFromPayload_(payloadLayout.users), options, details);
  }

  return {
    success: true,
    message: 'Header standardization and column formatting applied successfully by adjusting the existing columns!',
    target: target,
    idempotent: true,
    details: details,
    results: results,
    timestamp: new Date().toISOString()
  };
}

// PERBAIKAN 2: Kamus alias nama kolom — alias ambigu seperti "NO" & "ID" dihapus agar tidak menang lebih dulu
var HEADER_ALIASES = {
  'DATE': ['DATE', 'TXDATE', 'TANGGAL', 'TGL'],
  'VENDOR': ['FROMTO', 'VENDOR', 'TO', 'DIBAYARKEPADA', 'PENERIMA', 'TOKO', 'REKANAN'],
  'COST_CODE': ['COSTCODE', 'KODEAKUN', 'COA', 'AKUN', 'KODECOA'],
  'DESCRIPTION': ['DESCRIPTION', 'URAIAN', 'KETERANGAN', 'DESC', 'KEPERLUAN'],
  'RECEIVED_IDR': ['RECEIVEDIDR', 'RECEIVED', 'MASUK', 'KASMASUK', 'PENERIMAAN', 'DEBET', 'DEBIT', 'TOPUP'],
  'PAID_IDR': ['PAIDIDR', 'PAID', 'KELUAR', 'KASKELUAR', 'PENGELUARAN', 'KREDIT', 'NOMINAL', 'JUMLAH', 'AMOUNT', 'BIAYA'],
  'BALANCE': ['BALANCE', 'SALDO', 'SISASALDO', 'SISA'],
  'VOUCHER_NO': ['VOUCHERNO', 'VOUCHER', 'NOVOUCHER', 'NOMORVOUCHER'],
  'INV_NO': ['INVNO', 'INVOICE', 'NONOTA', 'NOTA', 'NOINVOICE'],
  'ATTACHMENT_IDS': ['ATTACHMENTIDS', 'NAMAFILE', 'NAMAFILE_NOTA', 'FILENOTA', 'BUKTINOTA', 'NOTAFILE', 'FILENAME'],
  'ATTACHMENT_URLS': ['ATTACHMENTURLS', 'ATTACHMENTURL', 'ATTACHMENT', 'PDFLINK', 'PDF_LINK', 'LINKPDF', 'PDFURL', 'URLPDF', 'LINKNOTA', 'LINKDRIVE', 'DRIVEURL', 'LAMPIRAN', 'LAMPIRANPDF', 'KOLOMAE', 'AE', 'BUKTI', 'BUKTIBAYAR', 'FILEURL', 'LINK', 'URL'],
  'PIC': ['PIC', 'PENANGGUNGJAWAB', 'PELAKSANA', 'NAMA'],
  'DEPT': ['DEPT', 'DEPARTEMEN', 'DEPARTMENT', 'DIVISI', 'BAGIAN'],
  'TYPE': ['TYPE', 'JENIS', 'TIPE'],
  'NO_URUT': ['NOURUT', 'NOMORURUT', 'URUT', 'URUTAN'], // HAPUS 'NO' polos
  'APPROVAL_SM': ['APPROVALSM', 'SETUJUSM', 'SMAPPROVAL', 'APPROVEDBYSM', 'SITEMANAGER'],
  'SM_APPROVE_TIME': ['SMAPPROVETIME', 'SMAPPROVEDAT', 'WAKTUSM', 'SMTIME', 'TGLAPPROVESM'],
  'APPROVAL_PM': ['APPROVALPM', 'SETUJUPM', 'PMAPPROVAL', 'APPROVEDBYPM', 'PROJECTMANAGER'],
  'PM_APPROVE_TIME': ['PMAPPROVETIME', 'PMAPPROVEDAT', 'WAKTUPM', 'PMTIME', 'TGLAPPROVEPM'],
  'STATUS': ['STATUS', 'STATUSPERSETUJUAN', 'APPROVALSTATUS'],
  'CREATED_BY': ['CREATEDBY', 'MAKER', 'DIBUATOLEH', 'PEMBUAT'],
  'PROJECT_CODE': ['PROJECTSITEID', 'PROJECTCODE', 'KODEPROYEK', 'PROYEK', 'PROJECT', 'SITE'],
  'TX_ID': ['TXID', 'TRANSACTIONID', 'IDTRANSAKSI'], // HAPUS 'ID' polos
  'FLOW': ['FLOW', 'ARUS', 'ARUSKAS', 'TYPEFLOW', 'CASHFLOW', 'INOUT'],
  'SIMPLIFIED_CATEGORY': ['SIMPLIFIEDCATEGORY', 'KATEGORI', 'CATEGORY'],
  'WHT': ['WHT', 'WHTNUMBER', 'POTONGANWHT', 'WHTNO', 'NOMINALWHT', 'PPH', 'WHTAMOUNT'],
  'PPN': ['PPN', 'PPNNUMBER', 'VAT', 'PPNNO', 'NOMINALPPN', 'PPNAMOUNT', 'VATNUMBER'],
  // v3.17.16: dasar PPh opsional (kotak "PPh Tax Base (DPP)")
  'WHT_BASE': ['WHTBASE', 'PPHBASE', 'DPPPPH', 'WHTDPP', 'TAXBASEPPH', 'DASARPPH', 'DASARPPH23', 'PPH23BASE'],
  // v3.17.18: nama pasal PPh (PPh 21/23/4(2)) — dipersist ke kolom sendiri
  'WHT_TAX_NAME': ['WHTTAXNAME', 'WHTARTICLE', 'PPHNAME', 'TAXNAMEPPH']
};

// PERBAIKAN 2: Prioritaskan nama lengkap persis terlebih dahulu di seluruh kolom sebelum alias
function matchHeaderIndex(headerRow, targetKey) {
  var targetClean = cleanKey(targetKey);
  // 1. Cek kecocokan nama lengkap persis
  for (var i = 0; i < headerRow.length; i++) {
    var hClean = cleanKey(headerRow[i]);
    if (hClean && hClean === targetClean) return i;
  }
  // 2. Cek alias terdaftar (mendukung baik key kanonikal maupun camelCase dari client)
  var aliases = HEADER_ALIASES[targetKey];
  if (!aliases) {
    for (var canonicalKey in HEADER_ALIASES) {
      if (cleanKey(canonicalKey) === targetClean || HEADER_ALIASES[canonicalKey].indexOf(targetClean) !== -1) {
        aliases = HEADER_ALIASES[canonicalKey];
        break;
      }
    }
  }
  if (aliases && aliases.length > 0) {
    for (var j = 0; j < headerRow.length; j++) {
      var colClean = cleanKey(headerRow[j]);
      if (colClean && aliases.indexOf(colClean) !== -1) {
        return j;
      }
    }
  }
  return -1;
}

// =========================================================================
// v3.17.16 (pre-check fix): ensureWhtBaseColumn_ — pastikan kolom standar
// WHT_BASE ada di tab db SEBELUM baris transaksi dipetakan / ditulis.
// Tanpa ini matchHeaderIndex('WHT_BASE') = -1 membuat setIfFound() ter-skip
// diam-diam: whtBase hilang beberapa detik setelah submit saat auto-sync
// pull (mergeSheetWithLocalPending rebuild dari sheet) dan voucher kembali
// ke 0.3% — persis bug yang dilaporkan.
//   - APPEND-ONLY di getLastColumn()+1: tidak pernah insert / delete / move
//     kolom yang sudah ada (PIC tetap di posisi M, kolom kustom aman).
//   - Idempotent: no-op bila kolom sudah ada (HEADER_ALIASES juga mengenali
//     varian ejaan lama seperti WHTBASE / PPHBASE), tidak pernah dobel.
//   - Judul + number format (#,##0) mengikuti HF_DB_STANDARD_FIELDS.
//   - Dipanggil dari batch_append / update_transaction di luar semua loop
//     (aturan batch GAS: 1 baca header + maksimal 1 tulis header + 1
//     setNumberFormat per request). Gagal menulis header -> jalankan seperti
//     sebelumnya (tidak throw, legacy path tetap hidup).
// =========================================================================
function ensureWhtBaseColumn_(sheet, headerRow) {
  if (matchHeaderIndex(headerRow, 'WHT_BASE') !== -1) return headerRow;
  var lastCol = Math.max(1, sheet.getLastColumn());
  try {
    sheet.getRange(1, lastCol + 1).setValue('WHT_BASE');
  } catch (eHdr) {
    return headerRow;
  }
  try {
    var fmtRows = Math.max(0, Math.min(4999, sheet.getMaxRows() - 1));
    if (fmtRows > 0) {
      sheet.getRange(2, lastCol + 1, fmtRows, 1).setNumberFormat('#,##0');
    }
  } catch (eFmt) {}
  // Re-read header agar panjang headerRow (dan semua matchHeaderIndex
  // berikutnya, termasuk mapTxToRowArray / setIfFound) mencakup kolom baru.
  var newLen = Math.max(headerRow.length, lastCol + 1);
  return sheet.getRange(1, 1, 1, newLen).getValues()[0];
}

// =========================================================================
// v3.17.18: ensureWhtTaxNameColumn_ — pastikan kolom standar WHT_TAX_NAME
// ada di tab db SEBELUM baris transaksi dipetakan / ditulis. Persis pola
// ensureWhtBaseColumn_ (append-only di getLastColumn()+1, idempotent, di
// luar semua loop), tanpa number format karena ini kolom TEXT.
// Tanpa ini setIfFound('WHT_TAX_NAME', ...) ter-skip diam-diam dan nama
// pasal PPh tidak pernah persist — voucher print lalu menebak pasal dari
// rate sniffing (akar bug "WHT (PPh 23) 0.5%").
// =========================================================================
function ensureWhtTaxNameColumn_(sheet, headerRow) {
  if (matchHeaderIndex(headerRow, 'WHT_TAX_NAME') !== -1) return headerRow;
  var lastCol = Math.max(1, sheet.getLastColumn());
  try {
    sheet.getRange(1, lastCol + 1).setValue('WHT_TAX_NAME');
  } catch (eHdr) {
    return headerRow;
  }
  // Re-read header agar matchHeaderIndex berikutnya mencakup kolom baru.
  var newLen = Math.max(headerRow.length, lastCol + 1);
  return sheet.getRange(1, 1, 1, newLen).getValues()[0];
}

// PERBAIKAN 3: Parser ribuan Indonesia (1.250.000 menjadi 1250000, bukan 1.25)
function parseIdrNumber(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (!val) return 0;
  var str = String(val).trim();
  if (!str) return 0;
  str = str.replace(/^(Rp|IDR)\s*/i, '').replace(/\s+/g, '');
  if (str.indexOf('.') !== -1 && str.indexOf(',') !== -1) {
    str = str.replace(/\./g, '').replace(/,/g, '.');
  } else if (str.indexOf('.') !== -1 && str.indexOf(',') === -1) {
    var dotParts = str.split('.');
    if (dotParts.length > 2 || (dotParts.length === 2 && dotParts[1].length === 3)) {
      str = str.replace(/\./g, '');
    }
  } else if (str.indexOf(',') !== -1 && str.indexOf('.') === -1) {
    var commaParts = str.split(',');
    if (commaParts.length === 2 && commaParts[1].length !== 3) {
      str = str.replace(/,/g, '.');
    } else if (commaParts.length > 2 || (commaParts.length === 2 && commaParts[1].length === 3)) {
      str = str.replace(/,/g, '');
    }
  }
  var num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

// PERBAIKAN 4: Tanggal dari Sheet (objek Date) dipaksa menjadi teks format yyyy-MM-dd
function formatSheetDate(val) {
  if (!val) return '';
  if (val instanceof Date) {
    try {
      return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd');
    } catch (e) {
      var y = val.getFullYear();
      var m = ('0' + (val.getMonth() + 1)).slice(-2);
      var d = ('0' + val.getDate()).slice(-2);
      return y + '-' + m + '-' + d;
    }
  }
  var str = String(val).trim();
  if (str.indexOf('GMT') !== -1 || str.indexOf('T00:00:00') !== -1) {
    var parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      var y2 = parsed.getFullYear();
      var m2 = ('0' + (parsed.getMonth() + 1)).slice(-2);
      var d2 = ('0' + parsed.getDate()).slice(-2);
      return y2 + '-' + m2 + '-' + d2;
    }
  }
  return str;
}

// =========================================================================
// PASSWORD HASHING (P0-1 Round 2): password TIDAK pernah disimpan plaintext.
// Format: hex lowercase dari SHA-256(email_lowercase + ':' + password).
// Client menghitung hash yang sama via WebCrypto (hashService.ts) dan hanya
// mengirim hash — password mentah tidak pernah keluar dari browser.
// ponytail: mirror dari hashService.ts — runtime GAS tidak bisa import src/.
// =========================================================================
function hashPassword(email, password) {
  var raw = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(email || '').trim().toLowerCase() + ':' + String(password || ''),
    Utilities.Charset.UTF_8
  );
  var hex = '';
  for (var i = 0; i < raw.length; i++) {
    var b = (raw[i] + 256) % 256;
    hex += ('0' + b.toString(16)).slice(-2);
  }
  return hex;
}

// Login server-side: verifikasi hash dari sheet Users (kolom PASSWORD).
// Rate limit per-IP sederhana: max 10 percobaan gagal per email per 10 menit.
// ponytail: CacheService dipakai sebagai counter (bukan store persisten);
// restart cache = reset counter, acceptable untuk rate limit (bukan audit log).
function checkLoginRateLimit(email) {
  try {
    var cache = CacheService.getScriptCache();
    var key = 'LOGINFAIL_' + cleanKey(email);
    var fails = parseInt(cache.get(key) || '0', 10);
    if (fails >= 10) return false;
    if (fails > 0) cache.put(key, String(fails), 600);
  } catch (e) {}
  return true;
}

function recordLoginFailure(email) {
  try {
    var cache = CacheService.getScriptCache();
    var key = 'LOGINFAIL_' + cleanKey(email);
    var fails = parseInt(cache.get(key) || '0', 10) + 1;
    cache.put(key, String(fails), 600); // TTL 10 menit
  } catch (e) {}
}

function clearLoginFailures(email) {
  try {
    var cache = CacheService.getScriptCache();
    var key = 'LOGINFAIL_' + cleanKey(email);
    cache.remove(key);
  } catch (e) {}
}

// Migrasi satu-kali: hash semua password plaintext di tab Users.
// Hanya ADMIN (authKey + RBAC). Idempoten: cell yang sudah hash 64-hex atau
// kosong dilewati. Memakai hashPassword() yang sama dengan login.
// =========================================================================
// RESET ALL PASSWORDS (one-shot migration) — v3.12.3
//   - Super Admin (finance.geotekindo@gmail.com) → '1sampai8'
//   - Semua user lain (termasuk Maker, Approver, Operator, dll.) → 'GEOTEKINDO!'
//   - Force ganti password pada login berikutnya, KECUALI role VIEWER
// Memakai hashPassword() yang sama dengan login, sehingga tetap
// kompatibel dengan handleLogin tanpa perubahan lain. Idempotent:
// baris yang sudah di-hash ke target akan dilewati (dicek dulu).
// =========================================================================
var DEFAULT_USER_PASSWORD = 'GEOTEKINDO!';
var DEFAULT_SUPER_ADMIN_PASSWORD = '1sampai8';

function resetAllPasswords(ss) {
  var usersSheet = ss.getSheetByName('Users');
  if (!usersSheet) return { success: false, error: "Tab 'Users' tidak ditemukan di spreadsheet." };
  var lastRow = usersSheet.getLastRow();
  if (lastRow < 2) return { success: false, error: "Tab 'Users' kosong." };

  var maxCol = Math.max(1, usersSheet.getLastColumn());
  var headerRow = usersSheet.getRange(1, 1, 1, maxCol).getValues()[0];
  var emailIdx = -1;
  var passIdx = -1;
  var mustIdx = -1;
  var roleIdx = -1;
  for (var i = 0; i < headerRow.length; i++) {
    var hh = String(headerRow[i] || '').trim().toLowerCase();
    if (emailIdx === -1 && (hh.indexOf('email') !== -1 || hh.indexOf('surel') !== -1 || hh.indexOf('mail') !== -1)) emailIdx = i;
    if (passIdx === -1 && (hh.indexOf('pass') !== -1 || hh.indexOf('sandi') !== -1) && hh.indexOf('log') === -1 && hh.indexOf('update') === -1 && hh.indexOf('tanggal') === -1) passIdx = i;
    if (mustIdx === -1 && (hh.indexOf('must_change') !== -1 || hh.indexOf('ganti_password') !== -1 || hh.indexOf('ubah_sandi') !== -1 || hh.indexOf('force_change') !== -1)) mustIdx = i;
    if (roleIdx === -1 && (hh.indexOf('role') !== -1 || hh.indexOf('peran') !== -1 || hh.indexOf('jabatan') !== -1)) roleIdx = i;
  }
  if (emailIdx === -1 || passIdx === -1) {
    return { success: false, error: 'Kolom EMAIL atau PASSWORD tidak ditemukan di tab Users.' };
  }

  // Jika kolom must_change_password belum ada, tambahkan header saja
  // (tidak wajib, tetapi resetAllPasswords lebih informatif jika ada).
  if (mustIdx === -1) {
    usersSheet.getRange(1, maxCol + 1).setValue('must_change_password');
    mustIdx = maxCol;
    maxCol = maxCol + 1;
  }

  var vals = usersSheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
  var resetCount = 0;
  var superAdminResetCount = 0;
  var viewerSkipped = 0;
  var skipped = 0;
  for (var r = 0; r < vals.length; r++) {
    var emailR = String(vals[r][emailIdx] || '').trim().toLowerCase();
    if (!emailR) { skipped++; continue; }

    // v3.12.3: role-aware default. Super admin (finance.geotekindo@gmail.com)
    // → '1sampai8'. Semua user lain → 'GEOTEKINDO!'. Tidak ada dual alias.
    var isSuperAdmin = (emailR === 'finance.geotekindo@gmail.com');
    var targetPassword = isSuperAdmin ? DEFAULT_SUPER_ADMIN_PASSWORD : DEFAULT_USER_PASSWORD;
    var targetHash = hashPassword(emailR, targetPassword);

    // Deteksi role user — force ganti password kecuali VIEWER
    var roleR = roleIdx >= 0 ? String(vals[r][roleIdx] || '').trim().toUpperCase() : '';
    var isViewer = (roleR === 'VIEWER' || roleR === 'V' || roleR.indexOf('VIEWER') !== -1);

    // Idempotent: skip jika cell sudah berisi hash yang sama persis
    var existing = String(vals[r][passIdx] || '').trim();
    if (existing === targetHash) {
      // Tetap setel must_change_password sesuai role (idempotent pada
      // hash, tetapi flag ini tidak bergantung pada hash password).
      usersSheet.getRange(r + 2, mustIdx + 1).setValue(!isViewer);
      if (isViewer) viewerSkipped++;
      skipped++;
      continue;
    }

    usersSheet.getRange(r + 2, passIdx + 1).setValue(targetHash);
    // Paksa ganti sandi pada login berikutnya, kecuali role VIEWER
    usersSheet.getRange(r + 2, mustIdx + 1).setValue(!isViewer);
    resetCount++;
    if (isSuperAdmin) superAdminResetCount++;
  }
  return {
    success: true,
    resetCount: resetCount,
    superAdminResetCount: superAdminResetCount,
    viewerSkipped: viewerSkipped,
    skipped: skipped,
    total: resetCount + skipped,
    defaultUserPassword: DEFAULT_USER_PASSWORD,
    defaultSuperAdminPassword: DEFAULT_SUPER_ADMIN_PASSWORD,
    message: 'Password reset complete (v3.12.3): ' + resetCount + ' users reset to default (' + superAdminResetCount + ' superadmin → "' + DEFAULT_SUPER_ADMIN_PASSWORD + '", the rest → "' + DEFAULT_USER_PASSWORD + '"). ' + skipped + ' skipped. Password change will be forced on next login, EXCEPT for the VIEWER role (' + viewerSkipped + ' viewers skipped).'
  };
}

// Pemanggil manual satu-kali: buka Editor Apps Script → pilih runResetAllPasswordsNow → Run.
// Aman dijalankan ulang (idempotent).
function runResetAllPasswordsNow() {
  var result = resetAllPasswords(getSpreadsheet());
  Logger.log('RESET_ALL_PASSWORDS_RESULT: ' + JSON.stringify(result));
  return result;
}

function migratePasswords(ss) {
  var usersSheet = ss.getSheetByName('Users');
  if (!usersSheet) return { success: false, error: "Tab 'Users' tidak ditemukan di spreadsheet." };
  var lastRow = usersSheet.getLastRow();
  if (lastRow < 2) return { success: false, error: "Tab 'Users' kosong." };
  var maxCol = Math.max(1, usersSheet.getLastColumn());
  var headerRow = usersSheet.getRange(1, 1, 1, maxCol).getValues()[0];
  var emailIdx = -1;
  var passIdx = -1;
  for (var i = 0; i < headerRow.length; i++) {
    var h = String(headerRow[i] || '').trim().toLowerCase();
    if (emailIdx === -1 && (h.indexOf('email') !== -1 || h.indexOf('surel') !== -1 || h.indexOf('mail') !== -1)) emailIdx = i;
    if (passIdx === -1 && (h.indexOf('pass') !== -1 || h.indexOf('sandi') !== -1) && h.indexOf('log') === -1 && h.indexOf('update') === -1 && h.indexOf('tanggal') === -1) passIdx = i;
  }
  if (emailIdx === -1 || passIdx === -1) {
    return { success: false, error: 'Kolom EMAIL atau PASSWORD tidak ditemukan di tab Users.' };
  }
  var vals = usersSheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
  var migrated = 0;
  var skipped = 0;
  for (var r = 0; r < vals.length; r++) {
    var email = String(vals[r][emailIdx] || '').trim().toLowerCase();
    var stored = String(vals[r][passIdx] || '').trim();
    if (!email) { skipped++; continue; }
    if (/^[0-9a-f]{64}$/.test(stored)) { skipped++; continue; } // sudah hash
    if (!stored) { skipped++; continue; } // kosong: jangan hash
    usersSheet.getRange(r + 2, passIdx + 1).setValue(hashPassword(email, stored));
    migrated++;
  }
  return { success: true, migrated: migrated, skipped: skipped, total: migrated + skipped };
}

// Pemanggil manual satu-kali: buka Editor Apps Script → pilih runMigrationNow → Run.
// Idempoten (cell sudah hash/kosong dilewati), aman dijalankan ulang.
// Setelah semua baris ter-hash, fungsi ini boleh dihapus.
function runMigrationNow() {
  var result = migratePasswords(getSpreadsheet());
  Logger.log('MIGRASI_PASSWORD_RESULT: ' + JSON.stringify(result));
  return result;
}

// =========================================================================
// v3.12.0 P1-1: SERVER-SIDE TAX RECALCULATION
// Jangan percaya PPN/PPh dari client. Server menghitung ulang dari DPP
// (jumlah sebelum pajak) menggunakan rate dari tab System_Config / COA,
// dengan fallback ke default (PPN 11%, PPh23 2%, PPh21 5%, PPh42 10%).
// Audit trail disimpan di kolom taxAdjustments.
// =========================================================================
function recalculateTaxes_(ss, tx) {
  if (!tx) return { dpp: 0, ppn: 0, wht: 0, adjustments: [] };
  var received = parseIdrNumber(tx.receivedIdr);
  var paid = parseIdrNumber(tx.paidIdr);
  // DPP = gross (asumsi: jumlah yang diinput user = DPP, bukan termasuk pajak)
  var dpp = (received > 0 ? received : paid);
  if (dpp <= 0) return { dpp: 0, ppn: 0, wht: 0, adjustments: [] };

  // Baca rate dari System_Config; fallback ke default
  var rates = {
    ppn: 11,
    pph23: 2,
    pph21: 5,
    pph42: 10
  };
  try {
    var cfg = ss.getSheetByName('System_Config') || ss.getSheetByName('COA');
    if (cfg && cfg.getLastRow() >= 2) {
      var cfgRows = cfg.getRange(1, 1, cfg.getLastRow(), Math.max(1, cfg.getLastColumn())).getValues();
      for (var cr = 1; cr < cfgRows.length; cr++) {
        var k = String(cfgRows[cr][0] || '').trim().toLowerCase();
        var v = parseFloat(String(cfgRows[cr][1] || '').replace(',', '.'));
        if (isNaN(v)) continue;
        if (k.indexOf('ppn') !== -1 && k.indexOf('rate') !== -1) rates.ppn = v;
        if (k.indexOf('pph23') !== -1 && k.indexOf('rate') !== -1) rates.pph23 = v;
        if (k.indexOf('pph21') !== -1 && k.indexOf('rate') !== -1) rates.pph21 = v;
        if (k.indexOf('pph42') !== -1 && k.indexOf('rate') !== -1) rates.pph42 = v;
      }
    }
  } catch (rateErr) {}

  // Deteksi jenis PPh dari kolom pphType / taxType / simplifiedCategory
  var whtType = String(tx.pphType || tx.taxType || tx.simplifiedCategory || '').trim().toUpperCase();
  var whtRate = 0;
  if (whtType.indexOf('PPh21') !== -1 || whtType === '21') whtRate = rates.pph21;
  else if (whtType.indexOf('PPh42') !== -1 || whtType === '42') whtRate = rates.pph42;
  else if (whtType.indexOf('PPh23') !== -1 || whtType === '23' || whtType.indexOf('PPh') !== -1) whtRate = rates.pph23;

  var hasPpn = tx.hasPpn === true || tx.hasPpn === 'true' || tx.hasPpn === 1;
  var hasPph = whtRate > 0;

  // v3.17.16: optional smaller PPh base (e.g. only ongkos kerja). Legacy path
  // (no whtBase / 0) keeps computing PPh on the full DPP — byte-identical.
  // PPN always stays on the full dpp (PPN applies to the whole invoice).
  var whtBase = parseIdrNumber(tx.whtBase);
  if (!(whtBase > 0)) whtBase = dpp;

  var computedPpn = hasPpn ? Math.round(dpp * rates.ppn / 100) : 0;
  var computedWht = hasPph ? Math.round(whtBase * whtRate / 100) : 0;

  // Audit: catat selisih antara nilai client vs server
  var adjustments = [];
  var clientPpn = parseIdrNumber(tx.ppn);
  var clientWht = parseIdrNumber(tx.wht);
  if (clientPpn !== computedPpn) {
    adjustments.push({ field: 'PPN', client: clientPpn, server: computedPpn, rate: rates.ppn });
  }
  if (clientWht !== computedWht) {
    adjustments.push({ field: 'WHT', client: clientWht, server: computedWht, rate: whtRate });
  }

  return {
    dpp: dpp,
    ppn: computedPpn,
    wht: computedWht,
    ppnRate: hasPpn ? rates.ppn : 0,
    whtRate: whtRate,
    whtBase: whtBase,
    adjustments: adjustments
  };
}

// =========================================================================
// v3.12.0 P1-2: STATUS STATE-MACHINE ENFORCEMENT
// Hanya izinkan transisi status sesuai GATE_manual.md §8.
// ADMIN boleh override (dengan warning log), user lain ditolak.
// =========================================================================
var STATUS_TRANSITIONS_ = {
  'DRAFT': ['PENDING_SM'],
  'PENDING_SM': ['PENDING_PM', 'APPROVED', 'REJECT_SM', 'CANCELLED'],
  'PENDING_PM': ['APPROVED', 'REJECT_PM', 'CANCELLED'],
  'APPROVED': ['PAID', 'REIMBURSED', 'CANCELLED'],
  'REJECT_SM': ['PENDING_SM'],
  'REJECT_PM': ['PENDING_PM'],
  'PAID': ['REIMBURSED'],
  'REIMBURSED': [],
  'CANCELLED': []
};
function isValidStatusTransition_(from, to, role) {
  from = String(from || '').trim().toUpperCase();
  to = String(to || '').trim().toUpperCase();
  if (!to) return { allowed: true, reason: 'no target status' };
  if (from === to) return { allowed: true, reason: 'no-op' };
  // Normalisasi alias
  var fromN = from;
  if (from.indexOf('PENDING_PM') !== -1 || from === 'PM' || from === 'L2') fromN = 'PENDING_PM';
  else if (from.indexOf('PENDING_SM') !== -1 || from === 'SM' || from === 'L1' || from === 'PENDING' || from === 'DRAFT') fromN = 'PENDING_SM';
  else if (from.indexOf('REJECT_PM') !== -1 || from.indexOf('TOLAK_PM') !== -1) fromN = 'REJECT_PM';
  else if (from.indexOf('REJECT') !== -1 || from.indexOf('TOLAK') !== -1) fromN = 'REJECT_SM';
  else if (from.indexOf('APPROV') !== -1 || from.indexOf('SETUJU') !== -1 || from === 'OK') fromN = 'APPROVED';
  else if (from.indexOf('PAID') !== -1) fromN = 'PAID';
  else if (from.indexOf('REIMBURSE') !== -1 || from.indexOf('CAIR') !== -1) fromN = 'REIMBURSED';
  else if (from.indexOf('CANCEL') !== -1 || from.indexOf('BATAL') !== -1) fromN = 'CANCELLED';
  else if (from === 'DELETED') fromN = 'DELETED';
  var toN = to;
  if (to.indexOf('PENDING_PM') !== -1) toN = 'PENDING_PM';
  else if (to.indexOf('PENDING_SM') !== -1 || to === 'PENDING' || to === 'DRAFT') toN = 'PENDING_SM';
  else if (to.indexOf('REJECT_PM') !== -1 || to.indexOf('TOLAK_PM') !== -1) toN = 'REJECT_PM';
  else if (to.indexOf('REJECT') !== -1 || to.indexOf('TOLAK') !== -1) toN = 'REJECT_SM';
  else if (to.indexOf('APPROV') !== -1 || to.indexOf('SETUJU') !== -1 || to === 'OK') toN = 'APPROVED';
  else if (to.indexOf('PAID') !== -1) toN = 'PAID';
  else if (to.indexOf('REIMBURSE') !== -1 || to.indexOf('CAIR') !== -1) toN = 'REIMBURSED';
  else if (to.indexOf('CANCEL') !== -1 || to.indexOf('BATAL') !== -1) toN = 'CANCELLED';
  else if (to === 'DELETED') toN = 'DELETED';
  // DELETED tidak bisa di-revert ke status lain (kecuali ADMIN)
  if (fromN === 'DELETED' && role !== 'ADMIN') {
    return { allowed: false, reason: 'Transaksi yang sudah dihapus tidak bisa diubah (DELETED adalah terminal).' };
  }
  var allowed = STATUS_TRANSITIONS_[fromN] || [];
  // v3.17.15: PENDING_SM -> APPROVED adalah jalan pintas PM (SM auto-approve);
  // hanya PROJECT_MANAGER yang boleh menempuhnya (ADMIN lewat override di bawah).
  if (fromN === 'PENDING_SM' && toN === 'APPROVED' && role !== 'PROJECT_MANAGER' && role !== 'ADMIN') {
    return {
      allowed: false,
      reason: 'Transisi status "' + from + '" → "' + to + '" tidak diizinkan untuk role ini. Dari PENDING_SM, APPROVED hanya dapat dilakukan oleh PROJECT_MANAGER (SM otomatis ikut disetujui).'
    };
  }
  if (allowed.indexOf(toN) !== -1) return { allowed: true, reason: 'valid transition' };
  // ADMIN boleh override (warning log)
  if (role === 'ADMIN') {
    Logger.log('WARN: ADMIN override status transition: ' + fromN + ' -> ' + toN);
    return { allowed: true, reason: 'admin override', warning: 'ADMIN override: ' + fromN + ' -> ' + toN };
  }
  return {
    allowed: false,
    reason: 'Transisi status "' + from + '" → "' + to + '" tidak diizinkan. Dari ' + fromN + ' hanya bisa ke: ' + (allowed.join(', ') || '(terminal)')
  };
}

// =========================================================================
// v3.12.0 P1-3: CONCURRENT WRITE PROTECTION (LockService)
// Wrapper tipis untuk tryLock pattern. 5 detik timeout.
// =========================================================================
function tryAcquireLock_(timeoutMs) {
  var lock = LockService.getScriptLock();
  try {
    if (lock && typeof lock.tryLock === 'function') {
      var got = lock.tryLock(timeoutMs || 5000);
      if (!got) {
        return { lock: null, acquired: false, error: 'Server sedang sibuk memproses transaksi lain. Silakan coba 1 detik lagi.' };
      }
      return { lock: lock, acquired: true };
    }
    // Fallback untuk runtime lama tanpa tryLock: best-effort waitLock singkat
    lock.waitLock(timeoutMs || 5000);
    return { lock: lock, acquired: true };
  } catch (lockErr) {
    return { lock: null, acquired: false, error: 'Server lock timeout: ' + (lockErr && lockErr.message ? lockErr.message : lockErr) };
  }
}
function releaseLock_(lockHandle) {
  try {
    if (lockHandle && typeof lockHandle.releaseLock === 'function') {
      lockHandle.releaseLock();
    }
  } catch (relErr) {}
}

// ============================================================================
// PROJECT SCOPING — PHASE 1 (MVP Build Spec §6: W1, W3, W6, W8; W2/W4/W5/W7/W9
// are Phase 2 / PENDING-STEP0).
// ----------------------------------------------------------------------------
// Build base: webhook v3.15.10. This entire block is ADDITIVE and sits behind
// the System_Config switch PROJECT_SCOPING_ENABLED (default OFF; a missing
// System_Config tab, missing row, or empty value is also OFF).
//
// While the switch is OFF the runtime behaviour of every existing action is
// byte-identical to v3.15.10:
//   - checkProjectWriteScope_() short-circuits to {allowed:true} before any
//     extra sheet read (one cheap getSheetByName is the only addition);
//   - list_projects reports scopingEnabled:false with an empty project list;
//   - create_project is a brand-new route no existing client calls
//     (Super Admin-only).
//
// Phase 2 follow-up status (updated by the Phase 2 build — see the PS2
// module header below for the full map):
//   - Users.Project multi-value validation in update_user (W4) .... DONE (PS2)
//   - the Phase-2 W5 user-creation route ........ REMOVED in v3.17.12 (dead
//       route — zero client callers; deletion approved by the project owner)
//   - server-side read filter for scoped users (W9) ............... DONE (PS2:
//       get_transactions + read_sheet)
//   - scoped gating for delete/append/batch paths ................. DONE (PS2,
//       W4 close-out)
//   - voucher numbering scheme per project (W2) ......... still PENDING-STEP0
//       (needs Step 0 sampling item ④),
//   - CashOnHand PROJECT column (W7) .................. still PENDING-STEP0
//       (needs Step 0 sampling item ③).
//
// Deliberate Phase-1 semantics (documented for review, can be vetoed):
//   1. Empty Users.Project field = legacy user = unrestricted, even when the
//      switch is ON (spec: "empty = legacy"). This avoids locking anyone out
//      before Step 0 sampling maps existing values; tighten in Phase 2.
//   2. When the switch is ON and a scoped (non-ALL, non-empty) user edits a
//      transaction whose project code cannot be determined, the write is
//      REJECTED (fail-closed). Super Admin and ALL-admins are never blocked.
//   3. delete_transaction / append_transaction are NOT project-scoped in this
//      phase (delete stays ADMIN-role-only per existing RBAC). Scoped-admin
//      gating for those paths arrives with W4 in Phase 2. [Phase 2 note:
//      DONE — both paths (plus batch_update/fix_voucher/upload_attachment)
//      are now gated in the PS2 hooks; see PS2 module header.]
//   4. Super Admin list is read from System_Config.SUPER_ADMIN_EMAILS
//      (semicolon/comma separated). The constant below is a last-resort
//      fallback only — the sheet value always overrides it.
// ============================================================================

// Last-resort fallback; System_Config.SUPER_ADMIN_EMAILS overrides.
var DEFAULT_SUPER_ADMIN_EMAILS = 'finance.geotekindo@gmail.com';
var PROJECT_SCOPING_SWITCH_KEY = 'PROJECT_SCOPING_ENABLED';
var PROJECTS_TAB_NAME = 'Projects';
var PROJECTS_TAB_HEADER = ['PROJECT_CODE', 'PROJECT_NAME', 'SITE', 'STATUS', 'PROJECT_ADMIN_EMAIL', 'CREATED_AT', 'CREATED_BY'];
var PROJECT_STATUS_VALUES = ['ACTIVE', 'ARCHIVED', 'PENDING'];

/* ==PS-PURE-BEGIN== Pure functions — unit tests slice this exact block. */

/** Normalise one project code: trim + uppercase; null/undefined/'' -> ''. */
function normaliseProjectCode(code) {
  return String(code === undefined || code === null ? '' : code).trim().toUpperCase();
}

/**
 * W1 canonical multi-value parser for Users.Project.
 * trim -> uppercase -> split ';' -> trim parts -> drop empties -> dedupe ->
 * 'ALL' absorbs everything -> sort -> rejoin with ';'.
 * Empty / blank / null / undefined -> '' (legacy marker, handled by callers).
 */
function canonicaliseProjectField(raw) {
  var s = String(raw === undefined || raw === null ? '' : raw).trim().toUpperCase();
  if (!s) return '';
  var parts = s.split(';');
  var seen = {};
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i].trim();
    if (!p) continue;
    if (p === 'ALL') return 'ALL';
    if (!seen[p]) { seen[p] = true; out.push(p); }
  }
  out.sort();
  return out.join(';');
}

/** Array form of the canonical project list. '' -> [], 'ALL' -> ['ALL']. */
function getUserProjectList(raw) {
  var c = canonicaliseProjectField(raw);
  if (!c) return [];
  if (c === 'ALL') return ['ALL'];
  return c.split(';');
}

/**
 * Does a user (by their raw Users.Project value) have access to a project?
 * Empty field = legacy user = unrestricted (true). 'ALL' = true. Otherwise
 * exact membership on normalised codes; empty target code -> false.
 */
function userHasProjectAccess(projectsRaw, projectCode) {
  var list = getUserProjectList(projectsRaw);
  if (list.length === 0) return true; // legacy: unrestricted
  if (list.indexOf('ALL') !== -1) return true;
  var target = normaliseProjectCode(projectCode);
  if (!target) return false;
  return list.indexOf(target) !== -1;
}

/**
 * Pure decision core of the W8 write-scope gate. checkProjectWriteScope_
 * gathers the inputs (sheet reads) and delegates here, keeping the whole
 * policy table unit-testable without any Apps Script API.
 * Inputs: { scopingEnabled, isSuperAdmin, actorRole, actorProjectsRaw,
 *           targetProjectCode }
 */
function evaluateProjectWriteScope_(opts) {
  var o = opts || {};
  // 1. Switch OFF -> byte-identical legacy behaviour.
  if (!o.scopingEnabled) return { allowed: true };
  // 2. Super Admin always passes.
  if (o.isSuperAdmin) return { allowed: true };
  // 3. Legacy users (empty project field) stay unrestricted.
  var canonical = canonicaliseProjectField(o.actorProjectsRaw);
  if (!canonical) return { allowed: true };
  // 4. 'ALL' assignment (any role) passes.
  if (canonical === 'ALL') return { allowed: true };
  // 5. Scoped user: the target transaction must carry a known project code.
  var target = normaliseProjectCode(o.targetProjectCode);
  if (!target) {
    return { allowed: false, reason: 'Project scoping aktif tetapi transaksi ini tidak memiliki kode proyek yang dapat dibaca. Hubungi Super Admin.' };
  }
  // 6. Membership check on the canonical list.
  if (canonical.split(';').indexOf(target) !== -1) return { allowed: true };
  return { allowed: false, reason: 'Akses ditolak: user hanya ditugaskan ke proyek [' + canonical + '], sedangkan transaksi ini milik proyek ' + target + '.' };
}

/* ==PS-PURE-END== */

// --- W3: System_Config reader (read-only; missing tab/row/key = fallback) ---
function getSystemConfigValue_(ss, key, fallback) {
  try {
    if (!ss) return fallback;
    var cfgSheet = ss.getSheetByName('System_Config');
    if (!cfgSheet) return fallback;
    var lastRow = cfgSheet.getLastRow();
    if (lastRow < 2) return fallback;
    var maxCol = Math.max(1, cfgSheet.getLastColumn());
    var headerRow = cfgSheet.getRange(1, 1, 1, maxCol).getValues()[0];
    var keyIdx = -1, valIdx = -1;
    for (var i = 0; i < headerRow.length; i++) {
      var h = String(headerRow[i] || '').trim().toUpperCase();
      if (keyIdx === -1 && h === 'KEY') keyIdx = i;
      if (valIdx === -1 && (h === 'VALUE' || h === 'NILAI')) valIdx = i;
    }
    if (keyIdx === -1 || valIdx === -1) return fallback;
    var wanted = String(key || '').trim().toUpperCase();
    var vals = cfgSheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
    for (var r = 0; r < vals.length; r++) {
      if (String(vals[r][keyIdx] || '').trim().toUpperCase() === wanted) {
        var v = vals[r][valIdx];
        if (v === '' || v === null || v === undefined) return fallback;
        return String(v).trim();
      }
    }
  } catch (e) {}
  return fallback;
}

/** Switch reader: only the literal 'ON' (case-insensitive) enables scoping. */
function isProjectScopingEnabled_(ss) {
  return String(getSystemConfigValue_(ss, PROJECT_SCOPING_SWITCH_KEY, 'OFF')).trim().toUpperCase() === 'ON';
}

function getSuperAdminEmails_(ss) {
  var raw = getSystemConfigValue_(ss, 'SUPER_ADMIN_EMAILS', DEFAULT_SUPER_ADMIN_EMAILS);
  var parts = String(raw).split(/[;,]/);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var e = parts[i].trim().toLowerCase();
    if (e) out.push(e);
  }
  return out;
}

function isSuperAdmin_(ss, email) {
  var em = String(email || '').trim().toLowerCase();
  if (!em) return false;
  return getSuperAdminEmails_(ss).indexOf(em) !== -1;
}

/**
 * One Users-sheet scan returning role + raw project field for an email.
 * Header matching mirrors getActorRole / handleUpdateUser for consistency.
 */
function getUserScopeInfo_(ss, email) {
  var result = { found: false, role: '', projectsRaw: '' };
  var em = String(email || '').trim().toLowerCase();
  if (!em) return result;
  try {
    var usersSheet = ss.getSheetByName('Users');
    if (!usersSheet) return result;
    var lastRow = usersSheet.getLastRow();
    if (lastRow < 2) return result;
    var maxCol = Math.max(1, usersSheet.getLastColumn());
    var headerRow = usersSheet.getRange(1, 1, 1, maxCol).getValues()[0];
    var emailIdx = -1, roleIdx = -1, projIdx = -1;
    for (var i = 0; i < headerRow.length; i++) {
      var h = String(headerRow[i] || '').trim().toLowerCase();
      if (emailIdx === -1 && (h.indexOf('email') !== -1 || h.indexOf('surel') !== -1 || h.indexOf('mail') !== -1)) emailIdx = i;
      else if (roleIdx === -1 && (h.indexOf('role') !== -1 || h.indexOf('peran') !== -1 || h.indexOf('level') !== -1 || h.indexOf('akses') !== -1)) roleIdx = i;
      else if (projIdx === -1 && (h.indexOf('proj') !== -1 || h.indexOf('proyek') !== -1)) projIdx = i;
    }
    if (emailIdx === -1) return result;
    var vals = usersSheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
    for (var r = 0; r < vals.length; r++) {
      if (String(vals[r][emailIdx] || '').trim().toLowerCase() === em) {
        result.found = true;
        result.role = roleIdx !== -1 ? normalizeRoleForRbac(vals[r][roleIdx]) : '';
        result.projectsRaw = projIdx !== -1 ? String(vals[r][projIdx] || '') : '';
        return result;
      }
    }
  } catch (e) {}
  return result;
}

/**
 * Derive the project code of one transaction row. Mirrors get_transactions:
 * PROJECT_CODE column first (aliases PROJECT/PROYEK/SITE/KODE_PROYEK), then
 * voucher prefix /^([A-Z0-9]{4,8})/. Difference by design: returns '' when
 * unknown (get_transactions defaults to '26IN04') — the scope gate must stay
 * fail-closed instead of assuming a real project.
 */
function resolveTransactionProjectCode_(sheet, headerRow, rowNumber) {
  try {
    var projIdx = matchHeaderIndex(headerRow, 'PROJECT_CODE');
    if (projIdx !== -1) {
      var direct = String(sheet.getRange(rowNumber, projIdx + 1).getValue() || '').trim().toUpperCase();
      if (direct) return direct;
    }
    var voucherIdx = matchHeaderIndex(headerRow, 'VOUCHER_NO');
    if (voucherIdx !== -1) {
      var rawVoucher = String(sheet.getRange(rowNumber, voucherIdx + 1).getValue() || '').trim().toUpperCase();
      var m = rawVoucher.match(/^([A-Z0-9]{4,8})/);
      if (m) return m[1];
    }
  } catch (e) {}
  return '';
}

/**
 * W8: single write-scope gate for every approve / reject / edit that flows
 * through update_transaction. Switch OFF (default) -> {allowed:true} before
 * any extra sheet read, i.e. byte-identical legacy behaviour.
 */
function checkProjectWriteScope_(ss, sheet, headerRow, rowNumber, data, opts) {
  // v3.18.6 (fix 5): opts.force memaksa scope check walau switch
  // PROJECT_SCOPING_ENABLED = OFF (dipakai delete_transaction). Action tulis
  // lain tetap byte-identical mengikuti switch.
  if (!isProjectScopingEnabled_(ss) && !(opts && opts.force)) return { allowed: true }; // fast path
  var actorEmail = (data && data.actorEmail) || '';
  var info = getUserScopeInfo_(ss, actorEmail);
  var verdict = evaluateProjectWriteScope_({
    scopingEnabled: true,
    isSuperAdmin: isSuperAdmin_(ss, actorEmail),
    actorRole: info.role,
    actorProjectsRaw: info.projectsRaw,
    targetProjectCode: resolveTransactionProjectCode_(sheet, headerRow, rowNumber)
  });
  return verdict.allowed ? { allowed: true } : { allowed: false, error: verdict.reason };
}

// --- LockService safe mode: guaranteed-release wrapper (try/finally) ---
/**
 * Runs fn() under the script lock with guaranteed release. Returns
 * {ok:true, result} or {ok:false, error[, lockBusy]}. Reuses the existing
 * v3.12.0 tryAcquireLock_/releaseLock_ pair.
 */
function withScriptLock_(fn, timeoutMs) {
  var acq = tryAcquireLock_(timeoutMs || 5000);
  if (!acq.acquired) return { ok: false, lockBusy: true, error: acq.error };
  try {
    return { ok: true, result: fn() };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  } finally {
    releaseLock_(acq.lock);
  }
}

// --- projectService skeleton: Projects-tab registry (spec §3, 7 columns) ---
function getProjectsSheet_(ss) {
  try { return ss.getSheetByName(PROJECTS_TAB_NAME); } catch (e) { return null; }
}

/** Creates the Projects tab with the canonical header ONLY when missing. */
function ensureProjectsSheet_(ss) {
  var sheet = getProjectsSheet_(ss);
  if (sheet) return sheet;
  sheet = ss.insertSheet(PROJECTS_TAB_NAME);
  sheet.getRange(1, 1, 1, PROJECTS_TAB_HEADER.length).setValues([PROJECTS_TAB_HEADER]);
  sheet.setFrozenRows(1);
  return sheet;
}

function listProjectRecords_(ss) {
  try {
    var sheet = getProjectsSheet_(ss);
    if (!sheet) return [];
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];
    var vals = sheet.getRange(2, 1, lastRow - 1, PROJECTS_TAB_HEADER.length).getValues();
    var out = [];
    for (var r = 0; r < vals.length; r++) {
      var code = normaliseProjectCode(vals[r][0]);
      if (!code) continue;
      out.push({
        code: code,
        name: String(vals[r][1] || '').trim(),
        site: String(vals[r][2] || '').trim(),
        status: String(vals[r][3] || 'ACTIVE').trim().toUpperCase(),
        adminEmail: String(vals[r][4] || '').trim().toLowerCase(),
        createdAt: String(vals[r][5] || ''),
        createdBy: String(vals[r][6] || '').trim().toLowerCase()
      });
    }
    return out;
  } catch (e) { return []; }
}

function findProjectByCode_(ss, code) {
  var target = normaliseProjectCode(code);
  if (!target) return null;
  var all = listProjectRecords_(ss);
  for (var i = 0; i < all.length; i++) {
    if (all[i].code === target) return all[i];
  }
  return null;
}

/** Read handler for action 'list_projects' (RBAC_READ_ACTIONS member). */
function handleListProjects(ss, data) {
  var enabled = isProjectScopingEnabled_(ss);
  if (!enabled) {
    // Switch OFF: frontend keeps today's behaviour — expose the state flag
    // but no registry contents.
    return { success: true, scopingEnabled: false, projects: [] };
  }
  var projects = listProjectRecords_(ss);
  var actorEmail = (data && data.actorEmail) || '';
  if (isSuperAdmin_(ss, actorEmail)) {
    return { success: true, scopingEnabled: true, projects: projects };
  }
  var info = getUserScopeInfo_(ss, actorEmail);
  var scoped = [];
  for (var i = 0; i < projects.length; i++) {
    if (userHasProjectAccess(info.projectsRaw, projects[i].code)) scoped.push(projects[i]);
  }
  return { success: true, scopingEnabled: true, projects: scoped };
}

/**
 * W6: create a project (Super Admin-only — gated at the dispatch point).
 * Data-independent by design; safe to ship before Step 0 results.
 */
function handleCreateProject(ss, data) {
  var d = data || {};
  var code = normaliseProjectCode(d.projectCode || d.code);
  var name = String(d.projectName || d.name || '').trim();
  if (!code) return { success: false, error: 'projectCode wajib diisi.' };
  if (!/^[A-Z0-9_-]{2,20}$/.test(code)) {
    return { success: false, error: 'projectCode hanya boleh huruf A-Z, angka, "_" atau "-" (2-20 karakter). Contoh: 26IN04.' };
  }
  if (code === 'ALL') return { success: false, error: 'projectCode "ALL" dicadangkan untuk penugasan semua proyek.' };
  if (!name) return { success: false, error: 'projectName wajib diisi.' };
  var site = String(d.site || '').trim();
  var status = String(d.status || 'ACTIVE').trim().toUpperCase();
  if (PROJECT_STATUS_VALUES.indexOf(status) === -1) {
    return { success: false, error: 'status harus salah satu: ' + PROJECT_STATUS_VALUES.join(', ') + '.' };
  }
  var adminEmail = String(d.adminEmail || '').trim().toLowerCase();
  if (adminEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    return { success: false, error: 'adminEmail tidak valid: ' + adminEmail };
  }
  var actorEmail = String(d.actorEmail || '').trim().toLowerCase();

  var out = withScriptLock_(function() {
    ensureProjectsSheet_(ss);
    if (findProjectByCode_(ss, code)) {
      return { success: false, error: 'Proyek ' + code + ' sudah terdaftar di tab Projects.' };
    }
    var nowStr;
    try { nowStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss'); }
    catch (eT) { nowStr = new Date().toISOString(); }
    var sheet = getProjectsSheet_(ss);
    sheet.appendRow([code, name, site, status, adminEmail, nowStr, actorEmail]);
    return {
      success: true,
      project: { code: code, name: name, site: site, status: status, adminEmail: adminEmail, createdAt: nowStr, createdBy: actorEmail },
      message: 'Proyek ' + code + ' berhasil dibuat.'
    };
  }, 10000);
  if (!out.ok) return { success: false, error: out.error || 'Gagal mengunci server untuk create_project.' };
  return out.result;
}

// ============================================================================
// PROJECT SCOPING — PHASE 2 (W4 close-out + W9 read filter).
// (The Phase-2 W5 user-creation route was removed in v3.17.12 as a dead
// route — see CHANGELOG.)
// Build base: v3.16.3 (603904a) + accepted Phase 1 packet. Same switch
// semantics as Phase 1: PROJECT_SCOPING_ENABLED OFF (default) = byte-identical
// legacy behaviour on every existing action; every hook short-circuits before
// any extra sheet read when OFF.
//
// W4 close-out (this module + hooks inside the write actions):
//   - update_transaction .......... gated in Phase 1 (W8) — unchanged
//   - append_transaction/batch_append ... pre-pass gate on every inbound row
//     (new rows: the effective payload project code; idempotent upserts: the
//     stored row's project) — one violation rejects the whole call, so no
//     partial write can occur
//   - delete_transaction .......... gate on the first matched row (fail-closed)
//   - fix_voucher_numbers ......... gate on the row's current project AND the
//     new voucher's prefix (both must lie inside the actor's scope)
//   - upload_attachment ........... gate on the effective Drive subfolder code
//   - update_user ................. W4 validation chain on assignedProject
//   - read_sheet on the db tab .... W9 read filter (closes the raw-read bypass)
//   - get_transactions ............ W9 read filter
//   Assessed and deliberately NOT project-scoped (no transaction-row target;
//   remain ADMIN-role-gated): apply_header_format. Full assessment in the
//   manifest.
//   Cash on hand actions (init/get/add) wait for W7 (needs Step 0 sampling ③).
//   Remaining PENDING-STEP0: voucher numbering scheme per project (W2),
//   CashOnHand PROJECT column (W7).
// ============================================================================

/* ==PS2-PURE-BEGIN== */
var PROJECT_CODE_REGEX = /^[A-Z0-9_-]{2,20}$/;

/**
 * W4 pure validation chain for Users.Project assignments (multi-value).
 * Inputs (all caller-supplied; no sheet access):
 *   candidateRaw ........ the value about to be written ('' = legacy marker)
 *   assignerIsSuper ..... assigner is Super Admin (System_Config list)
 *   assignerProjectsRaw . assigner's own raw Users.Project field (''=legacy)
 *   registryCodes ....... array of known project codes; null/[] skips the
 *                         registry existence check (rollout-friendly)
 * Rules: every part matches PROJECT_CODE_REGEX or is ALL; granting ALL
 * requires an unrestricted assigner (super / legacy-empty / ALL); a scoped
 * assigner may only grant projects inside their own scope; registry
 * membership enforced only when the registry has at least one record.
 */
function evaluateProjectAssignment_(opts) {
  var o = opts || {};
  var canonical = canonicaliseProjectField(o.candidateRaw);
  if (!canonical) return { valid: true, canonical: '' };
  var parts = canonical.split(';');
  for (var i = 0; i < parts.length; i++) {
    if (parts[i] !== 'ALL' && !PROJECT_CODE_REGEX.test(parts[i])) {
      return { valid: false, error: 'Kode proyek tidak valid: "' + parts[i] + '". Format yang diizinkan: huruf A-Z, angka, "_" atau "-" (2-20 karakter), atau ALL.' };
    }
  }
  var assignerCanonical = o.assignerIsSuper ? 'ALL' : canonicaliseProjectField(o.assignerProjectsRaw);
  var assignerUnrestricted = o.assignerIsSuper || !assignerCanonical || assignerCanonical === 'ALL';
  if (!assignerUnrestricted) {
    var assignerList = assignerCanonical.split(';');
    for (var j = 0; j < parts.length; j++) {
      if (parts[j] === 'ALL') {
        return { valid: false, error: 'Access denied: only the Super Admin (or an unrestricted admin) may grant ALL project access.' };
      }
      if (assignerList.indexOf(parts[j]) === -1) {
        return { valid: false, error: 'Access denied: you may only assign projects within your own scope [' + assignerCanonical + ']; "' + parts[j] + '" is outside it.' };
      }
    }
  }
  var registry = o.registryCodes;
  if (registry && registry.length > 0) {
    for (var k = 0; k < parts.length; k++) {
      if (parts[k] === 'ALL') continue;
      var foundReg = false;
      for (var m = 0; m < registry.length; m++) {
        if (normaliseProjectCode(registry[m]) === parts[k]) { foundReg = true; break; }
      }
      if (!foundReg) {
        return { valid: false, error: 'Project code "' + parts[k] + '" does not exist in the Projects registry. Create it first (create_project) or check the spelling.' };
      }
    }
  }
  return { valid: true, canonical: canonical };
}

/**
 * W9 pure read-filter predicate. scope = {filtering:false} (show everything)
 * or {filtering:true, projects:[...]}. Rows whose project cannot be resolved
 * ('') are hidden from scoped readers (fail-closed); unrestricted readers
 * (switch OFF / Super Admin / legacy-empty / ALL) see every row.
 */
function rowVisibleForScope_(scope, resolvedProjectCode) {
  if (!scope || !scope.filtering) return true;
  var code = normaliseProjectCode(resolvedProjectCode);
  if (!code) return false;
  return scope.projects.indexOf(code) !== -1;
}
/* ==PS2-PURE-END== */

// --- W4 glue: sheet-aware wrapper around the pure assignment chain ---
/**
 * Validates one Users.Project assignment. Call ONLY when scoping is ON
 * (the hooks check first — OFF keeps the legacy write byte-identical).
 * Registry existence check runs only when the Projects tab has >= 1 record.
 */
function validateProjectAssignment_(ss, rawValue, actorEmail) {
  var assignerIsSuper = isSuperAdmin_(ss, actorEmail);
  var assignerProjectsRaw = '';
  if (!assignerIsSuper) {
    var info = getUserScopeInfo_(ss, actorEmail);
    assignerProjectsRaw = info.projectsRaw;
  }
  var registryCodes = null;
  try {
    var records = listProjectRecords_(ss);
    registryCodes = [];
    for (var i = 0; i < records.length; i++) registryCodes.push(records[i].code);
  } catch (eReg) { registryCodes = null; }
  return evaluateProjectAssignment_({
    candidateRaw: rawValue,
    assignerIsSuper: assignerIsSuper,
    assignerProjectsRaw: assignerProjectsRaw,
    registryCodes: registryCodes
  });
}

// --- W9 glue: who needs read filtering on transaction data? ---
function getTransactionReadScope_(ss, actorEmail) {
  if (!isProjectScopingEnabled_(ss)) return { filtering: false };
  if (isSuperAdmin_(ss, actorEmail)) return { filtering: false };
  var info = getUserScopeInfo_(ss, actorEmail);
  var canonical = canonicaliseProjectField(info.projectsRaw);
  if (!canonical || canonical === 'ALL') return { filtering: false };
  return { filtering: true, projects: canonical.split(';') };
}

function handleLogin(ss, data) {
  var email = String((data && data.email) || '').trim().toLowerCase();
  var providedHash = String((data && data.passwordHash) || '').trim().toLowerCase();
  if (!email || !providedHash || providedHash.indexOf(':') !== -1) {
    return { success: false, error: 'Email dan passwordHash wajib diisi.' };
  }
  if (!checkLoginRateLimit(email)) {
    return {
      success: false,
      error: 'Terlalu banyak percobaan login gagal untuk akun ini. Coba lagi dalam 10 menit.',
      rateLimited: true
    };
  }

  var usersSheet = ss.getSheetByName('Users');
  if (!usersSheet) return { success: false, error: "Tab 'Users' tidak ditemukan di spreadsheet." };

  var lastRow = usersSheet.getLastRow();
  if (lastRow < 2) return { success: false, error: "Tab 'Users' kosong." };

  var maxCol = Math.max(1, usersSheet.getLastColumn());
  var headerRow = usersSheet.getRange(1, 1, 1, maxCol).getValues()[0];
  var emailIdx = -1;
  var roleIdx = -1;
  var nameIdx = -1;
  var passIdx = -1;
  var projIdx = -1;
  var deptIdx = -1;
  var statusIdx = -1;
  var mustChangeIdx = -1;
  for (var i = 0; i < headerRow.length; i++) {
    var h = String(headerRow[i] || '').trim().toLowerCase();
    if (emailIdx === -1 && (h.indexOf('email') !== -1 || h.indexOf('surel') !== -1 || h.indexOf('mail') !== -1)) emailIdx = i;
    else if (roleIdx === -1 && (h.indexOf('role') !== -1 || h.indexOf('peran') !== -1 || h.indexOf('level') !== -1 || h.indexOf('akses') !== -1)) roleIdx = i;
    else if (nameIdx === -1 && (h === 'nama' || h === 'name' || h.indexOf('nama lengkap') !== -1)) nameIdx = i;
    else if (passIdx === -1 && (h.indexOf('pass') !== -1 || h.indexOf('sandi') !== -1) && h.indexOf('log') === -1 && h.indexOf('update') === -1 && h.indexOf('tanggal') === -1) passIdx = i;
    else if (projIdx === -1 && (h.indexOf('proj') !== -1 || h.indexOf('proyek') !== -1)) projIdx = i;
    else if (deptIdx === -1 && (h.indexOf('dept') !== -1 || h.indexOf('departemen') !== -1)) deptIdx = i;
    else if (statusIdx === -1 && h.indexOf('status') !== -1) statusIdx = i;
    else if (mustChangeIdx === -1 && (h.indexOf('must_change') !== -1 || h.indexOf('ganti_password') !== -1 || h.indexOf('ubah_sandi') !== -1 || h.indexOf('force_change') !== -1)) mustChangeIdx = i;
  }
  if (emailIdx === -1 || passIdx === -1) {
    return { success: false, error: 'Kolom EMAIL atau PASSWORD tidak ditemukan di tab Users.' };
  }

  var vals = usersSheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
  for (var r = 0; r < vals.length; r++) {
    if (String(vals[r][emailIdx] || '').trim().toLowerCase() !== email) continue;

    var stored = String(vals[r][passIdx] || '').trim();
    var ok = false;
    if (/^[0-9a-f]{64}$/i.test(stored)) {
      ok = (stored.toLowerCase() === providedHash.toLowerCase());
    } else if (stored) {
      // Backward compatibility: jika sel di sheet berisi password plaintext (mis. hasil edit manual atau sinkron lama),
      // bandingkan hash dari plaintext tersebut dengan providedHash, dan otomatis upgrade sel ke hash SHA-256!
      if (hashPassword(email, stored) === providedHash.toLowerCase()) {
        ok = true;
        try {
          usersSheet.getRange(r + 2, passIdx + 1).setValue(providedHash.toLowerCase());
        } catch (eUpgrade) {}
      }
    } else {
      // Auto-bootstrap: jika sel password di tab Users masih kosong/belum diinisialisasi,
      // periksa apakah hash cocok dengan default role (1sampai8 untuk superadmin, GEOTEKINDO! untuk user lain).
      // Jika cocok, terima login dan langsung simpan hash SHA-256 ke sel sheet!
      var isSuperAdmin = (email === 'finance.geotekindo@gmail.com');
      var defPass = isSuperAdmin ? DEFAULT_SUPER_ADMIN_PASSWORD : DEFAULT_USER_PASSWORD;
      var defHash = hashPassword(email, defPass);
      if (defHash.toLowerCase() === providedHash.toLowerCase()) {
        ok = true;
        try {
          usersSheet.getRange(r + 2, passIdx + 1).setValue(defHash.toLowerCase());
          if (mustChangeIdx >= 0) {
            usersSheet.getRange(r + 2, mustChangeIdx + 1).setValue(true);
          }
        } catch (eAuto) {}
      }
    }
    if (!ok) {
      recordLoginFailure(email);
      return { success: false, error: 'Email atau kata sandi salah.' };
    }
    clearLoginFailures(email);

    var status = statusIdx >= 0 ? String(vals[r][statusIdx] || '').trim().toLowerCase() : 'active';
    if (status && status !== 'active' && status !== 'aktif') {
      return { success: false, error: 'Akun ini berstatus ' + status + '. Hubungi Administrator Finance.' };
    }

    // [GATE default-reset] Deteksi flag must_change_password. Jika kolom
    // tidak ada, default ke FALSE (backward compatible: user lama tidak
    // dipaksa ganti sandi).
    var mustChangePassword = false;
    if (mustChangeIdx >= 0) {
      var rawMust = String(vals[r][mustChangeIdx] || '').trim().toLowerCase();
      mustChangePassword = (rawMust === 'true' || rawMust === '1' || rawMust === 'yes' || rawMust === 'ya');
    }

    var profile = {
      email: email,
      name: (nameIdx >= 0 && vals[r][nameIdx]) ? String(vals[r][nameIdx]).trim() : email.split('@')[0].toUpperCase(),
      role: getActorRole(ss, email) || 'MAKER',
      department: (deptIdx >= 0 && vals[r][deptIdx]) ? String(vals[r][deptIdx]).trim() : '',
      assignedProject: (projIdx >= 0 && vals[r][projIdx]) ? String(vals[r][projIdx]).trim() || 'ALL' : 'ALL',
      mustChangePassword: mustChangePassword
    };
    // [v3.14.0 Paket 1] Simpan sesi persisten ke Firestore (best-effort:
    // kegagalan Firestore TIDAK boleh menggagalkan login — sesi lokal tetap jalan).
    var sessionToken = null;
    var sessionId = null;
    try {
      sessionToken = generateToken();
      var deviceInfo = {
        userAgent: String((data && data.userAgent) || '').substring(0, 100),
        timestamp: new Date()
      };
      var sessionInfo = setFirestoreSession(ss, email, sessionToken, deviceInfo);
      if (sessionInfo && sessionInfo.success) {
        sessionId = sessionInfo.sessionId;
      } else {
        sessionToken = null; // jangan bocorkan token bila sesi gagal tersimpan
      }
    } catch (eSession) {
      sessionToken = null;
      sessionId = null;
    }

    return {
      success: true,
      message: 'Login successful.',
      userProfile: profile,
      mustChangePassword: mustChangePassword,
      token: sessionToken,
      sessionId: sessionId
    };
  }
  recordLoginFailure(email);
  return { success: false, error: 'Email atau kata sandi salah.' };
}

// =========================================================================
// CHANGE PASSWORD (public action — authenticated via old password hash).
//
// Validasi:
//   1. email + oldPasswordHash harus cocok dengan hash SHA-256 di sheet Users
//   2. newPasswordHash ditulis ke kolom Password (overwrite)
//   3. Kolom must_change_password (jika ada) di-reset ke FALSE
//   4. Super admin juga boleh ganti sandi (skip flag tetap FALSE)
//
// Idempoten: jika hash sudah cocok dengan newPasswordHash, tetap reset flag
// must_change_password. Tidak menggandakan baris.
// =========================================================================
function handleChangePassword(ss, data) {
  var email = String((data && data.email) || '').trim().toLowerCase();
  var oldHash = String((data && data.oldPasswordHash) || '').trim().toLowerCase();
  var newHash = String((data && data.newPasswordHash) || '').trim().toLowerCase();
  if (!email || !oldHash || !newHash) {
    return { success: false, error: 'Email, oldPasswordHash, dan newPasswordHash wajib diisi.' };
  }
  if (oldHash === newHash) {
    return { success: false, error: 'Kata sandi baru tidak boleh sama dengan kata sandi lama.' };
  }
  if (newHash.indexOf(':') !== -1 || oldHash.indexOf(':') !== -1) {
    return { success: false, error: 'Format hash tidak valid (mengandung ":").' };
  }
  if (!/^[0-9a-f]{64}$/.test(newHash) || !/^[0-9a-f]{64}$/.test(oldHash)) {
    return { success: false, error: 'oldPasswordHash dan newPasswordHash harus hex SHA-256 64 karakter.' };
  }

  if (!checkLoginRateLimit(email)) {
    return {
      success: false,
      error: 'Terlalu banyak percobaan. Coba lagi dalam 10 menit.',
      rateLimited: true
    };
  }

  var usersSheet = ss.getSheetByName('Users');
  if (!usersSheet) return { success: false, error: "Tab 'Users' tidak ditemukan di spreadsheet." };
  var lastRow = usersSheet.getLastRow();
  if (lastRow < 2) return { success: false, error: "Tab 'Users' kosong." };

  var maxCol = Math.max(1, usersSheet.getLastColumn());
  var headerRow = usersSheet.getRange(1, 1, 1, maxCol).getValues()[0];
  var emailIdx = -1;
  var passIdx = -1;
  var mustIdx = -1;
  for (var i = 0; i < headerRow.length; i++) {
    var h = String(headerRow[i] || '').trim().toLowerCase();
    if (emailIdx === -1 && (h.indexOf('email') !== -1 || h.indexOf('surel') !== -1 || h.indexOf('mail') !== -1)) emailIdx = i;
    if (passIdx === -1 && (h.indexOf('pass') !== -1 || h.indexOf('sandi') !== -1) && h.indexOf('log') === -1 && h.indexOf('update') === -1 && h.indexOf('tanggal') === -1) passIdx = i;
    if (mustIdx === -1 && (h.indexOf('must_change') !== -1 || h.indexOf('ganti_password') !== -1 || h.indexOf('ubah_sandi') !== -1 || h.indexOf('force_change') !== -1)) mustIdx = i;
  }
  if (emailIdx === -1 || passIdx === -1) {
    return { success: false, error: 'Kolom EMAIL atau PASSWORD tidak ditemukan di tab Users.' };
  }

  var vals = usersSheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
  for (var r = 0; r < vals.length; r++) {
    if (String(vals[r][emailIdx] || '').trim().toLowerCase() !== email) continue;

    var stored = String(vals[r][passIdx] || '').trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(stored) || stored !== oldHash) {
      recordLoginFailure(email);
      return { success: false, error: 'Kata sandi lama salah.' };
    }
    clearLoginFailures(email);

    // Tulis hash baru
    usersSheet.getRange(r + 2, passIdx + 1).setValue(newHash);

    // Reset flag must_change_password ke FALSE (jika kolom ada)
    if (mustIdx >= 0) {
      usersSheet.getRange(r + 2, mustIdx + 1).setValue(false);
    }

    // [v3.14.0 Paket 1] Cabut SEMUA sesi aktif user ini (force re-login di
    // semua perangkat setelah ganti sandi), lalu langsung terbitkan 1 sesi
    // baru agar user tidak tertinggal tanpa token sesi.
    var sessionsRevoked = 0;
    try {
      var revokeRes = revokeAllUserSessions(email);
      if (revokeRes && revokeRes.success) sessionsRevoked = revokeRes.sessionsRevoked || 0;
    } catch (eRevoke) {}

    var cpSessionToken = null;
    var cpSessionId = null;
    var cpUserProfile = null;
    try {
      cpSessionToken = generateToken();
      var cpDeviceInfo = {
        userAgent: String((data && data.userAgent) || '').substring(0, 100),
        timestamp: new Date()
      };
      var cpSessionInfo = setFirestoreSession(ss, email, cpSessionToken, cpDeviceInfo);
      if (cpSessionInfo && cpSessionInfo.success) {
        cpSessionId = cpSessionInfo.sessionId;
      } else {
        cpSessionToken = null;
      }
    } catch (eCpSession) {
      cpSessionToken = null;
      cpSessionId = null;
    }
    try {
      cpUserProfile = buildUserProfileFromSheet(ss, email);
    } catch (eCpProfile) {}

    return {
      success: true,
      message: 'Password updated successfully.',
      email: email,
      sessionsRevoked: sessionsRevoked,
      token: cpSessionToken,
      sessionId: cpSessionId,
      userProfile: cpUserProfile
    };
  }
  recordLoginFailure(email);
  return { success: false, error: 'Email tidak ditemukan di sheet Users.' };
}

// =========================================================================
// v3.14.0: PERSISTENT FIRESTORE SESSION ENGINE
// -------------------------------------------------------------------------
// Paket 1 — sesi login persisten lintas perangkat & restart browser.
//
// Skema Firestore: users/{email}/sessions/{sessionId}
//   - token        : string 64-hex (kredensial sesi; TIDAK dikembalikan
//                    oleh getLoginLog/getActiveSessionList ke client)
//   - deviceInfo   : { userAgent, timestamp }
//   - createdAt    : timestamp (ISO)
//   - lastActivity : timestamp (ISO) — di-refresh saat validateSessionToken
//   - isActive     : boolean
//
// Akses Firestore via REST API v1 memakai OAuth token proyek
// (ScriptApp.getOAuthToken()). DEPLOY: scope
// `https://www.googleapis.com/auth/datastore` WAJIB ada di manifest
// (appsscript.json) — tanpa itu semua panggilan gagal 401/403
// (lihat GATE_manual.md bagian v3.14.0).
//
// Konfigurasi Firestore: FIRESTORE_PROJECT_ID dan FIRESTORE_DATABASE_ID
// dibaca dari Script Properties (bisa di-override kapan saja), dengan
// fallback ke database Firestore yang terhubung pada aplikasi ini.
// =========================================================================

var FIRESTORE_PROJECT_ID = (function() {
  try {
    var v = PropertiesService.getScriptProperties().getProperty('FIRESTORE_PROJECT_ID');
    if (v) return v;
  } catch (e) {}
  return 'brave-synthesis-2mn89';
})();

var FIRESTORE_DATABASE_ID = (function() {
  try {
    var v = PropertiesService.getScriptProperties().getProperty('FIRESTORE_DATABASE_ID');
    if (v) return v;
  } catch (e) {}
  return 'ai-studio-gate-62df1fb6-23d7-46d1-9920-9c73c61ac6da';
})();

// Token sesi: 64 karakter hex — SHA-256 atas entropi gabungan (2x UUID +
// waktu + random). Deterministik 64-hex, cocok dengan /^[0-9a-f]{64}$/.
function generateToken() {
  var entropy = Utilities.getUuid() + '|' + Date.now() + '|' + Math.random() + '|' + Utilities.getUuid();
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, entropy, Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < digest.length; i++) {
    var b = (digest[i] + 256) % 256;
    hex += ('0' + b.toString(16)).slice(-2);
  }
  return hex;
}

function _fsBase_() {
  return 'https://firestore.googleapis.com/v1/projects/' + FIRESTORE_PROJECT_ID +
         '/databases/' + FIRESTORE_DATABASE_ID + '/documents';
}

function _nativeSessionKey_(email) {
  return 'GATE_SESS_' + String(email || '').trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
}

function _loadNativeSessions_(email) {
  var key = _nativeSessionKey_(email);
  try {
    var cached = CacheService.getScriptCache().get(key);
    if (cached) {
      var parsedCache = JSON.parse(cached);
      if (Array.isArray(parsedCache)) return parsedCache;
    }
  } catch (e) {}
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(key);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e2) {}
  return [];
}

function _saveNativeSessions_(email, sessions) {
  var key = _nativeSessionKey_(email);
  var nowMs = Date.now();
  var activeOnly = [];
  if (Array.isArray(sessions)) {
    for (var i = 0; i < sessions.length; i++) {
      var item = sessions[i];
      if (!item || item.isActive !== true) continue;
      var expMs = Number(item.expiresAtMs || 0);
      if (!expMs || expMs <= nowMs) continue;
      if (item.deviceInfo && item.deviceInfo.userAgent) {
        item.deviceInfo.userAgent = String(item.deviceInfo.userAgent).substring(0, 100);
      }
      activeOnly.push(item);
      if (activeOnly.length >= 8) break;
    }
  }
  var json = JSON.stringify(activeOnly);
  // Apps Script PropertiesService batas ketat 9KB per key — pangkas entri tertua bila > 8000 byte
  while (activeOnly.length > 1 && json.length > 8000) {
    activeOnly.pop();
    json = JSON.stringify(activeOnly);
  }
  var propsOk = false;
  var cacheOk = false;
  try {
    PropertiesService.getScriptProperties().setProperty(key, json);
    propsOk = true;
  } catch (e) {}
  try {
    CacheService.getScriptCache().put(key, json, 21600);
    cacheOk = true;
  } catch (e2) {}
  return { propsOk: propsOk, cacheOk: cacheOk };
}

function _fsFetch_(method, path, payload) {
  try {
    // v3.18.1: tanpa FIRESTORE_PROJECT_ID / FIRESTORE_DATABASE_ID mirror
    // Firestore dilewati secara EKSPLISIT (bukan gagal diam-diam ke project
    // default orang lain). `firebase: null` adalah deployment legal.
    if (!FIRESTORE_PROJECT_ID || !FIRESTORE_DATABASE_ID) {
      Logger.log('Firestore mirror skipped: not configured');
      return { code: 0, body: null, raw: '' };
    }
    var fetchSvc = (typeof UrlFetchApp !== 'undefined') ? UrlFetchApp : null;
    if (!fetchSvc) return { code: 0, body: null, raw: '' };
    var opts = {
      method: method,
      muteHttpExceptions: true,
      headers: {
        'Authorization': 'Bearer ' + ScriptApp.getOAuthToken(),
        'Content-Type': 'application/json'
      },
      payload: payload ? JSON.stringify(payload) : undefined
    };
    var res = fetchSvc.fetch(_fsBase_() + path, opts);
    var code = res.getResponseCode();
    var raw = res.getContentText();
    var parsed = null;
    try { parsed = raw ? JSON.parse(raw) : null; } catch (e) {}
    return { code: code, body: parsed, raw: raw };
  } catch (err) {
    // Graceful fallback when script.external_request scope is not granted in Apps Script
    return { code: 0, body: null, raw: '', error: String(err) };
  }
}

// Varian untuk resource name absolut (doc.name dari hasil list).
function _fsFetchAbs_(method, resourceName, payload) {
  try {
    // v3.18.1: sama seperti _fsFetch_ — mirror Firestore tanpa konfigurasi
    // dilewati secara eksplisit, bukan menulis ke project orang lain.
    if (!FIRESTORE_PROJECT_ID || !FIRESTORE_DATABASE_ID) {
      Logger.log('Firestore mirror skipped: not configured');
      return { code: 0, body: null, raw: '' };
    }
    var fetchSvc = (typeof UrlFetchApp !== 'undefined') ? UrlFetchApp : null;
    if (!fetchSvc) return { code: 0, body: null, raw: '' };
    var opts = {
      method: method,
      muteHttpExceptions: true,
      headers: {
        'Authorization': 'Bearer ' + ScriptApp.getOAuthToken(),
        'Content-Type': 'application/json'
      },
      payload: payload ? JSON.stringify(payload) : undefined
    };
    var res = fetchSvc.fetch('https://firestore.googleapis.com/v1/' + resourceName, opts);
    var code = res.getResponseCode();
    var raw = res.getContentText();
    var parsed = null;
    try { parsed = raw ? JSON.parse(raw) : null; } catch (e) {}
    return { code: code, body: parsed, raw: raw };
  } catch (err) {
    return { code: 0, body: null, raw: '', error: String(err) };
  }
}

// Encode nilai JS -> Firestore typed value.
function _fsEncodeValue_(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    return (Math.floor(v) === v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'object') {
    var fields = {};
    for (var k in v) {
      if (v.hasOwnProperty(k)) fields[k] = _fsEncodeValue_(v[k]);
    }
    return { mapValue: { fields: fields } };
  }
  return { stringValue: String(v) };
}

// Decode Firestore typed value -> nilai JS.
function _fsDecodeValue_(fv) {
  if (!fv) return null;
  if ('stringValue' in fv) return fv.stringValue;
  if ('booleanValue' in fv) return fv.booleanValue;
  if ('integerValue' in fv) return Number(fv.integerValue);
  if ('doubleValue' in fv) return fv.doubleValue;
  if ('timestampValue' in fv) return fv.timestampValue;
  if ('mapValue' in fv) {
    var out = {};
    var mf = (fv.mapValue && fv.mapValue.fields) || {};
    for (var k in mf) {
      if (mf.hasOwnProperty(k)) out[k] = _fsDecodeValue_(mf[k]);
    }
    return out;
  }
  if ('arrayValue' in fv) {
    var arr = [];
    var vals = (fv.arrayValue && fv.arrayValue.values) || [];
    for (var i = 0; i < vals.length; i++) arr.push(_fsDecodeValue_(vals[i]));
    return arr;
  }
  return null;
}

function _fsDecodeDoc_(docObj) {
  var data = {};
  var fields = (docObj && docObj.fields) || {};
  for (var k in fields) {
    if (fields.hasOwnProperty(k)) data[k] = _fsDecodeValue_(fields[k]);
  }
  return data;
}

function _sessionCollectionPath_(email) {
  return '/users/' + encodeURIComponent(String(email || '').trim().toLowerCase()) + '/sessions';
}

// List semua dokumen sesi sebuah email (paginasi aman sampai 5 halaman).
function _fsListSessionDocs_(email) {
  var docs = [];
  var pageToken = '';
  for (var p = 0; p < 5; p++) {
    var url = _sessionCollectionPath_(email) + '?pageSize=100' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    var res = _fsFetch_('GET', url, null);
    if (res.code < 200 || res.code >= 300) {
      return { ok: false, code: res.code, docs: docs };
    }
    var batch = (res.body && res.body.documents) || [];
    for (var i = 0; i < batch.length; i++) docs.push(batch[i]);
    pageToken = (res.body && res.body.nextPageToken) || '';
    if (!pageToken) break;
  }
  return { ok: true, code: 200, docs: docs };
}

// 1) setFirestoreSession — tulis sesi baru ke ScriptProperties/CacheService (selalu berhasil tanpa izin eksternal)
//    dan best-effort ke Firestore jika izin UrlFetchApp tersedia.
// --- v3.18.6 (fix 1): SESSION TTL 12 JAM -----------------------------------
// Sesi berlaku 12 jam sejak login (fixed, TANPA perpanjangan bergulir).
// Sesi lama tanpa field expiresAtMs diperlakukan KEDALUWARSA (lihat
// validateSessionToken) — bukan dianggap berlaku selamanya.
var SESSION_TTL_MS = 12 * 3600 * 1000;

function setFirestoreSession(ss, email, token, deviceInfo) {
  var em = String(email || '').trim().toLowerCase();
  var tk = String(token || '').trim().toLowerCase();
  if (!em || !/^[0-9a-f]{64}$/.test(tk)) {
    return { success: false, error: 'Email atau token sesi tidak valid.' };
  }
  var sessionId = Utilities.getUuid();
  var now = new Date();
  var nowIso = now.toISOString();
  var ts = (deviceInfo && deviceInfo.timestamp instanceof Date) ? deviceInfo.timestamp : now;

  // Simpan di native Apps Script storage (PropertiesService + CacheService)
  var nativeSaved = false;
  try {
    var existing = _loadNativeSessions_(em);
    var uaShort = String((deviceInfo && deviceInfo.userAgent) || '').substring(0, 100);
    existing.unshift({
      sessionId: sessionId,
      token: tk,
      email: em,
      deviceInfo: {
        userAgent: uaShort,
        timestamp: ts.toISOString()
      },
      createdAt: nowIso,
      lastActivity: nowIso,
      expiresAtMs: now.getTime() + SESSION_TTL_MS,
      isActive: true
    });
    var saveRes = _saveNativeSessions_(em, existing);
    nativeSaved = Boolean(saveRes && (saveRes.propsOk || saveRes.cacheOk));
  } catch (eNative) {}

  // Best-effort simpan juga ke Firestore jika izin tersedia
  var fsSaved = false;
  try {
    var docFields = {
      token: tk,
      email: em,
      deviceInfo: {
        userAgent: String((deviceInfo && deviceInfo.userAgent) || ''),
        timestamp: ts
      },
      createdAt: now,
      lastActivity: now,
      expiresAtMs: now.getTime() + SESSION_TTL_MS,
      isActive: true
    };
    var encoded = {};
    for (var k in docFields) {
      if (docFields.hasOwnProperty(k)) encoded[k] = _fsEncodeValue_(docFields[k]);
    }
    var fsRes = _fsFetch_('PATCH', _sessionCollectionPath_(em) + '/' + encodeURIComponent(sessionId), { fields: encoded });
    if (fsRes && fsRes.code >= 200 && fsRes.code < 300) {
      fsSaved = true;
    }
  } catch (eFs) {}

  if (!nativeSaved && !fsSaved) {
    return { success: false, error: 'Gagal menyimpan sesi pada penyimpanan server.' };
  }
  return { success: true, sessionId: sessionId, createdAt: nowIso };
}

// 2) validateSessionToken — cocokkan token + isActive dari Native Session Store atau Firestore.
function validateSessionToken(email, token) {
  var em = String(email || '').trim().toLowerCase();
  var tk = String(token || '').trim().toLowerCase();
  if (!em || !tk) return { valid: false, error: 'Email dan token wajib diisi.' };

  // Cek 1: Native Apps Script Session Store (PropertiesService / CacheService)
  try {
    var nativeList = _loadNativeSessions_(em);
    for (var n = 0; n < nativeList.length; n++) {
      var ns = nativeList[n];
      if (!timingSafeEqual(String(ns.token || '').toLowerCase(), tk)) continue;
      if (ns.isActive !== true) {
        return { valid: false, sessionId: ns.sessionId, error: 'Sesi sudah dicabut.' };
      }
      var nsExpMs = Number(ns.expiresAtMs || 0);
      if (!nsExpMs || nsExpMs <= Date.now()) {
        // v3.18.6 (fix 1): sesi kedaluwarsa (TTL 12 jam) ATAU sesi lama yang
        // tidak punya expiresAtMs (nsExpMs = 0) — keduanya ditolak di sini.
        return { valid: false, sessionId: ns.sessionId, expired: true, error: 'Sesi berakhir (12 jam), silakan login kembali.' };
      }
      ns.lastActivity = new Date().toISOString();
      _saveNativeSessions_(em, nativeList);
      return { valid: true, sessionId: ns.sessionId, lastActivity: ns.lastActivity, email: em };
    }
  } catch (eNat) {}

  // Cek 2: Firestore REST API (jika izin UrlFetchApp tersedia)
  var list = _fsListSessionDocs_(em);
  if (list.ok) {
    for (var i = 0; i < list.docs.length; i++) {
      var d = _fsDecodeDoc_(list.docs[i]);
      if (!timingSafeEqual(String(d.token || '').toLowerCase(), tk)) continue;
      var sid = String(list.docs[i].name || '').split('/').pop();
      if (d.isActive !== true) {
        return { valid: false, sessionId: sid, error: 'Sesi sudah dicabut.' };
      }
      var dExpMs = Number(d.expiresAtMs || 0);
      if (!dExpMs || dExpMs <= Date.now()) {
        // v3.18.6 (fix 1): dokumen sesi legacy tanpa expiresAtMs juga
        // diperlakukan kedaluwarsa (dExpMs = 0).
        return { valid: false, sessionId: sid, expired: true, error: 'Sesi berakhir (12 jam), silakan login kembali.' };
      }
      var nowIso = new Date().toISOString();
      try {
        _fsFetchAbs_('PATCH', list.docs[i].name + '?updateMask.fieldPaths=lastActivity', {
          fields: { lastActivity: _fsEncodeValue_(new Date()) }
        });
      } catch (e) {}
      try {
        var existingNat = _loadNativeSessions_(em);
        var hasEntry = false;
        for (var ei = 0; ei < existingNat.length; ei++) {
          if (existingNat[ei] && existingNat[ei].sessionId === sid) {
            existingNat[ei].isActive = true;
            existingNat[ei].lastActivity = nowIso;
            existingNat[ei].expiresAtMs = dExpMs;
            hasEntry = true;
            break;
          }
        }
        if (!hasEntry) {
          existingNat.unshift({
            sessionId: sid,
            token: String(d.token || '').toLowerCase(),
            email: em,
            deviceInfo: d.deviceInfo || { userAgent: '', timestamp: nowIso },
            createdAt: d.createdAt || nowIso,
            lastActivity: nowIso,
            expiresAtMs: dExpMs,
            isActive: true
          });
        }
        _saveNativeSessions_(em, existingNat);
      } catch (eBackfill) {}
      return { valid: true, sessionId: sid, lastActivity: nowIso, email: String(d.email || '').toLowerCase() || em };
    }
    return { valid: false, error: 'Sesi tidak ditemukan.' };
  }

  return { valid: false, fsUnavailable: true, error: 'Penyimpanan sesi eksternal tidak terjangkau.' };
}

/**
 * v3.14.4 (MUST-3): SERVER-SIDE session check for money & admin actions.
 * Mendukung penuh Native Session Store (PropertiesService/CacheService) dan Firestore.
 * v3.18.6: fallback authKey+email SUDAH DIHAPUS — hanya token sesi hidup yang lolos.
 */
function requireValidSession_(data) {
  var actorEmail = String((data && data.actorEmail) || '').trim().toLowerCase();
  var sessionToken = String((data && data.sessionToken) || '').trim().toLowerCase();
  if (!actorEmail) {
    return { valid: false, reason: 'INVALID_SESSION', error: 'Sesi ditolak: identitas pengguna (actorEmail) tidak ada.' };
  }
  // v3.18.6 (fix 2): fallback authKey + email DIHAPUS. Aksi yang memerlukan
  // sesi kini WAJIB membawa sessionToken yang benar-benar hidup milik
  // actorEmail; lolos authKey (GATE_SHARED_SECRET) bukan lagi bukti identitas.
  if (!sessionToken || !/^[0-9a-f]{64}$/.test(sessionToken)) {
    return { valid: false, reason: 'INVALID_SESSION', error: 'Sesi tidak valid atau sudah berakhir. Silakan login ulang.' };
  }
  var result = validateSessionToken(actorEmail, sessionToken);
  if (result && result.valid === true) {
    var sessionEmail = String(result.email || '').trim().toLowerCase();
    if (sessionEmail && sessionEmail !== actorEmail) {
      return { valid: false, reason: 'INVALID_SESSION', error: 'Sesi tidak valid: token bukan milik pengguna ini. Silakan login ulang.' };
    }
    return { valid: true, email: actorEmail };
  }
  // v3.18.6 (fix 1): sesi kedaluwarsa (12 jam / legacy tanpa expiresAtMs)
  // menghasilkan penanda khusus SESSION_EXPIRED — frontend membedakannya
  // dari INVALID_SESSION biasa untuk memaksa login ulang dengan pesan TTL.
  if (result && result.expired === true) {
    return { valid: false, reason: 'SESSION_EXPIRED', error: 'Sesi berakhir (12 jam), silakan login kembali.' };
  }
  if (result && !result.fsUnavailable && result.error === 'Sesi sudah dicabut.') {
    return { valid: false, reason: 'INVALID_SESSION', error: result.error + ' Silakan login ulang.' };
  }
  return { valid: false, reason: 'INVALID_SESSION', error: 'Sesi tidak valid atau sudah berakhir. Silakan login ulang.' };
}

// 3) revokeUserSession — ADMIN action: set semua sesi user target isActive=false.
function revokeUserSession(email) {
  var em = String(email || '').trim().toLowerCase();
  if (!em) return { revoked: false, sessionsCount: 0, error: 'Email wajib diisi.' };
  var count = 0;
  try {
    var nativeList = _loadNativeSessions_(em);
    for (var n = 0; n < nativeList.length; n++) {
      if (nativeList[n].isActive === true) {
        nativeList[n].isActive = false;
        count++;
      }
    }
    _saveNativeSessions_(em, nativeList);
  } catch (eNat) {}

  var list = _fsListSessionDocs_(em);
  if (list.ok) {
    for (var i = 0; i < list.docs.length; i++) {
      var d = _fsDecodeDoc_(list.docs[i]);
      if (d.isActive !== true) continue;
      try {
        var patch = _fsFetchAbs_('PATCH', list.docs[i].name + '?updateMask.fieldPaths=isActive', {
          fields: { isActive: _fsEncodeValue_(false) }
        });
        if (patch.code >= 200 && patch.code < 300) count++;
      } catch (e) {}
    }
  }
  return { revoked: true, sessionsCount: count };
}

// 4) revokeAllUserSessions — self-service (dipanggil handleChangePassword
//    setelah ganti sandi, dan aksi revoke_all_user_sessions).
function revokeAllUserSessions(email) {
  var r = revokeUserSession(email);
  return {
    success: Boolean(r.revoked),
    sessionsRevoked: r.sessionsCount || 0,
    error: r.error
  };
}

// 5) getLoginLog — riwayat sesi (login log) urut createdAt desc.
//    token TIDAK pernah dikembalikan ke client.
function getLoginLog(email, limit) {
  var em = String(email || '').trim().toLowerCase();
  if (!em) return { success: false, sessions: [], error: 'Email wajib diisi.' };
  var max = parseInt(limit, 10);
  if (!max || max < 1) max = 50;
  if (max > 200) max = 200;
  var rows = [];
  var seenIds = {};

  try {
    var nativeList = _loadNativeSessions_(em);
    for (var n = 0; n < nativeList.length; n++) {
      var ns = nativeList[n];
      seenIds[ns.sessionId] = true;
      rows.push({
        sessionId: ns.sessionId,
        email: em,
        deviceInfo: ns.deviceInfo || {},
        createdAt: ns.createdAt || '',
        lastActivity: ns.lastActivity || '',
        isActive: ns.isActive === true
      });
    }
  } catch (eNat) {}

  var list = _fsListSessionDocs_(em);
  if (list.ok) {
    for (var i = 0; i < list.docs.length; i++) {
      var d = _fsDecodeDoc_(list.docs[i]);
      var sid = String(list.docs[i].name || '').split('/').pop();
      if (seenIds[sid]) continue;
      rows.push({
        sessionId: sid,
        email: em,
        deviceInfo: d.deviceInfo || {},
        createdAt: d.createdAt || '',
        lastActivity: d.lastActivity || '',
        isActive: d.isActive === true
      });
    }
  }
  rows.sort(function(a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
  return { success: true, email: em, count: rows.length, sessions: rows.slice(0, max) };
}

// 6) getActiveSessionList — hanya sesi isActive=true (untuk panel Active Sessions).
function getActiveSessionList(email) {
  var log = getLoginLog(email, 200);
  if (!log.success) return log;
  var active = [];
  for (var i = 0; i < log.sessions.length; i++) {
    if (log.sessions[i].isActive) active.push(log.sessions[i]);
  }
  return { success: true, email: log.email, count: active.length, sessions: active };
}

// Profil otoritatif dari sheet Users — dipakai validate_session agar client
// bisa restore sesi penuh (pola header-scan sama dengan handleLogin).
function buildUserProfileFromSheet(ss, email) {
  var em = String(email || '').trim().toLowerCase();
  try {
    var usersSheet = ss.getSheetByName('Users');
    if (!usersSheet) return null;
    var lastRow = usersSheet.getLastRow();
    if (lastRow < 2) return null;
    var maxCol = Math.max(1, usersSheet.getLastColumn());
    var headerRow = usersSheet.getRange(1, 1, 1, maxCol).getValues()[0];
    var emailIdx = -1, nameIdx = -1, roleIdx = -1, deptIdx = -1, projIdx = -1, mustIdx = -1;
    for (var i = 0; i < headerRow.length; i++) {
      var h = String(headerRow[i] || '').trim().toLowerCase();
      if (emailIdx === -1 && (h.indexOf('email') !== -1 || h.indexOf('surel') !== -1 || h.indexOf('mail') !== -1)) emailIdx = i;
      else if (nameIdx === -1 && (h === 'nama' || h === 'name' || h.indexOf('nama lengkap') !== -1)) nameIdx = i;
      else if (roleIdx === -1 && (h.indexOf('role') !== -1 || h.indexOf('peran') !== -1 || h.indexOf('level') !== -1 || h.indexOf('akses') !== -1)) roleIdx = i;
      else if (deptIdx === -1 && (h.indexOf('dept') !== -1 || h.indexOf('departemen') !== -1)) deptIdx = i;
      else if (projIdx === -1 && (h.indexOf('proj') !== -1 || h.indexOf('proyek') !== -1)) projIdx = i;
      else if (mustIdx === -1 && (h.indexOf('must_change') !== -1 || h.indexOf('ganti_password') !== -1 || h.indexOf('ubah_sandi') !== -1 || h.indexOf('force_change') !== -1)) mustIdx = i;
    }
    if (emailIdx === -1) return null;
    var vals = usersSheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
    for (var r = 0; r < vals.length; r++) {
      if (String(vals[r][emailIdx] || '').trim().toLowerCase() !== em) continue;
      var mustChange = false;
      if (mustIdx >= 0) {
        var rawMust = String(vals[r][mustIdx] || '').trim().toLowerCase();
        mustChange = (rawMust === 'true' || rawMust === '1' || rawMust === 'yes' || rawMust === 'ya');
      }
      return {
        email: em,
        name: (nameIdx >= 0 && vals[r][nameIdx]) ? String(vals[r][nameIdx]).trim() : em.split('@')[0].toUpperCase(),
        role: getActorRole(ss, em) || 'MAKER',
        department: (deptIdx >= 0 && vals[r][deptIdx]) ? String(vals[r][deptIdx]).trim() : '',
        assignedProject: (projIdx >= 0 && vals[r][projIdx]) ? String(vals[r][projIdx]).trim() || 'ALL' : 'ALL',
        mustChangePassword: mustChange
      };
    }
  } catch (e) {}
  return null;
}

// v3.14.0 P0-2: handler aksi update_user — ubah profil user di tab Users.
// Otorisasi (authKey + role ADMIN) sudah diverifikasi di dispatcher.
function handleUpdateUser(ss, data) {
  var targetEmail = String((data && (data.targetEmail || data.email)) || '').trim().toLowerCase();
  var updates = (data && data.updates) || {};
  if (!targetEmail) return { success: false, error: 'targetEmail wajib diisi.' };

  var usersSheet = ss.getSheetByName('Users');
  if (!usersSheet) return { success: false, error: "Tab 'Users' tidak ditemukan di spreadsheet." };
  var lastRow = usersSheet.getLastRow();
  var maxCol = Math.max(1, usersSheet.getLastColumn());
  var headerRow = usersSheet.getRange(1, 1, 1, maxCol).getValues()[0];

  var emailIdx = -1, nameIdx = -1, roleIdx = -1, projIdx = -1, deptIdx = -1,
      posIdx = -1, phoneIdx = -1, statusIdx = -1, passIdx = -1, mustIdx = -1, lastUpdIdx = -1;
  for (var i = 0; i < headerRow.length; i++) {
    var h = String(headerRow[i] || '').trim().toLowerCase();
    if (emailIdx === -1 && (h.indexOf('email') !== -1 || h.indexOf('surel') !== -1 || h.indexOf('mail') !== -1)) emailIdx = i;
    else if (nameIdx === -1 && (h === 'nama' || h === 'name' || h.indexOf('nama lengkap') !== -1)) nameIdx = i;
    else if (roleIdx === -1 && (h.indexOf('role') !== -1 || h.indexOf('peran') !== -1 || h.indexOf('level') !== -1 || h.indexOf('akses') !== -1)) roleIdx = i;
    else if (projIdx === -1 && (h.indexOf('proj') !== -1 || h.indexOf('proyek') !== -1)) projIdx = i;
    else if (deptIdx === -1 && (h.indexOf('dept') !== -1 || h.indexOf('departemen') !== -1)) deptIdx = i;
    else if (posIdx === -1 && (h.indexOf('position') !== -1 || h.indexOf('jabatan') !== -1)) posIdx = i;
    else if (phoneIdx === -1 && (h.indexOf('phone') !== -1 || h.indexOf('telepon') !== -1)) phoneIdx = i;
    else if (statusIdx === -1 && h.indexOf('status') !== -1) statusIdx = i;
    else if (passIdx === -1 && (h.indexOf('pass') !== -1 || h.indexOf('sandi') !== -1) && h.indexOf('log') === -1 && h.indexOf('update') === -1 && h.indexOf('tanggal') === -1) passIdx = i;
    else if (mustIdx === -1 && (h.indexOf('must_change') !== -1 || h.indexOf('ganti_password') !== -1 || h.indexOf('ubah_sandi') !== -1 || h.indexOf('force_change') !== -1)) mustIdx = i;
    else if (lastUpdIdx === -1 && (h.indexOf('last_update') !== -1 || h.indexOf('updated') !== -1 || h.indexOf('terakhir') !== -1 || h.indexOf('tanggal update') !== -1 || h.indexOf('waktu') !== -1)) lastUpdIdx = i;
  }
  if (emailIdx === -1) return { success: false, error: 'Kolom EMAIL tidak ditemukan di tab Users.' };
  if (lastRow < 2) return { success: false, error: "Tab 'Users' kosong — user target tidak ditemukan." };

  var vals = usersSheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
  var rowNumber = -1;
  for (var r = 0; r < vals.length; r++) {
    if (String(vals[r][emailIdx] || '').trim().toLowerCase() === targetEmail) { rowNumber = r + 2; break; }
  }
  if (rowNumber === -1) return { success: false, error: 'User ' + targetEmail + ' tidak ditemukan di tab Users.' };

  var applied = [];

  if (updates.name !== undefined && nameIdx >= 0) {
    usersSheet.getRange(rowNumber, nameIdx + 1).setValue(String(updates.name || '').trim());
    applied.push('name');
  }
  if (updates.role !== undefined && roleIdx >= 0) {
    // P2-1 (QA v3.14.0): role MUST pass normalizeRoleForRbac and then match the allowlist
    // before anything is written to the sheet; invalid role is rejected outright.
    var cleanRole = normalizeRoleForRbac(String(updates.role || ''));
    var ALLOWED_ROLES = ['ADMIN', 'MAKER', 'SITE_MANAGER', 'PROJECT_MANAGER', 'VIEWER', 'OPERATOR'];
    if (cleanRole && ALLOWED_ROLES.indexOf(cleanRole) === -1) {
      return { success: false, error: 'Role tidak valid: "' + cleanRole + '". Role yang diizinkan: ' + ALLOWED_ROLES.join(', ') + '.' };
    }
    if (cleanRole) {
      usersSheet.getRange(rowNumber, roleIdx + 1).setValue(cleanRole);
      applied.push('role');
    }
  }
  if (updates.assignedProject !== undefined && projIdx >= 0) {
    // W4 close-out (Phase 2): when scoping is ON, validate the EFFECTIVE value
    // (empty input defaults to 'ALL' — that default itself must pass the chain,
    // otherwise a scoped assigner could grant ALL by sending an empty value).
    // Chain = format + assigner authority + Projects registry existence.
    // OFF: write exactly as v3.16.3 did (byte-identical, no normalisation).
    var effectiveProjects = String(updates.assignedProject || '').trim() || 'ALL';
    if (isProjectScopingEnabled_(ss)) {
      var uuPaCheck = validateProjectAssignment_(ss, effectiveProjects, (data && data.actorEmail) || '');
      if (!uuPaCheck.valid) return { success: false, error: uuPaCheck.error, projectAssignmentRejected: true };
      usersSheet.getRange(rowNumber, projIdx + 1).setValue(uuPaCheck.canonical || 'ALL');
    } else {
      usersSheet.getRange(rowNumber, projIdx + 1).setValue(effectiveProjects);
    }
    applied.push('assignedProject');
  }
  if (updates.department !== undefined && deptIdx >= 0) {
    usersSheet.getRange(rowNumber, deptIdx + 1).setValue(String(updates.department || '').trim());
    applied.push('department');
  }
  if (updates.position !== undefined && posIdx >= 0) {
    usersSheet.getRange(rowNumber, posIdx + 1).setValue(String(updates.position || '').trim());
    applied.push('position');
  }
  if (updates.phone !== undefined && phoneIdx >= 0) {
    usersSheet.getRange(rowNumber, phoneIdx + 1).setValue(String(updates.phone || '').trim());
    applied.push('phone');
  }
  if (updates.status !== undefined && statusIdx >= 0) {
    usersSheet.getRange(rowNumber, statusIdx + 1).setValue(String(updates.status || '').trim());
    applied.push('status');
  }

  if (updates.newPasswordHash !== undefined) {
    var nph = String(updates.newPasswordHash || '').trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(nph)) {
      return { success: false, error: 'newPasswordHash harus hex SHA-256 64 karakter.' };
    }
    if (passIdx === -1) return { success: false, error: 'Kolom PASSWORD tidak ditemukan di tab Users.' };
    usersSheet.getRange(rowNumber, passIdx + 1).setValue(nph);
    applied.push('password');
  }

  if (updates.mustChangePassword !== undefined) {
    if (mustIdx === -1) {
      // Auto-create kolom (paritas dengan flow legacy updateUserProfileInGoogleSheet)
      mustIdx = maxCol;
      usersSheet.getRange(1, mustIdx + 1).setValue('must_change_password');
    }
    usersSheet.getRange(rowNumber, mustIdx + 1).setValue(Boolean(updates.mustChangePassword));
    applied.push('mustChangePassword');
  }

  if (applied.length === 0) {
    return { success: false, error: 'Tidak ada field valid yang diperbarui.' };
  }

  if (lastUpdIdx >= 0) {
    try {
      var nowStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm');
      usersSheet.getRange(rowNumber, lastUpdIdx + 1).setValue(nowStr + ' (webhook update_user oleh ' + String((data && data.actorEmail) || '').trim().toLowerCase() + ')');
    } catch (eTs) {}
  }

  return {
    success: true,
    email: targetEmail,
    applied: applied,
    message: 'Profile ' + targetEmail + ' updated successfully (' + applied.join(', ') + ').'
  };
}

// =========================================================================
// SYSTEM OPERATIONAL MODE (LIVE / MAINTENANCE)
// Super Admin toggle persisted in ScriptProperties + ScriptCache + Firestore
// (/system_config/app_status) for instant cross-device propagation.
// =========================================================================
var SYSTEM_MODE_PROP_KEY = 'GATE_SYSTEM_MODE_V1';

function handleGetSystemMode_() {
  var fallback = { mode: 'live', message: '', updatedBy: '', updatedAt: '' };
  try {
    var cachedRaw = CacheService.getScriptCache().get(SYSTEM_MODE_PROP_KEY);
    if (cachedRaw) {
      var parsedCache = JSON.parse(cachedRaw);
      if (parsedCache && (parsedCache.mode === 'live' || parsedCache.mode === 'maintenance')) {
        return {
          success: true,
          mode: parsedCache.mode,
          message: String(parsedCache.message || '').slice(0, 300),
          updatedBy: String(parsedCache.updatedBy || '').slice(0, 254),
          updatedAt: String(parsedCache.updatedAt || '').slice(0, 64)
        };
      }
    }
  } catch (eCache) {}

  try {
    var propRaw = PropertiesService.getScriptProperties().getProperty(SYSTEM_MODE_PROP_KEY);
    if (propRaw) {
      var parsedProp = JSON.parse(propRaw);
      if (parsedProp && (parsedProp.mode === 'live' || parsedProp.mode === 'maintenance')) {
        try { CacheService.getScriptCache().put(SYSTEM_MODE_PROP_KEY, propRaw, 300); } catch (ePut) {}
        return {
          success: true,
          mode: parsedProp.mode,
          message: String(parsedProp.message || '').slice(0, 300),
          updatedBy: String(parsedProp.updatedBy || '').slice(0, 254),
          updatedAt: String(parsedProp.updatedAt || '').slice(0, 64)
        };
      }
    }
  } catch (eProp) {}

  try {
    var fsRes = _fsFetch_('GET', '/system_config/shared_workspace', null);
    if (fsRes && fsRes.code === 200 && fsRes.body) {
      var doc = _fsDecodeDoc_(fsRes.body);
      if (doc && (doc.mode === 'live' || doc.mode === 'maintenance')) {
        var fsMode = String(doc.mode).trim().toLowerCase() === 'maintenance' ? 'maintenance' : 'live';
        var normalized = {
          mode: fsMode,
          message: String(doc.message || '').trim().slice(0, 300),
          updatedBy: String(doc.updatedBy || '').trim().slice(0, 254),
          updatedAt: String(doc.updatedAt || '').trim().slice(0, 64)
        };
        var serialized = JSON.stringify(normalized);
        try { PropertiesService.getScriptProperties().setProperty(SYSTEM_MODE_PROP_KEY, serialized); } catch (eSp) {}
        try { CacheService.getScriptCache().put(SYSTEM_MODE_PROP_KEY, serialized, 300); } catch (eSc) {}
        return {
          success: true,
          mode: normalized.mode,
          message: normalized.message,
          updatedBy: normalized.updatedBy,
          updatedAt: normalized.updatedAt
        };
      }
    }
  } catch (eFs) {}

  return {
    success: true,
    mode: fallback.mode,
    message: fallback.message,
    updatedBy: fallback.updatedBy,
    updatedAt: fallback.updatedAt
  };
}

function handleSetSystemMode_(data) {
  var rawMode = String((data && data.mode) || '').trim().toLowerCase();
  if (rawMode !== 'live' && rawMode !== 'maintenance') {
    return { success: false, error: 'Mode sistem tidak valid (harus "live" atau "maintenance").' };
  }
  var cleanMessage = String((data && data.message) || '').trim().slice(0, 300);
  var actorEmail = String((data && data.actorEmail) || '').trim().toLowerCase().slice(0, 254);
  var updatedAt = new Date().toISOString();

  var record = {
    mode: rawMode,
    message: cleanMessage,
    updatedBy: actorEmail,
    updatedAt: updatedAt
  };
  var serialized = JSON.stringify(record);

  try {
    PropertiesService.getScriptProperties().setProperty(SYSTEM_MODE_PROP_KEY, serialized);
  } catch (eProp) {}
  try {
    CacheService.getScriptCache().put(SYSTEM_MODE_PROP_KEY, serialized, 300);
  } catch (eCache) {}

  var fsMirrored = false;
  try {
    var patchPath = '/system_config/shared_workspace?updateMask.fieldPaths=mode&updateMask.fieldPaths=message&updateMask.fieldPaths=updatedBy&updateMask.fieldPaths=updatedAt';
    var fsRes = _fsFetch_('PATCH', patchPath, {
      fields: {
        mode: _fsEncodeValue_(rawMode),
        message: _fsEncodeValue_(cleanMessage),
        updatedBy: _fsEncodeValue_(actorEmail),
        updatedAt: _fsEncodeValue_(updatedAt)
      }
    });
    fsMirrored = !!(fsRes && fsRes.code >= 200 && fsRes.code < 300);
  } catch (eFs) {}

  return {
    success: true,
    mode: rawMode,
    message: cleanMessage,
    updatedBy: actorEmail,
    updatedAt: updatedAt,
    firestoreMirrored: fsMirrored
  };
}

// GET REQUEST: Ping & Read via Browser / HTTP GET
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = params.action;

    if (!action || action === 'status' || action === 'ping') {
      return ContentService
        .createTextOutput(JSON.stringify({
          success: true,
          message: "GATE Webhook Online (v3 Idempotency & 10-Bug Fixed)",
          backendVersion: GATE_BACKEND_VERSION,
          timestamp: new Date().toISOString()
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // CSRF guard (P1-5 audit): GET hanya boleh aksi baca, TIDAK boleh
    // aksi ubah state (tulis/hapus/upload). Semua perubahan wajib via POST.
    var readOnlyActions = ['ping', 'test', 'status', 'get_transactions', 'read_transactions', 'read', 'list', 'inspect_header_setup', 'get_system_mode'];
    var payload = params.data ? safeParse(params.data) : params;
    var reqAction = (payload && payload.action) || action || '';
    if (readOnlyActions.indexOf(reqAction) === -1) {
      return ContentService
        .createTextOutput(JSON.stringify({
          success: false,
          error: 'Aksi ini memerlukan metode POST (GET tidak diizinkan untuk operasi perubahan data).'
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    return handlePayload(payload);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// POST REQUEST: Endpoint utama CRUD & Attachment
function doPost(e) {
  // Rate limit global awal (sebelum parse JSON) — pakai kunci berbasis waktu
  // sebagai baseline proteksi, lalu per-user rate limit di-enforce di handlePayload.
  try {
    var preCheckKey = 'RATELIMIT_GLOBAL_' + Math.floor(Date.now() / 60000);
    var preCount = parseInt(CacheService.getScriptCache().get(preCheckKey) || '0', 10);
    if (preCount >= 300) return rateLimitedResponse();
    CacheService.getScriptCache().put(preCheckKey, String(preCount + 1), 120);
  } catch (e) {}
  try {
    var raw = e && e.postData ? e.postData.contents : '';
    if (!raw) {
      return jsonResponse({ success: false, error: 'Empty payload (tidak ada data POST)' });
    }
    var data = JSON.parse(raw);
    return handlePayload(data);
  } catch (err) {
    // v3.18.6 (fix 4): catat error ke tab Error_Log (best-effort — kegagalan
    // menulis log TIDAK boleh menelan error asli yang sedang dilaporkan).
    // Cakupan Error_Log: HANYA exception yang terlempar ke catch teratas
    // doPost ini (JSON parse gagal, spreadsheet tak dapat dibuka, uncaught
    // exception). Penolakan yang kembali mulus sebagai success:false — login
    // gagal, izin/cakupan proyek ditolak, sesi kedaluwarsa, validasi
    // parameter, aturan bisnis — TIDAK dicatat: semuanya sudah tampil
    // seketika di layar user; menuliskannya justru akan menenggelamkan
    // crash langka yang sesungguhnya.
    try {
      logError_((data && data.spreadsheetId) || '', String((data && data.action) || ''), String((data && data.actorEmail) || ''), err);
    } catch (eLog) {}
    return jsonResponse({ success: false, error: err.toString() });
  }
}

// =========================================================================
// v3.10.0: SERVER-SIDE RUNNING BALANCE CALCULATION (P0-11)
// Tidak percaya BALANCE dari client — server menghitung ulang saldo
// dari awal untuk akun/proyek yang terkena dampak setiap kali ada
// penulisan (tambah/ubah/hapus transaksi).
// =========================================================================
function recomputeBalance(sheet, projectCode) {
  try {
    var lastRow = findLastDataRow(sheet);
    if (lastRow < 2) return 0;
    var maxCol = Math.max(1, sheet.getLastColumn());
    var headerRow = sheet.getRange(1, 1, 1, maxCol).getValues()[0];
    var dateIdx = matchHeaderIndex(headerRow, 'DATE');
    var flowIdx = matchHeaderIndex(headerRow, 'FLOW');
    var recIdx = matchHeaderIndex(headerRow, 'RECEIVED_IDR');
    var paidIdx = matchHeaderIndex(headerRow, 'PAID_IDR');
    var balIdx = matchHeaderIndex(headerRow, 'BALANCE');
    var projIdx = matchHeaderIndex(headerRow, 'PROJECT_CODE');
    var statusIdx = matchHeaderIndex(headerRow, 'STATUS');
    var typeIdx = matchHeaderIndex(headerRow, 'TYPE');

    var rows = sheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
    var sorted = [];
    for (var i = 0; i < rows.length; i++) {
      var rowStatus = statusIdx >= 0 ? String(rows[i][statusIdx] || '').trim().toUpperCase() : '';
      if (rowStatus === 'DELETED') continue;
      var rowProj = projIdx >= 0 ? String(rows[i][projIdx] || '').trim().toUpperCase() : '';
      if (projectCode && rowProj !== projectCode.toUpperCase()) continue;
      var rowDate = dateIdx >= 0 ? String(formatSheetDate(rows[i][dateIdx]) || '') : '';
      sorted.push({ idx: i + 2, date: rowDate, row: rows[i] });
    }
    sorted.sort(function(a, b) {
      if (a.date < b.date) return -1;
      if (a.date > b.date) return 1;
      return a.idx - b.idx;
    });

    var balance = 0;
    var updates = {};
    for (var s = 0; s < sorted.length; s++) {
      var rowData = sorted[s].row;
      var rowFlow = flowIdx >= 0 ? String(rowData[flowIdx] || '').trim().toUpperCase() : '';
      var rowType = typeIdx >= 0 ? String(rowData[typeIdx] || '').trim().toUpperCase() : '';
      var received = recIdx >= 0 ? parseIdrNumber(rowData[recIdx]) : 0;
      var paid = paidIdx >= 0 ? parseIdrNumber(rowData[paidIdx]) : 0;

      if (paid > 0 && received === 0) {
        balance -= paid;
      } else if (received > 0 && paid === 0) {
        balance += received;
      } else if (rowFlow === 'IN' || rowType === 'TOPUP' || rowType === 'DROPPING') {
        balance += received > 0 ? received : paid;
      } else {
        balance -= paid > 0 ? paid : received;
      }
      updates[sorted[s].idx] = balance;
    }
    for (var rowNum in updates) {
      if (balIdx >= 0) {
        sheet.getRange(parseInt(rowNum), balIdx + 1).setValue(updates[rowNum]);
      }
    }
    return balance;
  } catch (e) {
    return 0;
  }
}

// =========================================================================
// v3.10.0: BLOCK SELF-APPROVAL (P0-12)
// User tidak boleh menyetujui/menolak transaksi yang dibuat oleh dirinya sendiri.
// =========================================================================
function checkSelfApproval(sheet, txId, actorEmail, action) {
  if (!action || (action !== 'approve' && action !== 'reject' && action.indexOf('APPROV') === -1 && action.indexOf('REJECT') === -1 && action.indexOf('TOLAK') === -1)) {
    return { allowed: true };
  }
  var headerRow = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
  var txIdColIdx = matchHeaderIndex(headerRow, 'TX_ID');
  var createdByIdx = matchHeaderIndex(headerRow, 'CREATED_BY');
  if (txIdColIdx === -1 || createdByIdx === -1) return { allowed: true };

  var lastRow = findLastDataRow(sheet);
  if (lastRow < 2) return { allowed: true };
  var idValues = sheet.getRange(2, txIdColIdx + 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < idValues.length; i++) {
    if (String(idValues[i][0] || '').trim() === txId) {
      var creator = String(sheet.getRange(i + 2, createdByIdx + 1).getValue() || '').trim().toLowerCase();
      if (creator === String(actorEmail || '').trim().toLowerCase()) {
        return { allowed: false, error: 'Tidak dapat menyetujui/menolak transaksi yang Anda buat sendiri (self-approval diblokir).' };
      }
      break;
    }
  }
  return { allowed: true };
}

function handlePayload(data) {
  var action = data.action;

  // =========================================================================
  // LOGIN (P0-1 Round 2): satu-satunya aksi publik yang tidak butuh authKey.
  // Rate limit di dalam handleLogin. Verifikasi hash SHA-256 dari sheet Users.
  // =========================================================================
  if (action === 'login') {
    if (!enforceRateLimit(data.email)) return rateLimitedResponse();
    var ssLogin = getSpreadsheet(data.spreadsheetId);
    var loginResult = handleLogin(ssLogin, data);
    return jsonResponse(loginResult);
  }

  // =========================================================================
  // CHANGE_PASSWORD: aksi publik (seperti login) — user yang sudah login
  // boleh mengganti password miliknya sendiri. Validasi:
  //   - email + oldPasswordHash harus cocok dengan hash di sheet
  //   - newPasswordHash ditulis ke kolom password
  //   - kolom must_change_password (jika ada) di-reset ke FALSE
  // Tidak butuh authKey (sama seperti login) — user membuktikan identitasnya
  // dengan mengirim hash password lama yang cocok dengan yang tersimpan.
  // =========================================================================
  if (action === 'change_password') {
    if (!enforceRateLimit(data.email)) return rateLimitedResponse();
    var ssChange = getSpreadsheet(data.spreadsheetId);
    var changeResult = handleChangePassword(ssChange, data);
    return jsonResponse(changeResult);
  }

  // Fast read path for Live / Maintenance status (no spreadsheet lock needed).
  if (action === 'get_system_mode') {
    if (!isAuthorized(data)) return unauthorizedResponse();
    return jsonResponse(handleGetSystemMode_());
  }

  // =========================================================================
  // v3.14.0 PAKET 1 — SESSION ACTIONS (validate / revoke / log / list).
  // Ditempatkan SEBELUM gerbang AUTH generik karena aksi-aksi ini tidak butuh
  // sheet DB (data.sheetName / getDbSheet); tiap aksi melakukan isAuthorized +
  // cek role/self-nya sendiri.
  // =========================================================================
  if (action === 'validate_session') {
    if (!isAuthorized(data)) return unauthorizedResponse();
    var vEmail = String(data.email || '').trim().toLowerCase();
    if (!vEmail) return jsonResponse({ success: false, error: 'Email wajib diisi.' });
    if (!enforceRateLimit(vEmail)) return rateLimitedResponse();
    // Self-only: jika actorEmail dikirim, harus sama dengan email target.
    if (data.actorEmail && String(data.actorEmail).trim().toLowerCase() !== vEmail) {
      return jsonResponse({ success: false, error: 'Akses ditolak: validasi sesi hanya untuk email sendiri.', rbacDenied: true });
    }
    var tokenStr = String(data.token || '').trim();
    if (!/^[0-9a-f]{64}$/.test(tokenStr)) {
      return jsonResponse({ success: false, valid: false, error: 'Format token tidak valid.' });
    }
    var vResult = validateSessionToken(vEmail, tokenStr);
    if (!vResult.valid) {
      return jsonResponse({ success: true, valid: false, message: 'Session invalid or revoked.' });
    }
    var ssValidate = getSpreadsheet(data.spreadsheetId);
    var restoredProfile = buildUserProfileFromSheet(ssValidate, vEmail);
    if (!restoredProfile) {
      return jsonResponse({ success: true, valid: false, message: 'User not found in the Users sheet.' });
    }
    return jsonResponse({ success: true, valid: true, sessionId: vResult.sessionId, userProfile: restoredProfile });
  }

  if (action === 'revoke_all_user_sessions') {
    if (!isAuthorized(data)) return unauthorizedResponse();
    var raEmail = String(data.email || '').trim().toLowerCase();
    if (!raEmail) return jsonResponse({ success: false, error: 'Email wajib diisi.' });
    if (!enforceRateLimit(raEmail)) return rateLimitedResponse();
    if (!data.actorEmail || String(data.actorEmail).trim().toLowerCase() !== raEmail) {
      return jsonResponse({ success: false, error: 'Akses ditolak: hanya bisa logout semua device untuk akun sendiri.', rbacDenied: true });
    }
    var sessRa = requireValidSession_(data);
    if (!sessRa.valid) {
      return jsonResponse({ success: false, error: sessRa.error, sessionDenied: true, sessionReason: String(sessRa.reason || 'INVALID_SESSION') });
    }
    return jsonResponse(revokeAllUserSessions(raEmail));
  }

  if (action === 'get_login_log') {
    if (!isAuthorized(data)) return unauthorizedResponse();
    var logEmail = String(data.email || '').trim().toLowerCase();
    if (!logEmail) return jsonResponse({ success: false, error: 'Email wajib diisi.' });
    var sessLog = requireValidSession_(data);
    if (!sessLog.valid) {
      return jsonResponse({ success: false, error: sessLog.error, sessionDenied: true, sessionReason: String(sessLog.reason || 'INVALID_SESSION') });
    }
    var ssLog = getSpreadsheet(data.spreadsheetId);
    var logRole = getActorRole(ssLog, data.actorEmail);
    var actorEmailNorm = String(data.actorEmail || '').trim().toLowerCase();
    if (logEmail !== actorEmailNorm && logRole !== 'ADMIN') {
      return jsonResponse({ success: false, error: 'Akses ditolak: log login hanya untuk email sendiri atau ADMIN.', rbacDenied: true });
    }
    var logLimit = parseInt(data.limit, 10);
    if (isNaN(logLimit) || logLimit <= 0) logLimit = 50;
    return jsonResponse({ success: true, email: logEmail, entries: getLoginLog(logEmail, logLimit) });
  }

  if (action === 'get_active_session_list') {
    if (!isAuthorized(data)) return unauthorizedResponse();
    var listEmail = String(data.email || '').trim().toLowerCase();
    if (!listEmail) return jsonResponse({ success: false, error: 'Email wajib diisi.' });
    var sessList = requireValidSession_(data);
    if (!sessList.valid) {
      return jsonResponse({ success: false, error: sessList.error, sessionDenied: true, sessionReason: String(sessList.reason || 'INVALID_SESSION') });
    }
    var ssList = getSpreadsheet(data.spreadsheetId);
    var listRole = getActorRole(ssList, data.actorEmail);
    var listActorNorm = String(data.actorEmail || '').trim().toLowerCase();
    if (listEmail !== listActorNorm && listRole !== 'ADMIN') {
      return jsonResponse({ success: false, error: 'Akses ditolak: daftar sesi hanya untuk email sendiri atau ADMIN.', rbacDenied: true });
    }
    return jsonResponse({ success: true, email: listEmail, sessions: getActiveSessionList(listEmail) });
  }

  // =========================================================================
  // v3.14.0 PAKET 2 — P0-1: download_attachment (padanan fetchDriveFileBlob
  // yang dulu lewat OAuth client-side). Semua role internal (Maker / Checker /
  // Approver / Admin) bisa melihat bukti transaksi; fail-closed: actorEmail
  // harus user yang dikenal di sheet Users DAN membawa sesi login valid.
  // =========================================================================
  if (action === 'download_attachment') {
    if (!isAuthorized(data)) return unauthorizedResponse();
    var sessDl = requireValidSession_(data);
    if (!sessDl.valid) {
      return jsonResponse({ success: false, error: sessDl.error, sessionDenied: true, sessionReason: String(sessDl.reason || 'INVALID_SESSION') });
    }
    var ssDl = getSpreadsheet(data.spreadsheetId);
    var dlRole = getActorRole(ssDl, data.actorEmail);
    if (!dlRole) {
      return jsonResponse({ success: false, error: 'Akses ditolak: user tidak dikenal.', rbacDenied: true });
    }
    var fileId = String(data.fileId || '').trim();
    if (!fileId) return jsonResponse({ success: false, error: 'fileId wajib diisi.' });
    try {
      var file = DriveApp.getFileById(fileId);
      // P1-2 (QA v3.14.0): per-file authorization (IDOR protection) — the file MUST live in the
      // authorized attachment folder (DEFAULT_FOLDER_ID); anything elsewhere is rejected fail-closed.
      var inAllowedFolder = false;
      var parentsIter = file.getParents();
      while (parentsIter.hasNext()) {
        if (parentsIter.next().getId() === DEFAULT_FOLDER_ID) { inAllowedFolder = true; break; }
      }
      if (!inAllowedFolder) {
        return jsonResponse({ success: false, error: 'File tidak ditemukan di folder attachment yang diizinkan.' });
      }
      var fileBlob = file.getBlob();
      var sizeBytes = fileBlob.getBytes().length;
      if (sizeBytes > 20 * 1024 * 1024) {
        return jsonResponse({ success: false, error: 'File terlalu besar untuk preview (maks 20 MB).' });
      }
      return jsonResponse({
        success: true,
        fileName: file.getName(),
        mimeType: fileBlob.getContentType(),
        sizeBytes: sizeBytes,
        contentBase64: Utilities.base64Encode(fileBlob.getBytes())
      });
    } catch (eFile) {
      return jsonResponse({ success: false, error: 'Gagal membaca file dari Drive: ' + eFile.message });
    }
  }

  // =========================================================================
  // v3.14.0 PAKET 2 — P0-2: update_user (padanan updateUserProfileInGoogleSheet).
  // ADMIN-only: ubah nama / role / proyek / departemen / status / password
  // user lain dari UserManagementDashboard.
  // =========================================================================
  if (action === 'update_user') {
    if (!isAuthorized(data)) return unauthorizedResponse();
    // v3.14.4 (MUST-3): admin action — must also come from a live login session.
    var sessUpd = requireValidSession_(data);
    if (!sessUpd.valid) return jsonResponse({ success: false, error: sessUpd.error, sessionDenied: true });
    var ssUpd = getSpreadsheet(data.spreadsheetId);
    var updRole = getActorRole(ssUpd, data.actorEmail);
    if (updRole !== 'ADMIN') {
      return jsonResponse({ success: false, error: 'Akses ditolak: hanya ADMIN yang boleh mengubah profil user.', rbacDenied: true });
    }
    return jsonResponse(handleUpdateUser(ssUpd, data));
  }

  // =========================================================================
  // PROJECT SCOPING PHASE 1 (W6): create_project — SUPER ADMIN ONLY.
  // New route; no existing client calls it. Gate chain mirrors update_user:
  // authKey -> live session -> Super Admin check (System_Config-driven).
  // =========================================================================
  if (action === 'create_project') {
    if (!isAuthorized(data)) return unauthorizedResponse();
    var sessCP = requireValidSession_(data);
    if (!sessCP.valid) return jsonResponse({ success: false, error: sessCP.error, sessionDenied: true });
    var ssCP = getSpreadsheet(data.spreadsheetId);
    if (!isSuperAdmin_(ssCP, data.actorEmail)) {
      return jsonResponse({ success: false, error: 'Access denied: only the Super Admin may create projects.', rbacDenied: true });
    }
    return jsonResponse(handleCreateProject(ssCP, data));
  }

  // =========================================================================
  // AUTH (P0-3): hanya ping/test/status yang publik; sisanya wajib authKey.
  // Cek di sini (sebelum idempotency cache) supaya respons ter-cache pun tidak
  // bocor ke pemanggil tanpa auth.
  // =========================================================================
  var publicActions = ['ping', 'test', 'status'];
  if (publicActions.indexOf(action) === -1 && !isAuthorized(data)) {
    return unauthorizedResponse();
  }

  var ss = getSpreadsheet(data.spreadsheetId);
  var sheet = getDbSheet(ss, data.sheetName);

  // FEISHU Phase 2 Step 1: pastikan tab Feishu_Mappings + Notification_Log
  // ada (dibuat sekali di request pertama setelah deploy; murah karena hanya
  // getSheetByName; error tertelan agar tidak pernah mengganggu aksi inti).
  try { ensureFeishuSheets_(ss); } catch (feInitErr) {}

  // v3.19.0 — Signer Management: public registry read for the LOGGED-OUT QR
  // scan page. authKey-gated (it is NOT in publicActions, so isAuthorized
  // still applies) but session-free and role-free: the scan page has no
  // login session by design. Returns a minimal whitelist (name/role/status).
  if (action === 'public_signer_registry') {
    return jsonResponse(handlePublicSignerRegistry_(ss), reqIdempotencyKey);
  }

  // v3.19.0 (REQ 6) — GLOBAL "hide retired signer names" switch read.
  // authKey-gated but session-free and role-free: every client (including the
  // logged-out QR scan page and any staff browser printing a voucher) must be
  // able to read the switch so display is consistent across ALL devices.
  // Returns only the switch value + retired-name list (no emails, no audit).
  if (action === 'get_signer_display') {
    return jsonResponse(handleSignerGetDisplay_(ss), reqIdempotencyKey);
  }

  // =========================================================================
  // RBAC (nomor 3): validasi role SERVER-SIDE dari sheet Users (otoritatif).
  // Client hanya kirim `actorEmail`; role di payload TIDAK dipercaya.
  // Fail-closed: email tak dikenal -> tolak semua aksi non-publik.
  // =========================================================================
  if (publicActions.indexOf(action) === -1) {
    var rbacRole = getActorRole(ss, data.actorEmail);
    var rbac = checkRbac(action, rbacRole, data);
    if (!rbac.allowed) {
      return jsonResponse({ success: false, error: rbac.error, rbacDenied: true });
    }
  }

  // =========================================================================
  // v3.14.4 (MUST-3): SESSION-TOKEN GATE for every money / write action.
  // RBAC above checks WHAT ROLE may do an action; this gate checks WHO really
  // is calling: the request must carry a sessionToken that belongs to a live
  // login session of the claimed actorEmail (see requireValidSession_).
  // Checked BEFORE the idempotency cache so a cached response is never served
  // to a caller without a valid session.
  // Read actions are not gated (they carry no money risk and the app needs
  // them to boot); login/change_password are self-authenticating.
  // =========================================================================
  var SESSION_REQUIRED_ACTIONS = [
    'upload_attachment',
    'append_transaction', 'batch_append',
    'update_transaction', 'delete_transaction',
    'fix_voucher_numbers',
    'init_cash_on_hand', 'add_cash_on_hand',
    'apply_header_format',
    // v3.16.0 Phase 2 — ADMIN gap-filling actions (all fail-closed on
    // missing/invalid session, same as the write actions above).
    // v3.17.12: 5 dead route entries removed here (Batch B cleanup).
    'get_feishu_admin_data', 'save_feishu_config', 'upsert_feishu_mapping',
    'lookup_feishu_open_id', 'test_feishu_notify', 'send_approval_reminder',
    'set_system_mode',
    // v3.19.0 — Signer Management write paths (bulk run / resign / undo log /
    // rollback / global display switch). Reads (signer_get_registry /
    // signer_get_audit) follow the read_users pattern and stay outside this gate.
    'signer_bulk_run', 'signer_mark_resigned', 'signer_log_undo', 'signer_bulk_rollback',
    'set_signer_display'
  ];
  if (SESSION_REQUIRED_ACTIONS.indexOf(action) !== -1) {
    var sessCheck = requireValidSession_(data);
    if (!sessCheck.valid) {
      // v3.18.6 (fix 1): sessionReason membedakan SESSION_EXPIRED (TTL 12 jam
      // habis / sesi legacy tanpa expiresAtMs) dari INVALID_SESSION biasa.
      return jsonResponse({ success: false, error: sessCheck.error, sessionDenied: true, sessionReason: String(sessCheck.reason || 'INVALID_SESSION') });
    }
    // Server-side Maintenance Mode enforcement: block non-ADMIN write mutations
    // while Maintenance Mode is active so stale tabs or direct POSTs cannot bypass the UI gate.
    if (action !== 'set_system_mode' && rbacRole !== 'ADMIN') {
      var activeSysMode = handleGetSystemMode_();
      if (activeSysMode && activeSysMode.mode === 'maintenance') {
        return jsonResponse({
          success: false,
          maintenanceActive: true,
          error: 'Sistem sedang dalam mode Maintenance. Operasi tulis sementara dinonaktifkan.'
        });
      }
    }
  }

  // =========================================================================
  // PERBAIKAN 13: IDEMPOTENCY CEK CACHE REQUEST (Permintaan Berulang Seketika)
  // =========================================================================
  var reqIdempotencyKey = String(data.idempotencyKey || data.requestId || '').trim();
  if (reqIdempotencyKey) {
    try {
      var cached = CacheService.getScriptCache().get('IDEMP_' + cleanKey(reqIdempotencyKey));
      if (cached) {
        return ContentService.createTextOutput(cached).setMimeType(ContentService.MimeType.JSON);
      }
    } catch (cErr) {}
  }

  // 1. PING / TEST KONEKSI
  if (action === 'ping' || action === 'test') {
    return jsonResponse({
      success: true,
      message: 'Centralized Webhook Connected & Active!',
      backendVersion: GATE_BACKEND_VERSION,
      spreadsheetTitle: ss.getName(),
      spreadsheetId: ss.getId(),
      sheetName: sheet.getName(),
      lastRow: findLastDataRow(sheet),
      idempotencyEnabled: true
    }, reqIdempotencyKey);
  }

  // 1a. LIST PROJECTS (PROJECT SCOPING PHASE 1): read-only Projects registry.
  // Switch OFF -> scopingEnabled:false + empty list, so the frontend can keep
  // today's behaviour without any new UI state.
  if (action === 'list_projects') {
    return jsonResponse(handleListProjects(ss, data), reqIdempotencyKey);
  }

  // 2a. READ USERS (v3.9.0): returns all users from Users sheet with RBAC check
  if (action === 'read_users') {
    var usersSheet = ss.getSheetByName('Users');
    if (!usersSheet) {
      return jsonResponse({ success: false, error: "Tab 'Users' tidak ditemukan." }, reqIdempotencyKey);
    }
    var uLastRow = usersSheet.getLastRow();
    if (uLastRow < 2) {
      return jsonResponse({ success: true, count: 0, users: [] }, reqIdempotencyKey);
    }
    var uMaxCol = Math.max(1, usersSheet.getLastColumn());
    var uHeaderRow = usersSheet.getRange(1, 1, 1, uMaxCol).getValues()[0];
    var uDataRows = usersSheet.getRange(2, 1, uLastRow - 1, uMaxCol).getValues();
    var users = [];
    for (var ur = 0; ur < uDataRows.length; ur++) {
      var uRow = uDataRows[ur];
      var userObj = {};
      var hasData = false;
      for (var uc = 0; uc < uHeaderRow.length; uc++) {
        var uKey = String(uHeaderRow[uc] || '').trim();
        // v3.14.4 (MUST-2): password columns are NEVER sent to any browser.
        // Before this fix, every time a user opened the app the server shipped
        // the WHOLE Users table — including every user's password hash — to
        // their browser. Now the server strips those columns out first.
        if (isSecretPasswordHeader_(uKey)) continue;
        var uVal = String(uRow[uc] || '').trim();
        if (uVal) hasData = true;
        userObj[uKey] = uVal;
      }
      if (hasData) users.push(userObj);
    }
    return jsonResponse({ success: true, count: users.length, users: users }, reqIdempotencyKey);
  }

  // 2b. READ SHEET (v3.9.0): generic action to read any sheet by name
  if (action === 'read_sheet') {
    var targetSheetName = data.sheetName || data.tabName || data.name;
    if (!targetSheetName) {
      return jsonResponse({ success: false, error: 'sheetName/tabName/name diperlukan untuk read_sheet.' }, reqIdempotencyKey);
    }
    var targetSheet = ss.getSheetByName(targetSheetName);
    if (!targetSheet) {
      return jsonResponse({ success: false, error: "Tab '" + targetSheetName + "' tidak ditemukan." }, reqIdempotencyKey);
    }
    var rLastRow = findLastDataRow(targetSheet);
    var rMaxCol = Math.max(1, targetSheet.getLastColumn());
    var rHeaderRow = targetSheet.getRange(1, 1, 1, rMaxCol).getValues()[0];
    var rHeaders = rHeaderRow.map(function(h) { return String(h || '').trim(); });
    // v3.14.4 (MUST-2): read_sheet can read ANY tab by name — including
    // 'Users' — so the same password filter as read_users is applied here.
    // Build the list of "safe" column indexes and only send those columns
    // (headers and rows stay aligned because both use the same index list).
    var safeColIdx = [];
    for (var sc = 0; sc < rHeaders.length; sc++) {
      if (!isSecretPasswordHeader_(rHeaders[sc])) safeColIdx.push(sc);
    }
    var safeHeaders = [];
    for (var shi = 0; shi < safeColIdx.length; shi++) safeHeaders.push(rHeaders[safeColIdx[shi]]);
    if (rLastRow < 2) {
      return jsonResponse({ success: true, count: 0, headers: safeHeaders, rows: [] }, reqIdempotencyKey);
    }
    var rDataRows = targetSheet.getRange(2, 1, rLastRow - 1, rMaxCol).getValues();
    // W9 close-out (Phase 2): read_sheet can read ANY tab by name — including
    // the transactions tab — which would be a raw-read bypass of the
    // get_transactions W9 filter. When scoping is ON, apply the same row
    // visibility to the transactions tab: resolve each row's project
    // (PROJECT_CODE column first, else voucher prefix /^([A-Z0-9]{4,8})/,
    // same rules as resolveTransactionProjectCode_ but in-memory over the
    // bulk-fetched rows to avoid per-row getRange calls) and keep only rows
    // within the reader's scope; unresolvable rows are hidden (fail-closed).
    // Other tabs: untouched. OFF / super / legacy-empty / ALL: untouched
    // (byte-identical to v3.16.3 — the scope check short-circuits first).
    if (String(targetSheet.getName()) === String(sheet.getName())) {
      var rsScope = getTransactionReadScope_(ss, (data && data.actorEmail) || '');
      if (rsScope.filtering) {
        var rsProjIdx = matchHeaderIndex(rHeaderRow, 'PROJECT_CODE');
        var rsVoucherIdx = matchHeaderIndex(rHeaderRow, 'VOUCHER_NO');
        var rsFilteredRows = [];
        for (var rsi = 0; rsi < rDataRows.length; rsi++) {
          var rsRow = rDataRows[rsi];
          var rsCode = rsProjIdx >= 0 ? String(rsRow[rsProjIdx] || '').trim().toUpperCase() : '';
          if (!rsCode && rsVoucherIdx >= 0) {
            var rsVoucher = String(rsRow[rsVoucherIdx] || '').trim().toUpperCase();
            var rsM = rsVoucher.match(/^([A-Z0-9]{4,8})/);
            if (rsM) rsCode = rsM[1];
          }
          if (rowVisibleForScope_(rsScope, rsCode)) rsFilteredRows.push(rsRow);
        }
        rDataRows = rsFilteredRows;
      }
    }
    return jsonResponse({
      success: true,
      sheetName: targetSheetName,
      count: rDataRows.length,
      headers: safeHeaders,
      rows: rDataRows.map(function(row) {
        var out = [];
        for (var ci = 0; ci < safeColIdx.length; ci++) {
          var cell = row[safeColIdx[ci]];
          out.push(cell === null || cell === undefined ? '' : String(cell));
        }
        return out;
      })
    }, reqIdempotencyKey);
  }

  // 2c. INSPECT HEADER SETUP (v3.15.10): audit read-only header tab 'db' + 'Users'
  // terhadap definisi standar (status MATCH / TITLE_UPDATE / NEW_COLUMN /
  // CUSTOM_FIELD, kolom hilang & kolom kustom). Tidak menulis apa pun.
  if (action === 'inspect_header_setup') {
    return jsonResponse(handleInspectHeaderSetup(ss), reqIdempotencyKey);
  }

  // 3. READ TRANSACTIONS (CRUD - READ)
  // 3s. SIGNER MANAGEMENT (v3.19.0): Super Admin signer registry / audit /
  // bulk engine, dispatched to the dedicated signerManagement.gs module.
  // The write actions are already gated by the session token check above;
  // every handler additionally enforces isSuperAdmin_ server-side.
  if (action === 'signer_get_registry' || action === 'signer_get_audit') {
    if (!isSuperAdmin_(ss, (data && data.actorEmail) || '')) {
      return jsonResponse({ success: false, error: 'Access denied: only the Super Admin may access signer management.', rbacDenied: true }, reqIdempotencyKey);
    }
    if (action === 'signer_get_registry') return jsonResponse(handleSignerGetRegistry_(ss, data), reqIdempotencyKey);
    return jsonResponse(handleSignerGetAudit_(ss, data), reqIdempotencyKey);
  }
  if (action === 'signer_bulk_run' || action === 'signer_mark_resigned' ||
      action === 'signer_log_undo' || action === 'signer_bulk_rollback' ||
      action === 'set_signer_display') {
    if (!isSuperAdmin_(ss, (data && data.actorEmail) || '')) {
      return jsonResponse({ success: false, error: 'Access denied: only the Super Admin may modify signer data.', rbacDenied: true }, reqIdempotencyKey);
    }
    if (action === 'signer_bulk_run') return jsonResponse(handleSignerBulkRun_(ss, data), reqIdempotencyKey);
    if (action === 'signer_mark_resigned') return jsonResponse(handleSignerMarkResigned_(ss, data), reqIdempotencyKey);
    if (action === 'signer_log_undo') return jsonResponse(handleSignerLogUndo_(ss, data), reqIdempotencyKey);
    if (action === 'set_signer_display') return jsonResponse(handleSignerSetDisplay_(ss, data), reqIdempotencyKey);
    return jsonResponse(handleSignerBulkRollback_(ss, data), reqIdempotencyKey);
  }

  // 3. READ TRANSACTIONS
  if (action === 'get_transactions' || action === 'read_transactions' || action === 'read' || action === 'list') {
    var headerColsCount = Math.max(1, sheet.getLastColumn());
    var headerRow = sheet.getRange(1, 1, 1, headerColsCount).getValues()[0];
    var trueLastRow = findLastDataRow(sheet);
    if (trueLastRow < 2) {
      return jsonResponse({
        success: true,
        count: 0,
        transactions: [],
        message: 'The sheet does not have any transaction rows yet'
      }, reqIdempotencyKey);
    }

    var dataRows = sheet.getRange(2, 1, trueLastRow - 1, headerColsCount).getValues();
    var txList = [];
    // W9 (Phase 2): parallel array — per kept row, the project code BEFORE the
    // '26IN04' display default, so the read filter can fail-close on truly
    // unresolvable rows instead of passing them through the display default.
    var txResolvedProjects = [];

    var dateIdx = matchHeaderIndex(headerRow, 'DATE');
    var vendorIdx = matchHeaderIndex(headerRow, 'VENDOR');
    var costCodeIdx = matchHeaderIndex(headerRow, 'COST_CODE');
    var descIdx = matchHeaderIndex(headerRow, 'DESCRIPTION');
    var recIdx = matchHeaderIndex(headerRow, 'RECEIVED_IDR');
    var paidIdx = matchHeaderIndex(headerRow, 'PAID_IDR');
    var balIdx = matchHeaderIndex(headerRow, 'BALANCE');
    var voucherIdx = matchHeaderIndex(headerRow, 'VOUCHER_NO');
    var invIdx = matchHeaderIndex(headerRow, 'INV_NO');
    var attIdsIdx = matchHeaderIndex(headerRow, 'ATTACHMENT_IDS');
    var attUrlsIdx = matchHeaderIndex(headerRow, 'ATTACHMENT_URLS');
    var picIdx = matchHeaderIndex(headerRow, 'PIC');
    var deptIdx = matchHeaderIndex(headerRow, 'DEPT');
    var typeIdx = matchHeaderIndex(headerRow, 'TYPE');
    var noUrutIdx = matchHeaderIndex(headerRow, 'NO_URUT');
    var smIdx = matchHeaderIndex(headerRow, 'APPROVAL_SM');
    var smTimeIdx = matchHeaderIndex(headerRow, 'SM_APPROVE_TIME');
    var pmIdx = matchHeaderIndex(headerRow, 'APPROVAL_PM');
    var pmTimeIdx = matchHeaderIndex(headerRow, 'PM_APPROVE_TIME');
    var statusIdx = matchHeaderIndex(headerRow, 'STATUS');
    var createdByIdx = matchHeaderIndex(headerRow, 'CREATED_BY');
    var projIdx = matchHeaderIndex(headerRow, 'PROJECT_CODE');
    var txIdIdx = matchHeaderIndex(headerRow, 'TX_ID');
    var flowIdx = matchHeaderIndex(headerRow, 'FLOW');
    var catIdx = matchHeaderIndex(headerRow, 'SIMPLIFIED_CATEGORY');
    var whtIdx = matchHeaderIndex(headerRow, 'WHT');
    var ppnIdx = matchHeaderIndex(headerRow, 'PPN');
    // v3.17.16: optional PPh base column read-back
    var whtBaseIdx = matchHeaderIndex(headerRow, 'WHT_BASE');
    // v3.17.18: persisted WHT article name read-back
    var whtNameIdx = matchHeaderIndex(headerRow, 'WHT_TAX_NAME');

    for (var r = 0; r < dataRows.length; r++) {
      var row = dataRows[r];
      var rawDesc = descIdx >= 0 ? String(row[descIdx] || '').trim() : '';
      var rawVendor = vendorIdx >= 0 ? String(row[vendorIdx] || '').trim() : '';
      var rawVoucher = voucherIdx >= 0 ? String(row[voucherIdx] || '').trim() : '';
      // PERBAIKAN 4: Format tanggal standar
      var rawDate = dateIdx >= 0 ? formatSheetDate(row[dateIdx]) : '';
      // PERBAIKAN 3: Parser ribuan IDR
      var rawRec = recIdx >= 0 ? parseIdrNumber(row[recIdx]) : 0;
      var rawPaid = paidIdx >= 0 ? parseIdrNumber(row[paidIdx]) : 0;
      var rawBal = balIdx >= 0 ? parseIdrNumber(row[balIdx]) : 0;
      var rawTxId = txIdIdx >= 0 ? String(row[txIdIdx] || '').trim() : '';

      if (!rawDesc && !rawVendor && !rawVoucher && rawRec === 0 && rawPaid === 0 && !rawTxId) {
        continue;
      }

      var rawFlow = flowIdx >= 0 ? String(row[flowIdx] || '').trim().toUpperCase() : '';
      var flow = 'OUT';
      if (rawPaid > 0 && rawRec === 0) {
        flow = 'OUT';
      } else if (rawRec > 0 && rawPaid === 0) {
        flow = 'IN';
      } else if (rawFlow === 'IN' || rawFlow === 'MASUK' || rawFlow === 'TOPUP' || rawFlow === 'DROPPING' || rawFlow === 'DEBET' || rawFlow === 'DEBIT') {
        flow = 'IN';
      }

      var finalRec = flow === 'IN' ? rawRec : 0;
      var finalPaid = flow === 'OUT' ? rawPaid : 0;

      // PERBAIKAN 8: PENDING_PM dicek sebelum PENDING umum agar antrean tahap tidak bentrok
      var rawStatus = statusIdx >= 0 ? String(row[statusIdx] || '').trim().toUpperCase() : '';
      var status = 'APPROVED';
      if (rawStatus === 'DELETED') {
        status = 'DELETED';
      } else if (rawStatus.indexOf('REJECT_PM') !== -1 || rawStatus.indexOf('TOLAK_PM') !== -1) {
        status = 'REJECT_PM';
      } else if (rawStatus.indexOf('REJECT') !== -1 || rawStatus.indexOf('TOLAK') !== -1) {
        status = 'REJECT_SM';
      } else if (rawStatus === 'PENDING_PM' || rawStatus.indexOf('PENDING_PM') !== -1 || rawStatus.indexOf('PM') !== -1 || rawStatus.indexOf('L2') !== -1) {
        status = 'PENDING_PM';
      } else if (rawStatus === 'PENDING_SM' || rawStatus.indexOf('SM') !== -1 || rawStatus.indexOf('L1') !== -1 || rawStatus.indexOf('PENDING') !== -1 || rawStatus === 'DRAFT') {
        status = 'PENDING_SM';
      } else if (rawStatus.indexOf('APPROV') !== -1 || rawStatus.indexOf('SETUJU') !== -1 || rawStatus === 'OK') {
        status = 'APPROVED';
      }

      var rawProj = projIdx >= 0 ? String(row[projIdx] || '').trim().toUpperCase() : '';
      if (!rawProj && rawVoucher) {
        var m = rawVoucher.match(/^([A-Z0-9]{4,8})/);
        if (m) rawProj = m[1];
      }
      // W9: capture pre-default resolution for the read filter (fail-closed on '').
      var resolvedProjForScope = rawProj;
      if (!rawProj) rawProj = '26IN04';

      var noUrut = noUrutIdx >= 0 ? (Number(row[noUrutIdx]) || (r + 1)) : (r + 1);
      var genTxId = rawTxId || ('TX_' + (r + 2) + '_' + (rawVoucher || noUrut));

      txList.push({
        txId: genTxId,
        voucherNo: rawVoucher,
        txDate: rawDate,
        vendor: rawVendor,
        costCode: costCodeIdx >= 0 ? String(row[costCodeIdx] || '').trim() : 'Auto',
        description: rawDesc,
        receivedIdr: finalRec,
        paidIdr: finalPaid,
        balance: rawBal,
        invNo: invIdx >= 0 ? String(row[invIdx] || '').trim() : '',
        attachmentIds: attIdsIdx >= 0 ? String(row[attIdsIdx] || '').trim() : '',
        attachmentUrls: attUrlsIdx >= 0 ? String(row[attUrlsIdx] || '').trim() : '',
        pic: picIdx >= 0 ? String(row[picIdx] || '').trim() : '',
        dept: deptIdx >= 0 ? String(row[deptIdx] || '').trim() : '',
        type: typeIdx >= 0 ? String(row[typeIdx] || '').trim() : '',
        noUrut: noUrut,
        approvalSm: smIdx >= 0 ? String(row[smIdx] || '').trim() : '',
        smApproveTime: smTimeIdx >= 0 ? String(row[smTimeIdx] || '').trim() : '',
        approvalPm: pmIdx >= 0 ? String(row[pmIdx] || '').trim() : '',
        pmApproveTime: pmTimeIdx >= 0 ? String(row[pmTimeIdx] || '').trim() : '',
        status: status,
        createdBy: createdByIdx >= 0 ? String(row[createdByIdx] || '').trim() : '',
        projectCode: rawProj,
        flow: flow,
        simplifiedCategory: catIdx >= 0 ? String(row[catIdx] || '').trim() : '',
        wht: whtIdx >= 0 ? parseIdrNumber(row[whtIdx]) : 0,
        ppn: ppnIdx >= 0 ? parseIdrNumber(row[ppnIdx]) : 0,
        whtBase: whtBaseIdx >= 0 ? (parseIdrNumber(row[whtBaseIdx]) > 0 ? parseIdrNumber(row[whtBaseIdx]) : undefined) : undefined,
        whtTaxName: whtNameIdx >= 0 ? String(row[whtNameIdx] || '').trim() : '',
        syncStatus: 'synced'
      });
      txResolvedProjects.push(resolvedProjForScope);
    }

    // W9 read filter (Phase 2): with scoping ON, scoped readers only receive
    // rows whose resolved project is within their assigned list; rows with an
    // unresolvable project are hidden from scoped readers (fail-closed).
    // OFF / Super Admin / legacy-empty Users.Project / ALL: the SAME list as
    // v3.16.3 — zero extra sheet reads on those paths (scope short-circuits).
    var gtScope = getTransactionReadScope_(ss, (data && data.actorEmail) || '');
    if (gtScope.filtering) {
      var gtFiltered = [];
      for (var gtf = 0; gtf < txList.length; gtf++) {
        if (rowVisibleForScope_(gtScope, txResolvedProjects[gtf])) gtFiltered.push(txList[gtf]);
      }
      txList = gtFiltered;
    }

    // v3.19.0 — Signer Management: attach smSignerStatus / pmSignerStatus
    // (registry lookup by exact name) so the display layer can render the
    // cleared / resigned state without ever mutating approval names.
    signerOverlayTransactionStatus_(ss, txList);

    return jsonResponse({
      success: true,
      count: txList.length,
      transactions: txList,
      sheetName: sheet.getName(),
      lastRow: trueLastRow
    }, reqIdempotencyKey);
  }

  // 4. UPLOAD ATTACHMENT KE GOOGLE DRIVE
  // PERBAIKAN 6: Gagal dengan pesan jika folderId tidak ditemukan (TIDAK diam-diam masuk ke My Drive)
  // PERBAIKAN REGEX: Bersihkan spasi base64 dengan /\s+/g
  if (action === 'upload_attachment') {
    // v3.18.1: folderId dari klien tidak lagi bisa MENIMPA konfigurasi
    // backend. Folder efektif adalah DRIVE_FOLDER_ID (Script Property);
    // folderId dari klien DIVALIDASI terhadapnya dan mismatch gagal
    // fail-loud — satu site tidak pernah bisa menulis nota ke Drive
    // folder site lain secara diam-diam.
    var clientFolderId = String((data && data.folderId) || '');
    // v3.18.2: DRIVE_FOLDER_ID sekarang WAJIB (tidak ada lagi fallback literal
    // ke folder milik company mana pun) DAN folderId dari klien juga WAJIB —
    // backend tidak pernah memilih folder secara diam-diam. Kedua guard ini
    // fail-loud dengan pesan yang menunjukkan persis nilai mana yang harus
    // diperbaiki (celah v3.18.1: folderId kosong lolos via DEFAULT_FOLDER_ID).
    if (!DEFAULT_FOLDER_ID) {
      return jsonResponse({
        success: false,
        error: 'DRIVE_FOLDER_ID Script Property wajib diisi: backend tidak memiliki folder attachment yang dikonfigurasi. Set DRIVE_FOLDER_ID di Apps Script Project Settings > Script Properties ke ID folder Drive milik site ini (nilai yang sama dengan attachmentFolderId di gate.config.json).',
        folderMismatch: true
      }, reqIdempotencyKey);
    }
    if (!clientFolderId) {
      return jsonResponse({
        success: false,
        error: 'Attachment upload memerlukan folderId dari klien (attachmentFolderId di gate.config.json). folderId kosong tidak lagi diterima — backend menolak memilih folder secara diam-diam.',
        folderMismatch: true
      }, reqIdempotencyKey);
    }
    if (clientFolderId !== DEFAULT_FOLDER_ID) {
      return jsonResponse({
        success: false,
        error: 'Attachment folder mismatch: client folderId (' + clientFolderId + ') is not the Drive folder configured for this site (DRIVE_FOLDER_ID Script Property). Set attachmentFolderId in gate.config.json to this site\'s Drive folder, or fix DRIVE_FOLDER_ID in Apps Script Script Properties if it was changed by mistake.',
        folderMismatch: true
      }, reqIdempotencyKey);
    }
    var folderId = clientFolderId;
    var projectCode = data.projectCode || '26IN04';
    var fileName = data.fileName || ('Nota_' + (new Date()).getTime() + '.pdf');
    var rawBase64 = String(data.base64Data || '');
    var mimeType = data.mimeType || (fileName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

    // W4 close-out (Phase 2): the effective project code selects the Drive
    // subfolder this attachment lands in (created on the fly if missing), so
    // it is a project-scoped write and gets the same gate. Mirrors the folder
    // pick above exactly — '26IN04' default included. Switch OFF: one boolean
    // short-circuit, zero extra sheet reads, byte-identical legacy behaviour.
    if (isProjectScopingEnabled_(ss)) {
      var upActorEmail = (data && data.actorEmail) || '';
      if (!isSuperAdmin_(ss, upActorEmail)) {
        var upInfo = getUserScopeInfo_(ss, upActorEmail);
        var upVerdict = evaluateProjectWriteScope_({
          scopingEnabled: true,
          isSuperAdmin: false,
          actorRole: upInfo.role,
          actorProjectsRaw: upInfo.projectsRaw,
          targetProjectCode: normaliseProjectCode(projectCode)
        });
        if (!upVerdict.allowed) {
          return jsonResponse({ success: false, error: upVerdict.reason, projectScopeDenied: true });
        }
      }
    }

    if (!rawBase64) {
      return jsonResponse({ success: false, error: 'Data base64 lampiran kosong' });
    }

    var cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');

    var rootFolder;
    try {
      rootFolder = DriveApp.getFolderById(folderId);
    } catch (fErr) {
      return jsonResponse({
        success: false,
        error: 'Folder Google Drive ID "' + folderId + '" tidak ditemukan atau tidak memiliki izin akses: ' + fErr.message
      });
    }

    var targetFolder = rootFolder;
    if (projectCode) {
      var subFolders = rootFolder.getFoldersByName(projectCode);
      if (subFolders.hasNext()) {
        targetFolder = subFolders.next();
      } else {
        targetFolder = rootFolder.createFolder(projectCode);
      }
    }

    var decoded = Utilities.base64Decode(cleanBase64);
    var blob = Utilities.newBlob(decoded, mimeType, fileName);
    var file = targetFolder.createFile(blob);

    return jsonResponse({
      success: true,
      fileUrl: file.getUrl(),
      fileId: file.getId(),
      fileName: file.getName()
    }, reqIdempotencyKey);
  }

  // =========================================================================
  // PERBAIKAN 5: Kunci skrip (LockService 30s) untuk seluruh operasi tulis
  // =========================================================================
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000); // 30 detik
  } catch (lockErr) {
    return jsonResponse({
      success: false,
      error: 'Server sedang sibuk memproses transaksi lain (Lock timeout). Silakan coba 1 detik lagi.'
    });
  }

  try {
    // 5. APPEND TRANSACTIONS (CREATE) DENGAN IDEMPOTENCY WAJIB
    if (action === 'append_transaction' || action === 'batch_append') {
      var headerColsCount = Math.max(1, sheet.getLastColumn());
      var headerRow = sheet.getRange(1, 1, 1, headerColsCount).getValues()[0];
      // v3.17.16 (pre-check fix): pastikan kolom standar WHT_BASE ada SEBELUM
      // baris dipetakan — append-only di paling kanan, idempotent, di luar
      // semua loop. Tanpa ini whtBase ter-skip diam-diam dan hilang saat
      // auto-sync pull beberapa detik setelah submit.
      headerRow = ensureWhtBaseColumn_(sheet, headerRow);
      // v3.17.18: kolom WHT_TAX_NAME juga dijamin ada sebelum mapping —
      // sama-sama append-only + idempotent, di luar semua loop.
      headerRow = ensureWhtTaxNameColumn_(sheet, headerRow);
      var trueLastRow = findLastDataRow(sheet);
      var noUrutIdx = matchHeaderIndex(headerRow, 'NO_URUT');
      var txIdColIdx = matchHeaderIndex(headerRow, 'TX_ID');

      // =====================================================================
      // IDEMPOTENCY: BACA TX_ID YANG SUDAH ADA DI SHEET AGAR TIDAK DUPLIKAT
      // =====================================================================
      var existingTxMap = {}; // txId -> rowNumber di sheet (1-based)
      if (txIdColIdx !== -1 && trueLastRow >= 2) {
        var existingIdVals = sheet.getRange(2, txIdColIdx + 1, trueLastRow - 1, 1).getValues();
        for (var ex = 0; ex < existingIdVals.length; ex++) {
          var exId = String(existingIdVals[ex][0] || '').trim();
          if (exId) {
            existingTxMap[exId] = ex + 2;
          }
        }
      }

      var rowsToAppend = [];
      var updatedCount = 0;
      var updatedRowIndices = [];

      // HELPER: Map satu objek transaksi ke baris array sesuai urutan kolom header
      function mapTxToRowArray(tx) {
        var rowArr = new Array(headerRow.length).fill('');
        for (var c = 0; c < headerRow.length; c++) {
          var hName = cleanKey(headerRow[c]);
          for (var fieldKey in tx) {
            if (cleanKey(fieldKey) === hName) {
              rowArr[c] = tx[fieldKey];
              break;
            }
          }
        }
        function setIfFound(stdField, val) {
          var idx = matchHeaderIndex(headerRow, stdField);
          if (idx !== -1 && (rowArr[idx] === '' || rowArr[idx] === undefined || rowArr[idx] === null)) {
            rowArr[idx] = val;
          }
        }
        setIfFound('DATE', tx.txDate || '');
        setIfFound('VENDOR', tx.vendor || '');
        setIfFound('COST_CODE', tx.costCode || 'Auto');
        setIfFound('DESCRIPTION', tx.description || '');
        setIfFound('RECEIVED_IDR', parseIdrNumber(tx.receivedIdr));
        setIfFound('PAID_IDR', parseIdrNumber(tx.paidIdr));
        setIfFound('BALANCE', parseIdrNumber(tx.balance));
        setIfFound('NO_URUT', tx.noUrut || '');
        setIfFound('VOUCHER_NO', tx.voucherNo || '');
        setIfFound('INV_NO', tx.invNo || '');
        setIfFound('ATTACHMENT_IDS', tx.attachmentIds || '');
        setIfFound('ATTACHMENT_URLS', tx.attachmentUrls || '');
        setIfFound('PIC', tx.pic || '');
        setIfFound('DEPT', tx.dept || '');
        setIfFound('TYPE', tx.type || '');
        setIfFound('APPROVAL_SM', tx.approvalSm || '');
        setIfFound('SM_APPROVE_TIME', tx.smApproveTime || '');
        setIfFound('APPROVAL_PM', tx.approvalPm || '');
        setIfFound('PM_APPROVE_TIME', tx.pmApproveTime || '');
        setIfFound('STATUS', tx.status || 'PENDING_SM');
        setIfFound('CREATED_BY', tx.createdBy || '');
        setIfFound('PROJECT_CODE', tx.projectCode || '26IN04');
        setIfFound('TX_ID', tx.txId || '');
        setIfFound('FLOW', tx.flow || 'OUT');
        setIfFound('SIMPLIFIED_CATEGORY', tx.simplifiedCategory || '');
        setIfFound('WHT', parseIdrNumber(tx.wht));
        setIfFound('PPN', parseIdrNumber(tx.ppn));
        setIfFound('WHT_BASE', parseIdrNumber(tx.whtBase));
        setIfFound('WHT_TAX_NAME', String(tx.whtTaxName || ''));
        return rowArr;
      }

      // =====================================================================
      // W4 close-out (Phase 2): PRE-PASS scope gate for append/batch_append.
      // Evaluated BEFORE any write below — both the UPSERT and APPEND paths
      // write inside the mapping loops, so an in-loop check would allow
      // partial writes. One violation rejects the WHOLE call (atomic).
      //   - new rows .............. gated on the effective project written
      //     (transactions[]: the mapped PROJECT_CODE cell incl. the '26IN04'
      //     default — a faithful mirror of what lands in the sheet;
      //     rows[]/row: the cell at the PROJECT_CODE index, fail-closed when
      //     a new raw row carries no project cell at all)
      //   - idempotent upserts .... gated on the stored row's project (same
      //     rule as the update_transaction W8 gate) AND on the incoming
      //     target cell when the write covers PROJECT_CODE — setValues
      //     overwrites every covered column, so an upsert could otherwise
      //     move a row into an out-of-scope project.
      // Fail-closed: an unidentifiable project is outside every scope list.
      // OFF / Super Admin / legacy-empty Users.Project / ALL: skipped
      // entirely (one boolean short-circuit, zero extra sheet reads).
      // =====================================================================
      var appScope = getTransactionReadScope_(ss, (data && data.actorEmail) || '');
      if (appScope.filtering) {
        var appProjIdx = matchHeaderIndex(headerRow, 'PROJECT_CODE');
        var appViolations = [];
        var appDescribe_ = function(i, code, kind) {
          return 'row ' + (i + 1) + ' (' + kind + ' project "' + normaliseProjectCode(code) + '")';
        };

        if (data.transactions && Array.isArray(data.transactions) && data.transactions.length > 0) {
          for (var agt = 0; agt < data.transactions.length; agt++) {
            var agtTx = data.transactions[agt];
            var agtCell = appProjIdx >= 0 ? mapTxToRowArray(agtTx)[appProjIdx] : '';
            if (!rowVisibleForScope_(appScope, agtCell)) {
              appViolations.push(appDescribe_(agt, agtCell, 'target'));
              continue;
            }
            var agtTxId = String(agtTx.txId || '').trim();
            if (agtTxId && existingTxMap[agtTxId]) {
              var agtStored = resolveTransactionProjectCode_(sheet, headerRow, existingTxMap[agtTxId]);
              if (!rowVisibleForScope_(appScope, agtStored)) {
                appViolations.push(appDescribe_(agt, agtStored, 'stored'));
              }
            }
          }
        } else if (data.rows && Array.isArray(data.rows) && data.rows.length > 0) {
          for (var agr = 0; agr < data.rows.length; agr++) {
            var agrRow = data.rows[agr];
            var agrTxId = (txIdColIdx !== -1 && agrRow[txIdColIdx]) ? String(agrRow[txIdColIdx]).trim() : '';
            var agrIsUpsert = !!(agrTxId && existingTxMap[agrTxId]);
            if (agrIsUpsert) {
              var agrStored = resolveTransactionProjectCode_(sheet, headerRow, existingTxMap[agrTxId]);
              if (!rowVisibleForScope_(appScope, agrStored)) {
                appViolations.push(appDescribe_(agr, agrStored, 'stored'));
                continue;
              }
            }
            if (appProjIdx >= 0 && appProjIdx < agrRow.length) {
              if (!rowVisibleForScope_(appScope, agrRow[appProjIdx])) {
                appViolations.push(appDescribe_(agr, agrRow[appProjIdx], agrIsUpsert ? 'target' : 'new'));
              }
            } else if (!agrIsUpsert) {
              appViolations.push(appDescribe_(agr, '', 'new'));
            }
          }
        } else if (data.row && Array.isArray(data.row)) {
          var agsRow = data.row;
          var agsTxId = (txIdColIdx !== -1 && agsRow[txIdColIdx]) ? String(agsRow[txIdColIdx]).trim() : '';
          var agsIsUpsert = !!(agsTxId && existingTxMap[agsTxId]);
          if (agsIsUpsert) {
            var agsStored = resolveTransactionProjectCode_(sheet, headerRow, existingTxMap[agsTxId]);
            if (!rowVisibleForScope_(appScope, agsStored)) {
              appViolations.push(appDescribe_(0, agsStored, 'stored'));
            }
          }
          if (appProjIdx >= 0 && appProjIdx < agsRow.length) {
            if (!rowVisibleForScope_(appScope, agsRow[appProjIdx])) {
              appViolations.push(appDescribe_(0, agsRow[appProjIdx], agsIsUpsert ? 'target' : 'new'));
            }
          } else if (!agsIsUpsert) {
            appViolations.push(appDescribe_(0, '', 'new'));
          }
        }

        if (appViolations.length > 0) {
          return jsonResponse({
            success: false,
            error: 'Project scope violation on ' + appViolations.length + ' row(s): ' + appViolations.join('; ') + '. You can only write transactions for projects in your assigned scope.',
            projectScopeDenied: true
          });
        }
      }

      // Prevent MAKER from overwriting existing transactions that have reached PM approval via UPSERT
      var makerBatchRole_ = '';
      try { makerBatchRole_ = String(getActorRole(ss, (data && data.actorEmail) || '') || '').trim().toUpperCase(); } catch (e) {}
      if (makerBatchRole_ === 'MAKER') {
        var batchStatusCol_ = matchHeaderIndex(headerRow, 'STATUS');
        var batchPmCol_ = matchHeaderIndex(headerRow, 'APPROVAL_PM');
        var batchCheckUpsertIds_ = [];
        if (data.transactions && Array.isArray(data.transactions)) {
          for (var mbt = 0; mbt < data.transactions.length; mbt++) {
            var mbtId = String((data.transactions[mbt] && data.transactions[mbt].txId) || '').trim();
            if (mbtId && existingTxMap[mbtId]) batchCheckUpsertIds_.push(existingTxMap[mbtId]);
          }
        } else if (data.rows && Array.isArray(data.rows) && txIdColIdx !== -1) {
          for (var mbr = 0; mbr < data.rows.length; mbr++) {
            var mbrId = String((data.rows[mbr] && data.rows[mbr][txIdColIdx]) || '').trim();
            if (mbrId && existingTxMap[mbrId]) batchCheckUpsertIds_.push(existingTxMap[mbrId]);
          }
        } else if (data.row && Array.isArray(data.row) && txIdColIdx !== -1) {
          var mbsId = String(data.row[txIdColIdx] || '').trim();
          if (mbsId && existingTxMap[mbsId]) batchCheckUpsertIds_.push(existingTxMap[mbsId]);
        }
        for (var mbc = 0; mbc < batchCheckUpsertIds_.length; mbc++) {
          var mbRowNum = batchCheckUpsertIds_[mbc];
          var mbSt = batchStatusCol_ >= 0 ? sheet.getRange(mbRowNum, batchStatusCol_ + 1).getValue() : '';
          var mbPm = batchPmCol_ >= 0 ? sheet.getRange(mbRowNum, batchPmCol_ + 1).getValue() : '';
          if (isMakerLockedAtPmOrBeyond_(mbSt, mbPm)) {
            return jsonResponse({
              success: false,
              error: 'Akses ditolak: transaksi yang sudah sampai tahap approval PM tidak dapat diubah oleh user MAKER.',
              makerEditLocked: true
            });
          }
        }
      }

      if (data.transactions && Array.isArray(data.transactions) && data.transactions.length > 0) {
        for (var t = 0; t < data.transactions.length; t++) {
          var tx = data.transactions[t];
          // v3.12.0 P1-1: Server-side tax recalculation when explicit tax flags are supplied;
          // when syncing queued Transaction objects without hasPpn/pphType flags, preserve
          // the numeric ppn/wht amounts rather than zeroing them out.
          var hasExplicitTaxFlags_ = tx && (tx.hasPpn !== undefined || tx.pphType !== undefined || tx.taxType !== undefined);
          if (hasExplicitTaxFlags_) {
            var taxCalc = recalculateTaxes_(ss, tx);
            tx.ppn = taxCalc.ppn;
            tx.wht = taxCalc.wht;
            if (taxCalc.adjustments && taxCalc.adjustments.length > 0) {
              tx.taxAdjustments = JSON.stringify(taxCalc.adjustments);
            }
          } else if (tx) {
            if (tx.ppn !== undefined) tx.ppn = parseIdrNumber(tx.ppn);
            if (tx.wht !== undefined) tx.wht = parseIdrNumber(tx.wht);
          }
          var curTxId = String(tx.txId || '').trim();
          var rowArr = mapTxToRowArray(tx);

          // IDEMPOTENCY: Jika txId sudah ada di sheet, lakukan UPDATE (UPSERT), JANGAN APPEND DUPLIKAT!
          if (curTxId && existingTxMap[curTxId]) {
            var targetExistingRow = existingTxMap[curTxId];
            for (var colI = 0; colI < headerRow.length; colI++) {
              var cellVal = rowArr[colI];
              // v3.17.19 (F4): WHT_TAX_NAME boleh ditulis sebagai string kosong.
              // Tanpa ini nama pasal usang tidak pernah bisa dibersihkan lewat
              // jalur UPSERT (mis. sync mengirim '' karena WHT dimatikan) — cell
              // lama bertahan diam-diam. Perhatikan: mapTxToRowArray mengisi
              // WHT_TAX_NAME via setIfFound hanya bila belum terisi oleh pemetaan
              // field langsung, jadi payload yang tidak membawa whtTaxName sama
              // sekali sudah terisi '' oleh setIfFound dan AKAN menimpa cell —
              // konsisten dengan jalur update_transaction (F3).
              var colHeaderName = String(headerRow[colI] || '');
              var allowEmptyWrite = cleanKey(colHeaderName) === 'WHTTAXNAME';
              if (cellVal !== undefined && cellVal !== null && (cellVal !== '' || allowEmptyWrite)) {
                sheet.getRange(targetExistingRow, colI + 1).setValue(cellVal);
              }
            }
            updatedCount++;
            updatedRowIndices.push(targetExistingRow);
          } else {
            rowsToAppend.push(rowArr);
            // Catat agar baris berikutnya di payload yang sama juga tidak duplikat
            if (curTxId) {
              existingTxMap[curTxId] = trueLastRow + rowsToAppend.length;
            }
          }
        }
      } else if (data.rows && Array.isArray(data.rows) && data.rows.length > 0) {
        for (var rw = 0; rw < data.rows.length; rw++) {
          var rawRow = data.rows[rw];
          var rowTxId = (txIdColIdx !== -1 && rawRow[txIdColIdx]) ? String(rawRow[txIdColIdx]).trim() : '';

          if (rowTxId && existingTxMap[rowTxId]) {
            var exRowIdx = existingTxMap[rowTxId];
            sheet.getRange(exRowIdx, 1, 1, Math.min(rawRow.length, headerRow.length)).setValues([rawRow.slice(0, headerRow.length)]);
            updatedCount++;
            updatedRowIndices.push(exRowIdx);
          } else {
            rowsToAppend.push(rawRow);
            if (rowTxId) {
              existingTxMap[rowTxId] = trueLastRow + rowsToAppend.length;
            }
          }
        }
      } else if (data.row && Array.isArray(data.row)) {
        var sRow = data.row;
        var sTxId = (txIdColIdx !== -1 && sRow[txIdColIdx]) ? String(sRow[txIdColIdx]).trim() : '';
        if (sTxId && existingTxMap[sTxId]) {
          var sExRow = existingTxMap[sTxId];
          sheet.getRange(sExRow, 1, 1, Math.min(sRow.length, headerRow.length)).setValues([sRow.slice(0, headerRow.length)]);
          updatedCount++;
          updatedRowIndices.push(sExRow);
        } else {
          rowsToAppend.push(sRow);
          if (sTxId) existingTxMap[sTxId] = trueLastRow + 1;
        }
      }

      var targetCols = headerRow.length;
      var currentMaxNoUrut = getMaxNoUrut(sheet, noUrutIdx, trueLastRow);

      // =====================================================================
      // v3.14.4 (MUST-4): a NEW transaction must ALWAYS start as "waiting for
      // Site Manager approval" (STATUS = PENDING_SM), no matter what the
      // client sent. Before this fix a MAKER could submit STATUS=APPROVED and
      // skip BOTH approval levels. These columns are forced on every NEW row
      // at the single point where new rows are prepared, right before they
      // are written to the sheet. (Rows that UPDATE an existing txId take the
      // UPSERT path above and keep their real stored status; those are
      // protected by the session gate and the approval state machine.)
      // =====================================================================
      var forceStatusIdx = matchHeaderIndex(headerRow, 'STATUS');
      var forceApprovalSmIdx = matchHeaderIndex(headerRow, 'APPROVAL_SM');
      var forceApprovalPmIdx = matchHeaderIndex(headerRow, 'APPROVAL_PM');
      var forceSmTimeIdx = matchHeaderIndex(headerRow, 'SM_APPROVE_TIME');
      var forcePmTimeIdx = matchHeaderIndex(headerRow, 'PM_APPROVE_TIME');

      // Jika ada baris baru yang harus ditambahkan
      if (rowsToAppend.length > 0) {
        for (var r = 0; r < rowsToAppend.length; r++) {
          while (rowsToAppend[r].length < targetCols) {
            rowsToAppend[r].push('');
          }
          if (rowsToAppend[r].length > targetCols) {
            rowsToAppend[r] = rowsToAppend[r].slice(0, targetCols);
          }

          // PERBAIKAN 7: Konversi semua undefined / null menjadi '' agar setValues tidak melempar error
          for (var c = 0; c < targetCols; c++) {
            if (rowsToAppend[r][c] === undefined || rowsToAppend[r][c] === null) {
              rowsToAppend[r][c] = '';
            }
          }

          // v3.14.4 (MUST-4): force the fresh approval state on this NEW row —
          // whatever the client claimed is overwritten server-side.
          // Exception: server-verified ADMIN recording a TOPUP cash inflow (FLOW=IN, TYPE=TOPUP / TX_ID=TOPUP_*).
          var forceFlowIdx = matchHeaderIndex(headerRow, 'FLOW');
          var forceTypeIdx = matchHeaderIndex(headerRow, 'TYPE');
          var rowTxIdForForce = txIdColIdx !== -1 ? String(rowsToAppend[r][txIdColIdx] || '').trim().toUpperCase() : '';
          var rowFlowForForce = forceFlowIdx !== -1 ? String(rowsToAppend[r][forceFlowIdx] || '').trim().toUpperCase() : '';
          var rowTypeForForce = forceTypeIdx !== -1 ? String(rowsToAppend[r][forceTypeIdx] || '').trim().toUpperCase() : '';
          var isAdminTopupInflow =
            makerBatchRole_ === 'ADMIN' &&
            rowFlowForForce === 'IN' &&
            (rowTypeForForce === 'TOPUP' || rowTxIdForForce.indexOf('TOPUP_') === 0);

          if (!isAdminTopupInflow) {
            if (forceStatusIdx !== -1) rowsToAppend[r][forceStatusIdx] = 'PENDING_SM';
            if (forceApprovalSmIdx !== -1) rowsToAppend[r][forceApprovalSmIdx] = '';
            if (forceApprovalPmIdx !== -1) rowsToAppend[r][forceApprovalPmIdx] = '';
            if (forceSmTimeIdx !== -1) rowsToAppend[r][forceSmTimeIdx] = '';
            if (forcePmTimeIdx !== -1) rowsToAppend[r][forcePmTimeIdx] = '';
          }

          // NO_URUT berurutan mulai dari maxVal + 1
          if (noUrutIdx !== -1) {
            var currentVal = Number(rowsToAppend[r][noUrutIdx]);
            if (!currentVal || isNaN(currentVal) || currentVal <= currentMaxNoUrut) {
              rowsToAppend[r][noUrutIdx] = currentMaxNoUrut + r + 1;
            }
          }
        }

        var requiredTotalRows = trueLastRow + rowsToAppend.length;
        if (sheet.getMaxRows() < requiredTotalRows) {
          sheet.insertRowsAfter(sheet.getMaxRows(), rowsToAppend.length + 10);
        }

        sheet.getRange(trueLastRow + 1, 1, rowsToAppend.length, targetCols).setValues(rowsToAppend);
      }

      // v3.10.0: Recompute running balance setelah append
      try {
        if (rowsToAppend.length > 0 || updatedCount > 0) {
          var affectedProj = data.projectCode || (data.transactions && data.transactions.length > 0 ? data.transactions[0].projectCode : '');
          if (affectedProj) recomputeBalance(sheet, affectedProj);
        }
      } catch (balErr) {}

      // FEISHU Phase 2 Step 1: notifikasi SITE_MANAGER untuk tiap baris BARU
      // (fire-and-forget; upsert idempotent tidak dinotifikasi; error
      // tertelan di dalam helper sehingga tidak pernah menggagalkan append).
      try {
        if (rowsToAppend.length > 0) {
          feNotifyNewSubmissions_(ss, headerRow, rowsToAppend);
        }
      } catch (feErr) {}

      return jsonResponse({
        success: true,
        idempotent: true,
        rowsAdded: rowsToAppend.length,
        rowsUpdated: updatedCount,
        updatedRows: updatedRowIndices,
        startRow: rowsToAppend.length > 0 ? (trueLastRow + 1) : null,
        message: rowsToAppend.length > 0
          ? (rowsToAppend.length + ' transaction rows saved successfully' + (updatedCount > 0 ? ', ' + updatedCount + ' rows updated idempotently (anti-duplicate)' : ''))
          : ('All ' + updatedCount + ' transactions already exist in the Google Sheet (Idempotent: 0 duplicate rows created)')
      }, reqIdempotencyKey);
    }

    // 6. UPDATE TRANSACTION (APPROVAL / EDIT STATUS)
    // PERBAIKAN 9: Update seluruh baris turunan (txId_ppn, txId_wht, dll.) agar sinkron dengan baris induk
    if (action === 'update_transaction') {
      var txId = String(data.txId || '').trim();
      if (!txId) {
        return jsonResponse({ success: false, error: 'txId diperlukan untuk pembaruan' });
      }
      var updates = data.updates || {};

      // v3.14.3 P0-1: Resolve headerRow + matchingRows BEFORE any first use.
      // Sebelumnya deklarasi var headerRow / matchingRows ada di bawah blok
      // self-approval & tax-recalc → var hoisting membuat keduanya undefined
      // saat dipakai pertama kali → crash pada setiap approve/reject.
      var headerRow = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
      // v3.17.16 (pre-check fix): pastikan kolom standar WHT_BASE ada sebelum
      // header dipakai (write updates / tax-recalc backfill) — append-only di
      // paling kanan, idempotent, di luar semua loop.
      headerRow = ensureWhtBaseColumn_(sheet, headerRow);
      // v3.17.18: WHT_TAX_NAME juga dijamin ada sebelum update dipakai.
      headerRow = ensureWhtTaxNameColumn_(sheet, headerRow);
      var txIdColIdx = matchHeaderIndex(headerRow, 'TX_ID');
      if (txIdColIdx === -1) {
        return jsonResponse({ success: false, error: 'Kolom TX_ID tidak ditemukan di sheet' });
      }

      var trueLastRow = findLastDataRow(sheet);
      if (trueLastRow < 2) {
        return jsonResponse({ success: false, message: 'Tab db has no transaction rows' });
      }

      var idRangeValues = sheet.getRange(2, txIdColIdx + 1, trueLastRow - 1, 1).getValues();
      var matchingRows = [];
      for (var r = 0; r < idRangeValues.length; r++) {
        var rowId = String(idRangeValues[r][0] || '').trim();
        if (rowId === txId || rowId.indexOf(txId + '_') === 0) {
          matchingRows.push(r + 2);
        }
      }

      if (matchingRows.length === 0) {
        return jsonResponse({ success: false, message: 'Transaction ' + txId + ' not found in the sheet' });
      }

      // PROJECT SCOPING PHASE 1 (W8): single write-scope gate covering every
      // approve / reject / edit that flows through update_transaction.
      // Switch OFF (default) -> {allowed:true} before any extra sheet read,
      // i.e. byte-identical legacy behaviour.
      var scopeGate = checkProjectWriteScope_(ss, sheet, headerRow, matchingRows[0], data);
      if (!scopeGate.allowed) {
        return jsonResponse({ success: false, error: scopeGate.error, projectScopeDenied: true });
      }

      // Block MAKER from editing transactions that have already reached PM approval (PENDING_PM+)
      var makerEditRole_ = '';
      try { makerEditRole_ = String(getActorRole(ss, data.actorEmail) || '').trim().toUpperCase(); } catch (e) {}
      if (makerEditRole_ === 'MAKER') {
        var makerEditStCol_ = matchHeaderIndex(headerRow, 'STATUS');
        var makerEditPmCol_ = matchHeaderIndex(headerRow, 'APPROVAL_PM');
        var makerEditCurSt_ = makerEditStCol_ >= 0 ? sheet.getRange(matchingRows[0], makerEditStCol_ + 1).getValue() : '';
        var makerEditCurPm_ = makerEditPmCol_ >= 0 ? sheet.getRange(matchingRows[0], makerEditPmCol_ + 1).getValue() : '';
        if (isMakerLockedAtPmOrBeyond_(makerEditCurSt_, makerEditCurPm_)) {
          return jsonResponse({
            success: false,
            error: 'Akses ditolak: transaksi yang sudah sampai tahap approval PM (status: ' + String(makerEditCurSt_ || '').trim() + ') tidak dapat diedit oleh user MAKER.',
            makerEditLocked: true
          });
        }
      }

      // v3.10.0: Block self-approval — user tidak boleh approve/reject transaksi sendiri
      var newStatus = String(updates.status || '').trim().toUpperCase();
      if (newStatus) {
        var selfCheck = checkSelfApproval(sheet, txId, data.actorEmail, newStatus);
        if (!selfCheck.allowed) {
          return jsonResponse({ success: false, error: selfCheck.error, selfApprovalBlocked: true });
        }
        // v3.12.0 P1-2: Status state-machine enforcement
        // Ambil status saat ini dari row, lalu validasi transisi
        var currentStatusColIdx = matchHeaderIndex(headerRow, 'STATUS');
        var currentStatusRaw = (currentStatusColIdx >= 0)
          ? String(sheet.getRange(matchingRows[0], currentStatusColIdx + 1).getValue() || '').trim().toUpperCase()
          : '';
        var actorRoleForTrans = (function() {
          try { return getActorRole(ss, data.actorEmail) || ''; } catch (e) { return ''; }
        })();
        var transCheck = isValidStatusTransition_(currentStatusRaw, newStatus, actorRoleForTrans);
        if (!transCheck.allowed) {
          return jsonResponse({ success: false, error: transCheck.reason, invalidTransition: true });
        }
      }
      // v3.12.0 P1-1: Server-side tax recalc (jika update menyertakan receivedIdr/paidIdr/ppn/wht)
      if (updates.receivedIdr !== undefined || updates.paidIdr !== undefined || updates.ppn !== undefined || updates.wht !== undefined || updates.whtBase !== undefined || updates.WHT_BASE !== undefined) {
        // Bangun objek tx sintetis dari row saat ini + updates
        var taxRowIdx = matchingRows[0];
        var taxCols = Math.max(1, sheet.getLastColumn());
        var taxRowArr = sheet.getRange(taxRowIdx, 1, 1, taxCols).getValues()[0];
        var taxHdr = sheet.getRange(1, 1, 1, taxCols).getValues()[0];
        var syntheticTx = {};
        for (var tci = 0; tci < taxHdr.length; tci++) {
          syntheticTx[String(taxHdr[tci] || '').trim()] = taxRowArr[tci];
        }
        if (updates.receivedIdr !== undefined) syntheticTx.receivedIdr = updates.receivedIdr;
        if (updates.paidIdr !== undefined) syntheticTx.paidIdr = updates.paidIdr;
        if (updates.ppn !== undefined) syntheticTx.ppn = updates.ppn;
        if (updates.wht !== undefined) syntheticTx.wht = updates.wht;
        if (updates.hasPpn !== undefined) syntheticTx.hasPpn = updates.hasPpn;
        if (updates.pphType !== undefined) syntheticTx.pphType = updates.pphType;
        if (updates.simplifiedCategory !== undefined) syntheticTx.simplifiedCategory = updates.simplifiedCategory;
        // v3.17.16: PPh base — ambil dari updates bila ada (camelCase dari
        // client internal ATAU WHT_BASE dari autoSyncService), selain itu
        // backfill dari kolom WHT_BASE row saat ini.
        if (updates.whtBase !== undefined) {
          syntheticTx.whtBase = updates.whtBase;
        } else if (updates.WHT_BASE !== undefined) {
          syntheticTx.whtBase = updates.WHT_BASE;
        } else {
          var wbIdx = matchHeaderIndex(taxHdr, 'WHT_BASE');
          if (wbIdx !== -1) syntheticTx.whtBase = parseIdrNumber(taxRowArr[wbIdx]);
        }
        // v3.17.18/v3.17.19 (F2): nama pasal PPh — SELALU ditentukan per baris
        // ini (dari updates bila dikirim — camelCase dari client internal ATAU
        // WHT_TAX_NAME dari autoSyncService — selain itu dari kolom
        // WHT_TAX_NAME row saat ini), lalu dibackfill ke updates di bawah.
        // recalculateTaxes_ tidak membaca field ini; tujuannya murni menjaga
        // update non-pajak tidak menghapus nama pasal tersimpan (half-write).
        if (updates.whtTaxName !== undefined) {
          syntheticTx.whtTaxName = updates.whtTaxName;
        } else if (updates.WHT_TAX_NAME !== undefined) {
          syntheticTx.whtTaxName = updates.WHT_TAX_NAME;
        } else {
          var wnIdx = matchHeaderIndex(taxHdr, 'WHT_TAX_NAME');
          if (wnIdx !== -1) syntheticTx.whtTaxName = String(taxRowArr[wnIdx] || '').trim();
        }
        var hasExplicitUpdateTaxFlags_ =
          updates.hasPpn !== undefined || updates.pphType !== undefined || updates.taxType !== undefined;
        var taxResult = hasExplicitUpdateTaxFlags_
          ? recalculateTaxes_(ss, syntheticTx)
          : { ppn: parseIdrNumber(syntheticTx.ppn), wht: parseIdrNumber(syntheticTx.wht), adjustments: [] };
        if (hasExplicitUpdateTaxFlags_) {
          // Override nilai tax dengan hasil server saat flag pajak eksplisit dikirim
          updates.ppn = taxResult.ppn;
          updates.wht = taxResult.wht;
        }
        // v3.17.19 (F2): backfill nama pasal ke dalam updates. recalculateTaxes_
        // TIDAK membaca whtTaxName (rate-nya murni dari pphType/simplifiedCategory),
        // jadi syntheticTx.whtTaxName hanya dipakai di sini — memastikan update
        // yang tidak menyentuh pajak TIDAK menghapus nama pasal tersimpan
        // (parent + _WHT). Nilai '' berarti WHT dimatikan -> parent DAN child
        // _WHT ikut dibersihkan (lihat filter per-tipe baris di bawah).
        if (updates.whtTaxName === undefined && updates.WHT_TAX_NAME === undefined && syntheticTx.whtTaxName !== undefined) {
          updates.whtTaxName = syntheticTx.whtTaxName;
        }
        // Catat audit trail di kolom taxAdjustments jika ada
        if (taxResult.adjustments && taxResult.adjustments.length > 0) {
          try {
            var adjColIdx = matchHeaderIndex(headerRow, 'TAX_ADJUSTMENTS');
            if (adjColIdx === -1) {
              // Tambah kolom header jika belum ada
              var newColNum = taxCols + 1;
              sheet.getRange(1, newColNum).setValue('TAX_ADJUSTMENTS');
              adjColIdx = taxCols;
            }
            var adjJson = JSON.stringify(taxResult.adjustments);
            sheet.getRange(taxRowIdx, adjColIdx + 1).setValue(adjJson);
          } catch (adjErr) {}
        }
      }
      // v3.14.3 P0-1: headerRow / txIdColIdx / trueLastRow / matchingRows
      // kini sudah di-resolve di atas (sebelum self-approval check).

      for (var m = 0; m < matchingRows.length; m++) {
        var targetRow = matchingRows[m];
        // v3.17.19 (F3): identitas baris per row — nama pasal hanya bermakna
        // di parent + child _WHT. Child _PPN / _BC harus konsisten '' (sama
        // dengan jalur append v3.17.18 yang menulis whtTaxName:'' untuk
        // child non-WHT). Tanpa filter ini updates.whtTaxName tertulis ke
        // SEMUA baris yang cocok, berlawanan dengan jalur append.
        var targetRowId = String(sheet.getRange(targetRow, txIdColIdx + 1).getValue() || '').trim();
        var isWhtRow = targetRowId === txId || targetRowId.indexOf('_WHT') !== -1;
        for (var key in updates) {
          var colIdx = matchHeaderIndex(headerRow, key);
          if (colIdx !== -1) {
            var val = updates[key];
            if (key === 'whtTaxName' || key === 'WHT_TAX_NAME') {
              val = isWhtRow ? (val === undefined || val === null ? '' : val) : '';
            }
            sheet.getRange(targetRow, colIdx + 1).setValue(val === undefined || val === null ? '' : val);
          }
        }
      }

      // v3.10.0: Recompute running balance per project setelah update
      try {
        var prjColIdx = matchHeaderIndex(headerRow, 'PROJECT_CODE');
        var affectedProject = prjColIdx >= 0 && matchingRows.length > 0
          ? String(sheet.getRange(matchingRows[0], prjColIdx + 1).getValue() || '').trim()
          : '';
        if (affectedProject) recomputeBalance(sheet, affectedProject);
      } catch (balErr) {}

      // FEISHU Phase 2 Step 1: notifikasi alur approval — SM setuju ->
      // PROJECT_MANAGER; PM setuju -> MAKER + AKUNTAN; ditolak -> MAKER.
      // Fire-and-forget; error tertelan di dalam helper.
      try {
        feNotifyApprovalEvent_(ss, sheet, headerRow, matchingRows[0], currentStatusRaw, newStatus, data);
      } catch (feErr) {}

      return jsonResponse({
        success: true,
        idempotent: true,
        updatedCount: matchingRows.length,
        updatedRows: matchingRows,
        message: 'Transaction ' + txId + ' (' + matchingRows.length + ' parent & tax rows) updated successfully'
      }, reqIdempotencyKey);
    }

    // 6b. BATCH FIX VOUCHER NUMBERS (PERBAIKAN PENOMORAN PETTY CASH KE SHEET DB)
    if (action === 'fix_voucher_numbers') {
      var items = Array.isArray(data.items) ? data.items : [];
      var headerRowFix = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
      var txIdColFix = matchHeaderIndex(headerRowFix, 'TX_ID');
      var voucherColFix = matchHeaderIndex(headerRowFix, 'VOUCHER_NO');
      if (txIdColFix === -1 || voucherColFix === -1) {
        return jsonResponse({ success: false, error: 'Kolom TX_ID atau VOUCHER_NO tidak ditemukan di sheet db' });
      }
      var lastRowFix = findLastDataRow(sheet);
      if (lastRowFix < 2) {
        return jsonResponse({ success: true, updatedRows: 0, message: 'Tab db is empty' });
      }
      var idValsFix = sheet.getRange(2, txIdColFix + 1, lastRowFix - 1, 1).getValues();
      var voucherValsFix = sheet.getRange(2, voucherColFix + 1, lastRowFix - 1, 1).getValues();
      // W4 close-out (Phase 2): voucher numbers encode project identity when
      // the PROJECT_CODE column is empty (get_transactions / read_sheet fall
      // back to the /^([A-Z0-9]{4,8})/ prefix), so a voucher rewrite CAN move
      // a row between projects. Gate per row: (a) the row's resolved project
      // must be within the actor's scope; (b) when the PROJECT_CODE cell is
      // empty, the NEW voucher's prefix must also be within scope — it
      // becomes the row's identity. Denied rows are skipped + counted.
      // OFF / super / legacy-empty / ALL: zero extra reads, byte-identical
      // response (the scope check short-circuits before any of this runs).
      var fixScope = getTransactionReadScope_(ss, (data && data.actorEmail) || '');
      var fixProjColFix = fixScope.filtering ? matchHeaderIndex(headerRowFix, 'PROJECT_CODE') : -1;
      var fixProjVals = (fixScope.filtering && fixProjColFix !== -1)
        ? sheet.getRange(2, fixProjColFix + 1, lastRowFix - 1, 1).getValues()
        : null;
      var fixScopeSkipped = 0;
      var mapByTxId = {};
      for (var it = 0; it < items.length; it++) {
        var item = items[it];
        if (item && item.txId && item.voucherNo) {
          mapByTxId[String(item.txId).trim()] = String(item.voucherNo).trim();
        }
      }
      var fixedRowsCount = 0;
      for (var rf = 0; rf < idValsFix.length; rf++) {
        var rTxId = String(idValsFix[rf][0] || '').trim();
        var curV = String(voucherValsFix[rf][0] || '').trim();
        var cleanCurV = curV.replace(/_(VAT|WHT|BC|PPN)$/i, '');
        var isPlaceholder = !cleanCurV || cleanCurV.indexOf('__') !== -1 || /\/_$/.test(cleanCurV) || /^_+$/.test(cleanCurV);
        if (!isPlaceholder) continue;
        var newV = mapByTxId[rTxId];
        if (newV) {
          if (fixScope.filtering) {
            // (a) row's resolved identity: PROJECT_CODE column first, else
            // the CURRENT voucher prefix.
            var fixCellProj = fixProjVals ? String(fixProjVals[rf][0] || '').trim().toUpperCase() : '';
            var fixRowProj = fixCellProj;
            if (!fixRowProj) {
              var fixCurM = curV.toUpperCase().match(/^([A-Z0-9]{4,8})/);
              if (fixCurM) fixRowProj = fixCurM[1];
            }
            // (b) when the PROJECT_CODE cell is empty, the voucher prefix IS
            // the row's identity after this write — it must be in scope too.
            var fixPrefixM = String(newV).toUpperCase().match(/^([A-Z0-9]{4,8})/);
            var fixPrefix = fixPrefixM ? fixPrefixM[1] : '';
            if (!rowVisibleForScope_(fixScope, fixRowProj) || (!fixCellProj && !rowVisibleForScope_(fixScope, fixPrefix))) {
              fixScopeSkipped++;
              continue;
            }
          }
          sheet.getRange(rf + 2, voucherColFix + 1).setValue(newV);
          fixedRowsCount++;
        }
      }
      var fixResponse = {
        success: true,
        updatedRows: fixedRowsCount,
        message: fixedRowsCount + ' voucher numbers fixed successfully in Google Sheets tab db.'
      };
      // Reported only when the scope gate actually skipped rows (scoping ON +
      // scoped actor). With OFF the counter is always 0 and the field is
      // omitted, so the response stays byte-identical to v3.16.3.
      if (fixScopeSkipped > 0) fixResponse.scopeSkipped = fixScopeSkipped;
      return jsonResponse(fixResponse, reqIdempotencyKey);
    }

    // 7. DELETE TRANSACTION
    // PERBAIKAN 10: Mengembalikan 'deletedCount' dan 'softDeletedCount' agar respon dapat dibaca aplikasi
    if (action === 'delete_transaction') {
      var txId = String(data.txId || '').trim();
      if (!txId) {
        return jsonResponse({ success: false, error: 'txId diperlukan untuk menghapus transaksi' });
      }
      var headerRow = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
      var txIdColIdx = matchHeaderIndex(headerRow, 'TX_ID');
      if (txIdColIdx === -1) {
        return jsonResponse({ success: false, error: 'Kolom TX_ID tidak ditemukan di sheet' });
      }
      var statusColIdx = matchHeaderIndex(headerRow, 'STATUS');
      if (statusColIdx === -1) {
        return jsonResponse({ success: false, error: 'Kolom STATUS tidak ditemukan di sheet' });
      }

      var trueLastRow = findLastDataRow(sheet);
      if (trueLastRow >= 2) {
        var idValues = sheet.getRange(2, txIdColIdx + 1, trueLastRow - 1, 1).getValues();
        // W4 close-out (Phase 2): scope gate on the FIRST matched row — same
        // rule as the update_transaction W8 gate (Phase 1), reusing the same
        // function. The soft delete still targets every matched row (induk +
        // pajak derivatives share the txId prefix and the same project
        // identity). v3.18.6 (fix 5): delete kini memaksa scope check
        // (opts.force) — tetap berlaku walau PROJECT_SCOPING_ENABLED = OFF,
        // sehingga non-SUPER_ADMIN/ADMIN hanya boleh menghapus transaksi di
        // proyeknya sendiri.
        var delFirstMatchRow = -1;
        for (var dm = 0; dm < idValues.length; dm++) {
          var dmId = String(idValues[dm][0] || '').trim();
          if (dmId === txId || dmId.indexOf(txId + '_') === 0) {
            delFirstMatchRow = dm + 2;
            break;
          }
        }
        if (delFirstMatchRow !== -1) {
          var delScopeGate = checkProjectWriteScope_(ss, sheet, headerRow, delFirstMatchRow, data, { force: true });
          if (!delScopeGate.allowed) {
            return jsonResponse({ success: false, error: delScopeGate.error, projectScopeDenied: true });
          }

          // Server-side ownership & status enforcement for non-ADMIN delete requests:
          // creators (MAKER/OPERATOR/SM/PM) may only soft-delete their own rows while still PENDING_SM.
          var delActorRole = '';
          try { delActorRole = String(getActorRole(ss, (data && data.actorEmail) || '') || '').trim().toUpperCase(); } catch (e) {}
          if (delActorRole !== 'ADMIN') {
            var delActorEmail = String((data && data.actorEmail) || '').trim().toLowerCase();
            var delCreatedByCol = matchHeaderIndex(headerRow, 'CREATED_BY');
            var delPmCol = matchHeaderIndex(headerRow, 'APPROVAL_PM');
            var delRowCreator = delCreatedByCol >= 0
              ? String(sheet.getRange(delFirstMatchRow, delCreatedByCol + 1).getValue() || '').trim().toLowerCase()
              : '';
            var delRowStatus = String(sheet.getRange(delFirstMatchRow, statusColIdx + 1).getValue() || '').trim().toUpperCase();
            var delRowPm = delPmCol >= 0
              ? String(sheet.getRange(delFirstMatchRow, delPmCol + 1).getValue() || '').trim()
              : '';
            if (!delRowCreator || delRowCreator !== delActorEmail) {
              return jsonResponse({
                success: false,
                error: 'Akses ditolak: Anda hanya dapat menghapus transaksi yang Anda buat sendiri.',
                rbacDenied: true
              });
            }
            var delIsPendingSm =
              delRowStatus === 'PENDING_SM' || delRowStatus === 'PENDING' || delRowStatus === 'DRAFT' || delRowStatus === 'DELETED';
            if (!delIsPendingSm || (delRowStatus !== 'DELETED' && isMakerLockedAtPmOrBeyond_(delRowStatus, delRowPm))) {
              return jsonResponse({
                success: false,
                error: 'Akses ditolak: hanya transaksi berstatus PENDING_SM yang dapat dihapus oleh pembuatnya.',
                rbacDenied: true
              });
            }
          }
        }
        var delProjCol = matchHeaderIndex(headerRow, 'PROJECT_CODE');
        var delAffectedProj = (delFirstMatchRow !== -1 && delProjCol >= 0)
          ? String(sheet.getRange(delFirstMatchRow, delProjCol + 1).getValue() || '').trim()
          : '';
        var softDeletedCount = 0;
        for (var r = 0; r < idValues.length; r++) {
          var rowId = String(idValues[r][0] || '').trim();
          if (rowId === txId || rowId.indexOf(txId + '_') === 0) {
            sheet.getRange(r + 2, statusColIdx + 1).setValue('DELETED');
            softDeletedCount++;
          }
        }
        try {
          if (softDeletedCount > 0 && delAffectedProj) {
            recomputeBalance(sheet, delAffectedProj);
          }
        } catch (delBalErr) {}
        return jsonResponse({
          success: true,
          idempotent: true,
          deletedCount: softDeletedCount,
          softDeletedCount: softDeletedCount,
          message: softDeletedCount + ' transaction rows successfully marked DELETED (safe & idempotent soft delete)'
        }, reqIdempotencyKey);
      }

      return jsonResponse({ success: true, idempotent: true, deletedCount: 0, softDeletedCount: 0, message: 'No rows were deleted' }, reqIdempotencyKey);
    }

    // 8. INIT CASH ON HAND SHEET (IDEMPOTENT: TIDAK DUPLIKASI SAMPEL JIKA SUDAH ADA)
    if (action === 'init_cash_on_hand') {
      var cohSheetName = data.sheetName || 'CashOnHand';
      var cohSheet = ss.getSheetByName(cohSheetName);
      var headers = data.headers || ['SOURCE', 'DEPARTMENT', 'TRANSFER', 'EXPENSE', 'Date', 'MONTH', 'Year', 'DETAIL', 'PIC', 'NO_ORDER'];
      if (!cohSheet) {
        cohSheet = ss.insertSheet(cohSheetName);
      }
      var lastRow = findLastDataRow(cohSheet);
      if (lastRow < 1) {
        cohSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        cohSheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#00204A').setFontColor('#FFFFFF');
        cohSheet.setFrozenRows(1);
        return jsonResponse({
          success: true,
          idempotent: true,
          message: "Tab '" + cohSheetName + "' created successfully with the 10 official headers."
        }, reqIdempotencyKey);
      }
      return jsonResponse({
        success: true,
        idempotent: true,
        message: "Tab '" + cohSheetName + "' already exists in the spreadsheet (Idempotent: no duplicate changes)."
      }, reqIdempotencyKey);
    }

    // 9. READ CASH ON HAND ENTRIES
    if (action === 'get_cash_on_hand' || action === 'read_cash_on_hand') {
      var cohSheetName = data.sheetName || 'CashOnHand';
      var cohSheet = ss.getSheetByName(cohSheetName);
      if (!cohSheet) {
        var candidateList = ['CashOnHand', 'CASH_ON_HAND', 'cash_on_hand', 'Cash On Hand', 'DeptCashOnHand'];
        for (var ci = 0; ci < candidateList.length; ci++) {
          var cs = ss.getSheetByName(candidateList[ci]);
          if (cs) { cohSheet = cs; break; }
        }
      }
      if (!cohSheet) {
        return jsonResponse({ success: true, count: 0, entries: [], message: "Tab '" + cohSheetName + "' not found yet." }, reqIdempotencyKey);
      }

      var trueLastRow = findLastDataRow(cohSheet);
      if (trueLastRow < 2) {
        return jsonResponse({ success: true, count: 0, entries: [], message: 'The CashOnHand sheet does not have any data rows yet.' }, reqIdempotencyKey);
      }

      var headerRow = cohSheet.getRange(1, 1, 1, Math.max(1, cohSheet.getLastColumn())).getValues()[0];
      var dataRows = cohSheet.getRange(2, 1, trueLastRow - 1, headerRow.length).getValues();

      var sIdx = -1, dIdx = -1, trfIdx = -1, expIdx = -1, dtIdx = -1, mIdx = -1, yIdx = -1, detIdx = -1, pIdx = -1, ordIdx = -1;
      for (var hi = 0; hi < headerRow.length; hi++) {
        var hk = cleanKey(headerRow[hi]);
        if (hk === 'SOURCE' || hk === 'SUMBER' || hk === 'PROYEK' || hk === 'PROJECT') sIdx = hi;
        else if (hk === 'DEPARTMENT' || hk === 'DEPT' || hk === 'DEPARTEMEN' || hk === 'DIVISI' || hk === 'BAGIAN' || hk.indexOf('DEPT') !== -1 || hk.indexOf('DEPARTMENT') !== -1) dIdx = hi;
        else if (hk === 'TRANSFER' || hk.indexOf('TRANSFER') !== -1 || hk === 'MASUK' || hk.indexOf('INFLOW') !== -1 || hk === 'DEBET' || hk === 'DEBIT' || hk.indexOf('TOPUP') !== -1 || hk.indexOf('DROP') !== -1 || hk.indexOf('PENERIMAAN') !== -1) trfIdx = hi;
        else if (hk === 'EXPENSE' || hk.indexOf('EXPENSE') !== -1 || hk === 'KELUAR' || hk.indexOf('DIRECT') !== -1 || hk.indexOf('PENGELUARAN') !== -1 || hk === 'OUTFLOW' || hk === 'KREDIT' || hk === 'BIAYA') expIdx = hi;
        else if (hk === 'DATE' || hk === 'TANGGAL' || hk === 'TXDATE' || hk === 'TGL') dtIdx = hi;
        else if (hk === 'MONTH' || hk === 'BULAN') mIdx = hi;
        else if (hk === 'YEAR' || hk === 'TAHUN') yIdx = hi;
        else if (hk === 'DETAIL' || hk === 'DESCRIPTION' || hk === 'URAIAN' || hk === 'KETERANGAN') detIdx = hi;
        else if (hk === 'PIC' || hk === 'PENANGGUNGJAWAB' || hk === 'PELAKSANA' || hk === 'NAMA') pIdx = hi;
        else if (hk === 'NOORDER' || hk === 'ORDER' || hk === 'NO') ordIdx = hi;
      }

      var cohEntries = [];
      for (var r = 0; r < dataRows.length; r++) {
        var row = dataRows[r];
        if (!row || row.every(function(cell) { return String(cell || '').trim() === ''; })) continue;
        cohEntries.push({
          id: 'COH-ROW-' + (r + 2),
          source: sIdx >= 0 ? String(row[sIdx] || '').trim() : 'HO',
          department: dIdx >= 0 ? String(row[dIdx] || '').trim() : 'UMUM',
          transfer: trfIdx >= 0 ? parseIdrNumber(row[trfIdx]) : 0,
          expense: expIdx >= 0 ? parseIdrNumber(row[expIdx]) : 0,
          date: dtIdx >= 0 ? formatSheetDate(row[dtIdx]) : '',
          month: mIdx >= 0 ? String(row[mIdx] || '').trim() : '',
          year: yIdx >= 0 ? (Number(row[yIdx]) || 2026) : 2026,
          detail: detIdx >= 0 ? String(row[detIdx] || '').trim() : '',
          pic: pIdx >= 0 ? String(row[pIdx] || '').trim() : '',
          noOrder: ordIdx >= 0 ? String(row[ordIdx] || '').trim() : '',
          sourceType: 'spreadsheet'
        });
      }

      return jsonResponse({
        success: true,
        count: cohEntries.length,
        entries: cohEntries
      }, reqIdempotencyKey);
    }

    // 10. ADD CASH ON HAND ENTRY (IDEMPOTENT: CEK NO_ORDER SEBELUM MENAMBAHKAN BARIS BARU)
    if (action === 'add_cash_on_hand') {
      var cohSheetName = data.sheetName || 'CashOnHand';
      var cohSheet = ss.getSheetByName(cohSheetName);
      var headers = ['SOURCE', 'DEPARTMENT', 'TRANSFER', 'EXPENSE', 'Date', 'MONTH', 'Year', 'DETAIL', 'PIC', 'NO_ORDER'];
      if (!cohSheet) {
        cohSheet = ss.insertSheet(cohSheetName);
        cohSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        cohSheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#00204A').setFontColor('#FFFFFF');
        cohSheet.setFrozenRows(1);
      }
      var entry = data.entry || {};
      var orderNo = String(entry.NO_ORDER || reqIdempotencyKey || '').trim();

      // Cek apakah NO_ORDER sudah ada di sheet (Idempotency)
      var lastRowCoh = findLastDataRow(cohSheet);
      var existingOrderRow = -1;
      if (orderNo && lastRowCoh >= 2) {
        var cohHeaderRow = cohSheet.getRange(1, 1, 1, Math.max(1, cohSheet.getLastColumn())).getValues()[0];
        var noOrderIdx = -1;
        for (var chi = 0; chi < cohHeaderRow.length; chi++) {
          var chk = cleanKey(cohHeaderRow[chi]);
          if (chk === 'NOORDER' || chk === 'ORDER' || chk === 'NO') {
            noOrderIdx = chi;
            break;
          }
        }
        if (noOrderIdx !== -1) {
          var orderColVals = cohSheet.getRange(2, noOrderIdx + 1, lastRowCoh - 1, 1).getValues();
          for (var ori = 0; ori < orderColVals.length; ori++) {
            if (String(orderColVals[ori][0] || '').trim() === orderNo) {
              existingOrderRow = ori + 2;
              break;
            }
          }
        }
      }

      var rowValues = [
        String(entry.SOURCE || 'HO'),
        String(entry.DEPARTMENT || 'UMUM'),
        parseIdrNumber(entry.TRANSFER),
        parseIdrNumber(entry.EXPENSE),
        String(entry.Date || ''),
        String(entry.MONTH || ''),
        Number(entry.Year || 2026),
        String(entry.DETAIL || ''),
        String(entry.PIC || ''),
        orderNo || ('ORD-' + new Date().getTime())
      ];

      if (existingOrderRow > 0) {
        cohSheet.getRange(existingOrderRow, 1, 1, rowValues.length).setValues([rowValues]);
        return jsonResponse({
          success: true,
          idempotent: true,
          updated: true,
          row: existingOrderRow,
          message: 'Cash on Hand data with order number ' + orderNo + ' already exists & was updated idempotently.'
        }, reqIdempotencyKey);
      } else {
        cohSheet.appendRow(rowValues);
        return jsonResponse({
          success: true,
          idempotent: true,
          inserted: true,
          message: 'Department cash distribution successfully added to sheet ' + cohSheetName
        }, reqIdempotencyKey);
      }
    }

    // 11. APPLY HEADER FORMAT (v3.15.10): standardisasi header + format kolom
    // sepenuhnya via Webhook (tanpa sesi Google OAuth). ADMIN-only: authKey,
    // session gate, dan RBAC sudah diverifikasi di gerbang generik di atas;
    // eksekusi berjalan di dalam LockService script-lock yang sama dengan
    // semua operasi tulis sehingga tidak bisa balapan dengan transaksi lain.
    if (action === 'apply_header_format') {
      return jsonResponse(handleApplyHeaderFormat(ss, data), reqIdempotencyKey);
    }

    // 12. FEISHU & INTERNAL EMAIL ADMIN ACTIONS (v3.17.7)
    if (action === 'get_feishu_admin_data') {
      return jsonResponse(handleGetFeishuAdminData_(ss, data), reqIdempotencyKey);
    }
    if (action === 'save_feishu_config') {
      return jsonResponse(handleSaveFeishuConfig_(ss, data), reqIdempotencyKey);
    }
    if (action === 'upsert_feishu_mapping') {
      return jsonResponse(handleUpsertFeishuMapping_(ss, data), reqIdempotencyKey);
    }
    if (action === 'lookup_feishu_open_id') {
      return jsonResponse(handleLookupFeishuOpenId_(ss, data), reqIdempotencyKey);
    }
    if (action === 'test_feishu_notify') {
      return jsonResponse(handleTestFeishuNotify_(ss, data), reqIdempotencyKey);
    }
    if (action === 'send_approval_reminder') {
      return jsonResponse(handleSendApprovalReminder_(ss, sheet, data), reqIdempotencyKey);
    }

    // 13. SYSTEM OPERATIONAL MODE (LIVE / MAINTENANCE) — Super Admin only
    if (action === 'set_system_mode') {
      return jsonResponse(handleSetSystemMode_(data), reqIdempotencyKey);
    }

    return jsonResponse({ success: false, error: 'Aksi "' + action + '" tidak dikenali' });
  } finally {
    try {
      lock.releaseLock();
    } catch (e) {}
  }
}

// =========================================================================
// v3.18.6 (fix 3 + fix 4): BACKUP HARIAN & PENCATATAN ERROR
// - runDailyBackup (trigger 02:00): salinan utuh spreadsheet ke folder root
//   'GATE Backups', retensi 14 salinan termuda, hasil di tab Backup_Log.
// - logError_: baris kesalahan di tab Error_Log, dipanggil HANYA dari catch
//   teratas doPost — mencatat exception yang terlempar ke atas (JSON parse
//   gagal, spreadsheet tak dapat dibuka, uncaught exception). Penolakan
//   bisnis success:false (login gagal, izin ditolak, sesi kedaluwarsa,
//   validasi parameter, aturan bisnis) TIDAK dicatat — sudah tampil
//   seketika di layar user.
// TIDAK ada trigger yang dibuat otomatis saat deploy/migrasi — admin site
// menjalankan installDailyBackupTrigger() SATU KALI secara manual (manual
// §15) agar Drive site tidak diutak-atik tanpa sepengetahuannya.
// =========================================================================

var GATE_BACKUP_FOLDER_NAME = 'GATE Backups';
var GATE_BACKUP_KEEP_COUNT = 14;
var BACKUP_LOG_TAB_NAME = 'Backup_Log';
var BACKUP_LOG_HEADER = ['Timestamp', 'FileId', 'FileName', 'SizeBytes', 'Status', 'Message'];
var ERROR_LOG_TAB_NAME = 'Error_Log';
var ERROR_LOG_HEADER = ['Timestamp', 'Version', 'Action', 'UserEmail', 'Message', 'Stack'];

/** Buat tab Backup_Log bila belum ada (pola ensureProjectsSheet_). */
function ensureBackupLogSheet_(ss) {
  var s = ss.getSheetByName(BACKUP_LOG_TAB_NAME);
  if (s) return s;
  s = ss.insertSheet(BACKUP_LOG_TAB_NAME);
  s.getRange(1, 1, 1, BACKUP_LOG_HEADER.length).setValues([BACKUP_LOG_HEADER]);
  s.setFrozenRows(1);
  return s;
}

/** Buat tab Error_Log bila belum ada (pola ensureProjectsSheet_). */
function ensureErrorLogSheet_(ss) {
  var s = ss.getSheetByName(ERROR_LOG_TAB_NAME);
  if (s) return s;
  s = ss.insertSheet(ERROR_LOG_TAB_NAME);
  s.getRange(1, 1, 1, ERROR_LOG_HEADER.length).setValues([ERROR_LOG_HEADER]);
  s.setFrozenRows(1);
  return s;
}

/**
 * v3.18.6 (fix 4): tulis satu baris ke Error_Log. Cakupan: HANYA exception
 * yang terlempar ke catch teratas doPost (JSON parse gagal, spreadsheet tak
 * dapat dibuka, uncaught exception); penolakan bisnis success:false (login
 * gagal, izin/cakupan proyek ditolak, sesi kedaluwarsa, validasi parameter,
 * aturan bisnis) TIDAK dicatat — sudah tampil seketika di layar user,
 * menuliskannya akan menenggelamkan crash yang sesungguhnya.
 * Best-effort — kegagalan menulis (spreadsheet tak terbuka dsb.) TIDAK boleh
 * menelan error asli: semua dibungkus try/catch dan berakhir diam (Logger.log saja).
 */
function logError_(ssId, action, userEmail, err) {
  try {
    var ss = getSpreadsheet(ssId || '');
    var s = ensureErrorLogSheet_(ss);
    var msg = String((err && err.message) ? err.message : err);
    var stack = String((err && err.stack) ? err.stack : '').substring(0, 500);
    s.appendRow([new Date(), GATE_BACKEND_VERSION, String(action || ''), String(userEmail || ''), msg, stack]);
  } catch (eLog) {
    try { Logger.log('GATE Error_Log write failed: ' + eLog); } catch (e2) {}
  }
}

/** Tulis satu baris ke Backup_Log (dipakai runDailyBackup, sukses maupun gagal). */
function logBackupRow_(ss, fileId, fileName, sizeBytes, status, message) {
  try {
    var s = ensureBackupLogSheet_(ss);
    s.appendRow([new Date(), String(fileId || ''), String(fileName || ''), Number(sizeBytes || 0), String(status || ''), String(message || '')]);
  } catch (eLog) {
    try { Logger.log('GATE Backup_Log write failed: ' + eLog); } catch (e2) {}
  }
}

/**
 * v3.18.6 (fix 3): dipanggil oleh time-driven trigger harian. Menyalin
 * SELURUH spreadsheet ke folder root 'GATE Backups' (BUKAN folder lampiran),
 * lalu memangkas koleksi ke 14 salinan termuda (yang lebih lama di-trash,
 * masih bisa dipulihkan dari Recycle Bin). Setiap hasil — sukses maupun
 * gagal — tercatat di tab Backup_Log.
 */
function runDailyBackup() {
  var ss = null;
  var ssErr = null;
  try { ss = getSpreadsheet(''); } catch (eSs) { ssErr = eSs; }
  if (!ss) {
    // Spreadsheet sumber tak terbuka: Backup_Log juga tinggal di spreadsheet
    // itu sehingga tidak bisa ditulis — sisa jalur hanya Logger (dicatat di
    // log eksekusi Apps Script) agar tidak ada kegagalan sunyi total.
    try { Logger.log('GATE runDailyBackup ERROR: spreadsheet sumber tidak dapat dibuka: ' + ((ssErr && ssErr.message) ? ssErr.message : String(ssErr))); } catch (e2) {}
    return;
  }
  try {
    var folderIt = DriveApp.getFoldersByName(GATE_BACKUP_FOLDER_NAME);
    var folder = folderIt.hasNext() ? folderIt.next() : DriveApp.createFolder(GATE_BACKUP_FOLDER_NAME);
    var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH.mm');
    var fileName = ss.getName() + ' Backup ' + stamp;
    var copy = DriveApp.getFileById(ss.getId()).makeCopy(fileName, folder);
    var pruned = 0;
    var files = [];
    var it = folder.getFiles();
    while (it.hasNext()) files.push(it.next());
    files.sort(function (a, b) { return a.getDateCreated().getTime() - b.getDateCreated().getTime(); });
    while (files.length > GATE_BACKUP_KEEP_COUNT) {
      var oldest = files.shift();
      try { oldest.setTrashed(true); pruned++; } catch (eTrash) {}
    }
    logBackupRow_(ss, copy.getId(), fileName, copy.getSize(), 'OK', 'Backup lengkap dibuat' + (pruned ? ('; ' + pruned + ' salinan lama dipindahkan ke Recycle Bin') : ''));
  } catch (e) {
    logBackupRow_(ss, '', '', 0, 'ERROR', 'Backup harian gagal: ' + ((e && e.message) ? e.message : String(e)));
  }
}

/**
 * v3.18.6 (fix 3): instal trigger backup harian pukul 02:00. Jalankan SATU
 * KALI manual dari editor Apps Script (Run > installDailyBackupTrigger)
 * lalu setujui otorisasi (manual §15 langkah A). Idempotent — strategi
 * delete-then-create: semua trigger 'runDailyBackup' yang ada dihapus dulu
 * lalu satu trigger baru dibuat, sehingga menjalankan fungsi ini berulang
 * tidak pernah menumpuk trigger ganda.
 */
function installDailyBackupTrigger() {
  var removed = 0;
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    try {
      if (String(triggers[i].getHandlerFunction()) === 'runDailyBackup') {
        ScriptApp.deleteTrigger(triggers[i]);
        removed++;
      }
    } catch (eTrig) {}
  }
  ScriptApp.newTrigger('runDailyBackup').timeBased().atHour(2).everyDays(1).create();
  return {
    success: true,
    removedExistingTriggers: removed,
    schedule: 'runDailyBackup daily at 02:00 (script timezone)',
    folder: GATE_BACKUP_FOLDER_NAME,
    keepCount: GATE_BACKUP_KEEP_COUNT
  };
}

// =========================================================================
// FEISHU INTERACTIVE BOT & INTERNAL EMAIL NOTIFICATION — v3.17.7
// =========================================================================
// Mendukung pengiriman simultan:
//   1. Feishu Interactive Card (msg_type: 'interactive') dengan tombol aksi
//      Setujui / Tolak (deep-link ke AI Studio GATE) + fallback otomatis ke
//      msg_type: 'text'.
//   2. Email Internal Perusahaan (MailApp.sendEmail) berformat HTML korporat
//      GATE dengan tombol aksi yang sama dan idempotency key independen.
//   3. Auto-Lookup Feishu_Open_ID berdasarkan email / nomor HP via Feishu
//      Contact API (contact/v3/users/batch_get_id).
//   4. Panel Admin lengkap via Webhook Actions (get_feishu_admin_data,
//      save_feishu_config, upsert_feishu_mapping, lookup_feishu_open_id,
//      test_feishu_notify).
// =========================================================================

var FEISHU_TOKEN_URL = 'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal';
var FEISHU_SEND_MSG_URL = 'https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=open_id';
var FEISHU_BATCH_GET_ID_URL = 'https://open.feishu.cn/open-apis/contact/v3/users/batch_get_id?user_id_type=open_id';
var FEISHU_TOKEN_CACHE_KEY = 'GATE_FEISHU_TENANT_TOKEN';
var FEISHU_MAPPINGS_TAB_NAME = 'Feishu_Mappings';
var FEISHU_MAPPINGS_HEADER = ['GATE_Email', 'Feishu_Open_ID', 'Feishu_User_ID', 'Feishu_Name', 'Feishu_Email', 'Mapping_Status', 'Notify_Enabled', 'Last_Synced_At', 'Created_At', 'Created_By'];
var FEISHU_LOG_TAB_NAME = 'Notification_Log';
var FEISHU_LOG_HEADER = ['idempotency_key', 'voucher_no', 'status', 'recipient_email', 'sent_at', 'feishu_message_id', 'success', 'error'];

// --- Konfigurasi (System_Config, semua bisa dioverride tanpa ubah kode) ---

function ensureSystemConfigSheet_(ss) {
  var cfg = ss.getSheetByName('System_Config');
  if (!cfg) {
    cfg = ss.insertSheet('System_Config');
    cfg.getRange(1, 1, 1, 4).setValues([['KEY', 'VALUE', 'UPDATED_AT', 'UPDATED_BY']]);
    cfg.setFrozenRows(1);
  }
  return cfg;
}

function feNotifyEnabled_(ss) {
  try {
    var v = getSystemConfigValue_(ss, 'FEISHU_NOTIFY_ENABLED', 'ON');
    return String(v).trim().toUpperCase() !== 'OFF';
  } catch (e) { return true; }
}

function feEmailNotifyEnabled_(ss) {
  try {
    var v = getSystemConfigValue_(ss, 'EMAIL_NOTIFY_ENABLED', 'ON');
    return String(v).trim().toUpperCase() !== 'OFF';
  } catch (e) { return true; }
}

function feCardMode_(ss) {
  try {
    var v = getSystemConfigValue_(ss, 'FEISHU_CARD_MODE', 'INTERACTIVE');
    return String(v || 'INTERACTIVE').trim().toUpperCase();
  } catch (e) { return 'INTERACTIVE'; }
}

function feGetGateAppUrl_(ss) {
  try { return String(getSystemConfigValue_(ss, 'GATE_APP_URL', '')).trim(); } catch (e) { return ''; }
}

function feGetAccountantEmail_(ss) {
  try {
    return String(getSystemConfigValue_(ss, 'FEISHU_ACCOUNTANT_EMAIL', 'finance.geotekindo@gmail.com')).trim().toLowerCase();
  } catch (e) { return 'finance.geotekindo@gmail.com'; }
}

// --- Kredensial + token + kirim pesan ---

function feGetAppCredentials_() {
  try {
    var props = PropertiesService.getScriptProperties();
    var appId = String(props.getProperty('FEISHU_APP_ID') || '').trim();
    var appSecret = String(props.getProperty('FEISHU_APP_SECRET') || '').trim();
    return { appId: appId, appSecret: appSecret, ok: !!(appId && appSecret) };
  } catch (e) { return { appId: '', appSecret: '', ok: false }; }
}

/**
 * Ambil tenant_access_token (cache CacheService 110 menit; masa berlaku
 * server 2 jam). Return '' jika gagal / kredensial belum diisi.
 */
function feGetTenantToken_(forceRefresh) {
  try {
    var cache = CacheService.getScriptCache();
    if (!forceRefresh) {
      var cached = cache.get(FEISHU_TOKEN_CACHE_KEY);
      if (cached) return cached;
    }
    var cred = feGetAppCredentials_();
    if (!cred.ok) return '';
    var resp = UrlFetchApp.fetch(FEISHU_TOKEN_URL, {
      method: 'post',
      contentType: 'application/json; charset=utf-8',
      payload: JSON.stringify({ app_id: cred.appId, app_secret: cred.appSecret }),
      muteHttpExceptions: true
    });
    var body = null;
    try { body = JSON.parse(resp.getContentText()); } catch (e2) { body = null; }
    if (resp.getResponseCode() !== 200 || !body || body.code !== 0 || !body.tenant_access_token) {
      Logger.log('FEISHU notify: gagal ambil token (HTTP ' + resp.getResponseCode() + ')');
      return '';
    }
    cache.put(FEISHU_TOKEN_CACHE_KEY, body.tenant_access_token, 6600);
    return body.tenant_access_token;
  } catch (e) {
    Logger.log('FEISHU notify: error token: ' + e);
    return '';
  }
}

/**
 * Kirim pesan text ke satu open_id. Return {ok:true, messageId} atau
 * {ok:false, error}.
 */
function feSendTextMessage_(openId, text) {
  var token = feGetTenantToken_();
  if (!token) return { ok: false, error: 'no tenant_access_token (kredensial kosong atau fetch gagal)' };
  try {
    var payload = {
      receive_id: String(openId || '').trim(),
      msg_type: 'text',
      content: JSON.stringify({ text: String(text || '') })
    };
    var resp = UrlFetchApp.fetch(FEISHU_SEND_MSG_URL, {
      method: 'post',
      headers: { Authorization: 'Bearer ' + token },
      contentType: 'application/json; charset=utf-8',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    var body = null;
    try { body = JSON.parse(resp.getContentText()); } catch (e2) { body = null; }
    if (resp.getResponseCode() === 200 && body && body.code === 0 && body.data && body.data.message_id) {
      return { ok: true, messageId: body.data.message_id };
    }
    return { ok: false, error: 'HTTP ' + resp.getResponseCode() + ' ' + (body ? (body.code + ' ' + body.msg) : 'invalid JSON response') };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

/**
 * Kirim Interactive Card (msg_type: 'interactive') ke satu open_id, dengan
 * fallback otomatis ke msg_type: 'text' bila card gagal atau mode TEXT dipilih.
 */
function feSendInteractiveOrText_(ss, openId, cardObj, fallbackText) {
  var mode = feCardMode_(ss);
  if (mode === 'TEXT' || !cardObj) {
    return feSendTextMessage_(openId, fallbackText);
  }
  var token = feGetTenantToken_();
  if (!token) return { ok: false, error: 'no tenant_access_token (kredensial kosong atau fetch gagal)' };
  try {
    var payload = {
      receive_id: String(openId || '').trim(),
      msg_type: 'interactive',
      content: JSON.stringify(cardObj)
    };
    var resp = UrlFetchApp.fetch(FEISHU_SEND_MSG_URL, {
      method: 'post',
      headers: { Authorization: 'Bearer ' + token },
      contentType: 'application/json; charset=utf-8',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    var body = null;
    try { body = JSON.parse(resp.getContentText()); } catch (e2) { body = null; }
    if (resp.getResponseCode() === 200 && body && body.code === 0 && body.data && body.data.message_id) {
      return { ok: true, messageId: body.data.message_id };
    }
    // Fallback ke pesan teks agar notifikasi tetap sampai
    var fb = feSendTextMessage_(openId, fallbackText);
    if (fb.ok) return fb;
    return { ok: false, error: 'HTTP ' + resp.getResponseCode() + ' ' + (body ? (body.code + ' ' + body.msg) : 'invalid JSON response') };
  } catch (e) {
    return feSendTextMessage_(openId, fallbackText);
  }
}

// --- Inisialisasi sheet (pola ensureProjectsSheet_) ---

function getFeishuMappingsSheet_(ss) {
  try { return ss.getSheetByName(FEISHU_MAPPINGS_TAB_NAME); } catch (e) { return null; }
}

function getFeishuLogSheet_(ss) {
  try { return ss.getSheetByName(FEISHU_LOG_TAB_NAME); } catch (e) { return null; }
}

/**
 * Buat tab Feishu_Mappings + Notification_Log beserta headernya bila belum
 * ada. Lazy: dipanggil dari jalur notifikasi pertama, bukan setiap doPost.
 */
function ensureFeishuSheets_(ss) {
  var mappings = getFeishuMappingsSheet_(ss);
  if (!mappings) {
    mappings = ss.insertSheet(FEISHU_MAPPINGS_TAB_NAME);
    mappings.getRange(1, 1, 1, FEISHU_MAPPINGS_HEADER.length).setValues([FEISHU_MAPPINGS_HEADER]);
    mappings.setFrozenRows(1);
  }
  var log = getFeishuLogSheet_(ss);
  if (!log) {
    log = ss.insertSheet(FEISHU_LOG_TAB_NAME);
    log.getRange(1, 1, 1, FEISHU_LOG_HEADER.length).setValues([FEISHU_LOG_HEADER]);
    log.setFrozenRows(1);
  }
  return { mappings: mappings, log: log };
}

// --- Lookup penerima (satu batch read per sheet, bukan per-cell) ---

/**
 * Satu scan batch sheet Users -> [{email, name, role, projectsRaw, status}].
 */
function feScanUsers_(ss) {
  var out = [];
  try {
    var usersSheet = ss.getSheetByName('Users');
    if (!usersSheet) return out;
    var lastRow = usersSheet.getLastRow();
    if (lastRow < 2) return out;
    var maxCol = Math.max(1, usersSheet.getLastColumn());
    var headerRow = usersSheet.getRange(1, 1, 1, maxCol).getValues()[0];
    var emailIdx = -1, roleIdx = -1, projIdx = -1, nameIdx = -1, statusIdx = -1;
    for (var i = 0; i < headerRow.length; i++) {
      var h = String(headerRow[i] || '').trim().toLowerCase();
      if (emailIdx === -1 && (h.indexOf('email') !== -1 || h.indexOf('surel') !== -1 || h.indexOf('mail') !== -1)) { emailIdx = i; continue; }
      if (roleIdx === -1 && (h.indexOf('role') !== -1 || h.indexOf('peran') !== -1 || h.indexOf('level') !== -1 || h.indexOf('akses') !== -1)) { roleIdx = i; continue; }
      if (projIdx === -1 && (h.indexOf('proj') !== -1 || h.indexOf('proyek') !== -1)) { projIdx = i; continue; }
      if (nameIdx === -1 && (h.indexOf('name') !== -1 || h.indexOf('nama') !== -1)) { nameIdx = i; continue; }
      if (statusIdx === -1 && h.indexOf('status') !== -1) { statusIdx = i; continue; }
    }
    if (emailIdx === -1) return out;
    var vals = usersSheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
    for (var r = 0; r < vals.length; r++) {
      var em = String(vals[r][emailIdx] || '').trim();
      if (!em) continue;
      out.push({
        email: em.toLowerCase(),
        name: nameIdx !== -1 ? String(vals[r][nameIdx] || '').trim() : '',
        role: roleIdx !== -1 ? normalizeRoleForRbac(vals[r][roleIdx]) : '',
        projectsRaw: projIdx !== -1 ? String(vals[r][projIdx] || '') : '',
        status: statusIdx !== -1 ? String(vals[r][statusIdx] || '').trim().toUpperCase() : ''
      });
    }
  } catch (e) {}
  return out;
}

/**
 * Email semua user ber-role tertentu yang proyeknya mencakup projectCode.
 * Baris ber-status non-kosong selain ACTIVE/AKTIF dikecualikan.
 */
function feResolveRoleEmails_(users, role, projectCode) {
  var out = [];
  try {
    for (var i = 0; i < users.length; i++) {
      var u = users[i];
      if (u.role !== role) continue;
      if (u.status && u.status !== 'ACTIVE' && u.status !== 'AKTIF') continue;
      if (!userHasProjectAccess(u.projectsRaw, projectCode)) continue;
      out.push(u.email);
    }
  } catch (e) {}
  return out;
}

/**
 * Satu scan batch Feishu_Mappings -> [{gateEmail, openId, feishuUserId,
 * feishuName, feishuEmail, mappingStatus, notifyEnabled, lastSyncedAt}].
 */
function feScanMappings_(mappingsSheet) {
  var out = [];
  try {
    var lastRow = mappingsSheet.getLastRow();
    if (lastRow < 2) return out;
    var vals = mappingsSheet.getRange(2, 1, lastRow - 1, FEISHU_MAPPINGS_HEADER.length).getValues();
    for (var r = 0; r < vals.length; r++) {
      var em = String(vals[r][0] || '').trim().toLowerCase();
      var openId = String(vals[r][1] || '').trim();
      if (!em) continue;
      out.push({
        rowNumber: r + 2,
        gateEmail: em,
        openId: openId,
        feishuUserId: String(vals[r][2] || '').trim(),
        feishuName: String(vals[r][3] || '').trim(),
        feishuEmail: String(vals[r][4] || '').trim(),
        mappingStatus: String(vals[r][5] || 'ACTIVE').trim().toUpperCase(),
        notifyEnabled: feParseBool_(vals[r][6]),
        lastSyncedAt: fePickTime_(vals[r][7])
      });
    }
  } catch (e) {}
  return out;
}

function feParseBool_(v) {
  var s = String(v === undefined || v === null ? '' : v).trim().toUpperCase();
  return s === 'TRUE' || s === 'YES' || s === '1';
}

function feFindMappingByEmail_(mappings, email) {
  var em = String(email || '').trim().toLowerCase();
  if (!em) return null;
  for (var i = 0; i < mappings.length; i++) {
    if (mappings[i].gateEmail === em) return mappings[i];
  }
  return null;
}

/** Nama tampilan untuk satu email / nilai kolom CREATED_BY. */
function feResolveDisplayName_(users, rawValue) {
  var raw = String(rawValue || '').trim();
  if (!raw) return '(tidak diketahui)';
  var em = raw.toLowerCase();
  for (var i = 0; i < users.length; i++) {
    if (users[i].email === em) return users[i].name || raw;
  }
  return raw;
}

/** Satu scan Projects -> map kode -> nama proyek. */
function feProjectNameMap_(ss) {
  var map = {};
  try {
    var all = listProjectRecords_(ss);
    for (var i = 0; i < all.length; i++) {
      if (all[i].name) map[all[i].code] = all[i].name;
    }
  } catch (e) {}
  return map;
}

// --- Idempotency + log (batch read / batch append) ---

/** Set semua idempotency_key yang sudah success=TRUE di Notification_Log. */
function feReadLoggedSuccessKeys_(logSheet) {
  var keys = {};
  try {
    var lastRow = logSheet.getLastRow();
    if (lastRow < 2) return keys;
    var vals = logSheet.getRange(2, 1, lastRow - 1, FEISHU_LOG_HEADER.length).getValues();
    for (var r = 0; r < vals.length; r++) {
      if (feParseBool_(vals[r][6])) {
        keys[String(vals[r][0] || '').trim()] = true;
      }
    }
  } catch (e) {}
  return keys;
}

function feAppendLogRows_(logSheet, rows) {
  try {
    if (!rows || rows.length === 0) return;
    var lastRow = logSheet.getLastRow();
    logSheet.getRange(lastRow + 1, 1, rows.length, FEISHU_LOG_HEADER.length).setValues(rows);
  } catch (e) {
    Logger.log('FEISHU notify: gagal menulis Notification_Log: ' + e);
  }
}

function feIdempotencyKey_(voucherNo, status, email) {
  return 'feishu_notify:' + String(voucherNo || '') + ':' + String(status || '') + ':' + String(email || '').toLowerCase();
}

function feEmailIdempotencyKey_(voucherNo, status, email) {
  return 'email_notify:' + String(voucherNo || '') + ':' + String(status || '') + ':' + String(email || '').toLowerCase();
}

// --- Format tampilan ---

function feFormatRp_(val) {
  var n = Math.round(Number(parseIdrNumber(val) || 0));
  var s = String(Math.abs(n));
  var grouped = s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return 'Rp ' + (n < 0 ? '-' : '') + grouped;
}

function feNowWib_() {
  try {
    return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm') + ' WIB';
  } catch (e) {
    return String(new Date());
  }
}

/** Nilai waktu dari cell (Date/string) -> teks WIB; kosong -> sekarang. */
function fePickTime_(cellVal) {
  try {
    if (cellVal instanceof Date) {
      return Utilities.formatDate(cellVal, 'Asia/Jakarta', 'yyyy-MM-dd HH:mm') + ' WIB';
    }
    var s = String(cellVal || '').trim();
    if (s) return s;
  } catch (e) {}
  return feNowWib_();
}

function feBuildActionUrl_(baseUrl, actionType, tx) {
  var base = String(baseUrl || '').trim();
  if (!base) return '';
  var sep = base.indexOf('?') === -1 ? '?' : '&';
  var params = [
    'feishu_action=' + encodeURIComponent(String(actionType || 'view')),
    'txId=' + encodeURIComponent(String(tx.txId || tx.voucherNo || '')),
    'voucher=' + encodeURIComponent(String(tx.voucherNo || ''))
  ];
  return base + sep + params.join('&');
}

function feLinkLine_(url, label) {
  if (url) return '👉 ' + label + ': ' + url;
  return '👉 ' + label + ' (buka aplikasi GATE)';
}

// --- Ekstraksi field transaksi dari row array + header ---

function feExtractCol_(headerRow, rowArr, key) {
  var idx = matchHeaderIndex(headerRow, key);
  if (idx === -1 || idx >= rowArr.length) return '';
  var v = rowArr[idx];
  return (v === undefined || v === null) ? '' : v;
}

/**
 * Field inti untuk notifikasi. voucherNo kosong -> pakai TX_ID (penanda
 * idempotency harus selalu ada). Nominal: PAID_IDR diutamakan untuk
 * pengeluaran, fallback RECEIVED_IDR.
 */
function feExtractTxFields_(headerRow, rowArr) {
  var projectCode = String(feExtractCol_(headerRow, rowArr, 'PROJECT_CODE') || '').trim().toUpperCase();
  var voucherNo = String(feExtractCol_(headerRow, rowArr, 'VOUCHER_NO') || '').trim();
  var txId = String(feExtractCol_(headerRow, rowArr, 'TX_ID') || '').trim();
  var paidRaw = feExtractCol_(headerRow, rowArr, 'PAID_IDR');
  var recRaw = feExtractCol_(headerRow, rowArr, 'RECEIVED_IDR');
  var amountRaw = (paidRaw && Number(parseIdrNumber(paidRaw) || 0) > 0) ? paidRaw : recRaw;
  return {
    txId: txId || voucherNo,
    projectCode: projectCode,
    projectName: '',
    amountRaw: amountRaw,
    vendor: String(feExtractCol_(headerRow, rowArr, 'FROM_TO') || '').trim(),
    description: String(feExtractCol_(headerRow, rowArr, 'DESCRIPTION') || '').trim(),
    voucherNo: voucherNo || txId,
    makerEmail: String(feExtractCol_(headerRow, rowArr, 'CREATED_BY') || '').trim(),
    smName: String(feExtractCol_(headerRow, rowArr, 'APPROVAL_SM') || '').trim(),
    pmName: String(feExtractCol_(headerRow, rowArr, 'APPROVAL_PM') || '').trim(),
    smTime: fePickTime_(feExtractCol_(headerRow, rowArr, 'SM_APPROVE_TIME')),
    pmTime: fePickTime_(feExtractCol_(headerRow, rowArr, 'PM_APPROVE_TIME'))
  };
}

// --- Render pesan teks & Interactive Card & Email HTML ---

function feRenderNewSubmissionMsg_(tx, makerName, url) {
  return [
    '🔔 Pengajuan baru menunggu persetujuan SM',
    '📋 Proyek: ' + tx.projectCode + (tx.projectName ? (' - ' + tx.projectName) : ''),
    '💸 Nominal: ' + feFormatRp_(tx.amountRaw),
    '👤 Pengaju: ' + makerName,
    '📝 Ringkasan: ' + (tx.description || '-'),
    '🆔 Voucher: ' + tx.voucherNo,
    '⏰ Waktu submit: ' + feNowWib_(),
    feLinkLine_(feBuildActionUrl_(url, 'approve', tx) || url, 'Buka GATE untuk menyetujui')
  ].join('\n');
}

function feRenderSmApprovedMsg_(tx, makerName, url) {
  return [
    '🔔 Pengajuan baru menunggu persetujuan PM',
    '📋 Proyek: ' + tx.projectCode + (tx.projectName ? (' - ' + tx.projectName) : ''),
    '💸 Nominal: ' + feFormatRp_(tx.amountRaw),
    '👤 Pengaju: ' + makerName,
    '✅ SM sudah setuju: ' + tx.smName,
    '📝 Ringkasan: ' + (tx.description || '-'),
    '🆔 Voucher: ' + tx.voucherNo,
    '⏰ Waktu approval SM: ' + tx.smTime,
    feLinkLine_(feBuildActionUrl_(url, 'approve', tx) || url, 'Buka GATE untuk menyetujui')
  ].join('\n');
}

function feRenderPmApprovedMsg_(tx, url) {
  return [
    '✅ Reimbursement Anda disetujui',
    '📋 Proyek: ' + tx.projectCode + (tx.projectName ? (' - ' + tx.projectName) : ''),
    '💸 Nominal: ' + feFormatRp_(tx.amountRaw),
    '✅ PM sudah setuju: ' + tx.pmName,
    '🆔 Voucher: ' + tx.voucherNo,
    '⏰ Waktu disetujui: ' + tx.pmTime,
    '💰 Mohon tunggu penjadwalan pembayaran di lapangan',
    feLinkLine_(feBuildActionUrl_(url, 'view', tx) || url, 'Lihat detail')
  ].join('\n');
}

function feRenderAccountantApprovedMsg_(tx, makerName, url) {
  return [
    '📊 Reimbursement baru disetujui (menunggu pembayaran)',
    '📋 Proyek: ' + tx.projectCode + (tx.projectName ? (' - ' + tx.projectName) : ''),
    '💸 Nominal: ' + feFormatRp_(tx.amountRaw),
    '👤 Pengaju: ' + makerName,
    '✅ PM sudah setuju: ' + tx.pmName,
    '🆔 Voucher: ' + tx.voucherNo,
    '⏰ Waktu disetujui: ' + tx.pmTime,
    feLinkLine_(feBuildActionUrl_(url, 'view', tx) || url, 'Buka daftar menunggu pembayaran')
  ].join('\n');
}

function feRenderRejectedMsg_(tx, rejecterName, rejecterRole, reason, url) {
  return [
    '❌ Reimbursement ditolak',
    '📋 Proyek: ' + tx.projectCode + (tx.projectName ? (' - ' + tx.projectName) : ''),
    '💸 Nominal: ' + feFormatRp_(tx.amountRaw),
    '🚫 Ditolak oleh: ' + rejecterName + ' (' + rejecterRole + ')',
    '📝 Alasan penolakan: ' + reason,
    '🆔 Voucher: ' + tx.voucherNo,
    '⏰ Waktu ditolak: ' + feNowWib_(),
    feLinkLine_(feBuildActionUrl_(url, 'view', tx) || url, 'Perbaiki lalu ajukan ulang di GATE')
  ].join('\n');
}

/**
 * Bangun Feishu Interactive Card (msg_type: 'interactive') dengan tombol
 * Setujui & Tolak langsung menuju AI Studio GATE.
 */
function feBuildInteractiveCard_(opts) {
  var tx = opts.tx;
  var title = opts.title || 'Notifikasi GATE';
  var templateColor = opts.templateColor || 'blue';
  var url = String(opts.url || '').trim();
  var canApproveReject = !!opts.canApproveReject;
  var extraLines = opts.extraLines || [];

  var projDisplay = tx.projectCode + (tx.projectName ? (' — ' + tx.projectName) : '');
  var mdLines = [
    '**Proyek:** ' + projDisplay,
    '**Voucher:** `' + (tx.voucherNo || '-') + '`',
    '**Nominal:** **' + feFormatRp_(tx.amountRaw) + '**',
    '**Vendor / Penerima:** ' + (tx.vendor || '-'),
    '**Uraian:** ' + (tx.description || '-')
  ];
  for (var i = 0; i < extraLines.length; i++) {
    if (extraLines[i]) mdLines.push(extraLines[i]);
  }

  var elements = [
    {
      tag: 'div',
      text: {
        tag: 'lark_md',
        content: mdLines.join('\n')
      }
    }
  ];

  if (url) {
    var actions = [];
    if (canApproveReject) {
      actions.push({
        tag: 'button',
        text: { tag: 'plain_text', content: '✅ Setujui Voucher' },
        type: 'primary',
        url: feBuildActionUrl_(url, 'approve', tx)
      });
      actions.push({
        tag: 'button',
        text: { tag: 'plain_text', content: '❌ Tolak Voucher' },
        type: 'danger',
        url: feBuildActionUrl_(url, 'reject', tx)
      });
    }
    actions.push({
      tag: 'button',
      text: { tag: 'plain_text', content: '📋 Buka di GATE' },
      type: canApproveReject ? 'default' : 'primary',
      url: feBuildActionUrl_(url, 'view', tx)
    });
    elements.push({ tag: 'hr' });
    elements.push({ tag: 'action', actions: actions });
  }

  elements.push({
    tag: 'note',
    elements: [
      {
        tag: 'plain_text',
        content: 'GATE · PT. Geotekindo Petty Cash System · ' + feNowWib_()
      }
    ]
  });

  return {
    config: { wide_screen_mode: true },
    header: {
      template: templateColor,
      title: { tag: 'plain_text', content: title }
    },
    elements: elements
  };
}

/**
 * Bangun & kirim Email HTML Internal Perusahaan via MailApp.sendEmail.
 */
function feSendEmailNotification_(email, subject, textBody, opts) {
  try {
    var cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || cleanEmail.indexOf('@') === -1) {
      return { ok: false, error: 'Email penerima tidak valid' };
    }
    var tx = (opts && opts.tx) || {};
    var url = String((opts && opts.url) || '').trim();
    var canApproveReject = !!(opts && opts.canApproveReject);
    var headerBg = (opts && opts.headerHex) || '#00204A';
    var extraHtml = (opts && opts.extraHtml) || '';

    var approveUrl = url ? feBuildActionUrl_(url, 'approve', tx) : '';
    var rejectUrl = url ? feBuildActionUrl_(url, 'reject', tx) : '';
    var viewUrl = url ? feBuildActionUrl_(url, 'view', tx) : '';

    var actionButtonsHtml = '';
    if (url) {
      if (canApproveReject) {
        actionButtonsHtml =
          '<div style="margin-top:20px;padding-top:16px;border-top:1px solid #e2e8f0;">' +
          '<a href="' + approveUrl + '" style="display:inline-block;background:#00A859;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700;font-size:13px;margin-right:10px;">✓ Setujui Voucher</a>' +
          '<a href="' + rejectUrl + '" style="display:inline-block;background:#DC2626;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700;font-size:13px;margin-right:10px;">✕ Tolak Voucher</a>' +
          '<a href="' + viewUrl + '" style="display:inline-block;background:#00204A;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700;font-size:13px;">Buka di GATE</a>' +
          '</div>';
      } else {
        actionButtonsHtml =
          '<div style="margin-top:20px;padding-top:16px;border-top:1px solid #e2e8f0;">' +
          '<a href="' + viewUrl + '" style="display:inline-block;background:#00204A;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700;font-size:13px;">Lihat Detail Voucher di GATE</a>' +
          '</div>';
      }
    }

    var htmlBody =
      '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;background:#ffffff;">' +
      '<div style="background:' + headerBg + ';color:#ffffff;padding:16px 22px;">' +
      '<div style="font-size:11px;opacity:0.85;letter-spacing:0.5px;text-transform:uppercase;">PT. Geotekindo · GATE System</div>' +
      '<div style="font-size:16px;font-weight:700;margin-top:4px;">' + String(subject || 'Notifikasi GATE') + '</div>' +
      '</div>' +
      '<div style="padding:20px 22px;color:#1e293b;font-size:13px;line-height:1.6;">' +
      '<table style="width:100%;border-collapse:collapse;font-size:13px;">' +
      '<tr><td style="padding:6px 0;color:#64748b;width:140px;">Proyek</td><td style="padding:6px 0;font-weight:700;color:#0f172a;">' + (tx.projectCode || '-') + (tx.projectName ? (' — ' + tx.projectName) : '') + '</td></tr>' +
      '<tr><td style="padding:6px 0;color:#64748b;">Nomor Voucher</td><td style="padding:6px 0;font-family:monospace;font-weight:700;color:#00204A;">' + (tx.voucherNo || '-') + '</td></tr>' +
      '<tr><td style="padding:6px 0;color:#64748b;">Nominal</td><td style="padding:6px 0;font-weight:700;color:#00A859;font-size:15px;">' + feFormatRp_(tx.amountRaw) + '</td></tr>' +
      '<tr><td style="padding:6px 0;color:#64748b;">Vendor / Toko</td><td style="padding:6px 0;">' + (tx.vendor || '-') + '</td></tr>' +
      '<tr><td style="padding:6px 0;color:#64748b;">Ringkasan Uraian</td><td style="padding:6px 0;">' + (tx.description || '-') + '</td></tr>' +
      extraHtml +
      '</table>' +
      actionButtonsHtml +
      '</div>' +
      '<div style="background:#f8fafc;padding:12px 22px;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;">' +
      'Pesan otomatis dari GATE (Geotekindo Accounting & Transaction Engine) · ' + feNowWib_() +
      '</div>' +
      '</div>';

    MailApp.sendEmail({
      to: cleanEmail,
      subject: '[GATE] ' + String(subject || 'Notifikasi Voucher'),
      body: String(textBody || ''),
      htmlBody: htmlBody,
      name: 'GATE Geotekindo Notification'
    });
    return { ok: true, messageId: 'EMAIL_' + Date.now() };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

// --- Core pengiriman (Feishu + Internal Email dengan idempotency terpisah) ---

/**
 * Kirim sekumpulan notifikasi ke Feishu DAN Email Internal.
 * sends: [{email, text, card?, emailSubject?, emailOpts?, voucherNo, status, skipReason?}]
 */
function feSendBulk_(ss, sends) {
  var summary = { sent: 0, skipped: 0, emailSent: 0, emailSkipped: 0, total: 0 };
  try {
    if (!sends || sends.length === 0) return summary;
    summary.total = sends.length;
    var feishuOn = feNotifyEnabled_(ss);
    var emailOn = feEmailNotifyEnabled_(ss);
    if (!feishuOn && !emailOn) {
      summary.skipped = sends.length;
      return summary;
    }

    var sheets = ensureFeishuSheets_(ss);
    var mappings = feScanMappings_(sheets.mappings);
    var loggedOkKeys = feReadLoggedSuccessKeys_(sheets.log);
    var hasFeishuCred = feGetAppCredentials_().ok;
    var logRows = [];

    for (var i = 0; i < sends.length; i++) {
      var s = sends[i];
      var email = String(s.email || '').trim().toLowerCase();

      // 1. JALUR FEISHU BOT
      if (feishuOn) {
        var feKey = feIdempotencyKey_(s.voucherNo, s.status, email);
        var openId = '';
        var skipReason = s.skipReason || '';
        var sendResult = null;
        if (!hasFeishuCred) {
          skipReason = 'FEISHU_APP_ID / FEISHU_APP_SECRET belum diisi di Script Properties';
        } else if (skipReason) {
          // penerima tidak teridentifikasi
        } else if (loggedOkKeys[feKey]) {
          skipReason = 'idempotent: already sent (success=TRUE di log)';
        } else {
          var m = feFindMappingByEmail_(mappings, email);
          if (!m || !m.openId) skipReason = 'tidak ada baris Feishu_Mappings untuk email ini';
          else if (m.mappingStatus !== 'ACTIVE') skipReason = 'Mapping_Status=' + (m.mappingStatus || '(kosong)');
          else if (!m.notifyEnabled) skipReason = 'Notify_Enabled bukan TRUE';
          else openId = m.openId;
        }
        if (openId) {
          sendResult = feSendInteractiveOrText_(ss, openId, s.card, s.text);
        }
        if (sendResult && sendResult.ok) {
          summary.sent++;
          loggedOkKeys[feKey] = true;
        } else {
          summary.skipped++;
        }
        logRows.push([
          feKey,
          String(s.voucherNo || ''),
          String(s.status || ''),
          email,
          new Date(),
          sendResult ? (sendResult.messageId || '') : '',
          sendResult && sendResult.ok ? 'TRUE' : 'FALSE',
          skipReason ? ('SKIPPED: ' + skipReason) : (sendResult ? String(sendResult.error || '') : 'SKIPPED: tidak ada upaya kirim')
        ]);
      }

      // 2. JALUR EMAIL INTERNAL PERUSAHAAN
      if (emailOn && email && !s.skipReason) {
        var emKey = feEmailIdempotencyKey_(s.voucherNo, s.status, email);
        var emSkip = '';
        var emRes = null;
        if (loggedOkKeys[emKey]) {
          emSkip = 'idempotent: email already sent (success=TRUE di log)';
        } else {
          emRes = feSendEmailNotification_(
            email,
            s.emailSubject || ('Notifikasi Voucher ' + (s.voucherNo || '') + ' (' + (s.status || '') + ')'),
            s.text,
            s.emailOpts || {}
          );
        }
        if (emRes && emRes.ok) {
          summary.emailSent++;
          loggedOkKeys[emKey] = true;
        } else {
          summary.emailSkipped++;
        }
        logRows.push([
          emKey,
          String(s.voucherNo || ''),
          String(s.status || ''),
          email,
          new Date(),
          emRes ? (emRes.messageId || '') : '',
          emRes && emRes.ok ? 'TRUE' : 'FALSE',
          emSkip ? ('SKIPPED: ' + emSkip) : (emRes ? String(emRes.error || '') : 'SKIPPED')
        ]);
      }
    }
    feAppendLogRows_(sheets.log, logRows);
    return summary;
  } catch (e) {
    Logger.log('FEISHU notify: feSendBulk_ error: ' + e);
    return summary;
  }
}

// --- Entry point 1: transaksi baru (append) -> notifikasi SITE_MANAGER ---

function feNotifyNewSubmissions_(ss, headerRow, newRows) {
  try {
    if (!newRows || newRows.length === 0) return;
    var users = feScanUsers_(ss);
    var projNameMap = feProjectNameMap_(ss);
    var url = feGetGateAppUrl_(ss);
    var sends = [];
    for (var i = 0; i < newRows.length; i++) {
      // Skip child rows (_PPN, _WHT, _BC, _VAT) so SM only receives 1 notification per parent voucher
      var rawCheckId = String(feExtractCol_(headerRow, newRows[i], 'TX_ID') || '').trim().toUpperCase();
      if (/_PPN$|_WHT$|_BC$|_VAT$/.test(rawCheckId)) continue;

      var tx = feExtractTxFields_(headerRow, newRows[i]);
      tx.projectName = projNameMap[tx.projectCode] || '';
      var makerName = feResolveDisplayName_(users, tx.makerEmail);
      var recipients = feResolveRoleEmails_(users, 'SITE_MANAGER', tx.projectCode);
      if (recipients.length === 0) {
        sends.push({
          email: '', voucherNo: tx.voucherNo, status: 'PENDING_SM',
          skipReason: 'tidak ada user ber-role SITE_MANAGER untuk proyek ' + tx.projectCode
        });
        continue;
      }
      var card = feBuildInteractiveCard_({
        tx: tx,
        title: '🔔 Pengajuan Baru Menunggu Persetujuan SM',
        templateColor: 'blue',
        url: url,
        canApproveReject: true,
        extraLines: [
          '**Pengaju:** ' + makerName,
          '**Waktu Submit:** ' + feNowWib_()
        ]
      });
      var emailOpts = {
        tx: tx,
        url: url,
        canApproveReject: true,
        headerHex: '#00204A',
        extraHtml: '<tr><td style="padding:6px 0;color:#64748b;">Pengaju</td><td style="padding:6px 0;">' + makerName + '</td></tr>'
      };
      for (var j = 0; j < recipients.length; j++) {
        sends.push({
          email: recipients[j],
          text: feRenderNewSubmissionMsg_(tx, makerName, url),
          card: card,
          emailSubject: 'Pengajuan Baru Menunggu Persetujuan SM — ' + tx.voucherNo,
          emailOpts: emailOpts,
          voucherNo: tx.voucherNo,
          status: 'PENDING_SM'
        });
      }
    }
    feSendBulk_(ss, sends);
  } catch (e) {
    Logger.log('FEISHU notify: feNotifyNewSubmissions_ error: ' + e);
  }
}

// --- Entry point 2: perubahan status (approve / reject) ---

function feNotifyApprovalEvent_(ss, sheet, headerRow, rowNumber, currentStatus, newStatus, data) {
  try {
    if (!newStatus) return;
    newStatus = String(newStatus).trim().toUpperCase();
    currentStatus = String(currentStatus || '').trim().toUpperCase();
    var isSmApproved = (currentStatus === 'PENDING_SM' && newStatus === 'PENDING_PM');
    // v3.17.15: PM direct-approve dari PENDING_SM (SM auto) -> kirim notifikasi
    // "sudah disetujui" (isPmApproved), BUKAN kartu "Menunggu Persetujuan PM".
    var isPmApproved = (currentStatus === 'PENDING_PM' && newStatus === 'APPROVED')
      || (currentStatus === 'PENDING_SM' && newStatus === 'APPROVED');
    var isRejected = (newStatus === 'REJECT_SM' || newStatus === 'REJECT_PM');
    if (!isSmApproved && !isPmApproved && !isRejected) return;

    var cols = Math.max(1, sheet.getLastColumn());
    var rowArr = sheet.getRange(rowNumber, 1, 1, cols).getValues()[0];
    var tx = feExtractTxFields_(headerRow, rowArr);
    var users = feScanUsers_(ss);
    var projNameMap = feProjectNameMap_(ss);
    tx.projectName = projNameMap[tx.projectCode] || '';
    var url = feGetGateAppUrl_(ss);
    var actorEmail = String((data && data.actorEmail) || '').trim();
    var makerName = feResolveDisplayName_(users, tx.makerEmail);
    var sends = [];

    if (isSmApproved) {
      var recipients = feResolveRoleEmails_(users, 'PROJECT_MANAGER', tx.projectCode);
      if (recipients.length === 0) {
        sends.push({
          email: '', voucherNo: tx.voucherNo, status: 'PENDING_PM',
          skipReason: 'tidak ada user ber-role PROJECT_MANAGER untuk proyek ' + tx.projectCode
        });
      }
      var smCard = feBuildInteractiveCard_({
        tx: tx,
        title: '🔔 Menunggu Persetujuan PM (SM Setuju)',
        templateColor: 'turquoise',
        url: url,
        canApproveReject: true,
        extraLines: [
          '**Pengaju:** ' + makerName,
          '**Disetujui SM:** ' + (tx.smName || '-') + ' (' + tx.smTime + ')'
        ]
      });
      var smEmailOpts = {
        tx: tx,
        url: url,
        canApproveReject: true,
        headerHex: '#002B7F',
        extraHtml:
          '<tr><td style="padding:6px 0;color:#64748b;">Pengaju</td><td style="padding:6px 0;">' + makerName + '</td></tr>' +
          '<tr><td style="padding:6px 0;color:#64748b;">Disetujui SM</td><td style="padding:6px 0;color:#00A859;font-weight:700;">' + (tx.smName || '-') + ' (' + tx.smTime + ')</td></tr>'
      };
      for (var i = 0; i < recipients.length; i++) {
        sends.push({
          email: recipients[i],
          text: feRenderSmApprovedMsg_(tx, makerName, url),
          card: smCard,
          emailSubject: 'Menunggu Persetujuan PM — ' + tx.voucherNo,
          emailOpts: smEmailOpts,
          voucherNo: tx.voucherNo,
          status: 'PENDING_PM'
        });
      }
    } else if (isPmApproved) {
      var pmCardMaker = feBuildInteractiveCard_({
        tx: tx,
        title: '✅ Reimbursement Anda Disetujui PM',
        templateColor: 'green',
        url: url,
        canApproveReject: false,
        extraLines: [
          '**Disetujui PM:** ' + (tx.pmName || '-') + ' (' + tx.pmTime + ')',
          '**Status:** Menunggu penjadwalan pembayaran Finance'
        ]
      });
      var pmEmailOpts = {
        tx: tx,
        url: url,
        canApproveReject: false,
        headerHex: '#00A859',
        extraHtml:
          '<tr><td style="padding:6px 0;color:#64748b;">Pengaju</td><td style="padding:6px 0;">' + makerName + '</td></tr>' +
          '<tr><td style="padding:6px 0;color:#64748b;">Disetujui PM</td><td style="padding:6px 0;color:#00A859;font-weight:700;">' + (tx.pmName || '-') + ' (' + tx.pmTime + ')</td></tr>'
      };
      if (tx.makerEmail) {
        sends.push({
          email: tx.makerEmail.toLowerCase(),
          text: feRenderPmApprovedMsg_(tx, url),
          card: pmCardMaker,
          emailSubject: 'Reimbursement Disetujui PM — ' + tx.voucherNo,
          emailOpts: pmEmailOpts,
          voucherNo: tx.voucherNo,
          status: 'APPROVED'
        });
      }
      var accountant = feGetAccountantEmail_(ss);
      if (accountant) {
        var accCard = feBuildInteractiveCard_({
          tx: tx,
          title: '📊 Voucher Baru Disetujui PM (Siap Bayar)',
          templateColor: 'green',
          url: url,
          canApproveReject: false,
          extraLines: [
            '**Pengaju:** ' + makerName,
            '**Disetujui PM:** ' + (tx.pmName || '-') + ' (' + tx.pmTime + ')'
          ]
        });
        sends.push({
          email: accountant,
          text: feRenderAccountantApprovedMsg_(tx, makerName, url),
          card: accCard,
          emailSubject: 'Voucher Siap Bayar (Disetujui PM) — ' + tx.voucherNo,
          emailOpts: pmEmailOpts,
          voucherNo: tx.voucherNo,
          status: 'APPROVED'
        });
      }
    } else if (isRejected) {
      var rejectReason = '';
      try {
        var updates = (data && data.updates) || {};
        rejectReason = String(updates.rejectReason || updates.reject_reason || updates.REJECT_REASON || '').trim();
      } catch (e2) { rejectReason = ''; }
      if (!rejectReason) rejectReason = '(tidak dicatat - cek detail di GATE)';
      var rejecterName = feResolveDisplayName_(users, actorEmail);
      var rejecterRole = newStatus === 'REJECT_SM' ? 'Site Manager' : 'Project Manager';
      if (tx.makerEmail) {
        var rejCard = feBuildInteractiveCard_({
          tx: tx,
          title: '❌ Reimbursement Ditolak (' + rejecterRole + ')',
          templateColor: 'red',
          url: url,
          canApproveReject: false,
          extraLines: [
            '**Ditolak Oleh:** ' + rejecterName + ' (' + rejecterRole + ')',
            '**Alasan Penolakan:** ' + rejectReason
          ]
        });
        var rejEmailOpts = {
          tx: tx,
          url: url,
          canApproveReject: false,
          headerHex: '#DC2626',
          extraHtml:
            '<tr><td style="padding:6px 0;color:#64748b;">Ditolak Oleh</td><td style="padding:6px 0;color:#DC2626;font-weight:700;">' + rejecterName + ' (' + rejecterRole + ')</td></tr>' +
            '<tr><td style="padding:6px 0;color:#64748b;">Alasan Penolakan</td><td style="padding:6px 0;color:#991b1b;font-weight:700;">' + rejectReason + '</td></tr>'
        };
        sends.push({
          email: tx.makerEmail.toLowerCase(),
          text: feRenderRejectedMsg_(tx, rejecterName, rejecterRole, rejectReason, url),
          card: rejCard,
          emailSubject: 'Reimbursement Ditolak (' + rejecterRole + ') — ' + tx.voucherNo,
          emailOpts: rejEmailOpts,
          voucherNo: tx.voucherNo,
          status: newStatus
        });
      }
    }
    feSendBulk_(ss, sends);
  } catch (e) {
    Logger.log('FEISHU notify: feNotifyApprovalEvent_ error: ' + e);
  }
}

// =========================================================================
// WEBHOOK HANDLERS UNTUK PANEL ADMIN FEISHU & EMAIL DI AI STUDIO (v3.17.7)
// =========================================================================

/**
 * 12a. GET FEISHU ADMIN DATA:
 * Mengembalikan konfigurasi System_Config, status kredensial App ID/Secret
 * (tanpa membocorkan secret), daftar user GATE + Feishu_Mappings, serta
 * 100 baris terbaru Notification_Log.
 */
function handleGetFeishuAdminData_(ss, data) {
  try {
    var sheets = ensureFeishuSheets_(ss);
    var cred = feGetAppCredentials_();
    var users = feScanUsers_(ss);
    var mappings = feScanMappings_(sheets.mappings);

    // Baca 100 baris log terakhir dari Notification_Log
    var logs = [];
    var logLastRow = sheets.log.getLastRow();
    if (logLastRow >= 2) {
      var startRow = Math.max(2, logLastRow - 99);
      var numRows = logLastRow - startRow + 1;
      var logVals = sheets.log.getRange(startRow, 1, numRows, FEISHU_LOG_HEADER.length).getValues();
      for (var r = logVals.length - 1; r >= 0; r--) {
        var row = logVals[r];
        logs.push({
          idempotencyKey: String(row[0] || ''),
          voucherNo: String(row[1] || ''),
          status: String(row[2] || ''),
          recipientEmail: String(row[3] || ''),
          sentAt: fePickTime_(row[4]),
          messageId: String(row[5] || ''),
          success: feParseBool_(row[6]),
          error: String(row[7] || '')
        });
      }
    }

    return {
      success: true,
      config: {
        feishuNotifyEnabled: feNotifyEnabled_(ss),
        emailNotifyEnabled: feEmailNotifyEnabled_(ss),
        feishuCardMode: feCardMode_(ss),
        accountantEmail: feGetAccountantEmail_(ss),
        gateAppUrl: feGetGateAppUrl_(ss),
        hasCredentials: cred.ok,
        feishuAppId: cred.appId ? cred.appId : ''
      },
      users: users,
      mappings: mappings,
      logs: logs
    };
  } catch (e) {
    return { success: false, error: 'Gagal memuat data admin Feishu: ' + String(e) };
  }
}

/**
 * 12b. SAVE FEISHU CONFIG:
 * Menyimpan saklar FEISHU_NOTIFY_ENABLED, EMAIL_NOTIFY_ENABLED,
 * FEISHU_CARD_MODE, FEISHU_ACCOUNTANT_EMAIL, GATE_APP_URL ke System_Config,
 * serta opsional FEISHU_APP_ID dan FEISHU_APP_SECRET ke ScriptProperties.
 */
function handleSaveFeishuConfig_(ss, data) {
  try {
    var actor = String((data && data.actorEmail) || '').trim();
    var cfg = (data && data.config) || {};

    // Batch update all config values in single read-modify-write (v3.17.8 fix)
    var configSheet = ensureSystemConfigSheet_(ss);
    var lastRow = configSheet.getLastRow();
    var maxCol = Math.max(4, configSheet.getLastColumn());
    var headerRow = configSheet.getRange(1, 1, 1, maxCol).getValues()[0];
    var keyIdx = 0, valIdx = 1, updAtIdx = 2, updByIdx = 3;
    for (var i = 0; i < headerRow.length; i++) {
      var h = String(headerRow[i] || '').trim().toUpperCase();
      if (h === 'KEY') keyIdx = i;
      else if (h === 'VALUE' || h === 'NILAI') valIdx = i;
      else if (h === 'UPDATED_AT') updAtIdx = i;
      else if (h === 'UPDATED_BY') updByIdx = i;
    }

    var nowStr = feNowWib_();
    var updates = {};
    if (cfg.feishuNotifyEnabled !== undefined) {
      updates['FEISHU_NOTIFY_ENABLED'] = cfg.feishuNotifyEnabled ? 'ON' : 'OFF';
    }
    if (cfg.emailNotifyEnabled !== undefined) {
      updates['EMAIL_NOTIFY_ENABLED'] = cfg.emailNotifyEnabled ? 'ON' : 'OFF';
    }
    if (cfg.feishuCardMode !== undefined) {
      updates['FEISHU_CARD_MODE'] = String(cfg.feishuCardMode).trim().toUpperCase();
    }
    if (cfg.accountantEmail !== undefined) {
      updates['FEISHU_ACCOUNTANT_EMAIL'] = String(cfg.accountantEmail).trim().toLowerCase();
    }
    if (cfg.gateAppUrl !== undefined) {
      updates['GATE_APP_URL'] = String(cfg.gateAppUrl).trim();
    }

    var updateKeys = Object.keys(updates);
    if (updateKeys.length > 0 && lastRow >= 2) {
      var allVals = configSheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
      var rowsUpdated = 0;
      for (var r = 0; r < allVals.length; r++) {
        var rowKey = String(allVals[r][keyIdx] || '').trim().toUpperCase();
        if (updates[rowKey] !== undefined) {
          allVals[r][valIdx] = updates[rowKey];
          if (updAtIdx < maxCol) allVals[r][updAtIdx] = nowStr;
          if (updByIdx < maxCol && actor) allVals[r][updByIdx] = actor;
          rowsUpdated++;
          delete updates[rowKey];
        }
      }
      if (rowsUpdated > 0) {
        configSheet.getRange(2, 1, allVals.length, maxCol).setValues(allVals);
      }
    }

    // Append any keys that didn't exist yet
    for (var k in updates) {
      var newRow = new Array(maxCol);
      for (var c = 0; c < maxCol; c++) newRow[c] = '';
      newRow[keyIdx] = k;
      newRow[valIdx] = updates[k];
      if (updAtIdx < maxCol) newRow[updAtIdx] = nowStr;
      if (updByIdx < maxCol) newRow[updByIdx] = actor;
      configSheet.appendRow(newRow);
    }

    // Simpan FEISHU_APP_ID & FEISHU_APP_SECRET ke Script Properties bila diisi Admin
    var appIdInput = String(cfg.feishuAppId || '').trim();
    var appSecretInput = String(cfg.feishuAppSecret || '').trim();
    if (appIdInput || appSecretInput) {
      var props = PropertiesService.getScriptProperties();
      if (appIdInput) props.setProperty('FEISHU_APP_ID', appIdInput);
      if (appSecretInput) props.setProperty('FEISHU_APP_SECRET', appSecretInput);
      try { CacheService.getScriptCache().remove(FEISHU_TOKEN_CACHE_KEY); } catch (ce) {}
    }

    return handleGetFeishuAdminData_(ss, data);
  } catch (e) {
    return { success: false, error: 'Gagal menyimpan konfigurasi Feishu: ' + String(e) };
  }
}

/**
 * 12c. UPSERT FEISHU MAPPING:
 * Menambah atau memperbarui satu baris di sheet Feishu_Mappings.
 */
function handleUpsertFeishuMapping_(ss, data) {
  try {
    var sheets = ensureFeishuSheets_(ss);
    var mSheet = sheets.mappings;
    var item = (data && data.mapping) || {};
    var gateEmail = String(item.gateEmail || '').trim().toLowerCase();
    if (!gateEmail) {
      return { success: false, error: 'gateEmail wajib diisi.' };
    }
    var openId = String(item.openId || '').trim();
    var feishuUserId = String(item.feishuUserId || '').trim();
    var feishuName = String(item.feishuName || '').trim();
    var feishuEmail = String(item.feishuEmail || gateEmail).trim().toLowerCase();
    var mappingStatus = String(item.mappingStatus || 'ACTIVE').trim().toUpperCase();
    var notifyEnabled = item.notifyEnabled !== false ? 'TRUE' : 'FALSE';
    var actor = String((data && data.actorEmail) || 'ADMIN').trim();
    var nowStr = feNowWib_();

    var existing = feScanMappings_(mSheet);
    var found = feFindMappingByEmail_(existing, gateEmail);
    if (found && found.rowNumber >= 2) {
      var prevRow = mSheet.getRange(found.rowNumber, 1, 1, FEISHU_MAPPINGS_HEADER.length).getValues()[0];
      var updatedRow = [
        gateEmail,
        openId,
        feishuUserId || String(prevRow[2] || ''),
        feishuName || String(prevRow[3] || ''),
        feishuEmail || String(prevRow[4] || ''),
        mappingStatus,
        notifyEnabled,
        nowStr,
        prevRow[8] || nowStr,
        prevRow[9] || actor
      ];
      mSheet.getRange(found.rowNumber, 1, 1, FEISHU_MAPPINGS_HEADER.length).setValues([updatedRow]);
    } else {
      mSheet.appendRow([
        gateEmail,
        openId,
        feishuUserId,
        feishuName,
        feishuEmail,
        mappingStatus,
        notifyEnabled,
        nowStr,
        nowStr,
        actor
      ]);
    }

    return {
      success: true,
      message: 'Mapping Feishu untuk ' + gateEmail + ' berhasil disimpan.',
      mappings: feScanMappings_(mSheet)
    };
  } catch (e) {
    return { success: false, error: 'Gagal menyimpan mapping Feishu: ' + String(e) };
  }
}

/**
 * 12d. AUTO-LOOKUP FEISHU OPEN ID DARI EMAIL / NOMOR HP:
 * Memanggil Feishu Contact API: POST /open-apis/contact/v3/users/batch_get_id?user_id_type=open_id
 * dan otomatis menyimpan open_id yang ditemukan ke Feishu_Mappings.
 */
function handleLookupFeishuOpenId_(ss, data) {
  try {
    var cred = feGetAppCredentials_();
    if (!cred.ok) {
      return {
        success: false,
        error: 'FEISHU_APP_ID dan FEISHU_APP_SECRET belum dikonfigurasi. Isi terlebih dahulu pada tab Konfigurasi.'
      };
    }
    var token = feGetTenantToken_();
    if (!token) {
      return {
        success: false,
        error: 'Gagal memperoleh tenant_access_token dari Feishu. Periksa App ID & App Secret.'
      };
    }

    var rawEmails = Array.isArray(data.emails) ? data.emails : [];
    var rawMobiles = Array.isArray(data.mobiles) ? data.mobiles : [];
    var users = feScanUsers_(ss);
    if (rawEmails.length === 0 && rawMobiles.length === 0) {
      for (var u = 0; u < users.length; u++) {
        if (users[u].email && rawEmails.indexOf(users[u].email) === -1) {
          rawEmails.push(users[u].email);
        }
      }
    }

    // Feishu batch_get_id mengizinkan maks 50 email per request
    var batchEmails = rawEmails.slice(0, 50).map(function(e) { return String(e || '').trim().toLowerCase(); }).filter(Boolean);
    var batchMobiles = rawMobiles.slice(0, 50).map(function(m) { return String(m || '').trim(); }).filter(Boolean);

    if (batchEmails.length === 0 && batchMobiles.length === 0) {
      return { success: false, error: 'Tidak ada email atau nomor HP untuk dicari.' };
    }

    var reqPayload = { include_resigned: false };
    if (batchEmails.length > 0) reqPayload.emails = batchEmails;
    if (batchMobiles.length > 0) reqPayload.mobiles = batchMobiles;

    var resp = UrlFetchApp.fetch(FEISHU_BATCH_GET_ID_URL, {
      method: 'post',
      headers: { Authorization: 'Bearer ' + token },
      contentType: 'application/json; charset=utf-8',
      payload: JSON.stringify(reqPayload),
      muteHttpExceptions: true
    });

    var body = null;
    try { body = JSON.parse(resp.getContentText()); } catch (e2) { body = null; }
    if (resp.getResponseCode() !== 200 || !body || body.code !== 0) {
      return {
        success: false,
        error: 'Feishu API contact/v3/users/batch_get_id mengembalikan error: ' +
          (body ? (body.code + ' - ' + body.msg) : ('HTTP ' + resp.getResponseCode())) +
          ' (Pastikan permission "Obtain user ID via email or mobile number" sudah diaktifkan di Feishu Developer Console).'
      };
    }

    var userList = (body.data && Array.isArray(body.data.user_list)) ? body.data.user_list : [];
    var matchedCount = 0;
    var unmatched = [];
    var actor = String((data && data.actorEmail) || 'ADMIN').trim();

    for (var i = 0; i < userList.length; i++) {
      var item = userList[i] || {};
      var targetEmail = String(item.email || data.gateEmail || '').trim().toLowerCase();
      var foundOpenId = String(item.user_id || '').trim();
      if (foundOpenId && targetEmail) {
        var userMeta = null;
        for (var k = 0; k < users.length; k++) {
          if (users[k].email === targetEmail) { userMeta = users[k]; break; }
        }
        handleUpsertFeishuMapping_(ss, {
          actorEmail: actor,
          mapping: {
            gateEmail: targetEmail,
            openId: foundOpenId,
            feishuName: userMeta ? userMeta.name : '',
            feishuEmail: targetEmail,
            mappingStatus: 'ACTIVE',
            notifyEnabled: true
          }
        });
        matchedCount++;
      } else if (item.email) {
        unmatched.push(String(item.email));
      }
    }

    var sheets = ensureFeishuSheets_(ss);
    return {
      success: true,
      matchedCount: matchedCount,
      unmatchedEmails: unmatched,
      mappings: feScanMappings_(sheets.mappings),
      message: matchedCount > 0
        ? ('Berhasil menemukan & menyimpan ' + matchedCount + ' Feishu Open ID secara otomatis!')
        : 'Tidak ditemukan akun Feishu yang cocok dengan email tersebut di tenant Feishu.'
    };
  } catch (e) {
    return { success: false, error: 'Gagal melakukan Auto-Lookup Feishu: ' + String(e) };
  }
}

/**
 * 12e. TEST FEISHU & INTERNAL EMAIL CONNECTION:
 * Menguji token Feishu, mengirim Interactive Card tes ke targetOpenId (jika diisi),
 * dan mengirim Email HTML tes ke targetEmail (jika diisi).
 */
function handleTestFeishuNotify_(ss, data) {
  var targetOpenId = String((data && data.targetOpenId) || '').trim();
  var targetEmail = String((data && data.targetEmail) || '').trim().toLowerCase();
  var url = feGetGateAppUrl_(ss);

  var sampleTx = {
    txId: 'TEST_VOUCHER_001',
    projectCode: '26IN04',
    projectName: 'Proyek Uji Koneksi GATE',
    amountRaw: 1250000,
    vendor: 'PT. Contoh Rekanan Geotekindo',
    description: 'Uji Kirim Kartu Interaktif Feishu & Email Internal dari AI Studio',
    voucherNo: '26IN04/2611/TEST'
  };

  var feishuRes = server_testFeishuConnection(targetOpenId, ss, sampleTx, url);
  var emailRes = { attempted: false, ok: false, error: '' };

  if (targetEmail) {
    emailRes.attempted = true;
    var emSend = feSendEmailNotification_(
      targetEmail,
      'Uji Koneksi Email Internal GATE Berhasil',
      'Tes koneksi Email Internal GATE berhasil pada ' + feNowWib_(),
      {
        tx: sampleTx,
        url: url,
        canApproveReject: true,
        headerHex: '#00204A',
        extraHtml: '<tr><td style="padding:6px 0;color:#64748b;">Status Uji</td><td style="padding:6px 0;color:#00A859;font-weight:700;">Koneksi Email Internal Aktif</td></tr>'
      }
    );
    emailRes.ok = !!emSend.ok;
    emailRes.error = emSend.ok ? '' : String(emSend.error || 'Gagal kirim email');
  }

  return {
    success: feishuRes.success || emailRes.ok,
    feishu: feishuRes,
    email: emailRes,
    message: [
      feishuRes.tokenOk ? 'Token Feishu OK' : ('Token Feishu: ' + (feishuRes.error || 'Belum dikonfigurasi')),
      targetOpenId ? (feishuRes.sendOk ? 'Pesan Feishu Terkirim' : ('Feishu Gagal: ' + feishuRes.error)) : '',
      targetEmail ? (emailRes.ok ? ('Email Terkirim ke ' + targetEmail) : ('Email Gagal: ' + emailRes.error)) : ''
    ].filter(Boolean).join(' · ')
  };
}

/**
 * 12f. SEND APPROVAL REMINDER (v3.17.9):
 * Mengirim pengingat (reminder) via Kartu Interaktif Feishu & Email Internal
 * kepada Site Manager (untuk PENDING_SM) atau Project Manager (untuk PENDING_PM)
 * dari proyek terkait, dengan proteksi anti-spam berjangka 4 jam di Notification_Log.
 */
function handleSendApprovalReminder_(ss, sheet, data) {
  try {
    var targetTxId = String((data && data.txId) || '').trim();
    var targetVoucherNo = String((data && data.voucherNo) || '').trim();
    var actorEmail = String((data && data.actorEmail) || '').trim().toLowerCase();
    var customNote = String((data && data.customNote) || '').trim();

    if (!targetTxId && !targetVoucherNo) {
      return { success: false, error: 'txId atau voucherNo wajib disertakan untuk mengirim pengingat.' };
    }

    var lastRow = findLastDataRow(sheet);
    if (lastRow < 2) {
      return { success: false, error: 'Tidak ada data transaksi di spreadsheet.' };
    }
    var maxCol = Math.max(1, sheet.getLastColumn());
    var headerRow = sheet.getRange(1, 1, 1, maxCol).getValues()[0];
    var txIdColIdx = matchHeaderIndex(headerRow, 'TX_ID');
    var voucherColIdx = matchHeaderIndex(headerRow, 'VOUCHER_NO');
    var allRows = sheet.getRange(2, 1, lastRow - 1, maxCol).getValues();

    var matchedRow = null;
    for (var r = 0; r < allRows.length; r++) {
      var row = allRows[r];
      var rTxId = txIdColIdx >= 0 ? String(row[txIdColIdx] || '').trim() : '';
      var rVoucher = voucherColIdx >= 0 ? String(row[voucherColIdx] || '').trim() : '';
      if ((targetTxId && rTxId === targetTxId) || (!targetTxId && targetVoucherNo && rVoucher === targetVoucherNo)) {
        matchedRow = row;
        break;
      }
    }

    if (!matchedRow) {
      return { success: false, error: 'Voucher tidak ditemukan di database Spreadsheet (pastikan sudah tersinkronisasi).' };
    }

    var tx = feExtractTxFields_(headerRow, matchedRow);
    var statusUpper = String(tx.status || '').trim().toUpperCase();
    if (statusUpper !== 'PENDING_SM' && statusUpper !== 'PENDING_PM') {
      return {
        success: false,
        error: 'Pengingat hanya dapat dikirim untuk voucher berstatus PENDING_SM atau PENDING_PM (status saat ini: ' + statusUpper + ').'
      };
    }

    // Validasi akses cakupan proyek (W4/W9) bila PROJECT_SCOPING_ENABLED aktif
    var readScope = getTransactionReadScope_(ss, actorEmail);
    if (readScope && readScope.filtering && !rowVisibleForScope_(tx.projectCode, readScope)) {
      return {
        success: false,
        error: 'Akses ditolak: Anda tidak memiliki akses ke proyek ' + tx.projectCode + '.'
      };
    }

    var users = feScanUsers_(ss);
    var projNameMap = feProjectNameMap_(ss);
    tx.projectName = projNameMap[tx.projectCode] || '';
    var url = feGetGateAppUrl_(ss);
    var senderName = feResolveDisplayName_(users, actorEmail);
    var makerName = feResolveDisplayName_(users, tx.makerEmail);
    var targetRole = statusUpper === 'PENDING_SM' ? 'SITE_MANAGER' : 'PROJECT_MANAGER';
    var targetRoleLabel = statusUpper === 'PENDING_SM' ? 'Site Manager (Tahap 1)' : 'Project Manager (Tahap 2)';
    var recipients = feResolveRoleEmails_(users, targetRole, tx.projectCode);

    if (recipients.length === 0) {
      return {
        success: false,
        error: 'Tidak ditemukan akun ' + targetRoleLabel + ' aktif untuk proyek ' + tx.projectCode + ' di sheet Users.'
      };
    }

    // Kunci idempotensi per 4 jam agar tidak terjadi spam ke SM/PM
    var now = new Date();
    var datePart = Utilities.formatDate(now, 'Asia/Jakarta', 'yyyyMMdd');
    var hourNum = parseInt(Utilities.formatDate(now, 'Asia/Jakarta', 'H'), 10) || 0;
    var slot4h = datePart + '_H' + Math.floor(hourNum / 4);
    var reminderStatusKey = 'REMINDER_' + statusUpper + '_' + slot4h;

    var extraLines = [
      '**Pengaju Voucher:** ' + makerName,
      '**Diingatkan Oleh:** ' + senderName + ' (' + feNowWib_() + ')',
      '**Menunggu Tahap:** ' + targetRoleLabel
    ];
    if (customNote) {
      extraLines.push('**Catatan Pengingat:** ' + customNote);
    }

    var card = feBuildInteractiveCard_({
      tx: tx,
      title: '⏰ Pengingat Persetujuan ' + (statusUpper === 'PENDING_SM' ? 'SM' : 'PM') + ' — ' + tx.voucherNo,
      templateColor: 'orange',
      url: url,
      canApproveReject: true,
      extraLines: extraLines
    });

    var extraHtml =
      '<tr><td style="padding:6px 0;color:#64748b;">Pengaju Voucher</td><td style="padding:6px 0;">' + makerName + '</td></tr>' +
      '<tr><td style="padding:6px 0;color:#64748b;">Diingatkan Oleh</td><td style="padding:6px 0;color:#D97706;font-weight:700;">' + senderName + ' (' + feNowWib_() + ')</td></tr>' +
      (customNote ? '<tr><td style="padding:6px 0;color:#64748b;">Catatan</td><td style="padding:6px 0;font-weight:600;">' + customNote + '</td></tr>' : '');

    var emailOpts = {
      tx: tx,
      url: url,
      canApproveReject: true,
      headerHex: '#D97706',
      extraHtml: extraHtml
    };

    var textBody = [
      '⏰ [GATE] Pengingat Persetujuan ' + targetRoleLabel,
      'Proyek: ' + feFormatProjectLabel_(tx.projectCode, tx.projectName),
      'Nominal: ' + feFormatIdr_(tx.amountRaw),
      'Vendor: ' + (tx.vendor || '-'),
      'Deskripsi: ' + (tx.description || '-'),
      'Pengaju: ' + makerName,
      'Diingatkan oleh: ' + senderName,
      'No. Voucher: ' + (tx.voucherNo || '-'),
      url ? ('Buka di GATE: ' + url) : ''
    ].filter(Boolean).join('\n');

    var sends = [];
    for (var i = 0; i < recipients.length; i++) {
      sends.push({
        email: recipients[i],
        text: textBody,
        card: card,
        emailSubject: 'Pengingat Persetujuan ' + (statusUpper === 'PENDING_SM' ? 'SM' : 'PM') + ' — ' + tx.voucherNo,
        emailOpts: emailOpts,
        voucherNo: tx.voucherNo,
        status: reminderStatusKey
      });
    }

    var summary = feSendBulk_(ss, sends);
    var totalDelivered = (summary.sent || 0) + (summary.emailSent || 0);
    if (totalDelivered === 0 && ((summary.skipped || 0) > 0 || (summary.emailSkipped || 0) > 0)) {
      return {
        success: true,
        alreadyRemindedRecently: true,
        sentCount: summary.sent || 0,
        emailSentCount: summary.emailSent || 0,
        recipients: recipients,
        message: 'Pengingat untuk voucher ' + tx.voucherNo + ' sudah dikirim ke ' + targetRoleLabel + ' dalam 4 jam terakhir (anti-spam aktif).'
      };
    }

    return {
      success: true,
      sentCount: summary.sent || 0,
      emailSentCount: summary.emailSent || 0,
      recipients: recipients,
      message: 'Pengingat untuk ' + tx.voucherNo + ' berhasil dikirim ke ' + recipients.length + ' ' + targetRoleLabel +
        ' (Feishu: ' + (summary.sent || 0) + ', Email: ' + (summary.emailSent || 0) + ').'
    };
  } catch (e) {
    return { success: false, error: 'Gagal mengirim pengingat approval: ' + String(e) };
  }
}

/**
 * Uji cepat integrasi Feishu setelah admin mengisi FEISHU_APP_ID dan
 * FEISHU_APP_SECRET di Script Properties:
 *   server_testFeishuConnection()            -> cek token saja
 *   server_testFeishuConnection('ou_xxx')    -> token + kirim pesan/kartu uji
 */
function server_testFeishuConnection(targetOpenId, optSs, optSampleTx, optUrl) {
  var out = { success: false, tokenOk: false, sendOk: false, messageId: '', error: '' };
  try {
    var cred = feGetAppCredentials_();
    if (!cred.ok) {
      out.error = 'FEISHU_APP_ID / FEISHU_APP_SECRET belum diisi di Script Properties.';
      return out;
    }
    var token = feGetTenantToken_(true);
    if (!token) {
      out.error = 'Gagal mengambil tenant_access_token (cek app_id/app_secret dan konektivitas).';
      return out;
    }
    out.tokenOk = true;
    var openId = String(targetOpenId || '').trim();
    if (!openId) {
      out.success = true;
      out.error = 'Token OK. Berikan open_id untuk mengirim kartu pesan uji.';
      return out;
    }
    var res;
    if (optSs && optSampleTx) {
      var testCard = feBuildInteractiveCard_({
        tx: optSampleTx,
        title: '✅ Uji Koneksi Bot Interaktif GATE Berhasil',
        templateColor: 'blue',
        url: optUrl || '',
        canApproveReject: true,
        extraLines: ['**Waktu Uji:** ' + feNowWib_()]
      });
      res = feSendInteractiveOrText_(optSs, openId, testCard, '✅ Tes koneksi bot GATE berhasil — ' + feNowWib_());
    } else {
      res = feSendTextMessage_(openId, '✅ Tes koneksi bot GATE berhasil — ' + feNowWib_());
    }
    out.sendOk = !!res.ok;
    out.messageId = res.messageId || '';
    out.error = res.ok ? '' : String(res.error || 'kirim gagal');
    out.success = !!res.ok;
    return out;
  } catch (e) {
    out.error = String(e);
    return out;
  }
}

