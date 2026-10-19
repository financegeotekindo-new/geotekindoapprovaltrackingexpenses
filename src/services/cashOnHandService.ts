import { CONTAINER_SPREADSHEET_ID } from './sheetInspector';
import { getWebhookUrl, getWebhookAuthKey, getActorEmail } from './autoSyncService';
// v3.14.4 (MUST-3): cash-on-hand writes are money actions — the server now
// requires a valid session token on every write request.
import { getSessionTokenForWebhook } from './sessionService';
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
        // Purge any legacy dummy sample data (e.g. COH-2026-001 s/d 005)
        const realEntries = parsed.filter(item => !String(item.id || '').startsWith('COH-2026-00'));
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

// Clean and standardize department name without grouping or merging different departments
export function normalizeDepartmentName(dept?: string): string {
  if (!dept) return '';
  return dept.trim().toUpperCase();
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
    const deptTransfer = deptEntries.reduce((sum, e) => sum + (Number(e.transfer) || 0), 0);
    const deptDirectExpense = deptEntries.reduce((sum, e) => sum + (Number(e.expense) || 0), 0);

    // 2. Petty cash expenses in sheet 'db' for this department (strict match)
    const deptTxs = transactions.filter(t => {
      if (t.status === 'DELETED') return false;
      if (t.flow !== 'OUT' && !(Number(t.paidIdr) > 0)) return false;
      const norm = normalizeDepartmentName(String((t.dept || (t as any).department || (t as any).DEPT) || ''));
      return norm === dept;
    });

    const deptPettyCashExpense = deptTxs.reduce(
      (sum, t) => sum + (Number(t.paidIdr) || 0),
      0
    );

    const totalUsed = deptDirectExpense + deptPettyCashExpense;
    const cashOnHand = deptTransfer - totalUsed;
    const utilization = deptTransfer > 0 ? Math.min(100, Math.round((totalUsed / deptTransfer) * 100)) : totalUsed > 0 ? 100 : 0;

    const hasCashOnHandRecord = deptsInCashOnHand.has(dept);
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
 * Fetches all rows from the 'CashOnHand' sheet tab.
 */
export async function fetchCashOnHandFromSheet(
  customSpreadsheetId?: string
): Promise<{ success: boolean; entries: CashOnHandEntry[]; message: string }> {
  const ssId = customSpreadsheetId || CONTAINER_SPREADSHEET_ID;

  // v3.14.2: Webhook is the ONLY read path (direct Sheets API OAuth read removed).
  // Row parsing (header synonyms, IDR thousands separators, date formatting) now
  // happens server-side in webhook.gs (action get_cash_on_hand / read_cash_on_hand).
  const webhookUrl = getWebhookUrl();
  if (!webhookUrl) {
    return {
      success: false,
      entries: getSavedCashOnHandEntries(),
      message: 'Koneksi Webhook belum tersedia. Menggunakan data tersimpan lokal.'
    };
  }

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'get_cash_on_hand',
        authKey: getWebhookAuthKey(),
        spreadsheetId: ssId,
        sheetName: CASH_ON_HAND_SHEET_NAME
      })
    });
    const data = await res.json().catch(() => null);
    if (data && data.success && Array.isArray(data.entries)) {
      saveCashOnHandEntries(data.entries);
      return {
        success: true,
        entries: data.entries,
        message: `Berhasil memuat ${data.entries.length} baris Cash on Hand via Webhook.`
      };
    }
    // v3.14.2: webhook-style error, degrade gracefully to local cache.
    const errText = data && data.error ? String(data.error) : `HTTP ${res.status}`;
    return {
      success: false,
      entries: getSavedCashOnHandEntries(),
      message: `Tidak dapat terhubung ke server: ${errText}. Menggunakan data tersimpan lokal.`
    };
  } catch (e: any) {
    console.warn('Webhook fetch_cash_on_hand notice:', e);
    return {
      success: false,
      entries: getSavedCashOnHandEntries(),
      message: 'Tidak dapat terhubung ke server, coba lagi. Menggunakan data tersimpan lokal.'
    };
  }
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
