import { CONTAINER_SPREADSHEET_ID, fetchSheetRowsViaGviz } from './sheetInspector';
import { getWebhookUrl, getWebhookAuthKey, getActorEmail } from './autoSyncService';
// v3.14.4 (MUST-3): cash-on-hand writes are money actions — the server now
// requires a valid session token on every write request.
import { getSessionTokenForWebhook } from './sessionService';
import { fetchSheetViaWebhook } from './webhookReadService';
import { parseCurrency, formatToYmd } from '../utils/formatters';
import { Transaction } from '../types';

export interface CashOnHandEntry {
  id: string;
  source: string; // e.g. "Proyek 26IN04", "Proyek 22IN06", "Head Office"
  department: string; // e.g. "HSE", "MEKANIK", "LOGISTIK", "SURVEY", "FINANCE"
  transfer: number; // Inflow from project/finance into department wallet
  expense: number; // Direct expense in this sheet (if any)
  date: string; // YYYY-MM-DD
  month: string; // e.g. "Oktober", "10"
  year: number; // e.g. 2026
  detail: string; // Uraian / Keterangan
  pic: string; // Penanggung Jawab
  noOrder: string; // Nomor Order / Referensi Transfer
  createdAt?: string;
  sourceType?: 'spreadsheet' | 'webapp';
}

export interface DepartmentBalanceSummary {
  department: string;
  totalTransfer: number;
  directExpense: number;
  pettyCashExpense: number;
  totalUsed: number;
  cashOnHand: number;
  utilization: number;
  txCount: number;
  transferCount: number;
  status: 'HEALTHY' | 'LOW' | 'CRITICAL';
  recentTransfers: CashOnHandEntry[];
  hasCashOnHandRecord: boolean; // True jika ada pencatatan drop dana di sheet CashOnHand
  isSafetyNetFromDb: boolean;   // True jika muncul dari sheet db tanpa ada di sheet CashOnHand (safety net)
}

export interface CashOnHandOverview {
  totalTransferred: number;
  totalDirectExpense: number;
  totalPettyCashDb: number;
  totalUsedAllDepts: number;
  totalCashOnHand: number;
  departmentSummaries: DepartmentBalanceSummary[];
  sourceSummaries: { source: string; totalTransferred: number; count: number }[];
}

export const CASH_ON_HAND_SHEET_NAME = 'CashOnHand';
export const CASH_ON_HAND_HEADERS = [
  'SOURCE',
  'DEPARTMENT',
  'TRANSFER',
  'EXPENSE',
  'Date',
  'MONTH',
  'Year',
  'DETAIL',
  'PIC',
  'NO_ORDER'
];

// Storage key for local caching of Cash on Hand entries
const LOCAL_STORAGE_KEY = 'gate_dept_cash_on_hand_v1';

export function getSavedCashOnHandEntries(): CashOnHandEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // Purge any legacy dummy sample data (e.g. COH-2026-001 s/d 005) and normalize numeric values
        const realEntries = parsed
          .filter(item => !String(item.id || '').startsWith('COH-2026-00'))
          .map(item => ({
            ...item,
            transfer: parseCurrency(item.transfer),
            expense: parseCurrency(item.expense)
          }));
        return realEntries;
      }
    }
  } catch {}
  return [];
}

export function saveCashOnHandEntries(entries: CashOnHandEntry[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(entries));
  } catch (e) {
    console.error('Failed to save cash on hand entries to localStorage:', e);
  }
}

// Single source of truth for department-name normalization (v3.15.6 FIX).
// Used by BOTH the filtering layer (matchDepartment in
// DeptCashOnHandDashboard.tsx / App.tsx) and the aggregation layer
// (calculateDepartmentOverview below), so the two can never drift apart.
// Punctuation-tolerant EQUALITY only — "FINANCE & ACCOUNTING" and
// "FINANCE ACCOUNTING" resolve to the same key, but this is NOT fuzzy /
// substring matching: "DRIVER" and "PROJECT DIRECTOR DRIVER" stay distinct.
const DEPT_NOISE_CHARS = /[&/\\_-]/g;

export function normalizeDepartmentName(dept?: string): string {
  if (!dept) return '';
  return dept
    .trim()
    .replace(DEPT_NOISE_CHARS, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

/**
 * Collects the normalized department names in which the user personally owns
 * at least one transaction — they are its PIC or its creator (createdBy).
 * This is the same ownership signal the transactions visibility filter uses,
 * exposed here so the CashOnHand entries filter can stay symmetric with it
 * (v3.15.6 FIX: MAKER users previously saw expenses for such departments
 * but not their funding entries, leaving Dana Masuk stuck at Rp 0).
 */
export function collectOwnedDepartments(
  transactions: Transaction[],
  userName?: string,
  userEmail?: string
): Set<string> {
  const owned = new Set<string>();
  const name = (userName || '').trim().toUpperCase();
  const email = (userEmail || '').trim().toLowerCase();
  if (!name && !email) return owned;
  transactions.forEach(t => {
    if (t.status === 'DELETED') return;
    const rawDept = t.dept || (t as any).department || (t as any).DEPT;
    if (!rawDept || !String(rawDept).trim()) return;
    const isMyTx =
      (name && t.pic && t.pic.trim().toUpperCase() === name) ||
      (email && t.createdBy && t.createdBy.trim().toLowerCase() === email);
    if (isMyTx) owned.add(normalizeDepartmentName(String(rawDept)));
  });
  return owned;
}

/**
 * Computes real-time Department Cash on Hand balance summaries.
 * Takes the distribution entries strictly from CashOnHand sheet and subtracts petty cash expenses
 * recorded in sheet 'db' (transactions) for each department.
 * NO grouping/clustering, and NO hardcoded default departments.
 */
export function calculateDepartmentOverview(
  entries: CashOnHandEntry[],
  transactions: Transaction[]
): CashOnHandOverview {
  // Collect all known departments STRICTLY from CashOnHand sheet entries and sheet db transactions
  const deptSet = new Set<string>();
  const deptsInCashOnHand = new Set<string>();
  const deptsInDb = new Set<string>();

  entries.forEach(e => {
    const d = normalizeDepartmentName(e.department);
    if (d) {
      deptSet.add(d);
      deptsInCashOnHand.add(d);
    }
  });

  transactions.forEach(t => {
    if (t.status !== 'DELETED') {
      const rawDept = t.dept || (t as any).department || (t as any).DEPT;
      if (rawDept && String(rawDept).trim()) {
        const d = normalizeDepartmentName(String(rawDept));
        if (d) {
          deptSet.add(d);
          deptsInDb.add(d);
        }
      }
    }
  });

  const deptList = Array.from(deptSet).sort();

  let totalTransferred = 0;
  let totalDirectExpense = 0;
  let totalPettyCashDb = 0;

  const departmentSummaries: DepartmentBalanceSummary[] = deptList.map(dept => {
    // 1. Inflows (Transfer from projects/finance into this department from CashOnHand sheet).
    //    v3.11.2: strict match only — no compound splitting, no fuzzy grouping.
    //    "PROJECT DIRECTOR / DRIVER" stays as-is, "PROJECT DIRECTOR DRIVER" stays as-is.
    const deptEntries = entries.filter(e => normalizeDepartmentName(e.department) === dept);
    const deptSheetTransfer = deptEntries.reduce((sum, e) => sum + (parseCurrency(e.transfer) || 0), 0);
    const deptDirectExpense = deptEntries.reduce((sum, e) => sum + (parseCurrency(e.expense) || 0), 0);

    // 1b. Also check direct 'IN' inflows in sheet 'db' for this department (excluding WHT child rows and any row with PAID > 0)
    const deptInflowTxs = transactions.filter(t => {
      if (t.status === 'DELETED') return false;
      if (String(t.txId || '').endsWith('_WHT')) return false;
      const rec = parseCurrency(t.receivedIdr);
      const paid = parseCurrency(t.paidIdr);
      // Strict PAID rule: if paid > 0, it is money out (expense), NEVER an inflow
      if (paid > 0) return false;
      if (rec <= 0) return false;
      // Exclude rows categorized under standard 1-9 expense categories unless explicitly a TOPUP/cash drop
      const isExpenseCat = /^[1-9]\s*[\.\-\)]/.test(String(t.simplifiedCategory || '').trim());
      if (isExpenseCat && t.type !== 'TOPUP' && !String(t.txId || '').startsWith('TOPUP_')) return false;
      const norm = normalizeDepartmentName(String((t.dept || (t as any).department || (t as any).DEPT) || ''));
      return norm === dept;
    });
    const deptDbInflow = deptInflowTxs.reduce(
      (sum, t) => sum + (parseCurrency(t.receivedIdr) || 0),
      0
    );

    // v3.15.6 FIX: a department can be funded through BOTH channels at once
    // (CashOnHand sheet transfer + direct IN flow in sheet db). The old
    // either/or (`deptSheetTransfer > 0 ? sheet : db`) silently discarded the
    // db inflows and under-reported Dana Masuk. Sum them instead — this mirrors
    // App.tsx totalIncome, which already sums coh + db inflows.
    const deptTransfer = deptSheetTransfer + deptDbInflow;

    // 2. Petty cash expenses in sheet 'db' for this department (strict match: PAID > 0)
    const deptTxs = transactions.filter(t => {
      if (t.status === 'DELETED') return false;
      const paid = parseCurrency(t.paidIdr);
      const rec = parseCurrency(t.receivedIdr);
      if (paid <= 0 && !(t.flow === 'OUT' && rec === 0)) return false;
      const norm = normalizeDepartmentName(String((t.dept || (t as any).department || (t as any).DEPT) || ''));
      return norm === dept;
    });

    const deptPettyCashExpense = deptTxs.reduce(
      (sum, t) => sum + (parseCurrency(t.paidIdr) || 0),
      0
    );

    const totalUsed = deptDirectExpense + deptPettyCashExpense;
    const cashOnHand = deptTransfer - totalUsed;
    const utilization = deptTransfer > 0 ? Math.min(100, Math.round((totalUsed / deptTransfer) * 100)) : totalUsed > 0 ? 100 : 0;

    const hasCashOnHandRecord = deptsInCashOnHand.has(dept) || deptDbInflow > 0;
    const isSafetyNetFromDb = !hasCashOnHandRecord && deptsInDb.has(dept);

    let status: 'HEALTHY' | 'LOW' | 'CRITICAL' = 'HEALTHY';
    if (cashOnHand < 0 || (isSafetyNetFromDb && totalUsed > 0)) {
      status = 'CRITICAL';
    } else if (cashOnHand < 1000000 || utilization >= 85) {
      status = 'LOW';
    }

    totalTransferred += deptTransfer;
    totalDirectExpense += deptDirectExpense;
    totalPettyCashDb += deptPettyCashExpense;

    return {
      department: dept,
      totalTransfer: deptTransfer,
      directExpense: deptDirectExpense,
      pettyCashExpense: deptPettyCashExpense,
      totalUsed,
      cashOnHand,
      utilization,
      txCount: deptTxs.length,
      transferCount: deptEntries.length,
      status,
      recentTransfers: deptEntries.slice(-5).reverse(),
      hasCashOnHandRecord,
      isSafetyNetFromDb
    };
  });

  // Sort department summaries by financial impact volume (totalTransfer + totalUsed)
  // so safety net departments with actual expenses in sheet db remain prominently visible
  departmentSummaries.sort((a, b) => {
    const activityA = a.totalTransfer + a.totalUsed;
    const activityB = b.totalTransfer + b.totalUsed;
    if (activityB !== activityA) {
      return activityB - activityA;
    }
    return a.department.localeCompare(b.department);
  });

  // Group by Source (which project wallet transferred the funds)
  const sourceMap = new Map<string, { total: number; count: number }>();
  entries.forEach(e => {
    const s = (e.source || 'HO').trim();
    const existing = sourceMap.get(s) || { total: 0, count: 0 };
    existing.total += Number(e.transfer) || 0;
    existing.count += 1;
    sourceMap.set(s, existing);
  });

  const sourceSummaries = Array.from(sourceMap.entries()).map(([source, data]) => ({
    source,
    totalTransferred: data.total,
    count: data.count
  })).sort((a, b) => b.totalTransferred - a.totalTransferred);

  const totalUsedAllDepts = totalDirectExpense + totalPettyCashDb;
  const totalCashOnHand = totalTransferred - totalUsedAllDepts;

  return {
    totalTransferred,
    totalDirectExpense,
    totalPettyCashDb,
    totalUsedAllDepts,
    totalCashOnHand,
    departmentSummaries,
    sourceSummaries
  };
}

/**
 * Initializes the 'CashOnHand' tab in Google Spreadsheet with official headers
 * SOURCE, DEPARTMENT, TRANSFER, EXPENSE, Date, MONTH, Year, DETAIL, PIC, NO_ORDER
 */
export async function initializeCashOnHandSheet(
  customSpreadsheetId?: string
): Promise<{
  success: boolean;
  message: string;
  source?: 'webhook';
  needScriptUpdate?: boolean;
}> {
  const ssId = customSpreadsheetId || CONTAINER_SPREADSHEET_ID;

  // v3.14.2: Webhook is now the ONLY connection path (OAuth fallback removed).
  // Fresh browsers work out of the box: URL + auth key resolve from the
  // canonical baked-in config (see src/config/webhookConfig.ts).
  const webhookUrl = getWebhookUrl();
  if (!webhookUrl) {
    return {
      success: false,
      message: 'Koneksi Webhook belum tersedia. Buka Pengaturan > Koneksi Webhook untuk menghubungkannya.'
    };
  }

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'init_cash_on_hand',
        authKey: getWebhookAuthKey(),
        actorEmail: getActorEmail(),
        sessionToken: getSessionTokenForWebhook(), // v3.14.4 (MUST-3)
        spreadsheetId: ssId,
        sheetName: CASH_ON_HAND_SHEET_NAME,
        headers: CASH_ON_HAND_HEADERS
      })
    });
    const data = await res.json().catch(() => null);
    if (data && data.success) {
      return {
        success: true,
        source: 'webhook',
        message: `Tab '${CASH_ON_HAND_SHEET_NAME}' berhasil dibuat di Google Spreadsheet via Webhook!`
      };
    }
    // v3.14.2: webhook-style error reporting (no OAuth fallback, no more
    // "Gagal membaca spreadsheet" wording on this path).
    const errText = data && data.error ? String(data.error) : `HTTP ${res.status}`;
    const isOldScript = errText.includes('tidak dikenali');
    return {
      success: false,
      needScriptUpdate: isOldScript,
      message: isOldScript
        ? 'Kode Webhook di Google Apps Script belum diperbarui (aksi init_cash_on_hand tidak dikenali). Salin kode Webhook.gs terbaru dari dialog koneksi, lalu terapkan versi baru di Apps Script.'
        : `Tidak dapat terhubung ke server: ${errText}. Coba lagi beberapa saat lagi.`
    };
  } catch (wErr: any) {
    console.warn('Webhook init_cash_on_hand notice:', wErr);
    return {
      success: false,
      message: 'Tidak dapat terhubung ke server, coba lagi. (' + (wErr?.message || 'jaringan') + ')'
    };
  }
}

/**
 * Parses raw 2D sheet rows from the 'CashOnHand' tab using client-side parseCurrency
 * so US comma thousands ("10,000,000"), Indonesian dot+decimal ("10.000.000,00"),
 * and flexible Uang Masuk / Transfer column headers are always parsed accurately.
 */
export function parseRawCashOnHandRows(rawRows: any[][]): CashOnHandEntry[] {
  if (!Array.isArray(rawRows) || rawRows.length < 2) return [];

  const normKey = (s: any) =>
    String(s || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

  // Locate header row within the first 5 rows
  let headerRowIdx = 0;
  for (let r = 0; r < Math.min(rawRows.length, 5); r++) {
    const rowKeys = (rawRows[r] || []).map(normKey);
    if (
      rowKeys.some(k =>
        [
          'SOURCE', 'SUMBER', 'DEPARTMENT', 'DEPARTEMEN', 'DEPT',
          'TRANSFER', 'UANG_MASUK', 'KAS_MASUK', 'DANA_MASUK', 'DROP_DANA', 'INFLOW'
        ].includes(k)
      )
    ) {
      headerRowIdx = r;
      break;
    }
  }

  const headers = (rawRows[headerRowIdx] || []).map(normKey);
  const findCol = (candidates: string[], fallback = -1): number => {
    const normCandidates = candidates.map(normKey);
    for (const c of normCandidates) {
      const idx = headers.indexOf(c);
      if (idx !== -1) return idx;
    }
    for (let i = 0; i < headers.length; i++) {
      const h = headers[i];
      if (!h) continue;
      if (normCandidates.some(c => c.length >= 4 && h.includes(c))) return i;
    }
    return fallback;
  };

  const srcIdx = findCol(['SOURCE', 'SUMBER', 'SUMBER_DANA', 'PROYEK', 'PROJECT', 'DARI'], 0);
  const deptIdx = findCol(['DEPARTMENT', 'DEPARTEMEN', 'DEPT', 'DIVISI', 'BAGIAN'], 1);
  const trfIdx = findCol([
    'TRANSFER', 'NOMINAL_TRANSFER', 'UANG_MASUK', 'KAS_MASUK', 'DANA_MASUK',
    'DROP_DANA', 'DROPPING', 'TOP_UP', 'TOPUP', 'INFLOW', 'TERIMA',
    'PENERIMAAN', 'RECEIVED', 'RECEIVED_IDR', 'DEBIT', 'DEBET', 'NOMINAL', 'JUMLAH', 'AMOUNT'
  ], 2);
  const expIdx = findCol(['EXPENSE', 'PENGELUARAN', 'OUTFLOW', 'PEMAKAIAN', 'KELUAR', 'KAS_KELUAR', 'PAID', 'PAID_IDR', 'KREDIT'], 3);
  const dateIdx = findCol(['DATE', 'TANGGAL', 'TGL', 'TX_DATE'], 4);
  const monthIdx = findCol(['MONTH', 'BULAN'], 5);
  const yearIdx = findCol(['YEAR', 'TAHUN'], 6);
  const detailIdx = findCol(['DETAIL', 'URAIAN', 'KETERANGAN', 'DESCRIPTION', 'CATATAN'], 7);
  const picIdx = findCol(['PIC', 'PENANGGUNG_JAWAB', 'NAMA', 'PENERIMA'], 8);
  const orderIdx = findCol(['NO_ORDER', 'ORDER', 'REFERENSI', 'REF', 'NO_REF', 'VOUCHER_NO'], 9);

  const parsed: CashOnHandEntry[] = [];
  for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row || !Array.isArray(row)) continue;

    const dept = deptIdx >= 0 ? String(row[deptIdx] || '').trim() : '';
    const trf = trfIdx >= 0 ? parseCurrency(row[trfIdx]) : 0;
    const exp = expIdx >= 0 ? parseCurrency(row[expIdx]) : 0;
    const src = srcIdx >= 0 ? String(row[srcIdx] || '').trim() : '';
    const detail = detailIdx >= 0 ? String(row[detailIdx] || '').trim() : '';

    if (!dept && trf === 0 && exp === 0) continue;
    // Skip summary/total rows
    if (dept.toUpperCase() === 'TOTAL' || src.toUpperCase() === 'TOTAL') continue;

    const rawDate = dateIdx >= 0 ? String(row[dateIdx] || '').trim() : '';
    const dateStr = formatToYmd(rawDate) || rawDate || new Date().toISOString().slice(0, 10);
    const monthStr = monthIdx >= 0 && row[monthIdx] ? String(row[monthIdx]).trim() : '';
    const yearNum = yearIdx >= 0 && row[yearIdx] ? parseInt(String(row[yearIdx]), 10) || new Date().getFullYear() : new Date().getFullYear();
    const picStr = picIdx >= 0 ? String(row[picIdx] || '').trim() : '';
    const noOrderStr = orderIdx >= 0 ? String(row[orderIdx] || '').trim() : '';

    parsed.push({
      id: noOrderStr || `SHEET-COH-${r}`,
      source: src || 'Proyek 26IN04',
      department: dept || 'UMUM',
      transfer: trf,
      expense: exp,
      date: dateStr,
      month: monthStr,
      year: yearNum,
      detail,
      pic: picStr,
      noOrder: noOrderStr || `COH-ROW-${r}`,
      sourceType: 'spreadsheet'
    });
  }

  return parsed;
}

/**
 * Fetches all rows from the 'CashOnHand' sheet tab with zero cache staleness.
 * Combines raw sheet row parsing (via parseCurrency) with get_cash_on_hand webhook action
 * so Uang Masuk (transfer) is always accurately read immediately upon user login.
 */
export async function fetchCashOnHandFromSheet(
  customSpreadsheetId?: string
): Promise<{ success: boolean; entries: CashOnHandEntry[]; message: string; stamp: number }> {
  const ssId = customSpreadsheetId || CONTAINER_SPREADSHEET_ID;
  const webhookUrl = getWebhookUrl();
  // v3.15.7 FIX-1: stamp captured when the fetch STARTS so the data
  // reconciler can drop late responses from older fetch rounds.
  const fetchStamp = Date.now();

  let webhookEntries: CashOnHandEntry[] = [];
  let rawParsedEntries: CashOnHandEntry[] = [];
  let anySuccess = false;

  // Path 1: Read raw 2D rows via Webhook 'read_sheet' and parse with client-side parseCurrency
  // (Immune to Apps Script getDisplayValues() comma/decimal parseFloat truncation!)
  if (webhookUrl) {
    try {
      const sheetData = await fetchSheetViaWebhook(CASH_ON_HAND_SHEET_NAME);
      if (sheetData && (sheetData.headers.length > 0 || sheetData.rows.length > 0)) {
        const combinedRows = sheetData.headers.length > 0 ? [sheetData.headers, ...sheetData.rows] : sheetData.rows;
        rawParsedEntries = parseRawCashOnHandRows(combinedRows);
        if (rawParsedEntries.length > 0) {
          anySuccess = true;
        }
      }
    } catch (rawErr) {
      console.warn('Webhook read_sheet CashOnHand notice:', rawErr);
    }
  }

  // Path 2: Call dedicated 'get_cash_on_hand' webhook action with cache: 'no-store'
  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'get_cash_on_hand',
          authKey: getWebhookAuthKey(),
          actorEmail: getActorEmail(),
          spreadsheetId: ssId,
          sheetName: CASH_ON_HAND_SHEET_NAME,
          _ts: Date.now()
        })
      });
      const data = await res.json().catch(() => null);
      if (data && data.success && Array.isArray(data.entries)) {
        webhookEntries = data.entries.map((e: any, idx: number) => ({
          ...e,
          id: e.id || e.noOrder || `SHEET-COH-${idx + 1}`,
          source: String(e.source || e.SOURCE || 'Proyek 26IN04').trim(),
          department: String(e.department || e.DEPARTMENT || 'UMUM').trim(),
          transfer: parseCurrency(e.transfer ?? e.TRANSFER ?? e.uangMasuk ?? 0),
          expense: parseCurrency(e.expense ?? e.EXPENSE ?? 0),
          date: formatToYmd(e.date || e.Date) || String(e.date || '').trim(),
          month: String(e.month || e.MONTH || '').trim(),
          year: Number(e.year || e.Year) || new Date().getFullYear(),
          detail: String(e.detail || e.DETAIL || '').trim(),
          pic: String(e.pic || e.PIC || '').trim(),
          noOrder: String(e.noOrder || e.NO_ORDER || `COH-ROW-${idx + 1}`).trim(),
          sourceType: 'spreadsheet'
        }));
        anySuccess = true;
      }
    } catch (e: any) {
      console.warn('Webhook get_cash_on_hand notice:', e);
    }
  }

  // Path 3: If both webhook paths yielded 0 transfer total or failed, try Gviz raw row reader
  const rawTotalTransfer = rawParsedEntries.reduce((s, e) => s + (Number(e.transfer) || 0), 0);
  const whTotalTransfer = webhookEntries.reduce((s, e) => s + (Number(e.transfer) || 0), 0);

  if (rawTotalTransfer === 0 && whTotalTransfer === 0) {
    try {
      const gvizRows = await fetchSheetRowsViaGviz(ssId, CASH_ON_HAND_SHEET_NAME);
      const gvizEntries = parseRawCashOnHandRows(gvizRows);
      if (gvizEntries.length > 0) {
        rawParsedEntries = gvizEntries;
        anySuccess = true;
      }
    } catch {}
  }

  // Choose the most complete entry set (prefer rawParsedEntries when its total transfer >= webhookEntries,
  // because old webhook.gs parseIdrNumber truncated "10,000,000" to 10)
  const finalRawTrf = rawParsedEntries.reduce((s, e) => s + (Number(e.transfer) || 0), 0);
  const finalWhTrf = webhookEntries.reduce((s, e) => s + (Number(e.transfer) || 0), 0);

  const chosenEntries =
    finalRawTrf > finalWhTrf
      ? rawParsedEntries
      : webhookEntries.length > 0
      ? webhookEntries
      : rawParsedEntries;

  if (anySuccess) {
    saveCashOnHandEntries(chosenEntries);
    try {
      // v3.15.7 FIX-1: detail carries { items, stamp } so the reconciler can
      // drop stale duplicates (older fetch rounds arriving late).
      window.dispatchEvent(new CustomEvent('gate_cash_on_hand_updated', { detail: { items: chosenEntries, stamp: fetchStamp } }));
    } catch {}
    return {
      success: true,
      entries: chosenEntries,
      message: `Berhasil memuat ${chosenEntries.length} baris Cash on Hand dari Google Sheet.`,
      stamp: fetchStamp
    };
  }

  return {
    success: false,
    entries: getSavedCashOnHandEntries(),
    message: 'Tidak dapat terhubung ke server, menggunakan data tersimpan lokal.',
    stamp: fetchStamp
  };
}

/**
 * Appends a new distribution entry to the 'CashOnHand' sheet tab.
 */
export async function addCashOnHandEntry(
  entry: Omit<CashOnHandEntry, 'id'>,
  customSpreadsheetId?: string
): Promise<{ success: boolean; message: string; entry: CashOnHandEntry }> {
  const ssId = customSpreadsheetId || CONTAINER_SPREADSHEET_ID;
  const newId = `COH-${Date.now().toString().slice(-6)}`;
  const fullEntry: CashOnHandEntry = {
    ...entry,
    id: newId,
    createdAt: new Date().toISOString(),
    sourceType: 'webapp'
  };

  // 1. Save locally first (Idempotent: update if exists or prepend)
  const current = getSavedCashOnHandEntries();
  const existingIdx = current.findIndex(c => c.noOrder && entry.noOrder && c.noOrder.trim() === entry.noOrder.trim());
  let updated: CashOnHandEntry[];
  if (existingIdx !== -1) {
    updated = [...current];
    updated[existingIdx] = fullEntry;
  } else {
    updated = [fullEntry, ...current];
  }
  saveCashOnHandEntries(updated);

  // 2. Push via Webhook (Idempotent)
  const webhookUrl = getWebhookUrl();
  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'add_cash_on_hand',
          authKey: getWebhookAuthKey(),
          actorEmail: getActorEmail(),
          sessionToken: getSessionTokenForWebhook(), // v3.14.4 (MUST-3)
          idempotencyKey: entry.noOrder || fullEntry.id,
          spreadsheetId: ssId,
          sheetName: CASH_ON_HAND_SHEET_NAME,
          entry: {
            SOURCE: entry.source,
            DEPARTMENT: entry.department,
            TRANSFER: entry.transfer,
            EXPENSE: entry.expense,
            Date: entry.date,
            MONTH: entry.month,
            Year: entry.year,
            DETAIL: entry.detail,
            PIC: entry.pic,
            NO_ORDER: entry.noOrder
          }
        })
      });
      const data = await res.json();
      if (data && data.success) {
        return {
          success: true,
          message: data.message || 'Distribusi kas berhasil dicatat dan disinkronkan ke Google Sheet via Webhook!',
          entry: fullEntry
        };
      }
      // v3.14.4 (MUST-3): the server was REACHED and REJECTED the write (e.g.
      // session expired). The entry is still saved locally above, but tell the
      // user honestly instead of pretending it synced.
      if (data && data.error) {
        return {
          success: false,
          message: String(data.error),
          entry: fullEntry
        };
      }
    } catch (wErr) {
      console.warn('Webhook add_cash_on_hand notice:', wErr);
    }
  }

  // v3.14.2: OAuth Sheets API append removed. The webhook is the only sync
  // path; when it is unreachable the entry stays saved locally and will be
  // re-pushed (idempotent by NO_ORDER) on the next successful add.
  return {
    success: true,
    message: 'Distribusi kas tersimpan secara lokal dan akan disinkronkan ke Google Sheet saat koneksi Webhook aktif.',
    entry: fullEntry
  };
}
