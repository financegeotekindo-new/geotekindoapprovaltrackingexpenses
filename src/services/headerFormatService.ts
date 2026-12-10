// Service for Super Admin to inspect, standardize headers, and apply column formats
// to Google Sheets tabs 'db' and 'Users' WITHOUT overwriting or shifting existing data.
// Strict compliance: matches existing columns by content/aliases first, preserves existing column positions (e.g. PIC at Column M stays at M),
// preserves custom fields, and uses empty/end columns only for truly missing standard fields.

import { CONTAINER_SPREADSHEET_ID } from './sheetInspector';
import { getAccessToken, clearSharedDriveSession } from './auth';
import { getWebhookUrl, getWebhookAuthKey, getActorEmail } from './autoSyncService';
import { getSessionTokenForWebhook } from './sessionService';
import { notifySessionExpired } from './sessionExpiredNotifier';
import { assertCanonicalWebhookUrl } from '../config/webhookConfig';

export type ColumnFormatType = 'DATE' | 'TEXT' | 'NUMBER' | 'CURRENCY' | 'DATE_TIME';

export interface StandardFieldDefinition {
  key: string;
  standardTitle: string;
  aliases: string[];
  formatType: ColumnFormatType;
  numberFormatPattern?: string;
  description: string;
  isRequired: boolean;
}

export interface ColumnDefinition {
  index: number;
  letter: string;
  key: string;
  standardTitle: string;
  currentTitle?: string;
  formatType: ColumnFormatType;
  numberFormatPattern?: string;
  description: string;
  isRequired: boolean;
  status: 'MATCH' | 'TITLE_UPDATE' | 'NEW_COLUMN' | 'CUSTOM_FIELD';
}

export interface SheetSetupReport {
  sheetTitle: string;
  sheetId: number;
  exists: boolean;
  totalRows: number;
  dataRowCount: number;
  columns: ColumnDefinition[];
  customColumns: ColumnDefinition[];
}

export interface OverallSetupAudit {
  spreadsheetId: string;
  connected: boolean;
  dbReport: SheetSetupReport;
  usersReport: SheetSetupReport;
  lastChecked: string;
}

export function columnToLetter(colIndex: number): string {
  let temp = 0;
  let letter = '';
  let col = colIndex + 1;
  while (col > 0) {
    temp = (col - 1) % 26;
    letter = String.fromCharCode(65 + temp) + letter;
    col = Math.floor((col - temp - 1) / 26);
  }
  return letter;
}

// 1. Standard Definitions for 'db' sheet (Front-End Transaction Schema)
export const DB_STANDARD_FIELDS: StandardFieldDefinition[] = [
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
    key: 'WHT_TAX_NAME',
    standardTitle: 'WHT_TAX_NAME',
    aliases: [
      'WHT_TAX_NAME', 'WHTTAXNAME', 'WHT_ARTICLE', 'PPH_NAME', 'TAX_NAME_PPH'
    ],
    formatType: 'TEXT',
    description: 'v3.17.18: Nama pasal PPh persist (mis. "PPh 23") — disimpan agar voucher print & modal tidak lagi menebak pasal dari rasio. Kolom baru hanya ditambahkan di posisi paling belakang bila belum ada.',
    isRequired: false
  }
];

// 2. Standard Definitions for 'Users' sheet (Front-End User & Access Schema)
export const USERS_STANDARD_FIELDS: StandardFieldDefinition[] = [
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

/**
 * Intelligent Column Alignment & Layout Builder:
 * Matches existing columns by exact title, alias, or keyword match.
 * Preserves the exact column positions where headers already live (e.g. PIC at Column M stays at M!).
 * Preserves custom / unrecognized columns so no user data is ever overwritten or lost.
 * Finds empty column slots or appends to the end ONLY for missing standard fields.
 */
export function matchAndBuildColumnLayout(
  existingHeaders: string[],
  standardDefs: StandardFieldDefinition[]
): ColumnDefinition[] {
  const result: ColumnDefinition[] = [];
  const assignedColIndices = new Set<number>();
  const usedStandardKeys = new Set<string>();

  const normalize = (s: string) =>
    s
      .trim()
      .toUpperCase()
      .replace(/[\s\-_/.]+/g, '_');

  // PASS 1: Inspect existing non-empty columns and dynamically match to standard fields
  for (let c = 0; c < existingHeaders.length; c++) {
    const rawTitle = (existingHeaders[c] || '').trim();
    if (!rawTitle) continue;

    const norm = normalize(rawTitle);

    // 1. Check exact key or standardTitle
    let matchedStd = standardDefs.find(
      std => !usedStandardKeys.has(std.key) && (normalize(std.key) === norm || normalize(std.standardTitle) === norm)
    );

    // 2. Check exact alias match
    if (!matchedStd) {
      matchedStd = standardDefs.find(
        std => !usedStandardKeys.has(std.key) && std.aliases.some(a => normalize(a) === norm)
      );
    }

    // 3. Check partial / substring match
    if (!matchedStd) {
      matchedStd = standardDefs.find(
        std =>
          !usedStandardKeys.has(std.key) &&
          std.aliases.some(a => {
            const normA = normalize(a);
            return norm === normA || norm.includes(normA) || (normA.length >= 4 && normA.includes(norm));
          })
      );
    }

    if (matchedStd) {
      usedStandardKeys.add(matchedStd.key);
      assignedColIndices.add(c);
      const isTitleIdentical = rawTitle.toUpperCase() === matchedStd.standardTitle.toUpperCase();
      result.push({
        index: c,
        letter: columnToLetter(c),
        key: matchedStd.key,
        standardTitle: matchedStd.standardTitle,
        currentTitle: rawTitle,
        formatType: matchedStd.formatType,
        numberFormatPattern: matchedStd.numberFormatPattern,
        description: matchedStd.description,
        isRequired: matchedStd.isRequired,
        status: isTitleIdentical ? 'MATCH' : 'TITLE_UPDATE'
      });
    } else {
      // It's a custom / user-defined column already in the spreadsheet!
      // NEVER overwrite it! Keep its exact title and place intact.
      assignedColIndices.add(c);
      result.push({
        index: c,
        letter: columnToLetter(c),
        key: `CUSTOM_${c}_${norm}`,
        standardTitle: rawTitle, // Keep existing title!
        currentTitle: rawTitle,
        formatType: 'TEXT',
        description: 'Kolom kustom yang ada di spreadsheet (posisi & data dipertahankan utuh)',
        isRequired: false,
        status: 'CUSTOM_FIELD'
      });
    }
  }

  // PASS 2: Missing standard fields:
  // "selalu pakai dulu yang ada dan cocokan, jika butuh tambahan pakai kolom yang kemungkinan kosong atau tidak ada header kolom!"
  const missingDefs = standardDefs.filter(std => !usedStandardKeys.has(std.key));

  let emptySearchIdx = 0;
  let nextAppendIdx = Math.max(existingHeaders.length, 0);

  for (const std of missingDefs) {
    // Find first empty slot in existingHeaders that isn't assigned
    let targetIdx = -1;
    while (emptySearchIdx < existingHeaders.length) {
      if (!existingHeaders[emptySearchIdx] && !assignedColIndices.has(emptySearchIdx)) {
        targetIdx = emptySearchIdx;
        emptySearchIdx++;
        break;
      }
      emptySearchIdx++;
    }

    if (targetIdx === -1) {
      // No empty slot found inside existing headers, append to the next available column at the end
      while (assignedColIndices.has(nextAppendIdx)) {
        nextAppendIdx++;
      }
      targetIdx = nextAppendIdx;
      nextAppendIdx++;
    }

    assignedColIndices.add(targetIdx);
    usedStandardKeys.add(std.key);

    result.push({
      index: targetIdx,
      letter: columnToLetter(targetIdx),
      key: std.key,
      standardTitle: std.standardTitle,
      currentTitle: existingHeaders[targetIdx] || '(Kosong)',
      formatType: std.formatType,
      numberFormatPattern: std.numberFormatPattern,
      description: std.description,
      isRequired: std.isRequired,
      status: 'NEW_COLUMN'
    });
  }

  // Sort by index ascending (Column A, B, C, D...)
  result.sort((a, b) => a.index - b.index);
  return result;
}

/**
 * Inspects both 'db' and 'Users' tabs in Google Sheets, compares headers against front-end standards,
 * and reports differences dynamically based on actual spreadsheet layout.
 */
export async function inspectSheetsHeaderSetup(
  customSpreadsheetId?: string,
  explicitToken?: string | null
): Promise<OverallSetupAudit> {
  const token = explicitToken || (await getAccessToken());
  const ssId = customSpreadsheetId || CONTAINER_SPREADSHEET_ID;

  // Webhook fallback: reads sheet headers and structure directly without requiring Google OAuth token
  const inspectViaWebhook = async (): Promise<OverallSetupAudit> => {
    const url = getWebhookUrl();
    const authKey = getWebhookAuthKey();
    if (!url) {
      throw new Error('Sesi Google OAuth kedaluwarsa dan URL Webhook belum terpasang. Data utama tetap aman.');
    }

    // v3.15.10: prefer the dedicated server-side audit action when the
    // deployed webhook supports it — one round trip, exact column indices.
    // Older deployments (unknown action) fall through to read_sheet below.
    try {
      const inspectRes = await fetch(assertCanonicalWebhookUrl(url), {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'inspect_header_setup',
          authKey,
          actorEmail: getActorEmail(),
          _ts: Date.now()
        })
      });
      if (inspectRes.ok) {
        const inspectData = await inspectRes.json();
        if (inspectData && inspectData.success && inspectData.dbReport && inspectData.usersReport) {
          return {
            spreadsheetId: inspectData.spreadsheetId || ssId,
            connected: true,
            dbReport: inspectData.dbReport,
            usersReport: inspectData.usersReport,
            lastChecked:
              inspectData.lastChecked ||
              new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
          };
        }
      }
    } catch (e) {
      // Fall through to the read_sheet fallback below.
    }

    const fetchSheetData = async (sheetName: string, standardDefs: StandardFieldDefinition[]): Promise<SheetSetupReport> => {
      try {
        const res = await fetch(url, {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'read_sheet', sheetName, authKey, actorEmail: getActorEmail(), _ts: Date.now() })
        });
        if (!res.ok) {
          throw new Error(`Webhook error (${res.status})`);
        }
        const data = await res.json();
        if (!data.success && (data.error?.includes('tidak ditemukan') || !data.headers)) {
          const emptyLayout = standardDefs.map((std, idx) => ({
            index: idx,
            letter: columnToLetter(idx),
            key: std.key,
            standardTitle: std.standardTitle,
            currentTitle: '',
            formatType: std.formatType,
            numberFormatPattern: std.numberFormatPattern,
            description: std.description,
            isRequired: std.isRequired,
            status: 'NEW_COLUMN' as const
          }));
          return {
            sheetTitle: sheetName,
            sheetId: 0,
            exists: false,
            totalRows: 0,
            dataRowCount: 0,
            columns: emptyLayout,
            customColumns: []
          };
        }

        const rawHeaderRow = (data.headers || []).map((h: any) => String(h || '').trim());
        const dataRowCount = data.count || (Array.isArray(data.rows) ? data.rows.length : 0);
        const totalRows = dataRowCount + 1;

        const allColumns = matchAndBuildColumnLayout(rawHeaderRow, standardDefs);
        const standardColumns = allColumns.filter(c => c.status !== 'CUSTOM_FIELD');
        const customColumns = allColumns.filter(c => c.status === 'CUSTOM_FIELD');

        return {
          sheetTitle: sheetName,
          sheetId: 0,
          exists: true,
          totalRows,
          dataRowCount,
          columns: standardColumns,
          customColumns
        };
      } catch (err: any) {
        throw new Error(`Gagal membaca tab '${sheetName}' via Webhook: ${err.message || ''}`);
      }
    };

    const [dbReport, usersReport] = await Promise.all([
      fetchSheetData('db', DB_STANDARD_FIELDS),
      fetchSheetData('Users', USERS_STANDARD_FIELDS)
    ]);

    return {
      spreadsheetId: ssId,
      connected: true,
      dbReport,
      usersReport,
      lastChecked: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };
  };

  if (!token) {
    if (getWebhookUrl()) {
      return await inspectViaWebhook();
    }
    throw new Error('Fitur inspeksi header ini memerlukan sesi Google lama (Super Admin) atau koneksi Webhook. Data utama tetap aman melalui Webhook.');
  }

  // 1. Fetch metadata to get tab sheetIds and titles via direct Google Sheets API v4
  let metaRes: Response;
  try {
    metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}?fields=sheets.properties`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` }
    });
  } catch (netErr: any) {
    if (getWebhookUrl()) {
      return await inspectViaWebhook();
    }
    throw netErr;
  }

  if (!metaRes.ok) {
    if (metaRes.status === 401) {
      clearSharedDriveSession();
      if (getWebhookUrl()) {
        return await inspectViaWebhook();
      }
    }
    throw new Error(`Tidak dapat membaca struktur sheet (${metaRes.status} ${metaRes.statusText}). Sesi Google lama mungkin sudah kedaluwarsa — data utama tetap aman melalui Webhook.`);
  }

  const metaData = await metaRes.json();
  const sheets: any[] = metaData.sheets || [];

  const findSheetObj = (exactName: string, fallbackCandidates: string[] = []) => {
    // 1. Strict exact match (case-insensitive)
    const exact = sheets.find(s => {
      const title = (s.properties?.title || '').trim().toLowerCase();
      return title === exactName.toLowerCase();
    });
    if (exact) return exact;

    // 2. Fallback candidate exact match
    const candMatch = sheets.find(s => {
      const title = (s.properties?.title || '').trim().toLowerCase();
      return fallbackCandidates.some(c => title === c.toLowerCase());
    });
    if (candMatch) return candMatch;

    // 3. Fallback partial substring match
    return sheets.find(s => {
      const title = (s.properties?.title || '').trim().toLowerCase();
      return fallbackCandidates.some(c => title.includes(c.toLowerCase()));
    });
  };

  const dbSheetObj = findSheetObj('db', ['database', 'transaksi']);
  // Standard canonical tab is strictly 'Users'. Legacy tabs 'UsersAuth' or 'user' are inspected for consolidation.
  const usersSheetObj = findSheetObj('Users', ['users', 'usersauth', 'userauth', 'user', 'pengguna']);

  const inspectSingleSheet = async (
    sheetObj: any,
    standardDefs: StandardFieldDefinition[],
    fallbackName: string
  ): Promise<SheetSetupReport> => {
    if (!sheetObj) {
      const emptyLayout = standardDefs.map((std, idx) => ({
        index: idx,
        letter: columnToLetter(idx),
        key: std.key,
        standardTitle: std.standardTitle,
        currentTitle: '',
        formatType: std.formatType,
        numberFormatPattern: std.numberFormatPattern,
        description: std.description,
        isRequired: std.isRequired,
        status: 'NEW_COLUMN' as const
      }));

      return {
        sheetTitle: fallbackName,
        sheetId: 0,
        exists: false,
        totalRows: 0,
        dataRowCount: 0,
        columns: emptyLayout,
        customColumns: []
      };
    }

    const title = sheetObj.properties.title;
    const sheetId = sheetObj.properties.sheetId || 0;

    // Fetch range A1:ZZ500
    const valuesRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(title)}'!A1:ZZ500`,
      { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } }
    );

    let rows: string[][] = [];
    if (valuesRes.ok) {
      const data = await valuesRes.json();
      rows = data.values || [];
    }

    const rawHeaderRow = (rows[0] || []).map(h => String(h || '').trim());
    const totalRows = rows.length;
    const dataRowCount = Math.max(0, totalRows - 1);

    // Dynamically match existing columns to standard definitions
    const allColumns = matchAndBuildColumnLayout(rawHeaderRow, standardDefs);
    const standardColumns = allColumns.filter(c => c.status !== 'CUSTOM_FIELD');
    const customColumns = allColumns.filter(c => c.status === 'CUSTOM_FIELD');

    return {
      sheetTitle: title,
      sheetId,
      exists: true,
      totalRows,
      dataRowCount,
      columns: standardColumns,
      customColumns
    };
  };

  const [dbReport, usersReport] = await Promise.all([
    inspectSingleSheet(dbSheetObj, DB_STANDARD_FIELDS, 'db'),
    inspectSingleSheet(usersSheetObj, USERS_STANDARD_FIELDS, 'Users')
  ]);

  return {
    spreadsheetId: ssId,
    connected: true,
    dbReport,
    usersReport,
    lastChecked: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  };
}

/**
 * Standardizes headers and formats all columns for 'db' and 'Users' sheets in Google Sheets.
 * CRITICAL GUARANTEE:
 * 1. Matches headers dynamically to their existing columns (e.g. PIC in Column M stays in Column M!).
 * 2. Does NOT overwrite any row 2+ data cells!
 * 3. Preserves all custom columns and their existing data.
 * 4. Only uses empty or trailing columns for missing standard fields.
 * 5. Applies column formatting using Google Sheets repeatCell userEnteredFormat.
 */
export async function applyHeaderAndColumnFormatting(
  options: {
    applyDb?: boolean;
    applyUsers?: boolean;
    customSpreadsheetId?: string;
    explicitToken?: string | null;
  } = { applyDb: true, applyUsers: true }
): Promise<{
  success: boolean;
  message: string;
  details: string[];
}> {
  const token = options.explicitToken || (await getAccessToken());
  const ssId = options.customSpreadsheetId || CONTAINER_SPREADSHEET_ID;

  if (!token) {
    // v3.15.10: no Google OAuth session needed anymore — ADMIN applies the
    // standardization from ANY device through the canonical webhook. The
    // server re-reads the actor's role from the Users tab (ADMIN-only).
    return await applyHeaderFormattingViaWebhook(options);
  }

  const details: string[] = [];

  try {
    // 1. Inspect metadata to get sheetIds and tab titles
    const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}?fields=sheets.properties`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!metaRes.ok) {
      throw new Error(`Gagal menghubungi Google Sheets API: ${metaRes.statusText}`);
    }

    const metaData = await metaRes.json();
    const sheets: any[] = metaData.sheets || [];

    const batchRequests: any[] = [];
    const valuesUpdateRequests: { range: string; values: string[][] }[] = [];

    // Helper to process one sheet
    const processSheet = async (
      targetNames: string[],
      fallbackName: string,
      standardDefs: StandardFieldDefinition[],
      headerBgColor: { red: number; green: number; blue: number }
    ) => {
      let sheetObj = sheets.find(s => {
        const title = (s.properties?.title || '').trim().toLowerCase();
        return targetNames.some(n => title === n.toLowerCase() || title.includes(n.toLowerCase()));
      });

      let sheetTitle = sheetObj ? sheetObj.properties.title : fallbackName;
      let sheetId = sheetObj ? sheetObj.properties.sheetId : null;

      // If sheet does not exist yet, create it via addSheet
      if (!sheetObj || sheetId === null) {
        const addRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}:batchUpdate`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requests: [
              {
                addSheet: {
                  properties: {
                    title: sheetTitle,
                    tabColor: headerBgColor
                  }
                }
              }
            ]
          })
        });

        if (addRes.ok) {
          const addData = await addRes.json();
          sheetId = addData.replies?.[0]?.addSheet?.properties?.sheetId || 0;
          details.push(`Tab baru '${sheetTitle}' berhasil dibuat.`);
        } else {
          throw new Error(`Gagal membuat tab '${sheetTitle}'.`);
        }
      }

      // Read current row 1 to dynamically adapt
      const curHeaderRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(sheetTitle)}'!1:1`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const curHeaderData = curHeaderRes.ok ? await curHeaderRes.json() : {};
      const existingHeaders: string[] = (curHeaderData.values?.[0] || []).map((h: any) => String(h || ''));

      // Dynamically match existing columns to standard definitions
      const layout = matchAndBuildColumnLayout(existingHeaders, standardDefs);

      // Construct final headers list preserving all custom columns and matched positions
      const maxColIdx = Math.max(...layout.map(c => c.index), existingHeaders.length - 1, 0);
      const finalHeaders: string[] = [];

      // Pre-fill with existing headers so no custom cell is blanked
      for (let i = 0; i <= maxColIdx; i++) {
        finalHeaders[i] = existingHeaders[i] || '';
      }

      // Apply matched standard titles and new titles
      layout.forEach(col => {
        if (col.status === 'CUSTOM_FIELD') {
          // Keep existing custom title exactly as is
          finalHeaders[col.index] = col.currentTitle || existingHeaders[col.index] || '';
        } else {
          // Standard title applied at its existing column index!
          finalHeaders[col.index] = col.standardTitle;
        }
      });

      const endColLetter = columnToLetter(finalHeaders.length - 1);
      const headerRange = `'${encodeURIComponent(sheetTitle)}'!A1:${endColLetter}1`;

      // Queue header values update (ONLY row 1 - NEVER touches row 2+ data!)
      valuesUpdateRequests.push({
        range: headerRange,
        values: [finalHeaders]
      });

      details.push(
        `Header tab '${sheetTitle}' disesuaikan di posisi kolom aslinya (Kolom A s/d ${endColLetter}). Data baris 2+ aman.`
      );

      // Freeze Row 1
      batchRequests.push({
        updateSheetProperties: {
          properties: {
            sheetId,
            gridProperties: {
              frozenRowCount: 1
            }
          },
          fields: 'gridProperties.frozenRowCount'
        }
      });

      // Style Header Row (Row 1): Background, White Bold text, Centered
      batchRequests.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 0,
            endRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: finalHeaders.length
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: headerBgColor,
              textFormat: {
                bold: true,
                foregroundColor: { red: 1, green: 1, blue: 1 },
                fontSize: 10
              },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE'
            }
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)'
        }
      });

      // Apply data formats for row 2 to 5000 for each column in layout
      layout.forEach(col => {
        let numberFormatObj: any = null;

        if (col.formatType === 'DATE') {
          numberFormatObj = { type: 'DATE', pattern: col.numberFormatPattern || 'dd/mm/yyyy' };
        } else if (col.formatType === 'NUMBER' || col.formatType === 'CURRENCY') {
          numberFormatObj = { type: 'NUMBER', pattern: col.numberFormatPattern || '#,##0' };
        } else if (col.formatType === 'DATE_TIME') {
          numberFormatObj = { type: 'DATE_TIME', pattern: col.numberFormatPattern || 'dd/mm/yyyy hh:mm' };
        } else {
          numberFormatObj = { type: 'TEXT' };
        }

        const halign =
          col.formatType === 'NUMBER' || col.formatType === 'CURRENCY'
            ? 'RIGHT'
            : col.formatType === 'DATE' || col.formatType === 'DATE_TIME'
            ? 'CENTER'
            : 'LEFT';

        batchRequests.push({
          repeatCell: {
            range: {
              sheetId,
              startRowIndex: 1, // Start from row 2 (index 1) - keeps row 1 header format intact!
              endRowIndex: 5000,
              startColumnIndex: col.index,
              endColumnIndex: col.index + 1
            },
            cell: {
              userEnteredFormat: {
                numberFormat: numberFormatObj,
                horizontalAlignment: halign
              }
            },
            fields: 'userEnteredFormat(numberFormat,horizontalAlignment)'
          }
        });
      });

      details.push(
        `Format tipe data untuk ${layout.length} kolom tab '${sheetTitle}' (baris 2 s/d 5000) berhasil diatur.`
      );
    };

    // Process 'db' tab
    if (options.applyDb) {
      await processSheet(
        ['db', 'database', 'transaksi'],
        'db',
        DB_STANDARD_FIELDS,
        { red: 0.0, green: 0.125, blue: 0.29 } // Deep Navy #00204A
      );
    }

    // Process 'Users' tab
    if (options.applyUsers) {
      // Check if canonical 'Users' exists vs legacy 'UsersAuth' or 'user'
      const exactUsers = sheets.find(s => (s.properties?.title || '').trim().toLowerCase() === 'users');
      const legacyUsersAuth = sheets.find(s => {
        const t = (s.properties?.title || '').trim().toLowerCase();
        return t === 'usersauth' || t === 'userauth' || t === 'user';
      });

      // If 'Users' does not exist, but legacy 'UsersAuth' exists -> rename to 'Users' so all data is kept!
      if (!exactUsers && legacyUsersAuth) {
        const oldTitle = legacyUsersAuth.properties.title;
        batchRequests.push({
          updateSheetProperties: {
            properties: {
              sheetId: legacyUsersAuth.properties.sheetId,
              title: 'Users'
            },
            fields: 'title'
          }
        });
        legacyUsersAuth.properties.title = 'Users';
        details.push(`Tab '${oldTitle}' disatukan dan diubah namanya menjadi 'Users' sebagai standar tunggal.`);
      }

      await processSheet(
        ['users'],
        'Users',
        USERS_STANDARD_FIELDS,
        { red: 0.059, green: 0.62, blue: 0.557 } // Teal #0F9E8E
      );

      if (exactUsers && legacyUsersAuth) {
        details.push(`Sheet resmi 'Users' telah diselaraskan. Data akun dipastikan tersinkronisasi ke sheet tunggal 'Users'.`);
      }
    }

    // 2. Execute values updates for row 1 headers
    for (const vReq of valuesUpdateRequests) {
      const upRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${vReq.range}?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ values: vReq.values })
        }
      );
      if (!upRes.ok) {
        console.warn('Header title update error:', await upRes.text());
      }
    }

    // 3. Execute batchUpdate for formatting & freezing
    if (batchRequests.length > 0) {
      const bRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ssId}:batchUpdate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: batchRequests })
      });

      if (!bRes.ok) {
        const bErr = await bRes.text();
        throw new Error(`Gagal memformat kolom di Google Sheets: ${bErr}`);
      }
    }

    return {
      success: true,
      message: 'Standardisasi header dan format kolom berhasil diterapkan dengan menyesuaikan kolom yang sudah ada!',
      details
    };
  } catch (err: any) {
    console.error('applyHeaderAndColumnFormatting error:', err);
    return {
      success: false,
      message: err.message || 'Terjadi kesalahan saat menerapkan format kolom ke Google Sheets.',
      details
    };
  }
}



/**
 * v3.15.10 — Webhook path for header & column standardization.
 * Works with ZERO Google OAuth token: the server reads the actor's role from
 * the Users tab and only ADMIN may execute (enforced server-side).
 *
 * Design (Phase 1 unified brief): the final column layout is computed by the
 * client side of this conversation — via the dedicated inspect_header_setup
 * audit when the deployed webhook supports it — and sent to
 * apply_header_format, which applies it blindly (no algorithm re-run).
 * When the audit action is unavailable (older deployment), the request is
 * sent WITHOUT a layout and the server computes the layout itself from the
 * REAL header row — deliberately never from read_sheet output, whose Users
 * password-column filtering would shift column indices.
 */
export async function applyHeaderFormattingViaWebhook(
  options: {
    applyDb?: boolean;
    applyUsers?: boolean;
  } = { applyDb: true, applyUsers: true }
): Promise<{ success: boolean; message: string; details: string[] }> {
  try {
    // Canonical-prefix assertion immediately before any webhook fetch.
    const url = assertCanonicalWebhookUrl(getWebhookUrl());
    const authKey = getWebhookAuthKey();
    const actorEmail = getActorEmail();
    const sessionToken = getSessionTokenForWebhook();

    if (!url || !authKey) {
      return {
        success: false,
        message: 'URL Webhook belum terpasang. Data utama tetap aman.',
        details: []
      };
    }

    const wantDb = options.applyDb !== false;
    const wantUsers = options.applyUsers !== false;
    if (!wantDb && !wantUsers) {
      return { success: true, message: 'Tidak ada target yang dipilih.', details: [] };
    }
    const target = wantDb && wantUsers ? 'both' : wantDb ? 'db' : 'users';

    // 1. Prefer the server-computed audit (carries exact column indices and
    //    statuses — the same shape matchAndBuildColumnLayout produces).
    const layout: { db?: any[]; users?: any[] } = {};
    try {
      const auditRes = await fetch(url, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'inspect_header_setup',
          authKey,
          actorEmail,
          _ts: Date.now()
        })
      });
      if (auditRes.ok) {
        const audit = await auditRes.json();
        if (audit && audit.success) {
          const toLayout = (report: any): any[] | null => {
            if (!report || !Array.isArray(report.columns)) return null;
            const all = [...(report.columns || []), ...(report.customColumns || [])].sort(
              (a: any, b: any) => a.index - b.index
            );
            return all.map((c: any) => ({
              index: c.index,
              letter: c.letter,
              key: c.key,
              standardTitle: c.standardTitle,
              currentTitle: c.currentTitle || '',
              formatType: c.formatType,
              numberFormatPattern: c.numberFormatPattern,
              status: c.status
            }));
          };
          if (wantDb && audit.dbReport) {
            const dbLayout = toLayout(audit.dbReport);
            if (dbLayout) layout.db = dbLayout;
          }
          if (wantUsers && audit.usersReport) {
            const usersLayout = toLayout(audit.usersReport);
            if (usersLayout) layout.users = usersLayout;
          }
        }
      }
    } catch (e) {
      // Older webhook without inspect_header_setup — the server-side layout
      // fallback applies (request goes out without a layout).
    }

    // 2. Apply via webhook — ADMIN enforcement happens server-side.
    const applyRes = await fetch(url, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'apply_header_format',
        authKey,
        actorEmail,
        sessionToken,
        target,
        layout,
        options: { freezeHeader: true, styleHeader: true, applyFormats: true },
        idempotencyKey: 'HFAPPLY-' + Date.now() + '-' + Math.random().toString(16).slice(2, 10),
        _ts: Date.now()
      })
    });

    if (!applyRes.ok) {
      return {
        success: false,
        message: `Webhook error (${applyRes.status}) saat menerapkan format header.`,
        details: []
      };
    }

    const data = await applyRes.json();
    // v3.18.6 (fix 1): sesi kedaluwarsa (TTL 12 jam) -> sinyal logout paksa.
    notifySessionExpired(data);
    if (data && data.success) {
      return {
        success: true,
        message: data.message || 'Standardisasi header dan format kolom berhasil diterapkan melalui Webhook!',
        details: Array.isArray(data.details) ? data.details : []
      };
    }
    return {
      success: false,
      message: (data && data.error) || 'Gagal menerapkan format header melalui Webhook.',
      details: data && Array.isArray(data.details) ? data.details : []
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Terjadi kesalahan saat menerapkan format kolom melalui Webhook.',
      details: []
    };
  }
}
