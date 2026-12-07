// Service to fetch and parse live Google Sheets data directly via Google Sheets v4 REST API
// v3.9.0: SPREADSHEET_ID canonical source is the webhook's response (or Script Properties on backend).
// This frontend fallback exists for backward compatibility when webhook is not yet configured.
// See webhook.gs → TARGET_SPREADSHEET_ID for the same fallback pattern.
// v3.18.3: the fallback id now comes from gate.config.json `spreadsheetId`
// (optional per-site override; the gitignored local file wins). No company
// id is hard-coded — unconfigured means '' (fail-loud, never another ledger).

import { Transaction } from '../types';
import { parseCurrency, extractCleanUrl, formatToDmy, parseSheetDate } from '../utils/formatters';
import { CATEGORIES, normalizeToStandardCategory } from './coaEngine';
import { fetchSheetViaWebhook } from './webhookReadService';
import { normalizeProjectMonthlyVouchers, isUnnumberedVoucherPlaceholder } from './transactionService';
import { syncApprovalStatusToWorkspace, batchFixVoucherNumbersViaWebhook } from './autoSyncService';
import { SITE_CONFIG } from '../config/siteConfig';

// v3.18.3: per-site spreadsheet id from gate.config.json (`spreadsheetId`,
// OPTIONAL — the canonical source stays the webhook response). Empty when
// unconfigured; call sites already treat it as a last-resort default, so a
// site without it fails explicitly instead of touching another ledger.
export const CONTAINER_SPREADSHEET_ID: string = String(SITE_CONFIG.spreadsheetId || '').trim();

export interface SheetAuditReport {
  spreadsheetId: string;
  sheetFound: boolean;
  totalRows: number;
  headerRow: string[];
  missingMandatoryHeaders: string[];
  sampleTransactions: Transaction[];
  diagnostics: {
    hasTxIdCol: boolean;
    txIdColIndex: number;
    rowsWithEmptyTxId: number;
    rowsWithTxId: number;
    migratedRows: number;
    totalAmountPaid: number;
    totalAmountReceived: number;
    projectCounts: Record<string, number>;
  };
}

export function normalizeSheetCategory(rawCat: string, rawDesc: string, rawCostCode = ''): string {
  return normalizeToStandardCategory(rawCat, rawDesc, rawCostCode);
}

/**
 * In-memory cache for live sheet inspection reports (valid for 25 seconds).
 * Prevents rapid repeated button clicks from exhausting Google Sheets API rate limits.
 */
let cachedInspectionReport: { key: string; time: number; report: SheetAuditReport } | null = null;

export interface FetchRetryConfig {
  maxRetries?: number;          // Default: 4 attempts
  initialDelayMs?: number;      // Default: 1000ms
  maxDelayMs?: number;          // Default: 16000ms (16 seconds ceiling)
  backoffFactor?: number;       // Default: 2 (exponential 1s, 2s, 4s, 8s...)
  retryableStatuses?: number[]; // Default: [429, 500, 502, 503, 504]
}

/**
 * Intelligent fetch wrapper with true Exponential Backoff, Full Jitter, and Retry-After header parsing.
 * Specifically handles HTTP 429 (Rate Limit / Quota Exceeded) and transient 5xx Google server errors.
 * 
 * NOTE: Google Sheets API imposes a strict rate limit of 60 read requests per user per minute
 * and 300 requests per project per minute, regardless of whether the user is the owner of the sheet.
 */
export async function fetchSheetWithRetry(
  url: string,
  options: RequestInit = {},
  config: FetchRetryConfig = {}
): Promise<Response> {
  const maxRetries = config.maxRetries ?? 4;
  const initialDelayMs = config.initialDelayMs ?? 1000;
  const maxDelayMs = config.maxDelayMs ?? 16000;
  const backoffFactor = config.backoffFactor ?? 2;
  const retryableStatuses = config.retryableStatuses ?? [429, 500, 502, 503, 504];

  let attempt = 0;
  let lastError: any = null;
  let lastResponse: Response | null = null;

  const fetchOptions: RequestInit = { cache: 'no-store', ...options };

  while (attempt <= maxRetries) {
    try {
      const res = await fetch(url, fetchOptions);
      lastResponse = res;

      // If response is successful or not in retryable status list, return immediately
      if (!retryableStatuses.includes(res.status)) {
        return res;
      }

      // If we have exhausted all retries, return the response so caller handles final status
      if (attempt >= maxRetries) {
        return res;
      }

      // Determine backoff delay:
      // 1. Check for 'Retry-After' header from Google API
      let delayMs = 0;
      const retryAfterHeader = res.headers.get('Retry-After');
      if (retryAfterHeader) {
        const parsedSec = parseInt(retryAfterHeader, 10);
        if (!isNaN(parsedSec) && parsedSec > 0) {
          delayMs = parsedSec * 1000;
        } else {
          const parsedDate = Date.parse(retryAfterHeader);
          if (!isNaN(parsedDate)) {
            delayMs = Math.max(0, parsedDate - Date.now());
          }
        }
      }

      // 2. Exponential backoff calculation: delay = initialDelay * (factor ^ attempt) + full jitter
      if (delayMs <= 0) {
        const exponentialDelay = initialDelayMs * Math.pow(backoffFactor, attempt);
        // Full jitter (randomize between 0 and 50% of current delay, bounded by 1000ms)
        const jitter = Math.floor(Math.random() * Math.min(1000, Math.max(200, exponentialDelay * 0.4)));
        delayMs = Math.min(maxDelayMs, Math.floor(exponentialDelay + jitter));
      }

      const statusName = res.status === 429 ? 'Rate Limit 429' : `Server Error ${res.status}`;
      console.warn(
        `[Google API Exponential Backoff] ${statusName}. Retrying in ${delayMs}ms (Attempt ${attempt + 1}/${maxRetries})... Endpoint: ${url.split('?')[0]}`
      );

      await new Promise(r => setTimeout(r, delayMs));
      attempt++;
    } catch (err: any) {
      lastError = err;
      if (attempt >= maxRetries) {
        throw err;
      }

      // Exponential backoff for network disconnects / fetch failures
      const exponentialDelay = initialDelayMs * Math.pow(backoffFactor, attempt);
      const jitter = Math.floor(Math.random() * 500);
      const delayMs = Math.min(maxDelayMs, Math.floor(exponentialDelay + jitter));

      console.warn(
        `[Google API Network Retry] Exception: ${err?.message || 'Network Disconnect'}. Retrying in ${delayMs}ms (Attempt ${attempt + 1}/${maxRetries})...`
      );
      await new Promise(r => setTimeout(r, delayMs));
      attempt++;
    }
  }

  if (lastResponse) return lastResponse;
  if (lastError) throw lastError;
  return fetch(url, fetchOptions);
}

/**
 * Zero-Authentication Google Sheets reader via Google Visualization Query API (/gviz/tq).
 * Ensures newly opened devices, Incognito tabs, and field staff (Maker/Approver) can instantly
 * read and synchronize all transactions even before or without manual Google OAuth login,
 * or when Firestore quota is exhausted.
 */
export async function fetchSheetViaGviz(
  ssId: string,
  sheetTab = 'db'
): Promise<{ rawRows: any[][]; formulaRows: any[][] }> {
  const url = `https://docs.google.com/spreadsheets/d/${ssId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetTab)}&_ts=${Date.now()}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Gagal membaca Google Sheets via Gviz: HTTP ${res.status}`);
  }
  const text = await res.text();
  const startIdx = text.indexOf('{');
  const endIdx = text.lastIndexOf('}');
  if (startIdx === -1 || endIdx === -1) {
    throw new Error('Respon Google Sheets Gviz tidak valid.');
  }
  const jsonStr = text.substring(startIdx, endIdx + 1);
  const data = JSON.parse(jsonStr);
  const headers = (data.table?.cols || []).map((c: any) => String(c?.label || '').trim());
  const rows = (data.table?.rows || []).map((r: any) => {
    return (r.c || []).map((cell: any) => {
      if (!cell) return '';
      if (cell.f !== undefined && cell.f !== null) return String(cell.f).trim();
      if (cell.v !== undefined && cell.v !== null) return String(cell.v).trim();
      return '';
    });
  });
  const hasLabels = headers.filter((l: string) => l.length > 0).length >= 2;
  return {
    rawRows: hasLabels ? [headers, ...rows] : rows,
    formulaRows: []
  };
}

/**
 * Zero-auth read that returns `[headerRow, ...dataRows]` regardless of whether
 * Gviz emits populated column labels. The 'Users' tab has duplicate column
 * headers (Password, Last_Updated), which makes Gviz emit empty labels and
 * treat the real header row as data — this helper repairs that.
 */
export async function fetchSheetRowsViaGviz(
  ssId: string,
  sheetTab = 'db'
): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${ssId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetTab)}&_ts=${Date.now()}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Gagal membaca Google Sheets via Gviz: HTTP ${res.status}`);
  }
  const text = await res.text();
  const startIdx = text.indexOf('{');
  const endIdx = text.lastIndexOf('}');
  if (startIdx === -1 || endIdx === -1) {
    throw new Error('Respon Google Sheets Gviz tidak valid.');
  }
  const data = JSON.parse(text.substring(startIdx, endIdx + 1));
  const labels = (data.table?.cols || []).map((c: any) => String(c?.label || '').trim());
  const rows: string[][] = (data.table?.rows || []).map((r: any) =>
    (r.c || []).map((cell: any) => {
      if (!cell) return '';
      if (cell.f !== undefined && cell.f !== null) return String(cell.f).trim();
      if (cell.v !== undefined && cell.v !== null) return String(cell.v).trim();
      return '';
    })
  );
  const hasLabels = labels.filter((l: string) => l.length > 0).length >= 2;
  if (hasLabels) return [labels, ...rows];
  if (rows.length === 0) return [];
  // Empty labels: first data row is the real header
  return [rows[0], ...rows.slice(1)];
}

export function clearSheetInspectionCache(): void {
  cachedInspectionReport = null;
}

export async function inspectLiveGoogleSheet(
  accessToken: string | null,
  customSpreadsheetId?: string,
  bypassCache = false
): Promise<SheetAuditReport> {
  const ssId = customSpreadsheetId || CONTAINER_SPREADSHEET_ID;

  if (bypassCache) {
    cachedInspectionReport = null;
  }

  // Short in-memory dedup (3s) only when bypassCache is false, and never serve if diagnostics had 0 inflow
  const now = Date.now();
  if (
    !bypassCache &&
    cachedInspectionReport &&
    cachedInspectionReport.key === ssId &&
    now - cachedInspectionReport.time < 3000 &&
    (cachedInspectionReport.report.diagnostics?.totalAmountReceived ?? 0) > 0
  ) {
    return cachedInspectionReport.report;
  }

  let rawRows: any[][] = [];
  let formulaRows: any[][] = [];
  let sheetTitle = 'db';

  if (accessToken) {
    try {
      // 1. Direct try: Fetch 'db' tab range directly via authenticated v4 API
      let rangeRes = await fetchSheetWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/db!A1:AZ1000?valueRenderOption=FORMATTED_VALUE`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );

      // If 'db' tab is not found or fails with non-rate-limit error, query metadata to find active tab title
      if (!rangeRes.ok && rangeRes.status !== 429) {
        const metaRes = await fetchSheetWithRetry(
          `https://sheets.googleapis.com/v4/spreadsheets/${ssId}?fields=sheets.properties.title`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );

        if (metaRes.ok) {
          const metaData = await metaRes.json();
          const sheets: any[] = metaData.sheets || [];
          const dbSheetObj = sheets.find((s: any) => {
            const title = (s.properties?.title || '').trim().toLowerCase();
            return title === 'db' || title.includes('database') || title.includes('transaksi');
          });

          if (dbSheetObj) {
            sheetTitle = dbSheetObj.properties.title;
            rangeRes = await fetchSheetWithRetry(
              `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(sheetTitle)}'!A1:AZ1000?valueRenderOption=FORMATTED_VALUE`,
              { headers: { Authorization: `Bearer ${accessToken}` } }
            );
          }
        }
      }

      if (rangeRes.ok) {
        const valuesData = await rangeRes.json();
        rawRows = valuesData.values || [];

        // Fetch formula rows only if needed for hyperlink formula decoding
        const needsFormulaInspection = rawRows.some(row => {
          const val30 = String(row?.[30] || '').trim();
          return val30.startsWith('=') || (val30.length > 0 && !val30.startsWith('http') && val30.toLowerCase().includes('drive'));
        });

        if (needsFormulaInspection) {
          try {
            const formulaRes = await fetchSheetWithRetry(
              `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/'${encodeURIComponent(sheetTitle)}'!A1:AZ1000?valueRenderOption=FORMULA`,
              { headers: { Authorization: `Bearer ${accessToken}` } },
              { maxRetries: 2, initialDelayMs: 1500 }
            );
            if (formulaRes.ok) {
              const formulaData = await formulaRes.json();
              formulaRows = formulaData.values || [];
            }
          } catch {}
        }
      } else {
        // v3.11.1: Try webhook read_sheet first (authenticated, RBAC-checked)
        try {
          const webhookData = await fetchSheetViaWebhook('db');
          if (webhookData && webhookData.rows.length > 0) {
            rawRows = [webhookData.headers, ...webhookData.rows];
          }
        } catch (webhookErr) {
          console.warn('Webhook sheet fetch failed, falling back to Gviz:', webhookErr);
        }
        // Fallback to Gviz reader if webhook also fails (e.g. 401 token expired)
        if (rawRows.length === 0) {
          console.warn('Authenticated sheet fetch returned non-ok status, falling back to public Gviz reader:', rangeRes.status);
          const gviz = await fetchSheetViaGviz(ssId, 'db');
          rawRows = gviz.rawRows;
        }
      }
    } catch (authErr) {
      console.warn('Authenticated sheet fetch failed, trying webhook then Gviz:', authErr);
      // v3.11.1: Try webhook first, then Gviz
      try {
        const webhookData = await fetchSheetViaWebhook('db');
        if (webhookData && webhookData.rows.length > 0) {
          rawRows = [webhookData.headers, ...webhookData.rows];
        }
      } catch {}
      if (rawRows.length === 0) {
        const gviz = await fetchSheetViaGviz(ssId, 'db');
        rawRows = gviz.rawRows;
      }
    }
  } else {
    // Zero-token mode: v3.11.1 — try webhook first (if configured), then Gviz
    try {
      const webhookData = await fetchSheetViaWebhook('db');
      if (webhookData && webhookData.rows.length > 0) {
        rawRows = [webhookData.headers, ...webhookData.rows];
      }
    } catch (webhookErr) {
      console.warn('Webhook fetch failed in zero-token mode, falling back to Gviz:', webhookErr);
    }
    if (rawRows.length === 0) {
      try {
        const gviz = await fetchSheetViaGviz(ssId, 'db');
        rawRows = gviz.rawRows;
      } catch (gvizErr) {
        console.error('Gviz fetch failed:', gvizErr);
        throw gvizErr;
      }
    }
  }

  // Auto-skip leading empty/title rows if row 0 is not the real header row
  while (
    rawRows.length >= 2 &&
    (rawRows[0] || []).filter((c: any) => String(c || '').trim().length > 0).length < 2 &&
    (rawRows[1] || []).filter((c: any) => String(c || '').trim().length > 0).length >= 3
  ) {
    rawRows = rawRows.slice(1);
    if (formulaRows.length > 0) formulaRows = formulaRows.slice(1);
  }

  if (rawRows.length < 2) {
    return {
      spreadsheetId: ssId,
      sheetFound: true,
      totalRows: rawRows.length,
      headerRow: rawRows[0] || [],
      missingMandatoryHeaders: [],
      sampleTransactions: [],
      diagnostics: {
        hasTxIdCol: false,
        txIdColIndex: -1,
        rowsWithEmptyTxId: 0,
        rowsWithTxId: 0,
        migratedRows: 0,
        totalAmountPaid: 0,
        totalAmountReceived: 0,
        projectCounts: {}
      }
    };
  }

  // Map header row (clean and normalize uppercase, stripping parentheses/slashes/dots)
  const normalizeHeaderKey = (s: any): string =>
    String(s || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

  const rawHeaderRow: string[] = rawRows[0] || [];
  const headerMap: Record<string, number> = {};
  rawHeaderRow.forEach((h: any, idx: number) => {
    const cleanH = normalizeHeaderKey(h);
    if (cleanH && headerMap[cleanH] === undefined) {
      headerMap[cleanH] = idx;
    }
  });

  const findIdx = (names: string[], defaultFallback = -1): number => {
    for (const name of names) {
      const clean = normalizeHeaderKey(name);
      if (clean && headerMap[clean] !== undefined) return headerMap[clean];
    }
    // Safe partial substring fallback: avoid short 1-3 char keys (like TO, ID, NO) hijacking longer names (like TOPUP, RECEIVED_IDR)
    for (const [key, val] of Object.entries(headerMap)) {
      if (
        names.some(n => {
          const cleanN = normalizeHeaderKey(n);
          if (!cleanN || cleanN.length < 4) return false;
          if (key.includes(cleanN)) return true;
          if (key.length >= 5 && cleanN.includes(key) && key !== 'TYPE') return true;
          return false;
        })
      ) {
        return val;
      }
    }
    return defaultFallback;
  };

  const findDateIdx = (): number => {
    // 1. Strict exact match for primary transaction date headers
    const primary = ['DATE', 'TX_DATE', 'TANGGAL', 'TGL', 'TRANSACTION_DATE', 'TANGGAL_TRANSAKSI', 'TGL_TRANSAKSI', 'DATE_TX'];
    for (const name of primary) {
      const clean = name.toUpperCase().replace(/[\s\-_]+/g, '_');
      if (headerMap[clean] !== undefined) return headerMap[clean];
    }
    // 2. Partial match excluding audit/update/approval timestamps
    for (const [key, val] of Object.entries(headerMap)) {
      if (
        key.includes('UPDATE') ||
        key.includes('LAST') ||
        key.includes('TIMESTAMP') ||
        key.includes('TIME') ||
        key.includes('CREATE') ||
        key.includes('APPROV')
      ) {
        continue;
      }
      if (primary.some(n => key.includes(n) || n.includes(key))) {
        return val;
      }
    }
    return 0; // Default column 0 is DATE in canonical db sheet
  };

  const findDeptIdx = (): number => {
    const primary = ['DEPT', 'DEPARTEMEN', 'DEPARTMENT', 'DIVISI', 'BAGIAN', 'SEKSI', 'UNIT', 'BIDANG'];
    // 1. Exact clean match
    for (const name of primary) {
      const clean = name.toUpperCase().replace(/[\s\-_]+/g, '_');
      if (headerMap[clean] !== undefined) return headerMap[clean];
    }
    // 2. Alphanumeric stripped match (tolerates 'DEPT.', 'DEPT / DIVISI', etc.)
    for (const [key, val] of Object.entries(headerMap)) {
      const alphaKey = key.replace(/[^A-Z0-9]/g, '');
      if (primary.some(n => alphaKey.includes(n) || n.includes(alphaKey))) {
        return val;
      }
    }
    // 3. Heuristic content scan across data rows for known department values
    const knownDepts = [
      'PROJECT DIRECTOR', 'DRIVER', 'LOGISTIC', 'PURCHASING', 'MEKANIK',
      'SHE', 'HSE', 'OPERASIONAL', 'SURVEY', 'HRD', 'SITE OPERATIONS',
      'COMMERCIAL ENGINEERING', 'FINANCE & ACCOUNTING', 'FINANCE', 'ACCOUNTING'
    ];
    const totalCols = Math.max(rawHeaderRow.length, 30);
    let bestCol = -1;
    let maxDeptHits = 0;
    for (let c = 0; c < totalCols; c++) {
      let hits = 0;
      for (let r = 1; r < Math.min(rawRows.length, 50); r++) {
        const val = String((rawRows[r] && rawRows[r][c]) || '').trim().toUpperCase();
        if (val && knownDepts.some(kd => val === kd || val.includes(kd))) {
          hits++;
        }
      }
      if (hits > maxDeptHits) {
        maxDeptHits = hits;
        bestCol = c;
      }
    }
    if (bestCol >= 0 && maxDeptHits > 0) {
      return bestCol;
    }

    return 12; // Column 12 in canonical db sheet
  };

  const txIdIdx = findIdx(['TX_ID', 'ID_TRANSAKSI', 'TRANSACTION_ID', 'TXID']);
  const dateIdx = findDateIdx();
  const fromToIdx = findIdx(['FROM_TO', 'VENDOR', 'TO', 'DIBAYAR_KEPADA', 'PENERIMA', 'TOKO', 'REKANAN'], 1);
  const costCodeIdx = findIdx(['COST_CODE', 'KODE_AKUN', 'COA', 'AKUN'], 2);
  const descIdx = findIdx(['DESCRIPTION', 'URAIAN', 'KETERANGAN', 'DESC', 'KEPERLUAN'], 3);
  const receivedIdx = findIdx([
    'RECEIVED_IDR', 'RECEIVED', 'TERIMA_IDR', 'TERIMA', 'UANG_MASUK', 'MASUK',
    'KAS_MASUK', 'DANA_MASUK', 'PENERIMAAN', 'INFLOW', 'DEBET', 'DEBIT',
    'TOPUP', 'TOP_UP', 'DROPPING', 'TRANSFER_MASUK'
  ], 4);
  const paidIdx = findIdx(['PAID_IDR', 'PAID', 'BAYAR_IDR', 'KELUAR', 'KAS_KELUAR', 'PENGELUARAN', 'KREDIT', 'NOMINAL', 'JUMLAH', 'AMOUNT'], 5);
  const voucherIdx = findIdx(['VOUCHER_NO', 'VOUCHER', 'NO_VOUCHER', 'NOMOR_VOUCHER'], 7);
  const invIdx = findIdx(['INV_NO', 'INVOICE', 'NO_NOTA', 'NOTA', 'NO_INVOICE'], 8);
  const picIdx = findIdx(['PIC', 'PENANGGUNG_JAWAB', 'PELAKSANA', 'NAMA'], 11);
  const deptIdx = findDeptIdx();
  const noUrutIdx = findIdx(['NO_URUT', 'NO', 'URUT', 'URUTAN'], 14);
  const statusIdx = findIdx(['STATUS', 'STATUS_PERSETUJUAN', 'APPROVAL_STATUS'], 17);

  // 1. Intelligent Category Column (catIdx) Detection:
  // Checks explicit header names first, then scans actual row data for "4. Meal & Staff Welfare", "6. PPE", etc.
  let catIdx = -1;
  const catKeywords = [
    'SIMPLIFIED_CATEGORY',
    'CATEGORY',
    'KATEGORI',
    'KATEGORI_BIAYA',
    'JENIS_BIAYA',
    'JENIS_PENGELUARAN',
    'KLASIFIKASI',
    'KELOMPOK_BIAYA',
    'POS_BIAYA',
    'EXPENSE_CATEGORY',
    'KATEGORI_TRANSAKSI',
    'POS_PENGELUARAN'
  ];

  for (const name of catKeywords) {
    const clean = name.toUpperCase().replace(/[\s\-_]+/g, '_');
    if (headerMap[clean] !== undefined) {
      catIdx = headerMap[clean];
      break;
    }
  }

  // Scan content across data rows to find the exact column holding category strings (e.g. Column W / index 22)
  const totalCols = Math.max(rawHeaderRow.length, 35);
  let bestColIdx = -1;
  let maxCategoryMatches = 0;

  for (let c = 0; c < totalCols; c++) {
    let count = 0;
    for (let r = 1; r < Math.min(rawRows.length, 60); r++) {
      const cellVal = String(rawRows[r]?.[c] || '').trim().toUpperCase();
      if (!cellVal) continue;
      if (
        /^[1-9]\s*[\.\-\)]\s*\w+/.test(cellVal) ||
        cellVal.includes('MEAL & STAFF WELFARE') ||
        cellVal.includes('PPE & SMALL HAND') ||
        cellVal.includes('MATERIALS & FREIGHT') ||
        cellVal.includes('HEAVY MACHINERY') ||
        cellVal.includes('FUEL & LUBRICANTS') ||
        cellVal.includes('SITE VEHICLE') ||
        cellVal.includes('SITE OFFICE') ||
        cellVal.includes('SUBCONTRACTOR') ||
        cellVal.includes('PERMITS, TAXES') ||
        CATEGORIES.some(cat => cellVal.includes(cat.toUpperCase().slice(3)))
      ) {
        count++;
      }
    }
    if (count > maxCategoryMatches) {
      maxCategoryMatches = count;
      bestColIdx = c;
    }
  }

  if (maxCategoryMatches > 0) {
    catIdx = bestColIdx;
  } else if (catIdx < 0) {
    // If Column W (22) exists, prefer 22 per confirmed user spreadsheet structure
    if (rawRows.some(row => row && row[22])) {
      catIdx = 22; // Column W
    } else {
      catIdx = 18; // Column S fallback
    }
  }

  const projIdx = findIdx(['PROJECT_SITE_ID', 'PROJECT_CODE', 'KODE_PROYEK', 'PROYEK', 'PROJECT', 'SITE'], 20);

  // Flow detection: Ensure FLOW never collides with Category Column W (22)
  let flowIdx = findIdx(['FLOW', 'ARUS_KAS', 'ARUS', 'TYPE_FLOW', 'CASH_FLOW', 'IN_OUT'], -1);
  if (flowIdx === catIdx || flowIdx === 22) {
    flowIdx = -1;
  }
  const approvalSmIdx = findIdx(['APPROVAL_SM', 'SETUJU_SM', 'SM_APPROVAL', 'APPROVED_BY_SM', 'SITE_MANAGER'], 15);
  const smApproveTimeIdx = findIdx(['SM_APPROVE_TIME', 'SM_APPROVED_AT', 'WAKTU_SM', 'SM_TIME', 'TGL_APPROVE_SM']);
  const approvalPmIdx = findIdx(['APPROVAL_PM', 'SETUJU_PM', 'PM_APPROVAL', 'APPROVED_BY_PM', 'PROJECT_MANAGER'], 16);
  const pmApproveTimeIdx = findIdx(['PM_APPROVE_TIME', 'PM_APPROVED_AT', 'WAKTU_PM', 'PM_TIME', 'TGL_APPROVE_PM']);
  const whtIdx = findIdx(['WHT_NUMBER', 'WHT', 'POTONGAN_WHT', 'WHT_NO', 'NOMINAL_WHT', 'PPH', 'WHT_AMOUNT']);
  const ppnIdx = findIdx(['PPN_NUMBER', 'PPN', 'VAT', 'PPN_NO', 'NOMINAL_PPN', 'PPN_AMOUNT', 'VAT_NUMBER']);
  // v3.17.18: read back the optional PPh base + persisted WHT article name so
  // the inspect path returns the same fields as get_transactions (webhook.gs).
  const whtBaseIdx = findIdx(['WHT_BASE', 'PPH_BASE', 'DPP_PPH', 'WHT_DPP', 'TAX_BASE_PPH', 'DASAR_PPH', 'DASAR_PPH23', 'PPH23_BASE']);
  const whtTaxNameIdx = findIdx(['WHT_TAX_NAME', 'WHTTAXNAME', 'WHT_ARTICLE', 'PPH_NAME', 'TAX_NAME_PPH']);
  const attachmentIdsIdx = findIdx(['ATTACHMENT_IDS', 'NAMA_FILE_NOTA', 'FILE_NOTA', 'BUKTI_NOTA', 'NOTA_FILE', 'FILE_NAME'], 9);
  const attachmentUrlsIdx = findIdx([
    'ATTACHMENT_URLS', 'ATTACHMENT_URL', 'ATTACHMENTS', 'ATTACHMENT',
    'PDF_LINK', 'PDFLINK', 'LINK_PDF', 'LINKPDF', 'PDF_URL', 'URL_PDF', 'PDF', 'LINK_NOTA', 'NOTA_URL', 'URL_NOTA',
    'DRIVE_URL', 'LINK_DRIVE', 'GOOGLE_DRIVE', 'DRIVE', 'LAMPIRAN', 'LAMPIRAN_PDF',
    'LINK', 'URL', 'BUKTI', 'BUKTI_NOTA', 'BUKTI_BAYAR', 'FILE_URL', 'NOTA',
    'KOLOM_AE', 'COL_AE', 'AE'
  ], 30);

  // Mandatory headers check
  const REQUIRED = ['DATE', 'FROM_TO', 'DESCRIPTION', 'PAID_IDR', 'PROJECT_SITE_ID'];
  const missingMandatory: string[] = [];
  if (dateIdx < 0) missingMandatory.push('DATE / TANGGAL');
  if (fromToIdx < 0) missingMandatory.push('FROM_TO / VENDOR');
  if (descIdx < 0) missingMandatory.push('DESCRIPTION / URAIAN');
  if (paidIdx < 0 && receivedIdx < 0) missingMandatory.push('PAID_IDR / PENGELUARAN');
  if (projIdx < 0) missingMandatory.push('PROJECT_SITE_ID / KODE PROYEK');

  let rowsWithTxId = 0;
  let rowsWithEmptyTxId = 0;
  let migratedRows = 0;
  let totalAmountPaid = 0;
  let totalAmountReceived = 0;
  const projectCounts: Record<string, number> = {};
  const projectMonthlyCounts: Record<string, number> = {};
  const sampleTransactions: Transaction[] = [];
  // Running cash balance (inflow - outflow) across rows in sheet order.
  let runningBalance = 0;

  for (let r = 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row || row.length === 0) continue;

    // Check if row has any meaningful content
    const rowStr = row.join('').trim();
    if (!rowStr) continue;

    const rawTxId = txIdIdx >= 0 ? String(row[txIdIdx] || '').trim() : '';
    const rawNoUrut = noUrutIdx >= 0 ? Number(String(row[noUrutIdx]).replace(/[^\d]/g, '')) || r : r;
    const rawDateVal = dateIdx >= 0 && row[dateIdx] !== undefined && row[dateIdx] !== null && String(row[dateIdx]).trim() !== ''
      ? row[dateIdx]
      : '';
    const rawDate = rawDateVal ? (formatToDmy(rawDateVal) || String(rawDateVal).trim()) : '';
    const rawDesc = descIdx >= 0 ? String(row[descIdx] || '').trim() : `Transaksi baris ${r}`;
    const rawVendor = fromToIdx >= 0 ? String(row[fromToIdx] || '').trim() : '-';

    const rawReceived = receivedIdx >= 0 ? parseCurrency(row[receivedIdx]) : 0;
    const rawPaid = paidIdx >= 0 ? parseCurrency(row[paidIdx]) : 0;

    // Spreadsheet columns RECEIVED and PAID are the strict Single Source of Truth:
    // - Value in PAID column (rawPaid > 0, rawReceived === 0) is ALWAYS money out (flow = 'OUT', finalPaid = rawPaid).
    //   Never let description keywords like "Top Up Electricity" / "Top Up Token" flip a PAID expense into an IN inflow!
    // - Value in RECEIVED column (rawReceived > 0, rawPaid === 0) is ALWAYS money in (flow = 'IN', finalReceived = rawReceived).
    let flow: 'IN' | 'OUT' = 'OUT';
    let finalReceived = 0;
    let finalPaid = 0;

    if (rawPaid > 0 && rawReceived === 0) {
      flow = 'OUT';
      finalPaid = rawPaid;
      finalReceived = 0;
    } else if (rawReceived > 0 && rawPaid === 0) {
      flow = 'IN';
      finalReceived = rawReceived;
      finalPaid = 0;
    } else if (rawPaid > 0 && rawReceived > 0) {
      flow = rawPaid >= rawReceived ? 'OUT' : 'IN';
      finalPaid = rawPaid;
      finalReceived = rawReceived;
    } else if (flowIdx >= 0 && row[flowIdx]) {
      const fVal = String(row[flowIdx]).trim().toUpperCase();
      if (
        fVal === 'IN' ||
        fVal === 'MASUK' ||
        fVal === 'UANG MASUK' ||
        fVal === 'KAS MASUK' ||
        fVal === 'DEBET' ||
        fVal === 'DEBIT' ||
        fVal === 'PENERIMAAN' ||
        fVal === 'TERIMA'
      ) {
        flow = 'IN';
      } else {
        flow = 'OUT';
      }
    }

    totalAmountPaid += finalPaid;
    totalAmountReceived += finalReceived;
    runningBalance += finalReceived - finalPaid;

    // Parse Project Code (default 26IN04)
    let rawProj = projIdx >= 0 ? String(row[projIdx] || '').trim().replace(/[\s\-_]+/g, '').toUpperCase() : '';
    const rawVoucher = voucherIdx >= 0 ? String(row[voucherIdx] || '').trim() : '';

    if (!rawProj) {
      const vMatch = rawVoucher.match(/^([A-Z0-9]{4,8})/);
      if (vMatch) rawProj = vMatch[1].replace(/[\s\-_]+/g, '').toUpperCase();
      else rawProj = '26IN04';
    }
    projectCounts[rawProj] = (projectCounts[rawProj] || 0) + 1;

    // Status normalization
    const sRaw = statusIdx >= 0 ? String(row[statusIdx] || '').trim().toUpperCase() : '';
    let status: Transaction['status'] = 'APPROVED';
    if (sRaw.includes('APPROV') || sRaw.includes('SETUJU') || sRaw === 'OK' || sRaw === 'SELESAI') {
      status = 'APPROVED';
    } else if (sRaw.includes('REJECT_PM') || sRaw.includes('TOLAK_PM')) {
      status = 'REJECT_PM';
    } else if (sRaw.includes('REJECT') || sRaw.includes('TOLAK')) {
      status = 'REJECT_SM';
    } else if (sRaw.includes('PM') || sRaw.includes('L2')) {
      status = 'PENDING_PM';
    } else if (sRaw.includes('SM') || sRaw.includes('L1') || sRaw.includes('PENDING') || sRaw.includes('MENUNGGU')) {
      status = 'PENDING_SM';
    } else {
      // Historical imported rows default to APPROVED so project balances reflect correctly
      status = 'APPROVED';
    }

    // Multi-candidate category extraction with priority:
    // 1. Column W explicitly (index 22 - confirmed by user as official category column)
    // 2. Column catIdx (detected category column from headers/data scan)
    // 3. Any cell in this row that contains standard category patterns
    // 4. Fallback to COA cost code and description keyword inference
    const colW = String(row[22] || '').trim();
    const colCat = catIdx >= 0 ? String(row[catIdx] || '').trim() : '';
    const colS = String(row[18] || '').trim();

    const isCategoryPattern = (str: string) => {
      if (!str) return false;
      const s = str.trim().toUpperCase();
      return (
        /^[1-9]\s*[\.\-\)]/.test(s) ||
        s.includes('MEAL') ||
        s.includes('STAFF WELFARE') ||
        s.includes('PPE') ||
        s.includes('SMALL HAND TOOLS') ||
        s.includes('MATERIALS & FREIGHT') ||
        s.includes('HEAVY MACHINERY') ||
        s.includes('FUEL & LUBRICANTS') ||
        s.includes('SITE VEHICLE') ||
        s.includes('SITE OFFICE') ||
        s.includes('SUBCONTRACTOR') ||
        s.includes('PERMITS, TAXES') ||
        CATEGORIES.some(cat => s.includes(cat.toUpperCase().slice(3)))
      );
    };

    let rawCat = '';
    if (isCategoryPattern(colW)) {
      rawCat = colW;
    } else if (isCategoryPattern(colCat)) {
      rawCat = colCat;
    } else if (colW) {
      rawCat = colW;
    } else if (colCat) {
      rawCat = colCat;
    } else if (isCategoryPattern(colS)) {
      rawCat = colS;
    } else {
      // Scan all cells in this row for any explicit category string
      for (let c = 0; c < row.length; c++) {
        const cellVal = String(row[c] || '').trim();
        if (isCategoryPattern(cellVal)) {
          rawCat = cellVal;
          break;
        }
      }
    }

    const rawCostCode = costCodeIdx >= 0 ? String(row[costCodeIdx] || '').trim() : '';
    const normCategory = normalizeSheetCategory(rawCat, rawDesc, rawCostCode);

    if (!rawTxId) {
      rowsWithEmptyTxId++;
    } else {
      rowsWithTxId++;
      if (rawTxId.startsWith('MIG')) migratedRows++;
    }

    let effectiveTxId = rawTxId;
    if (!effectiveTxId) {
      const childKind: 'PPN' | 'WHT' | 'BC' | null =
        /_(VAT|PPN)$/i.test(rawVoucher) || /-\s*VAT\s*\d/i.test(rawDesc)
          ? 'PPN'
          : /_WHT$/i.test(rawVoucher) || /-\s*WHT\s*\(/i.test(rawDesc)
            ? 'WHT'
            : /_BC$/i.test(rawVoucher) || /-\s*Bank\s*Charge\b/i.test(rawDesc)
              ? 'BC'
              : null;

      if (childKind) {
        // Walk backwards in sampleTransactions to find the preceding parent row for this project
        for (let i = sampleTransactions.length - 1; i >= 0; i--) {
          const prev = sampleTransactions[i];
          const prevIsChild =
            prev.txId.endsWith('_PPN') ||
            prev.txId.endsWith('_WHT') ||
            prev.txId.endsWith('_BC') ||
            /_(VAT|PPN|WHT|BC)$/i.test(prev.voucherNo || '');
          if (!prevIsChild && (!rawProj || prev.projectCode === rawProj)) {
            effectiveTxId = `${prev.txId}_${childKind}`;
            break;
          }
        }
      }
      if (!effectiveTxId) {
        effectiveTxId = `MIG_${rawProj}_${r}_${Date.now()}`;
      }
    }

    // Biarkan rawVoucher apa adanya (kosong tetap '') pada tahap pembacaan baris mentah,
    // agar normalizeProjectMonthlyVouchers() di bawah mengurutkan berdasarkan DATE & PROJECT_SITE_ID
    // terlebih dahulu dan melanjutkan nomor dari urutan tertinggi tanpa menimpa yang sudah terisi.
    const effectiveVoucher = rawVoucher;

    const rawSm = approvalSmIdx >= 0 ? String(row[approvalSmIdx] || '').trim() : '';
    const rawPm = approvalPmIdx >= 0 ? String(row[approvalPmIdx] || '').trim() : '';

    // Smart attachment extraction (supports Column AE, Column K, or explicit header)
    // Priority: checks formulaRow first (decoding =HYPERLINK("...", "...")), then formatted row
    const formulaRow = formulaRows[r] || [];

    const getUrlFromCell = (cellVal: any): string => {
      if (!cellVal) return '';
      const str = String(cellVal).trim();
      const cleaned = extractCleanUrl(str);
      if (cleaned.startsWith('http://') || cleaned.startsWith('https://') || cleaned.includes('drive.google.com')) {
        return cleaned;
      }
      return '';
    };

    let rawAttUrls = '';

    // 1. Check Column AE explicitly (0-based index 30) - check formulaRow first, then formatted row
    if (formulaRow[30]) {
      const u = getUrlFromCell(formulaRow[30]);
      if (u) rawAttUrls = u;
    }
    if (!rawAttUrls && row[30]) {
      const u = getUrlFromCell(row[30]);
      if (u) rawAttUrls = u;
    }

    // 2. Check header-mapped index
    if (!rawAttUrls && attachmentUrlsIdx >= 0) {
      if (formulaRow[attachmentUrlsIdx]) {
        const u = getUrlFromCell(formulaRow[attachmentUrlsIdx]);
        if (u) rawAttUrls = u;
      }
      if (!rawAttUrls && row[attachmentUrlsIdx]) {
        const u = getUrlFromCell(row[attachmentUrlsIdx]);
        if (u) rawAttUrls = u;
      }
    }

    // 3. Check Column K explicitly (0-based index 10)
    if (!rawAttUrls) {
      if (formulaRow[10]) {
        const u = getUrlFromCell(formulaRow[10]);
        if (u) rawAttUrls = u;
      }
      if (!rawAttUrls && row[10]) {
        const u = getUrlFromCell(row[10]);
        if (u) rawAttUrls = u;
      }
    }

    // 4. Auto-detect any cell containing drive.google.com or =HYPERLINK across formulaRow
    if (!rawAttUrls) {
      for (let c = 0; c < formulaRow.length; c++) {
        const cell = String(formulaRow[c] || '').trim();
        if (cell.includes('drive.google.com') || cell.includes('http://') || cell.includes('https://') || cell.toUpperCase().includes('HYPERLINK')) {
          const u = getUrlFromCell(cell);
          if (u) {
            rawAttUrls = u;
            break;
          }
        }
      }
    }

    // 5. Auto-detect any cell containing drive.google.com or http across formatted row
    if (!rawAttUrls) {
      for (let c = 0; c < row.length; c++) {
        const cell = String(row[c] || '').trim();
        if (cell.includes('drive.google.com') || cell.includes('http://') || cell.includes('https://')) {
          const u = getUrlFromCell(cell);
          if (u) {
            rawAttUrls = u;
            break;
          }
        }
      }
    }

    let rawAttIds = attachmentIdsIdx >= 0 ? String(row[attachmentIdsIdx] || '').trim() : '';
    if (!rawAttIds && row[9]) {
      rawAttIds = String(row[9] || '').trim();
    }

    // Smart approval attribution:
    // If status is APPROVED and SM/PM was empty in sheet, populate with standard project authority
    const effectiveSm = rawSm || (status === 'APPROVED' ? 'Adhitya Mahaputera' : '');
    const effectivePm = rawPm || (status === 'APPROVED' ? 'Sun Songkang' : '');

    const rawSmTime = smApproveTimeIdx >= 0 ? String(row[smApproveTimeIdx] || '').trim() : '';
    const rawPmTime = pmApproveTimeIdx >= 0 ? String(row[pmApproveTimeIdx] || '').trim() : '';
    const rawWhtVal = whtIdx >= 0 ? parseCurrency(row[whtIdx]) : 0;
    const rawPpnVal = ppnIdx >= 0 ? parseCurrency(row[ppnIdx]) : 0;
    // v3.17.18: optional PPh base + persisted WHT article name (mirror of
    // webhook.gs get_transactions read-back semantics).
    const rawWhtBaseVal = whtBaseIdx >= 0 ? parseCurrency(row[whtBaseIdx]) : 0;
    const rawWhtTaxNameVal = whtTaxNameIdx >= 0 ? String(row[whtTaxNameIdx] || '').trim() : '';

    sampleTransactions.push({
      txId: effectiveTxId,
      voucherNo: effectiveVoucher,
      txDate: rawDate,
      vendor: rawVendor,
      costCode: costCodeIdx >= 0 ? String(row[costCodeIdx] || 'Auto') : 'Auto',
      description: rawDesc,
      receivedIdr: finalReceived,
      paidIdr: finalPaid,
      balance: runningBalance,
      invNo: invIdx >= 0 ? String(row[invIdx] || '') : '',
      pic: picIdx >= 0 ? String(row[picIdx] || 'DJOLLY P') : 'DJOLLY P',
      dept: deptIdx >= 0 && row[deptIdx] !== undefined ? String(row[deptIdx]).trim() : '',
      type: '',
      noUrut: rawNoUrut,
      approvalSm: effectiveSm,
      smApproveTime: rawSmTime,
      approvalPm: effectivePm,
      pmApproveTime: rawPmTime,
      attachmentIds: rawAttIds,
      attachmentUrls: rawAttUrls,
      status: status,
      simplifiedCategory: normCategory,
      createdBy: 'finance.geotekindo@gmail.com',
      projectCode: rawProj,
      flow: flow,
      wht: rawWhtVal || (effectiveTxId.endsWith('_WHT') ? finalReceived : 0),
      ppn: rawPpnVal || (effectiveTxId.endsWith('_PPN') ? finalPaid : 0),
      whtBase: rawWhtBaseVal > 0 ? rawWhtBaseVal : undefined,
      whtTaxName: rawWhtTaxNameVal,
      source: rawTxId.startsWith('MIG') ? 'system_migration' : 'spreadsheet',
      isMigrated: true
    });
  }

    const normalizedSampleTransactions = normalizeProjectMonthlyVouchers(sampleTransactions);

    const result: SheetAuditReport = {
      spreadsheetId: ssId,
      sheetFound: true,
      totalRows: rawRows.length - 1,
      headerRow: rawHeaderRow,
      missingMandatoryHeaders: missingMandatory,
      sampleTransactions: normalizedSampleTransactions,
      diagnostics: {
        hasTxIdCol: txIdIdx >= 0,
        txIdColIndex: txIdIdx + 1,
        rowsWithEmptyTxId,
        rowsWithTxId,
        migratedRows,
        totalAmountPaid,
        totalAmountReceived,
        projectCounts
      }
    };

    cachedInspectionReport = {
      key: ssId,
      time: Date.now(),
      report: result
    };

    return result;
}

/**
 * Writes back official approval status, approval names (SM/PM), and voucher numbers
 * from the webapp directly into Google Sheets tab 'db'.
 * This ensures the Google Spreadsheet is also officially populated with SuperAdmin/PM/SM signatures.
 */
function indexToColLetter(idx: number): string {
  let letter = '';
  let temp = idx;
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

export async function syncApprovedTransactionsBackToSheet(
  accessToken: string,
  localTransactions: Transaction[],
  customSpreadsheetId?: string
): Promise<{ success: boolean; updatedRows: number; message: string }> {
  const ssId = customSpreadsheetId || CONTAINER_SPREADSHEET_ID;
  if (!accessToken) {
    throw new Error('Belum login dengan akun Google. Otorisasi akun Google diperlukan.');
  }

  // 1. Fetch spreadsheet db data to locate row indices
  const rangeRes = await fetchSheetWithRetry(
    `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/db!A1:AZ1000`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );

  if (!rangeRes.ok) {
    throw new Error(`Gagal membaca spreadsheet: ${rangeRes.statusText}`);
  }

  const valuesData = await rangeRes.json();
  const rawRows: any[][] = valuesData.values || [];
  if (rawRows.length < 2) {
    return { success: true, updatedRows: 0, message: 'Tidak ada baris data di tab db.' };
  }

  const headerRow: string[] = rawRows[0] || [];
  const headerMap: Record<string, number> = {};
  headerRow.forEach((h: any, idx: number) => {
    const clean = String(h || '').trim().toUpperCase().replace(/[\s\-_]+/g, '_');
    if (clean) headerMap[clean] = idx;
  });

  const findIdx = (names: string[], fallback = -1) => {
    for (const name of names) {
      const clean = name.toUpperCase().replace(/[\s\-_]+/g, '_');
      if (headerMap[clean] !== undefined) return headerMap[clean];
    }
    for (const [key, val] of Object.entries(headerMap)) {
      if (names.some(n => key.includes(n.toUpperCase()) || n.toUpperCase().includes(key))) {
        return val;
      }
    }
    return fallback;
  };

  const txIdIdx = findIdx(['TX_ID', 'ID_TRANSAKSI', 'TXID']);
  const voucherIdx = findIdx(['VOUCHER_NO', 'VOUCHER', 'NO_VOUCHER'], 7);
  const statusIdx = findIdx(['STATUS', 'APPROVAL_STATUS'], 17);
  const smIdx = findIdx(['APPROVAL_SM', 'SETUJU_SM', 'SITE_MANAGER'], 15);
  const smTimeIdx = findIdx(['SM_APPROVE_TIME', 'SM_APPROVED_AT', 'WAKTU_SM', 'SM_TIME', 'TGL_APPROVE_SM']);
  const pmIdx = findIdx(['APPROVAL_PM', 'SETUJU_PM', 'PROJECT_MANAGER'], 16);
  const pmTimeIdx = findIdx(['PM_APPROVE_TIME', 'PM_APPROVED_AT', 'WAKTU_PM', 'PM_TIME', 'TGL_APPROVE_PM']);
  const dateIdx = findIdx(['DATE', 'TANGGAL', 'TX_DATE'], 0);
  const descIdx = findIdx(['DESCRIPTION', 'URAIAN', 'DESKRIPSI', 'KETERANGAN'], 3);
  const paidIdx = findIdx(['PAID_IDR', 'KELUAR', 'PENGELUARAN', 'KREDIT'], 5);
  const attUrlIdx = findIdx(['ATTACHMENT_URLS', 'ATTACHMENT_URL', 'ATTACHMENT', 'LINK_NOTA', 'LAMPIRAN'], 30);

  const updates: { range: string; values: any[][] }[] = [];
  let updatedCount = 0;

  // Map local transactions by txId and by voucherNo
  const localMap = new Map<string, Transaction>();
  localTransactions.forEach(t => {
    if (t.txId) localMap.set(t.txId, t);
    if (t.voucherNo) localMap.set(t.voucherNo, t);
  });

  for (let r = 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row || !row.length) continue;

    const rowTxId = txIdIdx >= 0 ? String(row[txIdIdx] || '').trim() : '';
    const rowVoucher = voucherIdx >= 0 ? String(row[voucherIdx] || '').trim() : '';
    const rowDate = dateIdx >= 0 ? String(row[dateIdx] || '').trim() : '';
    const rowDesc = descIdx >= 0 ? String(row[descIdx] || '').trim().toLowerCase() : '';

    // Smart matching: txId -> voucherNo -> fallback by date & desc
    let matched = (rowTxId && localMap.get(rowTxId)) || (rowVoucher && localMap.get(rowVoucher));
    if (!matched && (rowDate || rowDesc)) {
      matched = localTransactions.find(t => {
        const dateMatch = !rowDate || t.txDate === rowDate;
        const descMatch = !rowDesc || (t.description || '').toLowerCase().includes(rowDesc) || rowDesc.includes((t.description || '').toLowerCase());
        return dateMatch && descMatch;
      });
    }

    if (matched && (matched.status === 'APPROVED' || matched.status === 'REIMBURSED')) {
      const sheetRowNum = r + 1;
      let hasChangeInRow = false;

      // Update STATUS if different
      if (statusIdx >= 0 && row[statusIdx] !== 'APPROVED') {
        const colLetter = indexToColLetter(statusIdx);
        updates.push({
          range: `db!${colLetter}${sheetRowNum}`,
          values: [['APPROVED']]
        });
        hasChangeInRow = true;
      }

      // Update APPROVAL_SM if empty
      if (smIdx >= 0 && (!row[smIdx] || String(row[smIdx]).trim() === '')) {
        const colLetter = indexToColLetter(smIdx);
        updates.push({
          range: `db!${colLetter}${sheetRowNum}`,
          values: [[matched.approvalSm || 'Adhitya Mahaputera']]
        });
        hasChangeInRow = true;
      }

      // Update APPROVAL_PM if empty
      if (pmIdx >= 0 && (!row[pmIdx] || String(row[pmIdx]).trim() === '')) {
        const colLetter = indexToColLetter(pmIdx);
        updates.push({
          range: `db!${colLetter}${sheetRowNum}`,
          values: [[matched.approvalPm || 'Sun Songkang']]
        });
        hasChangeInRow = true;
      }

      // Update SM_APPROVE_TIME if empty or updated
      if (smTimeIdx >= 0 && matched.smApproveTime && (!row[smTimeIdx] || String(row[smTimeIdx]).trim() === '')) {
        const colLetter = indexToColLetter(smTimeIdx);
        updates.push({
          range: `db!${colLetter}${sheetRowNum}`,
          values: [[matched.smApproveTime]]
        });
        hasChangeInRow = true;
      }

      // Update PM_APPROVE_TIME if empty or updated
      if (pmTimeIdx >= 0 && matched.pmApproveTime && (!row[pmTimeIdx] || String(row[pmTimeIdx]).trim() === '')) {
        const colLetter = indexToColLetter(pmTimeIdx);
        updates.push({
          range: `db!${colLetter}${sheetRowNum}`,
          values: [[matched.pmApproveTime]]
        });
        hasChangeInRow = true;
      }

      // Update VOUCHER_NO if missing or temporary
      if (voucherIdx >= 0 && (!row[voucherIdx] || isUnnumberedVoucherPlaceholder(String(row[voucherIdx])))) {
        const colLetter = indexToColLetter(voucherIdx);
        updates.push({
          range: `db!${colLetter}${sheetRowNum}`,
          values: [[matched.voucherNo]]
        });
        hasChangeInRow = true;
      }

      // Backfill TX_ID into sheet if it was empty
      if (txIdIdx >= 0 && (!row[txIdIdx] || String(row[txIdIdx]).trim() === '')) {
        const colLetter = indexToColLetter(txIdIdx);
        updates.push({
          range: `db!${colLetter}${sheetRowNum}`,
          values: [[matched.txId]]
        });
        hasChangeInRow = true;
      }

      // Backfill Column AE (or ATTACHMENT_URLS) if present in app and empty in sheet
      const targetAttIdx = attUrlIdx >= 0 ? attUrlIdx : 30;
      if (matched.attachmentUrls && (!row[targetAttIdx] || String(row[targetAttIdx]).trim() === '')) {
        const colLetter = indexToColLetter(targetAttIdx);
        updates.push({
          range: `db!${colLetter}${sheetRowNum}`,
          values: [[matched.attachmentUrls]]
        });
        hasChangeInRow = true;
      }

      if (hasChangeInRow) {
        updatedCount++;
      }
    }
  }

  if (updates.length > 0) {
    const batchRes = await fetchSheetWithRetry(
      `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: updates
        })
      }
    );

    if (!batchRes.ok) {
      throw new Error(`Gagal menulis balik ke Google Sheets: ${batchRes.statusText}`);
    }
  }

  return {
    success: true,
    updatedRows: updatedCount,
    message: updates.length > 0
      ? `Berhasil menulis balik ke Google Sheets! ${updatedCount} baris telah resmi diperbarui dengan status APPROVED, Pejabat Penyetuju (Adhitya Mahaputera & Sun Songkang), dan Nomor Voucher.`
      : 'Semua baris di Google Sheets sudah terisi lengkap dengan status persetujuan & nama pejabat.'
  };
}

/**
 * Auto-corrects petty cash numbering in Google Sheets: writes the official voucher number
 * from the webapp into tab 'db' ONLY for rows whose VOUCHER_NO cell is empty or still contains
 * an underscore placeholder ('__', '___', '____').
 * Rows that already carry a real voucher number are never touched (double safety gate:
 * sheet-side placeholder check + local-side real-number check).
 *
 * Pass localTransactions AFTER assignUnnumberedVouchers() has filled in the numbers,
 * so each matched transaction carries its freshly assigned voucherNo.
 * Supports both direct OAuth Sheets API v4 (when accessToken is provided) and zero-auth
 * Apps Script Webhook fallback (when accessToken is empty or direct write fails).
 */
export async function fixUnnumberedVoucherNumbers(
  accessToken: string | null | undefined,
  localTransactions: Transaction[],
  customSpreadsheetId?: string,
  changedTransactions?: Transaction[]
): Promise<{ success: boolean; updatedRows: number; message: string; needsWebhookUpdate?: boolean }> {
  const ssId = customSpreadsheetId || CONTAINER_SPREADSHEET_ID;

  // Fallback helper: push changed voucher numbers via Webhook (batch first, then per-row update_transaction)
  const pushViaWebhookFallback = async (targets: { txId: string; voucherNo: string }[]) => {
    const validTargets = targets.filter(
      t => t.txId && t.voucherNo && !isUnnumberedVoucherPlaceholder(t.voucherNo)
    );
    if (validTargets.length === 0) {
      return {
        success: true,
        updatedRows: 0,
        message: 'Tidak ada baris berplaceholder yang perlu diperbarui di Google Sheets.'
      };
    }

    // 1. Try batch action 'fix_voucher_numbers' first
    const batchRes = await batchFixVoucherNumbersViaWebhook(validTargets);
    if (batchRes.success && batchRes.updatedRows > 0) {
      cachedInspectionReport = null; // Invalidate read cache so next read fetches updated sheet
      return {
        success: true,
        updatedRows: batchRes.updatedRows,
        message: batchRes.message
      };
    }

    // 2. Fallback to per-row 'update_transaction'
    let pushed = 0;
    let lastError = batchRes.error || '';
    for (const item of validTargets) {
      const res = await syncApprovalStatusToWorkspace(item.txId, {
        VOUCHER_NO: item.voucherNo,
        voucherNo: item.voucherNo
      });
      if (res.success) {
        pushed++;
      } else if (res.message) {
        lastError = res.message;
      }
    }

    if (pushed > 0) {
      cachedInspectionReport = null;
      return {
        success: true,
        updatedRows: pushed,
        message: `${pushed} nomor voucher berhasil ditulis ke Google Sheets via Webhook.`
      };
    }

    const isWebhookScriptIssue =
      lastError.includes('UrlFetchApp') ||
      lastError.includes('external_request') ||
      lastError.includes('token sesi tidak ada') ||
      lastError.includes('Sesi tidak valid');

    return {
      success: false,
      updatedRows: 0,
      needsWebhookUpdate: isWebhookScriptIssue,
      message: isWebhookScriptIssue
        ? `Gagal menulis ke Google Sheets karena script Webhook di Google Apps Script perlu diperbarui (${lastError}). Silakan salin & terapkan ulang kode Webhook.gs terbaru.`
        : `Gagal menulis ke Google Sheets: ${lastError || 'Koneksi Webhook menolak perubahan.'}`
    };
  };

  // 1. Read live 'db' sheet rows (via OAuth v4 if accessToken is present, otherwise via Webhook or Gviz)
  let rawRows: any[][] = [];
  let canUseDirectOAuthWrite = false;

  if (accessToken) {
    try {
      const rangeRes = await fetchSheetWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/db!A1:AZ1000`,
        {
          headers: { Authorization: `Bearer ${accessToken}` }
        }
      );
      if (rangeRes.ok) {
        const valuesData = await rangeRes.json();
        rawRows = valuesData.values || [];
        canUseDirectOAuthWrite = true;
      }
    } catch {}
  }

  if (rawRows.length < 2) {
    try {
      const webhookData = await fetchSheetViaWebhook('db');
      if (webhookData && webhookData.rows.length > 0) {
        rawRows = [webhookData.headers, ...webhookData.rows];
      }
    } catch {}
  }

  if (rawRows.length < 2) {
    try {
      const gviz = await fetchSheetViaGviz(ssId, 'db');
      rawRows = gviz.rawRows;
    } catch {}
  }

  if (rawRows.length < 2) {
    if (changedTransactions && changedTransactions.length > 0) {
      return pushViaWebhookFallback(
        changedTransactions.map(t => ({ txId: t.txId, voucherNo: t.voucherNo }))
      );
    }
    return { success: false, updatedRows: 0, message: 'Gagal membaca data tab db dari Google Sheets.' };
  }

  const headerRow: string[] = rawRows[0] || [];
  const headerMap: Record<string, number> = {};
  headerRow.forEach((h: any, idx: number) => {
    const clean = String(h || '').trim().toUpperCase().replace(/[\s\-_]+/g, '_');
    if (clean) headerMap[clean] = idx;
  });

  const findIdx = (names: string[], fallback = -1) => {
    for (const name of names) {
      const clean = name.toUpperCase().replace(/[\s\-_]+/g, '_');
      if (headerMap[clean] !== undefined) return headerMap[clean];
    }
    for (const [key, val] of Object.entries(headerMap)) {
      if (names.some(n => key.includes(n.toUpperCase()) || n.toUpperCase().includes(key))) {
        return val;
      }
    }
    return fallback;
  };

  const txIdIdx = findIdx(['TX_ID', 'ID_TRANSAKSI', 'TXID']);
  const voucherIdx = findIdx(['VOUCHER_NO', 'VOUCHER', 'NO_VOUCHER'], 7);
  const dateIdx = findIdx(['DATE', 'TANGGAL', 'TX_DATE'], 0);
  const descIdx = findIdx(['DESCRIPTION', 'URAIAN', 'DESKRIPSI', 'KETERANGAN'], 3);

  if (voucherIdx < 0) {
    throw new Error('Kolom VOUCHER_NO tidak ditemukan di tab db.');
  }

  const updates: { range: string; values: any[][] }[] = [];
  const webhookTargetsMap = new Map<string, string>();

  if (changedTransactions) {
    changedTransactions.forEach(t => {
      if (t.txId && t.voucherNo && !isUnnumberedVoucherPlaceholder(t.voucherNo)) {
        webhookTargetsMap.set(t.txId, t.voucherNo);
      }
    });
  }

  // Map local transactions by txId and by voucherNo
  const localMap = new Map<string, Transaction>();
  localTransactions.forEach(t => {
    if (t.txId) localMap.set(t.txId, t);
    if (t.voucherNo && !isUnnumberedVoucherPlaceholder(t.voucherNo)) localMap.set(t.voucherNo, t);
  });

  for (let r = 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row || !row.length) continue;

    // SAFETY GATE #1 (sheet side): only rows whose voucher cell is empty or still has an underscore placeholder (__, ___, ____)
    const rowVoucher = String(row[voucherIdx] || '').trim();
    if (!isUnnumberedVoucherPlaceholder(rowVoucher)) continue;

    const rowTxId = txIdIdx >= 0 ? String(row[txIdIdx] || '').trim() : '';
    const rowDate = dateIdx >= 0 ? String(row[dateIdx] || '').trim() : '';
    const rowDesc = descIdx >= 0 ? String(row[descIdx] || '').trim().toLowerCase() : '';

    // Smart matching: txId -> fallback by date & desc
    let matched = rowTxId ? localMap.get(rowTxId) : undefined;
    if (!matched && (rowDate || rowDesc)) {
      matched = localTransactions.find(t => {
        const parsedRowDate = parseSheetDate(rowDate);
        const parsedTxDate = parseSheetDate(t.txDate);
        const dateMatch = !rowDate || t.txDate === rowDate || (
          parsedRowDate && parsedTxDate &&
          parsedRowDate.getFullYear() === parsedTxDate.getFullYear() &&
          parsedRowDate.getMonth() === parsedTxDate.getMonth() &&
          parsedRowDate.getDate() === parsedTxDate.getDate()
        );
        const descMatch = !rowDesc || (t.description || '').toLowerCase().includes(rowDesc) || rowDesc.includes((t.description || '').toLowerCase());
        return Boolean(dateMatch && descMatch);
      });
    }

    // SAFETY GATE #2 (local side): only write if the webapp copy now carries a real number
    if (!matched || !matched.voucherNo || isUnnumberedVoucherPlaceholder(matched.voucherNo)) continue;

    const sheetRowNum = r + 1;
    updates.push({
      range: `db!${indexToColLetter(voucherIdx)}${sheetRowNum}`,
      values: [[matched.voucherNo]]
    });
    const effectiveId = rowTxId || matched.txId;
    if (effectiveId) {
      webhookTargetsMap.set(effectiveId, matched.voucherNo);
    }
  }

  // If we have direct OAuth write capability, try batchUpdate first
  if (canUseDirectOAuthWrite && accessToken && updates.length > 0) {
    const batchRes = await fetchSheetWithRetry(
      `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: updates
        })
      }
    );

    if (batchRes.ok) {
      cachedInspectionReport = null;
      return {
        success: true,
        updatedRows: updates.length,
        message: `${updates.length} nomor voucher berhasil ditulis ke Google Sheets.`
      };
    }
  }

  const webhookTargets = Array.from(webhookTargetsMap.entries()).map(([txId, voucherNo]) => ({
    txId,
    voucherNo
  }));

  if (webhookTargets.length > 0) {
    return pushViaWebhookFallback(webhookTargets);
  }

  return {
    success: true,
    updatedRows: 0,
    message: 'Semua baris di Google Sheets tab db sudah memiliki nomor voucher resmi.'
  };
}
