import { Transaction, NewTransactionPayload, UserProfile, SystemSettings } from '../types';
import { mapCategoryToCoa } from './coaEngine';
import { parseCurrency, formatRupiah, parseSheetDate } from '../utils/formatters';
import { saveTransactionsToCloud } from './firestoreService';
import { SITE_CONFIG } from '../config/siteConfig';

const STORAGE_KEY = 'gate_petty_cash_transactions_v40_clean';
const SETTINGS_KEY = 'gate_petty_cash_settings_v40';

/**
 * Extracts 4-digit Year-Month code (MMYY) reliably from any date representation
 * e.g. "2026-10-09" or "09/10/2026" -> "1026"
 */
export function extractYmFromTxDate(txDate: string): string {
  const d = parseSheetDate(txDate);
  if (d && !isNaN(d.getTime())) {
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    return `${mm}${yy}`;
  }
  if (txDate && txDate.includes('-') && txDate.length >= 7) {
    return txDate.slice(5, 7) + txDate.slice(2, 4);
  }
  const now = new Date();
  return `${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getFullYear()).slice(-2)}`;
}

/**
 * Parses an existing official voucher number (e.g. "22IN06/1026/005" or "22IN06/IN/1026/005")
 * into its projectCode, 4-digit MMYY period, numeric sequence, and inflow flag.
 * Returns null if empty or still a placeholder.
 */
export function parseVoucherMeta(voucherNo?: string | null): {
  projectCode: string;
  ym: string;
  seq: number;
  isInflow: boolean;
} | null {
  if (!voucherNo || typeof voucherNo !== 'string') return null;
  if (isUnnumberedVoucherPlaceholder(voucherNo)) return null;
  const clean = voucherNo.trim().replace(/_(VAT|WHT|BC|PPN)$/i, '');
  const m = clean.match(/^([A-Z0-9_-]+)\/(?:(IN)\/)?(\d{4})\/(\d+)$/i);
  if (!m) return null;
  return {
    projectCode: m[1].toUpperCase(),
    isInflow: Boolean(m[2]),
    ym: m[3],
    seq: parseInt(m[4], 10) || 0
  };
}

export const DEFAULT_SETTINGS: SystemSettings = {
  ACTIVE_PROJECTS: '26IN04, 22IN06',
  PRINT_LOGO_URL: '',
  PRINT_FORM_NO: 'Form No. FI-FIN-0213-04-RO',
  TAX_PPN_PCT: '11',
  TAX_PPH23_PCT: '2',
  TAX_PPH21_PCT: '2.5',
  TAX_PPH42_PCT: '10',
  COA_PPN_IN: '2221010101 Tax Payable-VAT-General -Input VAT',
  COA_PPH23: '22211601 + JTW4300143 PPh 23',
  COA_PPH21: '22211601 + JTW4300141 PPh 21',
  COA_PPH42: '22211601 + JTW4300148 PPh 4(2)',
  ATTACHMENT_FOLDER_ID: SITE_CONFIG.attachmentFolderId || '',
  FOLDER_EXPORT_ID: '1kCg7M59Uku2KEXpGlG5OoZoiPjMtxGhL',
  COMPANY_LOGO_URL: '',
  APP_LOGO_URL: '',
  PARENT_LOGO_URL: '',
  EMAIL_ENABLED: 'FALSE',
  PRINT_PREPARED_BY_NAME: 'DJOLLY P',
  // v3.12.14: 'TRUE' = show QR on voucher modal & print (default; current behaviour).
  // 'FALSE' = hide QR everywhere. Super Admin toggles in Pengaturan.
  SHOW_QR_ON_VOUCHER: 'TRUE'
};

/**
 * Standard Indonesian / Accounting Date-Time formatter: DD/MM/YYYY HH:mm:ss
 * Essential for Google Sheet PM_APPROVE_TIME / SM_APPROVE_TIME & QR Verification scan.
 */
export function formatDateTimeID(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  const year = d.getFullYear();
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  const seconds = pad(d.getSeconds());
  return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
}

export function getNextGlobalNoUrut(transactions?: Transaction[]): number {
  const all = transactions || getTransactions();
  let maxNo = 0;
  for (const t of all) {
    const num = Number(t.noUrut);
    if (!isNaN(num) && num > maxNo) {
      maxNo = num;
    }
  }
  return maxNo + 1;
}

/**
 * Menghitung nomor urut transaksi bulanan per proyek (1, 2, 3...)
 * Format: 001, 002, dst.
 * Reset ke 001 jika berganti bulan (MMYY) atau berganti proyek.
 * Contoh: 22IN06 pada 1026 -> 22IN06/1026/001 (transaksi pertama bulan itu pada proyek itu)
 * Murni menghitung transaksi pada bulan & proyek tersebut, bukan memakai NO_URUT global sheet db.
 */
export function getNextProjectMonthlySeq(
  transactions: Transaction[],
  projectCode: string,
  txDate: string
): number {
  const pCode = (projectCode || '').trim().toUpperCase();
  const ym = extractYmFromTxDate(txDate);

  let maxSeq = 0;
  let filledCount = 0;

  transactions.forEach(t => {
    if (t.status === 'DELETED') return;
    // Abaikan baris anak pajak (PPN/PPh) dan Bank Charge agar tidak memajukan nomor sequence
    if (
      t.txId?.endsWith('_PPN') ||
      t.txId?.endsWith('_WHT') ||
      t.txId?.endsWith('_BC') ||
      t.voucherNo?.endsWith('_VAT') ||
      t.voucherNo?.endsWith('_WHT') ||
      t.voucherNo?.endsWith('_BC')
    ) {
      return;
    }

    const tProject = (t.projectCode || '').trim().toUpperCase();
    const tYm = extractYmFromTxDate(t.txDate);
    const meta = parseVoucherMeta(t.voucherNo);

    if (meta && meta.projectCode === pCode && meta.ym === ym) {
      filledCount++;
      if (meta.seq > maxSeq) maxSeq = meta.seq;
      return;
    }

    if (tProject === pCode && tYm === ym && !isUnnumberedVoucherPlaceholder(t.voucherNo)) {
      filledCount++;
      const cleanV = String(t.voucherNo || '').trim().replace(/_(VAT|WHT|BC|PPN)$/i, '');
      const tailMatch = cleanV.match(/\/(\d+)$/);
      if (tailMatch) {
        const seqNum = parseInt(tailMatch[1], 10);
        if (!isNaN(seqNum) && seqNum > maxSeq) {
          maxSeq = seqNum;
        }
      }
    }
  });

  return Math.max(maxSeq, filledCount) + 1;
}

/**
 * Format nomor voucher resmi petty cash: kodeproyek/MMYY/nomortransaksi
 * Contoh: 22IN06/1026/001
 * Reset jika ganti bulan atau ganti proyek.
 */
export function generateProjectVoucherNo(
  transactions: Transaction[],
  projectCode: string,
  txDate: string,
  isInflow = false
): string {
  const pCode = (projectCode || 'PROJ').trim().toUpperCase();
  const ym = extractYmFromTxDate(txDate);
  const nextSeq = getNextProjectMonthlySeq(transactions, pCode, txDate);
  const seqStr = String(nextSeq).padStart(3, '0');
  return isInflow ? `${pCode}/IN/${ym}/${seqStr}` : `${pCode}/${ym}/${seqStr}`;
}

/**
 * Checks whether a voucher number is empty or still contains any underscore placeholder
 * such as `26IN04/__26/___`, `26IN04/1026/____`, `22IN06/__26/___`, or `___`.
 */
export function isUnnumberedVoucherPlaceholder(voucherNo?: string | null): boolean {
  if (!voucherNo || typeof voucherNo !== 'string') return true;
  const trimmed = voucherNo.trim();
  if (!trimmed) return true;
  // Exclude valid tax/bank-charge suffixes (_VAT, _WHT, _BC, _PPN) before checking for placeholder underscores
  const withoutTaxSuffix = trimmed.replace(/_(VAT|WHT|BC|PPN)$/i, '');
  return withoutTaxSuffix.includes('__') || withoutTaxSuffix.endsWith('/_') || /^_+$/.test(withoutTaxSuffix);
}

/**
 * Auto-corrects petty cash numbering: assigns the official voucher number to every entry
 * whose voucherNo is empty or still contains an underscore placeholder (`__`, `___`, `____`).
 *
 * Rules:
 * - Entries that already carry a real number are NEVER touched.
 * - DELETED rows and tax child rows (_PPN/_WHT/_BC) are excluded from standalone numbering
 *   (same convention as getNextProjectMonthlySeq / normalizeProjectMonthlyVouchers).
 * - Targets are processed chronologically (parsed txDate, noUrut, createdAt — same ordering as
 *   normalizeProjectMonthlyVouchers). Each assignment folds back into the working list and
 *   still-placeholder entries stay out of the count, so multiple placeholders in the same
 *   project+month receive consecutive numbers instead of duplicates.
 * - Tax/bank-charge child rows (_PPN, _WHT, _BC) whose parent was renumbered are also updated.
 * - Numbering itself delegates to generateProjectVoucherNo (no new numbering logic).
 *
 * Returns a new array; the input is not mutated.
 */
export function assignUnnumberedVouchers(transactions: Transaction[]): Transaction[] {
  const isTaxChild = (t: Transaction) =>
    !!t.txId && (t.txId.endsWith('_PPN') || t.txId.endsWith('_WHT') || t.txId.endsWith('_BC'));
  const hasPlaceholder = (t: Transaction) => isUnnumberedVoucherPlaceholder(t.voucherNo);

  const targets = transactions.filter(
    t => t.status !== 'DELETED' && !isTaxChild(t) && hasPlaceholder(t)
  );
  if (targets.length === 0) return transactions.slice();

  targets.sort((a, b) => {
    const timeA = parseSheetDate(a.txDate)?.getTime() ?? 0;
    const timeB = parseSheetDate(b.txDate)?.getTime() ?? 0;
    if (timeA !== timeB) return timeA - timeB;
    const nuA = Number(a.noUrut) || 0;
    const nuB = Number(b.noUrut) || 0;
    if (nuA !== nuB) return nuA - nuB;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });

  let working = transactions.slice();
  const updatedParentVouchers = new Map<string, string>();

  targets.forEach(target => {
    // Same repair call as the single-entry flow: next sequence = count of the other
    // project+month members + 1. Exclude this entry itself and any not-yet-processed
    // placeholders so they don't advance the sequence before their turn.
    const others = working.filter(c => c.txId !== target.txId && !hasPlaceholder(c));
    const isInflow = target.flow === 'IN' || target.type === 'TOPUP';
    const newVoucher = generateProjectVoucherNo(others, target.projectCode, target.txDate, isInflow);
    updatedParentVouchers.set(target.txId, newVoucher);
    working = working.map(c => (c.txId === target.txId ? { ...c, voucherNo: newVoucher } : c));
  });

  // Also synchronize any child tax/BC rows whose parent received a real voucher number
  working = working.map(c => {
    if (!isTaxChild(c)) return c;
    const parentId = c.txId.replace(/_(PPN|WHT|BC)$/, '');
    const parentVoucher = updatedParentVouchers.get(parentId);
    if (!parentVoucher) return c;
    const cleanParent = parentVoucher.replace(/_(VAT|WHT|BC)$/, '');
    if (c.txId.endsWith('_PPN')) return { ...c, voucherNo: `${cleanParent}_VAT` };
    if (c.txId.endsWith('_WHT')) return { ...c, voucherNo: `${cleanParent}_WHT` };
    if (c.txId.endsWith('_BC')) return { ...c, voucherNo: `${cleanParent}_BC` };
    return c;
  });

  return working;
}

/**
 * v3.17.18: shared effective-WHT metadata resolver - SINGLE source of truth
 * for both the on-screen voucher card (PettyCashVoucherCard) and the printed
 * PDF (pdfService), so the two can never drift again ("PDF right, modal
 * wrong" was exactly a two-copies-of-the-same-logic bug).
 *
 * Resolution order per field:
 *   list       - explicit allTransactions array (caller's live list), then the
 *               localStorage cache (gate_petty_cash_transactions_v40_clean).
 *   effWht     - tx.wht, else WHT child (receivedIdr, paidIdr, wht), else 0.
 *   whtBase    - tx.whtBase, else WHT child whtBase, else full DPP (baseAmount).
 *   whtTaxName - persisted whtTaxName (tx, then localStorage parent, then WHT
 *               child). When present this BYPASSES detectWhtArticleName guessing
 *               entirely; only when absent does detection run (unchanged).
 *
 * OFF-path guarantee: with no whtBase, no whtTaxName, and no WHT child row,
 * the returned values match the v3.17.17 inline logic exactly.
 */
export interface EffectiveWhtMeta {
  effPpn: number;
  effWht: number;
  effBankCharge: number;
  baseAmount: number;
  whtBase: number;
  whtBaseFellBackToDpp: boolean;
  // v3.17.19 (F6): explicit "did the user actually fill a PPh base?" flag.
  // whtBase itself still falls back to full DPP (needed as whtPct denominator
  // — that math is correct and unchanged); ONLY the display gate uses this.
  // Reuses the existing whtBaseFellBackToDpp (zero consumers elsewhere) —
  // no duplicate logic. User 2026-12-01: PPh Base row shows ONLY when a real
  // base was entered (parent tx.whtBase > 0 or child _WHT row whtBase > 0).
  whtBaseIsUserInput: boolean;
  persistedWhtTaxName: string;
  whtTaxName: string;
  whtPct: string;
  ppnPct: string;
  // v3.17.19 (F1): anomaly flag — set when the PERSISTED article name is kept
  // as display truth but contradicts the ratio-implied article from the
  // WHT-to-base percentage. Renderers (voucher card + PDF) MUST surface a
  // visible "rate mismatch" note when this is set; the persisted name itself
  // is NOT overridden (per user decision 2026-12-01: keep persisted name +
  // visibly flag the anomaly, never silently coerce by rate).
  whtAnomaly: 'rate_mismatch' | null;
  whtExpectedArticle: string; // ratio-implied article ('PPh 21'|'PPh 23'|'PPh 4(2)') when anomaly set
  whtExpectedPct: string;     // canonical normal rate of the expected article
}

export function resolveEffectiveWhtMeta(
  tx: Transaction,
  allTransactions?: Transaction[]
): EffectiveWhtMeta {
  const baseAmount = tx.paidIdr || tx.receivedIdr || 0;

  // Candidate list: caller-provided live list first, then the localStorage
  // cache (the PDF path historically had no live list and re-read the cache;
  // that recovery is now part of THIS shared helper so the modal gets it too).
  let list: Transaction[] = Array.isArray(allTransactions) ? allTransactions : [];
  let storedParent: Transaction | undefined = undefined;
  try {
    const stored = localStorage.getItem('gate_petty_cash_transactions_v40_clean');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        if (list.length === 0) list = parsed;
        storedParent = parsed.find((c: any) => c && c.txId === tx.txId);
      }
    }
  } catch {}

  const ppnChild = findTaxChildRow(list, tx, 'PPN');
  const whtChild = findTaxChildRow(list, tx, 'WHT');
  const bcChild = findTaxChildRow(list, tx, 'BC');

  const effPpn = tx.ppn || (ppnChild ? ppnChild.paidIdr || ppnChild.receivedIdr || ppnChild.ppn || 0 : 0);
  const effWht = tx.wht || (whtChild ? whtChild.receivedIdr || whtChild.paidIdr || whtChild.wht || 0 : 0);
  const effBankCharge = tx.bankCharge || (bcChild ? bcChild.paidIdr || bcChild.receivedIdr || bcChild.bankCharge || 0 : 0) || 0;

  const whtBase = (tx.whtBase && tx.whtBase > 0)
    ? tx.whtBase
    : ((whtChild?.whtBase && whtChild.whtBase > 0) ? whtChild.whtBase : baseAmount);
  const whtBaseFellBackToDpp = !(tx.whtBase && tx.whtBase > 0) && !(whtChild?.whtBase && whtChild.whtBase > 0);

  // Persisted article name: parent tx, then localStorage parent, then WHT child.
  const persistedWhtTaxName =
    String(tx.whtTaxName || '').trim() ||
    String(storedParent?.whtTaxName || '').trim() ||
    String(whtChild?.whtTaxName || '').trim();

  // Only guess when no persisted name exists (detectWhtArticleName internals
  // are NOT modified - they are under separate audit).
  const whtTaxName = effWht > 0
    ? (persistedWhtTaxName || detectWhtArticleName({
        whtTaxName: tx.whtTaxName,
        childWhtTaxName: whtChild?.whtTaxName,
        childCostCode: whtChild?.costCode,
        childDescription: whtChild?.description,
        childCategory: whtChild?.simplifiedCategory,
        parentDescription: tx.description,
        whtAmount: effWht,
        dppAmount: whtBase
      }))
    : persistedWhtTaxName;

  const whtPct = resolveTaxPercentage(effWht, whtBase, whtChild?.description, [2, 2.5, 4, 5, 10, 20], '2');
  const ppnPct = resolveTaxPercentage(effPpn, baseAmount, ppnChild?.description, [11, 12, 1.1, 1.2], '11');

  // v3.17.19 (F1): anomaly detection at the helper layer — detectWhtArticleName
  // internals stay untouched (twice audited). When a persisted article name is
  // kept as display truth, check it against the ratio-implied article from the
  // WHT-to-base percentage using the SAME rate table and tolerances as
  // detectWhtArticleName. On conflict we keep the persisted name (user
  // decision) and set whtAnomaly so renderers can flag it visibly.
  let whtAnomaly: 'rate_mismatch' | null = null;
  let whtExpectedArticle = '';
  let whtExpectedPct = '';
  if (effWht > 0 && whtBase > 0 && persistedWhtTaxName) {
    const pctNum = (effWht / whtBase) * 100;
    const rateImplied: 'PPh 21' | 'PPh 23' | 'PPh 4(2)' | null =
      Math.abs(pctNum - 2.5) <= 0.15 || Math.abs(pctNum - 5) <= 0.15
        ? 'PPh 21'
        : Math.abs(pctNum - 2) <= 0.15 || Math.abs(pctNum - 4) <= 0.15
          ? 'PPh 23'
          : Math.abs(pctNum - 10) <= 0.25 || Math.abs(pctNum - 20) <= 0.25
            ? 'PPh 4(2)'
            : null;
    // parseArticle mirror of detectWhtArticleName's parser (substring rules).
    const s = persistedWhtTaxName;
    const persistedArticle: 'PPh 21' | 'PPh 23' | 'PPh 4(2)' | null =
      /21/.test(s) ? 'PPh 21'
        : /4\s*\(\s*2\s*\)|pph\s*(?:pasal\s*)?4\s*(?:\(\s*2\s*\)|2)\b|42/i.test(s) ? 'PPh 4(2)'
          : /23/.test(s) ? 'PPh 23'
            : null;
    if (rateImplied && persistedArticle && persistedArticle !== rateImplied) {
      whtAnomaly = 'rate_mismatch';
      whtExpectedArticle = rateImplied;
      whtExpectedPct = rateImplied === 'PPh 21' ? '2.5' : rateImplied === 'PPh 23' ? '2' : '10';
    }
  }

  return { effPpn, effWht, effBankCharge, baseAmount, whtBase, whtBaseFellBackToDpp, whtBaseIsUserInput: !whtBaseFellBackToDpp, persistedWhtTaxName, whtTaxName, whtPct, ppnPct, whtAnomaly, whtExpectedArticle, whtExpectedPct };
}

/**
 * Finds the exact tax or bank-charge child row (_PPN, _WHT, _BC) belonging to a parent transaction.
 * Priority:
 * 1. Exact txId match (`${parentTx.txId}_${kind}`) across the entire transaction list.
 *    This prevents `.find()` from accidentally matching an earlier row in the array
 *    that happens to have a colliding or placeholder voucherNo.
 * 2. Fallback to voucherNo suffix match (`${cleanParentVoucher}_VAT` / `_WHT` / `_BC`) ONLY when
 *    parentTx has a real (non-placeholder) voucherNo AND the candidate child row does not
 *    explicitly belong to a different parent's txId.
 */
export function findTaxChildRow(
  allTransactions: Transaction[],
  parentTx: Pick<Transaction, 'txId' | 'voucherNo' | 'projectCode' | 'txDate' | 'noUrut'>,
  kind: 'PPN' | 'WHT' | 'BC'
): Transaction | undefined {
  if (!Array.isArray(allTransactions) || allTransactions.length === 0 || !parentTx) {
    return undefined;
  }

  const parentId = String(parentTx.txId || '').trim();
  const txIdSuffix = `_${kind}`;

  // Pass 1: Strict txId match (${parentId}_PPN / _WHT / _BC)
  if (parentId) {
    const exactById = allTransactions.find(c => c && c.txId === `${parentId}${txIdSuffix}`);
    if (exactById) return exactById;
  }

  // Pass 2: Voucher-based fallback (only for real, non-placeholder voucher numbers)
  const rawParentVoucher = String(parentTx.voucherNo || '').trim();
  if (!rawParentVoucher || isUnnumberedVoucherPlaceholder(rawParentVoucher)) {
    return undefined;
  }

  const cleanParentVoucher = rawParentVoucher.replace(/_(VAT|WHT|BC|PPN)$/i, '');
  const expectedVoucherSuffixes =
    kind === 'PPN' ? [`${cleanParentVoucher}_VAT`, `${cleanParentVoucher}_PPN`] : [`${cleanParentVoucher}_${kind}`];

  return allTransactions.find(c => {
    if (!c) return false;
    const cTxId = String(c.txId || '').trim();
    const cVoucher = String(c.voucherNo || '').trim();

    // If the candidate child has an explicit non-migrated parent txId that differs from parentTx.txId,
    // reject it immediately so a duplicate/colliding voucherNo can never cross-contaminate PPh types.
    if (parentId && !parentId.startsWith('MIG_') && cTxId.endsWith(txIdSuffix)) {
      const candidateParentId = cTxId.slice(0, -txIdSuffix.length);
      if (candidateParentId && !candidateParentId.startsWith('MIG_') && candidateParentId !== parentId) {
        return false;
      }
    }

    if (expectedVoucherSuffixes.includes(cVoucher)) {
      return true;
    }

    if (cTxId.endsWith(txIdSuffix) && (cVoucher === cleanParentVoucher || expectedVoucherSuffixes.includes(cVoucher))) {
      return true;
    }

    return false;
  });
}

/**
 * Normalizes all transactions so voucher numbers follow [projectCode]/[MMYY]/[nomortransaksi]
 * grouped by projectCode and MMYY, ordered chronologically.
 */
export function normalizeProjectMonthlyVouchers(transactions: Transaction[]): Transaction[] {
  const groups = new Map<string, Transaction[]>();

  transactions.forEach(t => {
    if (t.status === 'DELETED') return;
    if (
      t.txId?.endsWith('_PPN') ||
      t.txId?.endsWith('_WHT') ||
      t.txId?.endsWith('_BC') ||
      t.voucherNo?.endsWith('_VAT') ||
      t.voucherNo?.endsWith('_PPN') ||
      t.voucherNo?.endsWith('_WHT') ||
      t.voucherNo?.endsWith('_BC')
    ) {
      return;
    }

    const pCode = (t.projectCode || 'PROJ').trim().toUpperCase();
    const ym = extractYmFromTxDate(t.txDate);
    const key = `${pCode}__${ym}`;

    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key)!.push(t);
  });

  const voucherMap = new Map<string, string>();

  groups.forEach((txList, key) => {
    const [pCode, ym] = key.split('__');
    txList.sort((a, b) => {
      const timeA = parseSheetDate(a.txDate)?.getTime() ?? 0;
      const timeB = parseSheetDate(b.txDate)?.getTime() ?? 0;
      if (timeA !== timeB) return timeA - timeB;
      const nuA = Number(a.noUrut) || 0;
      const nuB = Number(b.noUrut) || 0;
      if (nuA !== nuB) return nuA - nuB;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });

    // 1. Jangan pernah mengganti VOUCHER_NO yang sudah terisi; catat nomor urut tertinggi yang sudah ada
    let maxExistingSeq = 0;
    let filledCount = 0;
    txList.forEach(t => {
      const rawV = (t.voucherNo || '').trim();
      if (rawV && !isUnnumberedVoucherPlaceholder(rawV)) {
        filledCount++;
        const meta = parseVoucherMeta(rawV);
        if (meta && meta.seq > maxExistingSeq) {
          maxExistingSeq = meta.seq;
        } else {
          const cleanV = rawV.replace(/_(VAT|WHT|BC|PPN)$/i, '');
          const tail = cleanV.match(/\/(\d+)$/);
          if (tail) {
            const s = parseInt(tail[1], 10);
            if (!isNaN(s) && s > maxExistingSeq) maxExistingSeq = s;
          }
        }
      }
    });

    // 2. Untuk baris yang masih kosong atau placeholder (___), lanjutkan nomor dari urutan tertinggi berdasarkan urutan DATE
    let runningSeq = Math.max(maxExistingSeq, filledCount);
    txList.forEach(t => {
      if (t.voucherNo && t.voucherNo.trim() && !isUnnumberedVoucherPlaceholder(t.voucherNo)) {
        voucherMap.set(t.txId, t.voucherNo.trim());
      } else {
        runningSeq++;
        const seqStr = String(runningSeq).padStart(3, '0');
        const isInflow = t.flow === 'IN' || t.type === 'TOPUP';
        const targetVoucher = isInflow ? `${pCode}/IN/${ym}/${seqStr}` : `${pCode}/${ym}/${seqStr}`;
        voucherMap.set(t.txId, targetVoucher);
      }
    });
  });

  const voucherNormalized = transactions.map(t => {
    if (t.txId?.endsWith('_PPN')) {
      const parentId = t.txId.replace(/_PPN$/, '');
      const parentVoucher = voucherMap.get(parentId) || t.voucherNo;
      if (parentVoucher) {
        const cleanParent = parentVoucher.replace(/_(VAT|WHT|BC|PPN)$/i, '');
        return { ...t, voucherNo: `${cleanParent}_VAT` };
      }
    }
    if (t.txId?.endsWith('_WHT')) {
      const parentId = t.txId.replace(/_WHT$/, '');
      const parentVoucher = voucherMap.get(parentId) || t.voucherNo;
      if (parentVoucher) {
        const cleanParent = parentVoucher.replace(/_(VAT|WHT|BC|PPN)$/i, '');
        return { ...t, voucherNo: `${cleanParent}_WHT` };
      }
    }
    if (t.txId?.endsWith('_BC')) {
      const parentId = t.txId.replace(/_BC$/, '');
      const parentVoucher = voucherMap.get(parentId) || t.voucherNo;
      if (parentVoucher) {
        const cleanParent = parentVoucher.replace(/_(VAT|WHT|BC|PPN)$/i, '');
        return { ...t, voucherNo: `${cleanParent}_BC` };
      }
    }
    const newVoucher = voucherMap.get(t.txId);
    if (newVoucher) {
      return { ...t, voucherNo: newVoucher };
    }
    return t;
  });

  // Hydrate parent transaction tax & bankCharge metadata from child rows (_PPN/_VAT, _WHT, _BC)
  // so rows synced from Google Sheets never lose their WHT article name, bankCharge, or tax amounts.
  return voucherNormalized.map(t => {
    const isChild =
      t.txId?.endsWith('_PPN') ||
      t.txId?.endsWith('_WHT') ||
      t.txId?.endsWith('_BC') ||
      t.voucherNo?.endsWith('_VAT') ||
      t.voucherNo?.endsWith('_PPN') ||
      t.voucherNo?.endsWith('_WHT') ||
      t.voucherNo?.endsWith('_BC');
    if (isChild || t.flow === 'IN') return t;

    const ppnChild = findTaxChildRow(voucherNormalized, t, 'PPN');
    const whtChild = findTaxChildRow(voucherNormalized, t, 'WHT');
    const bcChild = findTaxChildRow(voucherNormalized, t, 'BC');

    const effPpn = t.ppn || (ppnChild ? ppnChild.paidIdr || ppnChild.receivedIdr || ppnChild.ppn || 0 : 0);
    const effWht = t.wht || (whtChild ? whtChild.receivedIdr || whtChild.paidIdr || whtChild.wht || 0 : 0);
    const effBc = t.bankCharge || (bcChild ? bcChild.paidIdr || bcChild.receivedIdr || bcChild.bankCharge || 0 : 0);
    const dppAmt = t.paidIdr || 0;
    // v3.17.16: rate inference must use the PPh base when present, else a
    // smaller WHT (15.760 on base 788.000) reads as 0.25% of full DPP and
    // detectWhtArticleName misclassifies it as a non-standard rate.
    const whtDenom = (t.whtBase && t.whtBase > 0) ? t.whtBase : dppAmt;
    const effWhtName =
      effWht > 0
        ? detectWhtArticleName({
            whtTaxName: t.whtTaxName,
            childWhtTaxName: whtChild?.whtTaxName,
            childCostCode: whtChild?.costCode,
            childDescription: whtChild?.description,
            childCategory: whtChild?.simplifiedCategory,
            parentDescription: t.description,
            whtAmount: effWht,
            dppAmount: whtDenom
          })
        : t.whtTaxName;

    let inferred2xNpwp: boolean | undefined = undefined;
    if (effWht > 0 && whtDenom > 0) {
      const pct = (effWht / whtDenom) * 100;
      if (
        (effWhtName === 'PPh 23' && Math.abs(pct - 4) <= 0.15) ||
        (effWhtName === 'PPh 21' && Math.abs(pct - 5) <= 0.15) ||
        (effWhtName === 'PPh 4(2)' && Math.abs(pct - 20) <= 0.25)
      ) {
        inferred2xNpwp = true;
      }
    }

    const effTanpaNpwp =
      t.tanpaNpwp !== undefined
        ? t.tanpaNpwp
        : whtChild?.tanpaNpwp ||
          (whtChild?.description ? /no\s*npwp|tanpa\s*npwp/i.test(whtChild.description) : undefined) ||
          inferred2xNpwp;

    if (
      effPpn !== (t.ppn || 0) ||
      effWht !== (t.wht || 0) ||
      effBc !== (t.bankCharge || 0) ||
      (effWht > 0 && effWhtName !== t.whtTaxName) ||
      (effTanpaNpwp !== undefined && effTanpaNpwp !== t.tanpaNpwp)
    ) {
      return {
        ...t,
        ...(effPpn > 0 ? { ppn: effPpn } : {}),
        ...(effWht > 0 ? { wht: effWht, whtTaxName: effWhtName } : {}),
        ...(effBc > 0 ? { bankCharge: effBc } : {}),
        ...(effTanpaNpwp !== undefined ? { tanpaNpwp: effTanpaNpwp } : {})
      };
    }
    return t;
  });
}

/**
 * Strictly identifies the WHT tax article ('PPh 21' | 'PPh 23' | 'PPh 4(2)')
 * without false-matching random numbers like dates ("tgl 21") or quantities ("4 galon")
 * in the main transaction description.
 */
export function detectWhtArticleName(input: {
  whtTaxName?: string | null;
  childWhtTaxName?: string | null;
  childCostCode?: string | null;
  childDescription?: string | null;
  childCategory?: string | null;
  parentDescription?: string | null;
  whtAmount?: number;
  dppAmount?: number;
}): 'PPh 21' | 'PPh 23' | 'PPh 4(2)' {
  const parseArticle = (raw?: string | null): 'PPh 21' | 'PPh 23' | 'PPh 4(2)' | null => {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (/21/.test(s)) return 'PPh 21';
    if (/4\s*\(\s*2\s*\)|pph\s*(?:pasal\s*)?4\s*(?:\(\s*2\s*\)|2)\b|42/i.test(s)) return 'PPh 4(2)';
    if (/23/.test(s)) return 'PPh 23';
    return null;
  };

  const wht = Number(input.whtAmount) || 0;
  const dpp = Number(input.dppAmount) || 0;
  const pct = wht > 0 && dpp > 0 ? (wht / dpp) * 100 : 0;

  // Standard rate classification in GATE:
  // - PPh 21: 2.5% (normal) or 5% (Tanpa NPWP 2x / legacy 5%)
  // - PPh 23: 2% (normal) or 4% (Tanpa NPWP 2x)
  // - PPh 4(2): 10% (normal) or 20% (Tanpa NPWP 2x)
  const rateImpliedArticle: 'PPh 21' | 'PPh 23' | 'PPh 4(2)' | null =
    pct > 0
      ? Math.abs(pct - 2.5) <= 0.15 || Math.abs(pct - 5) <= 0.15
        ? 'PPh 21'
        : Math.abs(pct - 2) <= 0.15 || Math.abs(pct - 4) <= 0.15
          ? 'PPh 23'
          : Math.abs(pct - 10) <= 0.25 || Math.abs(pct - 20) <= 0.25
            ? 'PPh 4(2)'
            : null
      : null;

  // Helper to check if a given article is consistent with the actual WHT-to-DPP percentage
  const isConsistentWithRate = (article: 'PPh 21' | 'PPh 23' | 'PPh 4(2)'): boolean => {
    if (!rateImpliedArticle) return true; // non-standard custom rate: trust explicit metadata
    return article === rateImpliedArticle;
  };

  // 1. Explicit whtTaxName on parent row takes highest priority WHEN consistent with the WHT/DPP rate.
  //    If parentExplicit was polluted by a stale/colliding child row (e.g. "PPh 4(2)" on a 2.5% PPh 21
  //    or 2% PPh 23 transaction), rateImpliedArticle prevents "WHT (PPh 4(2)) 2.5%" mismatches.
  const parentExplicit = parseArticle(input.whtTaxName);
  if (parentExplicit && isConsistentWithRate(parentExplicit)) {
    return parentExplicit;
  }

  // 2. Check WHT-to-DPP percentage when both amounts are positive:
  //    - 2.5% is uniquely PPh 21 in Indonesian WHT (never PPh 23 or PPh 4(2))
  //    - If the child row's recorded rate or article mismatches the actual WHT/DPP ratio,
  //      infer from the actual rate so we never produce "WHT (PPh 4(2)) 2.5%" or "WHT (PPh 23) 10%"
  if (pct > 0) {
    if (Math.abs(pct - 2.5) <= 0.15) return 'PPh 21';

    const childDesc = String(input.childDescription || '');
    const rateMatch = childDesc.match(/-\s*WHT\s*\([^)]*\)\s*(\d+(?:[.,]\d+)?)\s*%/i);
    if (rateMatch && rateMatch[1]) {
      const childPct = parseFloat(rateMatch[1].replace(',', '.'));
      if (isFinite(childPct) && Math.abs(childPct - pct) > 0.25 && rateImpliedArticle) {
        return rateImpliedArticle;
      }
    }
  }

  // 3. Child explicit whtTaxName (verified against rate consistency)
  const childExplicit = parseArticle(input.childWhtTaxName);
  if (childExplicit && isConsistentWithRate(childExplicit)) {
    return childExplicit;
  }

  // 4. Child COA costCode (e.g. 210401 / JTW4300141 = PPh 21, 210402 / JTW4300143 = PPh 23, 210403 / JTW4300148 = PPh 4(2))
  const coa = String(input.childCostCode || '').trim();
  if (coa) {
    if (/\b210401\b|JTW4300141|pph\s*21/i.test(coa) && isConsistentWithRate('PPh 21')) return 'PPh 21';
    if (/\b210403\b|JTW4300148|pph\s*4\s*(?:\(\s*2\s*\)|2)/i.test(coa) && isConsistentWithRate('PPh 4(2)')) return 'PPh 4(2)';
    if (/\b210402\b|JTW4300143|pph\s*23/i.test(coa) && isConsistentWithRate('PPh 23')) return 'PPh 23';
  }

  // 5. Explicit PPh / WHT marker in child description, child category, or parent description
  for (const textCandidate of [input.childDescription, input.childCategory, input.parentDescription]) {
    const txt = String(textCandidate || '');
    if (!txt) continue;
    if (/\bpph\s*(?:pasal\s*)?21\b|\bwht\s*\(\s*pph\s*21\s*\)/i.test(txt) && isConsistentWithRate('PPh 21')) {
      return 'PPh 21';
    }
    if (
      /\bpph\s*(?:pasal\s*)?4\s*(?:\(\s*2\s*\)|2)\b|\bwht\s*\(\s*pph\s*4\s*(?:\(\s*2\s*\)|2)/i.test(txt) &&
      isConsistentWithRate('PPh 4(2)')
    ) {
      return 'PPh 4(2)';
    }
    if (/\bpph\s*(?:pasal\s*)?23\b|\bwht\s*\(\s*pph\s*23\s*\)/i.test(txt) && isConsistentWithRate('PPh 23')) {
      return 'PPh 23';
    }
  }

  // 6. Rate-based inference when WHT amount and DPP are known (2.5%/5% => PPh 21, 10%/20% => PPh 4(2), 2%/4% => PPh 23)
  if (rateImpliedArticle) {
    return rateImpliedArticle;
  }

  // 7. Fallback to any explicit marker even if custom non-standard rate was used
  if (parentExplicit) return parentExplicit;
  if (childExplicit) return childExplicit;

  return 'PPh 23';
}

/**
 * Resolves clean tax percentage string (e.g. '11', '2', '2.5', '4', '10')
 * by checking explicit suffix in child description first, then snapping to
 * standard Indonesian tax rates within ±2 IDR rounding tolerance.
 */
export function resolveTaxPercentage(
  taxAmount: number,
  baseAmount: number,
  childDescription?: string | null,
  standardRates: number[] = [11, 12, 2, 2.5, 4, 5, 10],
  fallback = '2'
): string {
  const amt = Number(taxAmount) || 0;
  const dpp = Number(baseAmount) || 0;
  if (amt <= 0 || dpp <= 0) return fallback;

  // 1. Check if child description explicitly records the rate (e.g. "- WHT (PPh 21) 2.5%" or "- VAT 11%")
  const desc = String(childDescription || '');
  const m = desc.match(/-\s*(?:WHT\s*\([^)]*\)|VAT|PPN)\s*(\d+(?:[.,]\d+)?)\s*%/i);
  if (m && m[1]) {
    const parsedRate = parseFloat(m[1].replace(',', '.'));
    if (isFinite(parsedRate) && parsedRate > 0) {
      const expectedAmt = Math.round(dpp * (parsedRate / 100));
      if (Math.abs(expectedAmt - amt) <= Math.max(5, Math.round(dpp * 0.001))) {
        return String(parsedRate).replace(/\.0$/, '');
      }
    }
  }

  // 2. Snap to standard rate if the Rupiah amount matches within ±2 IDR rounding tolerance
  for (const rate of standardRates) {
    const expectedAmt = Math.round(dpp * (rate / 100));
    if (Math.abs(expectedAmt - amt) <= 2) {
      return String(rate).replace(/\.0$/, '');
    }
  }

  // 3. Fallback to 1-decimal ratio
  return (Math.round((amt / dpp) * 1000) / 10).toString().replace(/\.0$/, '');
}

export function getTransactions(): Transaction[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: Transaction[] = JSON.parse(raw);
    const repaired = parsed.map(t => {
      const rec = parseCurrency(t.receivedIdr);
      const paid = parseCurrency(t.paidIdr);

      // Strict PAID vs RECEIVED authority:
      // 1. If paidIdr > 0 and receivedIdr === 0, it is ALWAYS an OUT (expense) transaction.
      if (paid > 0 && rec === 0) {
        const cleanVoucher =
          t.voucherNo && String(t.voucherNo).includes('/IN/') && !String(t.txId || '').startsWith('TOPUP_')
            ? String(t.voucherNo).replace('/IN/', '/')
            : t.voucherNo;
        return { ...t, flow: 'OUT' as const, paidIdr: paid, receivedIdr: 0, voucherNo: cleanVoucher };
      }

      // 2. Self-heal any cached expense row in localStorage that was previously flipped from PAID to RECEIVED
      //    because its description contained "Top Up" (e.g. "Top Up Electricity", "Top Up E-Toll", "Top Up Token"):
      const isStandardExpenseCategory = /^[1-9]\s*[\.\-\)]/.test(String(t.simplifiedCategory || '').trim());
      const isExplicitCashDrop =
        String(t.txId || '').startsWith('TOPUP_') ||
        String(t.txId || '').endsWith('_WHT') ||
        t.type === 'TOPUP' ||
        /kas\s*masuk|dropping\s*kas|pengisian\s*kas/i.test(String(t.simplifiedCategory || ''));

      if (rec > 0 && paid === 0 && isStandardExpenseCategory && !isExplicitCashDrop) {
        const cleanVoucher = t.voucherNo ? String(t.voucherNo).replace('/IN/', '/') : t.voucherNo;
        return { ...t, flow: 'OUT' as const, paidIdr: rec, receivedIdr: 0, voucherNo: cleanVoucher };
      }

      // 3. Genuine RECEIVED > 0 and PAID === 0 is IN
      if (rec > 0 && paid === 0 && t.flow !== 'IN') {
        return { ...t, flow: 'IN' as const, receivedIdr: rec, paidIdr: 0 };
      }

      return { ...t, receivedIdr: rec, paidIdr: paid };
    });
    return normalizeProjectMonthlyVouchers(repaired);
  } catch (e) {
    return [];
  }
}

export function clearAllTransactions(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
}

export function saveTransactions(txs: Transaction[]): void {
  const normalized = normalizeProjectMonthlyVouchers(txs);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch (e) {
    console.error('Failed to save transactions to localStorage:', e);
  }
  // Sync to Cloud Firestore across all devices
  saveTransactionsToCloud(normalized).catch(e =>
    console.warn('Async cloud saveTransactions notice:', e)
  );
}

export function getSettings(): SystemSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (e) {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: SystemSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

/**
 * Record cash dropping / replenishment (Kas Masuk) for a specific site project.
 */
export function submitInflowTransaction(
  payload: {
    projectCode: string;
    amount: number;
    description: string;
    txDate: string;
    sourceFrom?: string;
    idempotencyKey?: string;
  },
  user: UserProfile
): { success: boolean; message: string; txId: string; voucherNo: string } {
  const all = getTransactions();

  if (payload.idempotencyKey) {
    const existing = all.find(t => t.idempotencyKey === payload.idempotencyKey || t.txId === payload.idempotencyKey);
    if (existing) {
      return {
        success: true,
        message: `Pengisian kas ${existing.voucherNo} sudah tersimpan sebelumnya (Idempotent).`,
        txId: existing.txId,
        voucherNo: existing.voucherNo
      };
    }
  }

  const now = new Date();
  const txDate = payload.txDate || now.toISOString().slice(0, 10);
  const ym = extractYmFromTxDate(txDate);

  // Always continue sequential NO_URUT from total of all transactions in database
  const nextNoUrut = getNextGlobalNoUrut(all);

  const dateStr = now.toISOString().slice(2, 10).replace(/-/g, '') +
    String(now.getHours()).padStart(2, '0') +
    String(now.getMinutes()).padStart(2, '0') +
    String(now.getSeconds()).padStart(2, '0');
  
  const randKey = Math.random().toString(36).substring(2, 6).toUpperCase();
  const baseTxId = `TOPUP_${payload.projectCode}_${dateStr}_${randKey}`;
  const monthlySeq = getNextProjectMonthlySeq(all, payload.projectCode, txDate);
  const voucherNo = `${payload.projectCode}/IN/${ym}/${String(monthlySeq).padStart(3, '0')}`;

  const cleanAmount = parseCurrency(payload.amount);
  const inflowTx: Transaction = {
    txId: baseTxId,
    voucherNo: voucherNo,
    txDate: txDate,
    vendor: payload.sourceFrom || 'PT. GEOTEKINDO - HO FINANCE',
    costCode: `110102 Petty Cash - Proyek ${payload.projectCode}`,
    description: payload.description || `Pengisian Kas Kecil Proyek ${payload.projectCode}`,
    receivedIdr: cleanAmount,
    paidIdr: 0,
    balance: cleanAmount,
    invNo: `TOPUP/${payload.projectCode}/${ym}`,
    pic: user.name || user.email,
    dept: 'FINANCE & ACCOUNTING',
    type: 'TOPUP',
    noUrut: nextNoUrut,
    approvalSm: 'SYSTEM_VERIFIED',
    approvalPm: 'HO_FINANCE',
    status: 'APPROVED',
    simplifiedCategory: 'Kas Masuk / Dropping Kas',
    createdBy: user.email,
    projectCode: payload.projectCode,
    flow: 'IN',
    source: 'webapp',
    createdAt: now.toISOString().replace('T', ' ').slice(0, 16),
    syncStatus: 'pending_sync',
    idempotencyKey: payload.idempotencyKey || baseTxId
  };

  const updatedList = [inflowTx, ...all];
  saveTransactions(updatedList);

  return {
    success: true,
    message: `Pengisian kas ${formatRupiah(cleanAmount)} untuk Proyek ${payload.projectCode} berhasil dicatat! Nomor Urut #${nextNoUrut} (Voucher: ${voucherNo})`,
    txId: baseTxId,
    voucherNo
  };
}

// Full submit pipeline faithfully following 02_Transaksi.gs submitDataFromUI
export function submitTransaction(
  payload: NewTransactionPayload,
  user: UserProfile
): { success: boolean; message: string; txId: string; voucherNo: string; rowsWritten: number } {
  const all = getTransactions();
  const settings = getSettings();

  // WAJIB IDEMPOTENCY: Cek apakah idempotencyKey sudah pernah diproses sebelumnya
  if (payload.idempotencyKey) {
    const existing = all.find(t => t.idempotencyKey === payload.idempotencyKey || t.txId === payload.idempotencyKey);
    if (existing) {
      return {
        success: true,
        message: `Transaksi ${existing.voucherNo} sudah berhasil disimpan sebelumnya (Idempotent: anti-duplikasi).`,
        txId: existing.txId,
        voucherNo: existing.voucherNo,
        rowsWritten: 1
      };
    }
  }

  const now = new Date();
  const txDate = payload.TX_DATE || now.toISOString().slice(0, 10);
  const ym = extractYmFromTxDate(txDate);

  // CRITICAL: NO_URUT on sheet db always continues sequentially from the total of all transactions
  const nextNoUrut = getNextGlobalNoUrut(all);

  const dateStr = now.toISOString().slice(2, 10).replace(/-/g, '') +
    String(now.getHours()).padStart(2, '0') +
    String(now.getMinutes()).padStart(2, '0') +
    String(now.getSeconds()).padStart(2, '0');
  
  const randKey = Math.random().toString(36).substring(2, 6).toUpperCase();
  const baseTxId = `WP${dateStr}${String(now.getMilliseconds()).padStart(3, '0')}-${randKey}-${String(nextNoUrut).padStart(3, '0')}`;
  // Formats official voucher number: kodeproyek/MMYY/nomortransaksi (reset per project per month)
  const monthlySeq = getNextProjectMonthlySeq(all, payload.PROJECT_CODE, txDate);
  const officialVoucherNo = `${payload.PROJECT_CODE}/${ym}/${String(monthlySeq).padStart(3, '0')}`;
  const costCode = mapCategoryToCoa(payload.SIMPLIFIED_CATEGORY, payload.DESCRIPTION);

  const cleanAmount = parseCurrency(payload.AMOUNT);
  // v3.17.16: optional smaller PPh base from the "PPh Tax Base (DPP)" input.
  // Empty/unparseable -> 0 -> all PPh branches keep using the full cleanAmount.
  const whtBaseAmt = Math.max(0, parseCurrency((payload as any).WHT_BASE) || 0);
  const whtBase = whtBaseAmt > 0 ? whtBaseAmt : cleanAmount;
  const mainRow: Transaction = {
    txId: baseTxId,
    voucherNo: officialVoucherNo,
    txDate: txDate,
    vendor: payload.VENDOR,
    // v3.12.9: persist the vendor NPWP on the main row so the voucher
    // (modal + printed PDF) can show it. Optional; only meaningful when
    // a tax flag is on. Without this, the value would be lost after
    // the transaction is submitted because the type only carried it on
    // the payload, not on the persisted row.
    vendorNpwp: payload.VENDOR_NPWP || '',
    costCode: costCode,
    description: payload.DESCRIPTION,
    receivedIdr: 0,
    paidIdr: cleanAmount,
    balance: 0,
    invNo: payload.INV_NO || '',
    pic: payload.PIC || user.name || user.email,
    dept: payload.DEPT || user.department,
    type: '',
    noUrut: nextNoUrut,
    approvalSm: '',
    approvalPm: '',
    status: 'PENDING_SM',
    simplifiedCategory: payload.SIMPLIFIED_CATEGORY,
    createdBy: user.email,
    projectCode: payload.PROJECT_CODE,
    flow: 'OUT',
    source: 'webapp',
    createdAt: formatDateTimeID(now),
    attachmentIds: payload.ATTACHMENT_IDS || '',
    syncStatus: 'pending_sync',
    idempotencyKey: payload.idempotencyKey || baseTxId
  };

  // Compute Tax Values:
  const ppnAmt = payload.HAS_PPN ? Math.round(cleanAmount * ((payload.PPN_PCT || 11) / 100)) : 0;

  let whtAmt = 0;
  let whtTaxName = '';
  let coaWht = '';
  let whtPct = 0;

  const pphType = (payload as any).PPH_TYPE;
  const hasGenericPph = (payload as any).HAS_PPH;
  // v3.12.7: Tanpa NPWP flag — kept as a separate note that we append to
  // the child row description only (not to whtTaxName itself). Indonesian
  // tax law (KMK No. 164/KMK.03/2002 et al.) imposes a 100% higher WHT rate
  // when the payee cannot present an NPWP. We do NOT mutate whtTaxName
  // because downstream consumers (pdfService rollup line, voucher display,
  // db tab) wrap the name in "PPh (...)" — appending there would produce
  // "PPh (PPh 23 (Tanpa NPWP)) 39.000" and in the modal "PPh PPh 23 (...)".
  const tanpaNpwpNote = payload.TANPA_NPWP ? ' - No NPWP' : '';

  if (payload.HAS_PPH23 || (hasGenericPph && (pphType === 'PPH23' || !pphType))) {
    whtTaxName = 'PPh 23';
    whtPct = payload.PPH23_PCT || (payload as any).PPH_PCT || 2;
    whtAmt = Math.round(whtBase * (whtPct / 100));
    coaWht = settings.COA_PPH23;
  } else if (payload.HAS_PPH21 || (hasGenericPph && pphType === 'PPH21')) {
    whtTaxName = 'PPh 21';
    whtPct = payload.PPH21_PCT || (payload as any).PPH_PCT || 2.5;
    whtAmt = Math.round(whtBase * (whtPct / 100));
    coaWht = settings.COA_PPH21;
  } else if (payload.HAS_PPH42 || (hasGenericPph && (pphType === 'PPH42' || pphType === 'PPH4(2)'))) {
    whtTaxName = 'PPh 4(2)';
    whtPct = payload.PPH42_PCT || (payload as any).PPH_PCT || 10;
    whtAmt = Math.round(whtBase * (whtPct / 100));
    coaWht = settings.COA_PPH42;
  }

  // Populate numeric tax & bank charge fields on mainRow
  const bankChargeAmt = payload.BANK_CHARGE ? Math.max(0, parseCurrency(payload.BANK_CHARGE) || 0) : 0;
  mainRow.wht = whtAmt;
  mainRow.whtTaxName = whtTaxName;
  mainRow.ppn = ppnAmt;
  mainRow.bankCharge = bankChargeAmt;
  mainRow.tanpaNpwp = !!payload.TANPA_NPWP;
  mainRow.whtBase = whtBaseAmt > 0 ? whtBaseAmt : undefined;

  const newRows: Transaction[] = [mainRow];
  let currentUrut = nextNoUrut;

  // 1. VAT child transaction: outflow (flow: 'OUT')
  // Child voucher: (parentVoucher)_VAT
  if (payload.HAS_PPN && ppnAmt > 0) {
    currentUrut++;
    newRows.push({
      ...mainRow,
      txId: `${baseTxId}_PPN`,
      voucherNo: officialVoucherNo ? `${officialVoucherNo}_VAT` : '',
      costCode: settings.COA_PPN_IN,
      description: `${payload.DESCRIPTION} - VAT ${payload.PPN_PCT || 11}%`,
      flow: 'OUT',
      paidIdr: ppnAmt,
      receivedIdr: 0,
      ppn: ppnAmt,
      wht: 0,
      whtTaxName: '',
      bankCharge: 0,
      noUrut: currentUrut,
      status: 'PENDING_SM'
    });
  }

  // 2. WHT child transaction: inflow (flow: 'IN')
  // Child voucher: (parentVoucher)_WHT
  if (whtAmt > 0) {
    currentUrut++;
    newRows.push({
      ...mainRow,
      txId: `${baseTxId}_WHT`,
      voucherNo: officialVoucherNo ? `${officialVoucherNo}_WHT` : '',
      costCode: coaWht || settings.COA_PPH23,
      description: `${payload.DESCRIPTION} - WHT (${whtTaxName}) ${whtPct}%${tanpaNpwpNote}`,
      flow: 'IN',
      receivedIdr: whtAmt,
      paidIdr: 0,
      wht: whtAmt,
      whtTaxName: whtTaxName,
      ppn: 0,
      bankCharge: 0,
      noUrut: currentUrut,
      status: 'PENDING_SM'
    });
  }

  // 3. Bank Charge child transaction: outflow (flow: 'OUT')
  // Child voucher: (parentVoucher)_BC
  if (bankChargeAmt > 0) {
    currentUrut++;
    newRows.push({
      ...mainRow,
      txId: `${baseTxId}_BC`,
      voucherNo: officialVoucherNo ? `${officialVoucherNo}_BC` : '',
      costCode: '660303 Financial Expenses-Bank Service Charge/Rounding',
      description: `${payload.DESCRIPTION} - Bank Charge`,
      flow: 'OUT',
      paidIdr: bankChargeAmt,
      receivedIdr: 0,
      ppn: 0,
      wht: 0,
      whtTaxName: '',
      bankCharge: bankChargeAmt,
      simplifiedCategory: '9. Permits, Taxes & Bank Fees',
      noUrut: currentUrut,
      status: 'PENDING_SM'
    });
  }

  const updatedList = [...newRows, ...all];
  saveTransactions(updatedList);

  return {
    success: true,
    message: `Transaksi berhasil diinput dengan Nomor Urut #${nextNoUrut} (Voucher: ${officialVoucherNo}). Nomor urut berlanjut dari total semua transaksi database. Voucher langsung siap dicetak.`,
    txId: baseTxId,
    voucherNo: officialVoucherNo,
    rowsWritten: newRows.length
  };
}

export function processApproval(
  txId: string,
  action: 'approve' | 'reject',
  note: string,
  user: UserProfile
): { success: boolean; message: string; newStatus: string } {
  const all = getTransactions();
  const target = all.find(t => t.txId === txId);

  if (!target) {
    return { success: false, message: `Transaksi ${txId} tidak ditemukan`, newStatus: '' };
  }

  // Role verification for Site Manager, Project Manager, and Admin
  const isSiteMgr = user.role === 'SITE_MANAGER' || user.role === 'APPROVER_L1';
  const isProjMgr = user.role === 'PROJECT_MANAGER' || user.role === 'APPROVER_L2';
  const isAdmin = user.role === 'ADMIN';

  if (!isAdmin && !isSiteMgr && !isProjMgr) {
    return { success: false, message: 'Role Anda tidak memiliki wewenang untuk melakukan persetujuan.', newStatus: target.status };
  }

  // Reject early if transaction is already in a final state
  if (target.status !== 'PENDING_SM' && target.status !== 'PENDING_PM') {
    return {
      success: false,
      message: `Transaksi ${target.voucherNo || txId} sudah berada pada status final (${target.status}) dan tidak dapat diubah lagi.`,
      newStatus: target.status
    };
  }

  const now = new Date();
  const dateFmt = formatDateTimeID(now);
  let newStatus: Transaction['status'] = target.status;

  // Helper to assign official voucher number and update child tax sub-rows
  const finalizeVoucherAndChildren = () => {
    let realVoucher = target.voucherNo;
    const pCode = (target.projectCode || 'PROJ').trim().toUpperCase();
    if (!realVoucher || isUnnumberedVoucherPlaceholder(realVoucher) || (target.noUrut && realVoucher.endsWith(String(target.noUrut).padStart(3, '0')))) {
      realVoucher = generateProjectVoucherNo(
        all.filter(c => c.txId !== target.txId && !isUnnumberedVoucherPlaceholder(c.voucherNo)),
        pCode,
        target.txDate,
        target.flow === 'IN'
      );
      target.voucherNo = realVoucher;
    }

    all.filter(c => c.txId.startsWith(txId + '_')).forEach(child => {
      if (child.txId.endsWith('_PPN') || child.txId.includes('_PPN')) {
        child.voucherNo = `${realVoucher}_VAT`;
      } else if (child.txId.endsWith('_WHT') || child.txId.includes('_WHT')) {
        child.voucherNo = `${realVoucher}_WHT`;
      } else if (child.txId.endsWith('_BC') || child.txId.includes('_BC')) {
        child.voucherNo = `${realVoucher}_BC`;
      } else {
        child.voucherNo = realVoucher;
      }
      child.status = 'APPROVED';
      child.approvalSm = target.approvalSm;
      child.smApproveTime = target.smApproveTime;
      child.approvalPm = target.approvalPm;
      child.pmApproveTime = target.pmApproveTime;
      child.syncStatus = 'pending_sync';
    });
  };

  if (target.status === 'PENDING_SM') {
    // v3.17.15: PM sebagai jabatan tertinggi boleh langsung approve (SM auto-approve);
    // role lain di luar ADMIN/SM/PM tetap ditolak.
    if (!isAdmin && !isSiteMgr && !isProjMgr) {
      return { success: false, message: 'Tahap 1 hanya dapat disetujui atau ditolak oleh Site Manager atau Project Manager.', newStatus: target.status };
    }
    if (action === 'approve') {
      if (isAdmin) {
        // ADMIN DIRECT APPROVE: Approve L1 and L2 simultaneously directly into APPROVED
        newStatus = 'APPROVED';
        target.approvalSm = target.approvalSm || `${user.name || user.email} (Admin Bypass)`;
        target.smApproveTime = target.smApproveTime || dateFmt;
        target.approvalPm = user.name || user.email;
        target.pmApproveTime = dateFmt;
        finalizeVoucherAndChildren();
      } else if (isProjMgr) {
        // v3.17.15 PM DIRECT APPROVE: lompat SM -> APPROVED. SM column = nama PM
        // (clean text, no marker on the voucher; jejak bypass hanya di log scan).
        newStatus = 'APPROVED';
        target.approvalSm = user.name || user.email;
        target.smApproveTime = dateFmt;
        target.approvalPm = user.name || user.email;
        target.pmApproveTime = dateFmt;
        finalizeVoucherAndChildren();
      } else {
        // Site Manager standard: forwards to PM
        newStatus = 'PENDING_PM';
        target.approvalSm = user.name || user.email;
        target.smApproveTime = dateFmt;
        // Forward child transactions to PENDING_PM as well
        all.filter(c => c.txId.startsWith(txId + '_')).forEach(child => {
          child.status = 'PENDING_PM';
          child.approvalSm = target.approvalSm;
          child.smApproveTime = target.smApproveTime;
          child.syncStatus = 'pending_sync';
        });
      }
    } else {
      newStatus = 'REJECT_SM';
      target.rejectReason = note;
    }
  } else if (target.status === 'PENDING_PM') {
    if (!isAdmin && !isProjMgr) {
      return { success: false, message: 'Tahap 2 hanya dapat disetujui atau ditolak oleh Project Manager.', newStatus: target.status };
    }
    if (action === 'approve') {
      newStatus = 'APPROVED';
      target.approvalPm = user.name || user.email;
      target.pmApproveTime = dateFmt;
      finalizeVoucherAndChildren();
    } else {
      newStatus = 'REJECT_PM';
      target.rejectReason = note;
    }
  }

  target.status = newStatus;
  target.updatedAt = dateFmt;
  target.syncStatus = 'pending_sync';

  // Update children status if rejected
  if (action === 'reject') {
    all.filter(c => c.txId.startsWith(txId + '_')).forEach(child => {
      child.status = newStatus;
      child.rejectReason = note;
      child.syncStatus = 'pending_sync';
    });
  }

  saveTransactions([...all]);

  let msg = '';
  if (action === 'approve') {
    if (newStatus === 'APPROVED') {
      msg = isAdmin
        ? 'Disetujui langsung (Site Manager & Project Manager) oleh Administrator (APPROVED). Nomor voucher resmi diterbitkan.'
        : (isProjMgr && target.smApproveTime === target.pmApproveTime
          ? 'Disetujui penuh oleh Project Manager (SM otomatis ikut disetujui) (APPROVED). Nomor voucher resmi diterbitkan.'
          : 'Disetujui penuh oleh Project Manager (APPROVED). Nomor voucher resmi diterbitkan.');
    } else {
      msg = 'Disetujui oleh Site Manager & diteruskan ke antrean Project Manager.';
    }
  } else {
    msg = newStatus === 'REJECT_SM'
      ? 'Transaksi ditolak oleh Site Manager.'
      : 'Transaksi ditolak oleh Project Manager.';
  }

  return {
    success: true,
    message: msg,
    newStatus
  };
}

export function recordPrintVoucher(voucherIds: string[], userEmail: string): boolean {
  const all = getTransactions();
  const now = new Date().toISOString().replace('T', ' ').slice(0, 16);

  all.forEach(t => {
    if (voucherIds.includes(t.txId)) {
      t.printCount = (t.printCount || 0) + 1;
      t.printedAt = now;
      t.printedBy = userEmail;
    }
  });

  saveTransactions([...all]);
  return true;
}

export function processBulkApproval(
  txIds: string[],
  action: 'approve' | 'reject',
  note: string,
  user: UserProfile,
  fallbackList?: Transaction[]
): { success: boolean; message: string; processedCount: number; skippedCount: number } {
  if (!txIds.length) {
    return { success: false, message: 'Tidak ada transaksi yang dipilih', processedCount: 0, skippedCount: 0 };
  }

  // Unify transactions from localStorage and in-memory fallback list to ensure all records exist
  const stored = getTransactions();
  const txMap = new Map<string, Transaction>();
  stored.forEach(t => txMap.set(t.txId, t));
  if (fallbackList && fallbackList.length > 0) {
    fallbackList.forEach(t => txMap.set(t.txId, t));
  }
  const all = Array.from(txMap.values());

  const isSiteMgr = user.role === 'SITE_MANAGER' || user.role === 'APPROVER_L1';
  const isProjMgr = user.role === 'PROJECT_MANAGER' || user.role === 'APPROVER_L2';
  const isAdmin = user.role === 'ADMIN';

  if (!isAdmin && !isSiteMgr && !isProjMgr) {
    return { success: false, message: 'Role Anda tidak memiliki wewenang untuk persetujuan transaksi.', processedCount: 0, skippedCount: txIds.length };
  }

  const now = new Date();
  const dateFmt = formatDateTimeID(now);
  let processedCount = 0;
  let alreadyApprovedCount = 0;
  let skippedCount = 0;

  txIds.forEach(id => {
    const target = all.find(t => t.txId === id);
    if (!target) {
      skippedCount++;
      return;
    }

    // If transaction is already approved, track it and don't re-approve
    if (action === 'approve' && (target.status === 'APPROVED' || target.status === 'REIMBURSED')) {
      alreadyApprovedCount++;
      return;
    }

    const pCode = (target.projectCode || 'PROJ').trim().toUpperCase();
    let realVoucher = target.voucherNo;
    if (!realVoucher || isUnnumberedVoucherPlaceholder(realVoucher) || (target.noUrut && realVoucher.endsWith(String(target.noUrut).padStart(3, '0')))) {
      realVoucher = generateProjectVoucherNo(
        all.filter(c => c.txId !== target.txId && !isUnnumberedVoucherPlaceholder(c.voucherNo)),
        pCode,
        target.txDate,
        target.flow === 'IN'
      );
      target.voucherNo = realVoucher;
    }

    // Check authority per target status
    // v3.17.15: PM boleh bulk-approve PENDING_SM (SM auto) — real processed, bukan silent skip
    if (target.status === 'PENDING_SM') {
      if (!isAdmin && !isSiteMgr && !isProjMgr) {
        skippedCount++;
        return;
      }
      if (action === 'approve') {
        if (isAdmin) {
          // ADMIN: Approve straight to APPROVED
          target.status = 'APPROVED';
          target.approvalSm = target.approvalSm || `${user.name || user.email} (Admin Direct)`;
          target.smApproveTime = target.smApproveTime || dateFmt;
          target.approvalPm = user.name || user.email;
          target.pmApproveTime = dateFmt;
          target.voucherNo = realVoucher;

          all.filter(c => c.txId.startsWith(id + '_')).forEach(child => {
            if (child.txId.endsWith('_PPN') || child.txId.includes('_PPN')) {
              child.voucherNo = `${realVoucher}_VAT`;
            } else if (child.txId.endsWith('_WHT') || child.txId.includes('_WHT')) {
              child.voucherNo = `${realVoucher}_WHT`;
            } else if (child.txId.endsWith('_BC') || child.txId.includes('_BC')) {
              child.voucherNo = `${realVoucher}_BC`;
            } else {
              child.voucherNo = realVoucher;
            }
            child.status = 'APPROVED';
            child.approvalSm = target.approvalSm;
            child.smApproveTime = target.smApproveTime;
            child.approvalPm = target.approvalPm;
            child.pmApproveTime = target.pmApproveTime;
            child.syncStatus = 'pending_sync';
          });
        } else if (isProjMgr) {
          // v3.17.15 PM DIRECT APPROVE (bulk): PENDING_SM -> APPROVED, SM auto
          target.status = 'APPROVED';
          target.approvalSm = user.name || user.email;
          target.smApproveTime = dateFmt;
          target.approvalPm = user.name || user.email;
          target.pmApproveTime = dateFmt;
          target.voucherNo = realVoucher;

          all.filter(c => c.txId.startsWith(id + '_')).forEach(child => {
            if (child.txId.endsWith('_PPN') || child.txId.includes('_PPN')) {
              child.voucherNo = `${realVoucher}_VAT`;
            } else if (child.txId.endsWith('_WHT') || child.txId.includes('_WHT')) {
              child.voucherNo = `${realVoucher}_WHT`;
            } else if (child.txId.endsWith('_BC') || child.txId.includes('_BC')) {
              child.voucherNo = `${realVoucher}_BC`;
            } else {
              child.voucherNo = realVoucher;
            }
            child.status = 'APPROVED';
            child.approvalSm = target.approvalSm;
            child.smApproveTime = target.smApproveTime;
            child.approvalPm = target.approvalPm;
            child.pmApproveTime = target.pmApproveTime;
            child.syncStatus = 'pending_sync';
          });
        } else {
          // SITE MANAGER: advances to Project Manager queue (PENDING_PM)
          target.status = 'PENDING_PM';
          target.approvalSm = user.name || user.email;
          target.smApproveTime = dateFmt;

          all.filter(c => c.txId.startsWith(id + '_')).forEach(child => {
            child.status = 'PENDING_PM';
            child.approvalSm = target.approvalSm;
            child.smApproveTime = target.smApproveTime;
            child.syncStatus = 'pending_sync';
          });
        }
      } else {
        target.status = 'REJECT_SM';
        target.rejectReason = note || 'Ditolak massal';
        all.filter(c => c.txId.startsWith(id + '_')).forEach(child => {
          child.status = 'REJECT_SM';
          child.rejectReason = note || 'Ditolak massal';
          child.syncStatus = 'pending_sync';
        });
      }
      target.updatedAt = dateFmt;
      target.syncStatus = 'pending_sync';
      processedCount++;
    } else if (target.status === 'PENDING_PM') {
      if (!isAdmin && !isProjMgr) {
        skippedCount++;
        return;
      }
      if (action === 'approve') {
        target.status = 'APPROVED';
        target.approvalPm = user.name || user.email;
        target.pmApproveTime = dateFmt;
        target.voucherNo = realVoucher;

        all.filter(c => c.txId.startsWith(id + '_')).forEach(child => {
          if (child.txId.endsWith('_PPN') || child.txId.includes('_PPN')) {
            child.voucherNo = `${realVoucher}_VAT`;
          } else if (child.txId.endsWith('_WHT') || child.txId.includes('_WHT')) {
            child.voucherNo = `${realVoucher}_WHT`;
          } else if (child.txId.endsWith('_BC') || child.txId.includes('_BC')) {
            child.voucherNo = `${realVoucher}_BC`;
          } else {
            child.voucherNo = realVoucher;
          }
          child.status = 'APPROVED';
          child.approvalSm = target.approvalSm;
          child.smApproveTime = target.smApproveTime;
          child.approvalPm = target.approvalPm;
          child.pmApproveTime = target.pmApproveTime;
          child.syncStatus = 'pending_sync';
        });
      } else {
        target.status = 'REJECT_PM';
        target.rejectReason = note || 'Ditolak massal';
        all.filter(c => c.txId.startsWith(id + '_')).forEach(child => {
          child.status = 'REJECT_PM';
          child.rejectReason = note || 'Ditolak massal';
          child.syncStatus = 'pending_sync';
        });
      }
      target.updatedAt = dateFmt;
      target.syncStatus = 'pending_sync';
      processedCount++;
    } else {
      skippedCount++;
    }
  });

  saveTransactions([...all]);

  let message = '';
  if (processedCount > 0) {
    message = `${processedCount} transaksi berhasil di-${action === 'approve' ? (isAdmin || isProjMgr ? 'setujui langsung (APPROVED)' : 'setujui SM') : 'tolak'}${alreadyApprovedCount > 0 ? ` (${alreadyApprovedCount} sudah berstatus disetujui)` : ''}.`;
  } else if (alreadyApprovedCount > 0 && skippedCount === 0) {
    message = `Seluruh ${alreadyApprovedCount} transaksi yang dipilih sudah disetujui sebelumnya.`;
  } else {
    message = 'Tidak ada transaksi pending yang dapat diproses sesuai kewenangan Anda.';
  }

  return {
    success: processedCount > 0 || alreadyApprovedCount > 0,
    message,
    processedCount,
    skippedCount
  };
}

/**
 * Updates the attachment URL and/or attachment IDs of a specific transaction and persists to storage.
 */
export function updateTransactionAttachment(txId: string, attachmentUrl: string, attachmentIds?: string): boolean {
  const all = getTransactions();
  let found = false;
  all.forEach(t => {
    if (t.txId === txId || t.txId.startsWith(`${txId}_`)) {
      if (attachmentUrl !== undefined && attachmentUrl !== '') {
        t.attachmentUrls = attachmentUrl;
      }
      if (attachmentIds !== undefined && attachmentIds !== '') {
        t.attachmentIds = attachmentIds;
      }
      found = true;
    }
  });
  if (found) {
    saveTransactions([...all]);
    return true;
  }
  return false;
}

/**
 * Returns all local transactions that are pending sync to Google Sheets.
 */
export function getPendingSyncTransactions(): Transaction[] {
  const all = getTransactions();
  return all.filter(t => t.syncStatus === 'pending_sync');
}

/**
 * Marks specified transactions as synced in local storage.
 */
export function markTransactionsSynced(txIds: string[]): void {
  const all = getTransactions();
  const idSet = new Set(txIds);
  let changed = false;
  all.forEach(t => {
    if (idSet.has(t.txId)) {
      t.syncStatus = 'synced';
      changed = true;
    }
  });
  if (changed) {
    saveTransactions([...all]);
  }
}

/**
 * Returns true only when the freshly pulled Google Sheet row already reflects
 * the same state as a local `pending_sync` row (so local unsynced edits,
 * approvals, rejections, or deletions are never clobbered by stale sheet data).
 */
function doesSheetRowMatchPendingLocal(sheetRow: Transaction, localRow: Transaction): boolean {
  const normStatus = (v?: string) => String(v || '').trim().toUpperCase();
  const normStr = (v?: string) => String(v || '').trim();
  const normNum = (v?: number) => Math.round(Number(v || 0));

  if (normStatus(localRow.status) !== normStatus(sheetRow.status)) return false;
  if (normStatus(localRow.status) === 'DELETED') return true;
  if (normStr(localRow.approvalSm) !== normStr(sheetRow.approvalSm)) return false;
  if (normStr(localRow.approvalPm) !== normStr(sheetRow.approvalPm)) return false;
  if (normNum(localRow.paidIdr) !== normNum(sheetRow.paidIdr)) return false;
  if (normNum(localRow.receivedIdr) !== normNum(sheetRow.receivedIdr)) return false;
  if (normNum(localRow.ppn) !== normNum(sheetRow.ppn)) return false;
  if (normNum(localRow.wht) !== normNum(sheetRow.wht)) return false;
  if (normStr(localRow.description) !== normStr(sheetRow.description)) return false;
  if (normStr(localRow.vendor) !== normStr(sheetRow.vendor)) return false;
  if (normStr(localRow.txDate) && normStr(sheetRow.txDate) && normStr(localRow.txDate) !== normStr(sheetRow.txDate)) {
    return false;
  }
  if (
    normStr(localRow.projectCode).toUpperCase() &&
    normStr(sheetRow.projectCode).toUpperCase() &&
    normStr(localRow.projectCode).toUpperCase() !== normStr(sheetRow.projectCode).toUpperCase()
  ) {
    return false;
  }
  if (normStr(localRow.rejectReason) && normStr(localRow.rejectReason) !== normStr(sheetRow.rejectReason)) {
    return false;
  }
  if (normStr(localRow.attachmentUrls) && !normStr(sheetRow.attachmentUrls).includes(normStr(localRow.attachmentUrls))) {
    return false;
  }
  return true;
}

/**
 * Merges freshly pulled Google Sheets transactions with local un-synced/pending transactions.
 * IDEMPOTENT: Prevents duplicate rows while preserving unsynced local creations, edits,
 * approvals/rejections, deletions, and offline rows whose voucher numbers collide.
 */
export function mergeSheetWithLocalPending(sheetTxs: Transaction[]): Transaction[] {
  const local = getTransactions();
  const sheetById = new Map<string, Transaction>();
  for (const s of sheetTxs) {
    if (s.txId) sheetById.set(s.txId, s);
  }

  // Only mark a local pending_sync row as synced when the exact same txId exists
  // in the sheet AND its sheet fields already match the local pending mutation.
  // Never drop pending_sync rows by voucherNo alone (two offline Makers can generate
  // the same voucherNo for different txIds).
  const pendingLocal: Transaction[] = [];
  for (const l of local) {
    if (l.syncStatus !== 'pending_sync') continue;
    const sheetMatch = l.txId ? sheetById.get(l.txId) : undefined;
    if (sheetMatch && doesSheetRowMatchPendingLocal(sheetMatch, l)) {
      l.syncStatus = 'synced';
    } else {
      pendingLocal.push(l);
    }
  }

  // Combine and deduplicate strictly by txId, preserving local-only tax metadata
  // (whtTaxName, bankCharge, vendorNpwp, tanpaNpwp) that Google Sheets does not store in separate columns.
  const localById = new Map<string, Transaction>();
  const localByVoucher = new Map<string, Transaction>();
  for (const l of local) {
    if (l.txId) localById.set(l.txId, l);
    if (l.voucherNo) localByVoucher.set(l.voucherNo, l);
  }

  const map = new Map<string, Transaction>();
  for (const s of sheetTxs) {
    if (s.txId) {
      const prev = localById.get(s.txId) || (s.voucherNo ? localByVoucher.get(s.voucherNo) : undefined);
      const sheetWhtChild = sheetTxs.find(
        c =>
          c.txId === `${s.txId}_WHT` ||
          (s.voucherNo && c.voucherNo === `${s.voucherNo}_WHT`)
      );
      const preferLocalWhtName =
        Boolean(prev?.whtTaxName) &&
        (!s.whtTaxName ||
          prev?.syncStatus === 'pending_sync' ||
          !sheetWhtChild ||
          Number(prev?.wht || 0) === Number(s.wht || 0));

      const resolvedWhtTaxName = preferLocalWhtName
        ? detectWhtArticleName({
            whtTaxName: prev?.whtTaxName,
            childWhtTaxName: sheetWhtChild?.whtTaxName,
            childCostCode: sheetWhtChild?.costCode,
            childDescription: sheetWhtChild?.description,
            parentDescription: s.description,
            whtAmount: Number(s.wht || prev?.wht || 0),
            dppAmount: Number(s.paidIdr || prev?.paidIdr || 0)
          })
        : s.whtTaxName;

      map.set(s.txId, {
        ...s,
        ...(resolvedWhtTaxName ? { whtTaxName: resolvedWhtTaxName } : {}),
        ...(prev?.bankCharge && !s.bankCharge ? { bankCharge: prev.bankCharge } : {}),
        ...(prev?.vendorNpwp && !s.vendorNpwp ? { vendorNpwp: prev.vendorNpwp } : {}),
        ...(prev?.tanpaNpwp !== undefined && s.tanpaNpwp === undefined ? { tanpaNpwp: prev.tanpaNpwp } : {})
      });
    }
  }

  // Preserve ALL genuinely unsynced local rows (new offline rows, pending edits,
  // pending approvals/rejections, and pending deletions) over stale sheet rows.
  for (const p of pendingLocal) {
    if (p.txId) {
      map.set(p.txId, p);
    }
  }

  const combined = Array.from(map.values());
  saveTransactions(combined);
  return getTransactions();
}

/**
 * Returns true if a transaction has already reached PM approval (PENDING_PM)
 * or beyond (APPROVED, REIMBURSED, PAID, DELETED, CANCELLED, or carries an
 * approvalPm signature outside a rejection status).
 */
export function isTransactionLockedForMaker(
  tx: Pick<Transaction, 'status' | 'approvalPm'> | null | undefined
): boolean {
  if (!tx) return false;
  const rawStatus = String(tx.status || '').trim().toUpperCase();
  let normStatus = rawStatus;
  if (rawStatus.includes('PENDING_PM') || rawStatus === 'PM' || rawStatus === 'L2') normStatus = 'PENDING_PM';
  else if (rawStatus.includes('REJECT_PM') || rawStatus.includes('TOLAK_PM')) normStatus = 'REJECT_PM';
  else if (rawStatus.includes('REJECT') || rawStatus.includes('TOLAK')) normStatus = 'REJECT_SM';
  else if (rawStatus.includes('APPROV') || rawStatus.includes('SETUJU') || rawStatus === 'OK') normStatus = 'APPROVED';
  else if (rawStatus.includes('REIMBURSE') || rawStatus.includes('CAIR')) normStatus = 'REIMBURSED';
  else if (rawStatus.includes('PAID')) normStatus = 'PAID';
  else if (rawStatus.includes('CANCEL') || rawStatus.includes('BATAL')) normStatus = 'CANCELLED';

  if (
    normStatus === 'PENDING_PM' ||
    normStatus === 'APPROVED' ||
    normStatus === 'REIMBURSED' ||
    normStatus === 'PAID' ||
    normStatus === 'DELETED' ||
    normStatus === 'CANCELLED'
  ) {
    return true;
  }
  if (
    normStatus !== 'REJECT_SM' &&
    normStatus !== 'REJECT_PM' &&
    String(tx.approvalPm || '').trim().length > 0
  ) {
    return true;
  }
  return false;
}

/**
 * Checks whether a user can edit a given transaction.
 * VIEWER cannot edit any transaction. MAKER cannot edit transactions that
 * have reached PM approval stage (PENDING_PM) or beyond.
 */
export function canUserEditTransaction(
  user: Pick<UserProfile, 'role'> | null | undefined,
  tx: Pick<Transaction, 'status' | 'approvalPm'> | null | undefined
): boolean {
  if (!user || !tx) return false;
  if (user.role === 'VIEWER') return false;
  if (user.role === 'MAKER' && isTransactionLockedForMaker(tx)) return false;
  return true;
}

/**
 * Updates transaction data (Vendor, Description, Amount, Date, InvNo, Category, Attachments, etc.)
 * Authorized for non-VIEWER roles; MAKER is blocked once a transaction reaches PM approval (PENDING_PM+).
 * Preserves approval status when only attachments or non-financial metadata are updated.
 */
export function updateTransactionData(
  txId: string,
  updates: Partial<Transaction>,
  user: UserProfile
): { success: boolean; message: string; updatedTx?: Transaction; affectedTxIds: string[] } {
  const all = getTransactions();
  const idx = all.findIndex(t => t.txId === txId);
  if (idx === -1) {
    return { success: false, message: `Transaksi ${txId} tidak ditemukan.`, affectedTxIds: [] };
  }
  if (user.role === 'VIEWER') {
    return {
      success: false,
      message: 'Mode Peninjau (Viewer) tidak dapat mengubah transaksi.',
      affectedTxIds: []
    };
  }

  const current = all[idx];
  if (!canUserEditTransaction(user, current)) {
    return {
      success: false,
      message: 'Transaksi yang sudah sampai tahap approval PM tidak dapat diedit oleh user Maker.',
      affectedTxIds: []
    };
  }

  // Auto-adjust VOUCHER_NO when DATE (MMYY period) or PROJECT_SITE_ID (projectCode) is edited
  const oldProjectCode = String(current.projectCode || '26IN04').trim().toUpperCase();
  const nextProjectCode = String(updates.projectCode ?? current.projectCode ?? '26IN04').trim().toUpperCase();
  if (updates.projectCode !== undefined) {
    updates.projectCode = nextProjectCode;
  }
  const oldYm = extractYmFromTxDate(current.txDate);
  const nextTxDate = String(updates.txDate ?? current.txDate ?? '').trim();
  const nextYm = extractYmFromTxDate(nextTxDate);
  const currentVoucherMeta = parseVoucherMeta(current.voucherNo);

  const shouldRegenerateVoucher =
    !updates.voucherNo &&
    ((updates.projectCode !== undefined && nextProjectCode !== oldProjectCode) ||
      (updates.txDate !== undefined && nextYm !== oldYm) ||
      ((updates.projectCode !== undefined || updates.txDate !== undefined) &&
        (!currentVoucherMeta ||
          currentVoucherMeta.projectCode !== nextProjectCode ||
          currentVoucherMeta.ym !== nextYm)));

  if (shouldRegenerateVoucher) {
    const isInflow = (updates.flow ?? current.flow) === 'IN' || (updates.type ?? current.type) === 'TOPUP';
    updates.voucherNo = generateProjectVoucherNo(
      all.filter(t => t.txId !== txId),
      nextProjectCode,
      nextTxDate,
      isInflow
    );
  }

  const financialChanged =
    (updates.paidIdr !== undefined && Number(updates.paidIdr) !== Number(current.paidIdr || 0)) ||
    (updates.receivedIdr !== undefined && Number(updates.receivedIdr) !== Number(current.receivedIdr || 0)) ||
    (updates.ppn !== undefined && Number(updates.ppn) !== Number(current.ppn || 0)) ||
    (updates.wht !== undefined && Number(updates.wht) !== Number(current.wht || 0)) ||
    (updates.bankCharge !== undefined && Number(updates.bankCharge) !== Number(current.bankCharge || 0)) ||
    // v3.17.16: shrinking/clearing the PPh base changes the withheld amount
    (updates.whtBase !== undefined && Number(updates.whtBase) !== Number(current.whtBase || 0));

  const updated: Transaction = {
    ...current,
    ...updates,
    syncStatus: 'pending_sync'
  };
  // v3.17.16: normalize the PPh base — empty/0/invalid clears back to the
  // legacy full-DPP behaviour (whtBase undefined).
  updated.whtBase = Number(updated.whtBase) > 0 ? Number(updated.whtBase) : undefined;
  all[idx] = updated;

  // Reset to PENDING_SM only if a non-pending transaction had its financial amounts modified
  const wasApproved = !(current.status || '').startsWith('PENDING') && financialChanged;
  if (wasApproved) {
    all[idx] = { ...updated, status: 'PENDING_SM' as const };
  }

  const affectedTxIds = [txId];

  // Propagate attachmentUrls / attachmentIds / projectCode / txDate changes to linked child rows (_PPN, _WHT, _BC)
  if (
    updates.attachmentUrls !== undefined ||
    updates.attachmentIds !== undefined ||
    updates.projectCode !== undefined ||
    updates.txDate !== undefined
  ) {
    all.forEach((t, i) => {
      if (t.txId.startsWith(`${txId}_`)) {
        all[i] = {
          ...t,
          ...(updates.attachmentUrls !== undefined ? { attachmentUrls: updates.attachmentUrls } : {}),
          ...(updates.attachmentIds !== undefined ? { attachmentIds: updates.attachmentIds } : {}),
          ...(updates.projectCode !== undefined ? { projectCode: updated.projectCode } : {}),
          ...(updates.txDate !== undefined ? { txDate: updated.txDate } : {}),
          syncStatus: 'pending_sync'
        };
        if (!affectedTxIds.includes(t.txId)) affectedTxIds.push(t.txId);
      }
    });
  }

  // If voucherNo changed on parent transaction, update linked PPN/WHT/BC child voucher numbers
  if (updates.voucherNo && updates.voucherNo !== current.voucherNo) {
    all.forEach((t, i) => {
      if (t.txId === `${txId}_PPN`) {
        all[i] = { ...t, voucherNo: `${updates.voucherNo}_VAT`, projectCode: updated.projectCode, txDate: updated.txDate, syncStatus: 'pending_sync' };
        if (!affectedTxIds.includes(t.txId)) affectedTxIds.push(t.txId);
      }
      if (t.txId === `${txId}_WHT`) {
        all[i] = { ...t, voucherNo: `${updates.voucherNo}_WHT`, projectCode: updated.projectCode, txDate: updated.txDate, syncStatus: 'pending_sync' };
        if (!affectedTxIds.includes(t.txId)) affectedTxIds.push(t.txId);
      }
      if (t.txId === `${txId}_BC`) {
        all[i] = { ...t, voucherNo: `${updates.voucherNo}_BC`, projectCode: updated.projectCode, txDate: updated.txDate, syncStatus: 'pending_sync' };
        if (!affectedTxIds.includes(t.txId)) affectedTxIds.push(t.txId);
      }
    });
  }

  // v3.12.12: Sync tax child rows (_PPN, _WHT) when PPN, WHT, whtTaxName,
  // Tanpa NPWP, or parent paidIdr changes. For each tax type:
  //   - create (old=0, new>0): create new child row
  //   - delete (old>0, new=0): remove child row
  //   - update (old>0, new>0): update child row (amount, description, COA, status)
  const settings = getSettings();
  const allTx = all;

  // ---- PPN ------------------------------------------------------------
  const ppnChildIdx = allTx.findIndex(
    t =>
      t.txId === `${txId}_PPN` ||
      Boolean(current.voucherNo && (t.voucherNo === `${current.voucherNo}_VAT` || t.voucherNo === `${current.voucherNo}_PPN`))
  );
  const existingPpnChild = ppnChildIdx >= 0 ? allTx[ppnChildIdx] : undefined;
  const oldPpn = Number(current.ppn) || Number(existingPpnChild?.paidIdr || existingPpnChild?.ppn || 0);
  let newPpn: number;
  if (updates.ppn !== undefined) {
    newPpn = Number(updates.ppn) || 0;
  } else if (updates.paidIdr !== undefined && updates.paidIdr !== current.paidIdr && oldPpn > 0) {
    const pct = Math.round(((oldPpn / (current.paidIdr || 1)) * 1000)) / 10 || 11;
    newPpn = Math.round(Number(updates.paidIdr) * (pct / 100));
    all[idx].ppn = newPpn;
    updated.ppn = newPpn;
  } else {
    newPpn = oldPpn;
  }

  // Parent paidIdr IS ALREADY the DPP (Tax Base)
  const parentDpp = Math.max(1, Number(updates.paidIdr ?? current.paidIdr ?? 0));
  // v3.17.16: effective PPh base for this update (updates win over stored),
  // falling back to the full DPP. Used ONLY for PPh rate/article inference —
  // PPN keeps parentDpp.
  const effWhtBase = (updates.whtBase !== undefined ? Number(updates.whtBase) : Number(current.whtBase)) || 0;
  const whtDenom = effWhtBase > 0 ? effWhtBase : parentDpp;

  if (newPpn > 0 && ppnChildIdx >= 0) {
    // Update existing _PPN child in place
    const cur = allTx[ppnChildIdx];
    const pct = resolveTaxPercentage(newPpn, parentDpp, null, [11, 12, 1.1, 1.2], '11');
    allTx[ppnChildIdx] = {
      ...cur,
      txDate: updated.txDate,
      projectCode: updated.projectCode,
      vendor: updated.vendor,
      invNo: updated.invNo,
      pic: updated.pic,
      dept: updated.dept,
      status: wasApproved ? ('PENDING_SM' as const) : cur.status,
      paidIdr: newPpn,
      ppn: newPpn,
      description: `${updates.description ?? current.description} - VAT ${pct}%`,
      voucherNo: updated.voucherNo ? `${updated.voucherNo}_VAT` : cur.voucherNo,
      syncStatus: 'pending_sync'
    };
    if (!affectedTxIds.includes(cur.txId)) affectedTxIds.push(cur.txId);
  } else if (newPpn > 0 && ppnChildIdx === -1) {
    // Create new _PPN child
    const lastUrut = Math.max(0, ...allTx.filter(t => t.projectCode === current.projectCode).map(t => t.noUrut || 0));
    const pct = resolveTaxPercentage(newPpn, parentDpp, null, [11, 12, 1.1, 1.2], '11');
    allTx.push({
      ...updated,
      txId: `${txId}_PPN`,
      voucherNo: updated.voucherNo ? `${updated.voucherNo}_VAT` : '',
      costCode: settings.COA_PPN_IN,
      description: `${updates.description ?? current.description} - VAT ${pct}%`,
      flow: 'OUT',
      paidIdr: newPpn,
      receivedIdr: 0,
      ppn: newPpn,
      wht: 0,
      whtTaxName: '',
      noUrut: lastUrut + 1,
      status: wasApproved ? ('PENDING_SM' as const) : (current.status || 'PENDING_SM'),
      syncStatus: 'pending_sync'
    });
    if (!affectedTxIds.includes(`${txId}_PPN`)) affectedTxIds.push(`${txId}_PPN`);
  } else if (newPpn === 0 && ppnChildIdx >= 0) {
    // Delete _PPN child
    if (!affectedTxIds.includes(allTx[ppnChildIdx].txId)) affectedTxIds.push(allTx[ppnChildIdx].txId);
    allTx.splice(ppnChildIdx, 1);
  }

  // ---- WHT ------------------------------------------------------------
  const whtChildIdx = allTx.findIndex(
    t =>
      t.txId === `${txId}_WHT` ||
      Boolean(current.voucherNo && t.voucherNo === `${current.voucherNo}_WHT`)
  );
  const existingWhtChild = whtChildIdx >= 0 ? allTx[whtChildIdx] : undefined;
  const oldWht = Number(current.wht) || Number(existingWhtChild?.receivedIdr || existingWhtChild?.wht || 0);
  let newWht: number;
  if (updates.wht !== undefined) {
    newWht = Number(updates.wht) || 0;
  } else if (updates.paidIdr !== undefined && updates.paidIdr !== current.paidIdr && oldWht > 0) {
    // v3.17.16: keep the rate denominator base-aware — when a whtBase is
    // stored, WHT scales with the base, not with the full paidIdr.
    const oldDenom = (current.whtBase && current.whtBase > 0) ? current.whtBase : (current.paidIdr || 1);
    const pct = Math.round(((oldWht / oldDenom) * 1000)) / 10 || 2;
    const nextBase = (updates.whtBase !== undefined && Number(updates.whtBase) > 0)
      ? Number(updates.whtBase)
      : (current.whtBase && current.whtBase > 0 ? current.whtBase : Number(updates.paidIdr));
    newWht = Math.round(nextBase * (pct / 100));
    all[idx].wht = newWht;
    updated.wht = newWht;
  } else {
    newWht = oldWht;
  }

  const newWhtTaxName =
    newWht > 0
      ? updates.whtTaxName !== undefined && String(updates.whtTaxName || '').trim() !== ''
        ? detectWhtArticleName({
            whtTaxName: updates.whtTaxName,
            whtAmount: newWht,
            dppAmount: whtDenom
          })
        : detectWhtArticleName({
            whtTaxName: current.whtTaxName,
            childWhtTaxName: existingWhtChild?.whtTaxName,
            childCostCode: existingWhtChild?.costCode,
            childDescription: existingWhtChild?.description,
            childCategory: existingWhtChild?.simplifiedCategory,
            parentDescription: updates.description ?? current.description,
            whtAmount: newWht,
            dppAmount: whtDenom
          })
      : '';
  const newTanpaNpwp = updates.tanpaNpwp !== undefined ? !!updates.tanpaNpwp : !!current.tanpaNpwp;

  // Ensure parent row always stores the resolved whtTaxName & tanpaNpwp
  all[idx].whtTaxName = newWhtTaxName;
  updated.whtTaxName = newWhtTaxName;
  all[idx].tanpaNpwp = newTanpaNpwp;
  updated.tanpaNpwp = newTanpaNpwp;

  const whtCoaForName = (n: string): string => {
    if (n === 'PPh 21') return settings.COA_PPH21;
    if (n === 'PPh 4(2)' || n === 'PPh 42') return settings.COA_PPH42;
    return settings.COA_PPH23;
  };
  const tanpaNpwpNote = newTanpaNpwp ? ' - No NPWP' : '';
  const whtDescription = (n: string, amt: number, dpp: number) => {
    const pct = resolveTaxPercentage(amt, dpp, null, [2, 2.5, 4, 5, 10, 20], '2');
    return `${updates.description ?? current.description} - WHT (${n}) ${pct}%${tanpaNpwpNote}`;
  };

  if (newWht > 0 && whtChildIdx >= 0) {
    // Always update existing _WHT child in place (even if parent oldWht was 0 or only tax article changed)
    const cur = allTx[whtChildIdx];
    allTx[whtChildIdx] = {
      ...cur,
      txDate: updated.txDate,
      projectCode: updated.projectCode,
      vendor: updated.vendor,
      invNo: updated.invNo,
      pic: updated.pic,
      dept: updated.dept,
      status: wasApproved ? ('PENDING_SM' as const) : cur.status,
      receivedIdr: newWht,
      paidIdr: 0,
      wht: newWht,
      whtTaxName: newWhtTaxName,
      tanpaNpwp: newTanpaNpwp,
      costCode: whtCoaForName(newWhtTaxName),
      description: whtDescription(newWhtTaxName, newWht, whtDenom),
      whtBase: updated.whtBase,
      voucherNo: updated.voucherNo ? `${updated.voucherNo}_WHT` : cur.voucherNo,
      syncStatus: 'pending_sync'
    };
    if (!affectedTxIds.includes(cur.txId)) affectedTxIds.push(cur.txId);
  } else if (newWht > 0 && whtChildIdx === -1) {
    // Create new _WHT child when none existed yet
    const lastUrut = Math.max(0, ...allTx.filter(t => t.projectCode === current.projectCode).map(t => t.noUrut || 0));
    allTx.push({
      ...updated,
      txId: `${txId}_WHT`,
      voucherNo: updated.voucherNo ? `${updated.voucherNo}_WHT` : '',
      costCode: whtCoaForName(newWhtTaxName),
      description: whtDescription(newWhtTaxName, newWht, whtDenom),
      flow: 'IN',
      receivedIdr: newWht,
      paidIdr: 0,
      wht: newWht,
      whtTaxName: newWhtTaxName,
      tanpaNpwp: newTanpaNpwp,
      ppn: 0,
      noUrut: lastUrut + 1,
      status: wasApproved ? ('PENDING_SM' as const) : (current.status || 'PENDING_SM'),
      syncStatus: 'pending_sync'
    });
    if (!affectedTxIds.includes(`${txId}_WHT`)) affectedTxIds.push(`${txId}_WHT`);
  } else if (newWht === 0 && whtChildIdx >= 0) {
    // Delete _WHT child
    if (!affectedTxIds.includes(allTx[whtChildIdx].txId)) affectedTxIds.push(allTx[whtChildIdx].txId);
    allTx.splice(whtChildIdx, 1);
  }

  // ---- Bank Charge ----------------------------------------------------
  const bcChildIdx = allTx.findIndex(
    t =>
      t.txId === `${txId}_BC` ||
      Boolean(current.voucherNo && t.voucherNo === `${current.voucherNo}_BC`)
  );
  const existingBcChild = bcChildIdx >= 0 ? allTx[bcChildIdx] : undefined;
  const oldBc = Number(current.bankCharge) || Number(existingBcChild?.paidIdr || existingBcChild?.bankCharge || 0);
  let newBc: number;
  if (updates.bankCharge !== undefined) {
    newBc = Number(updates.bankCharge) || 0;
  } else {
    newBc = oldBc;
  }

  if (newBc > 0 && bcChildIdx >= 0) {
    // Update existing _BC child
    const cur = allTx[bcChildIdx];
    allTx[bcChildIdx] = {
      ...cur,
      txDate: updated.txDate,
      projectCode: updated.projectCode,
      vendor: updated.vendor,
      invNo: updated.invNo,
      pic: updated.pic,
      dept: updated.dept,
      status: wasApproved ? ('PENDING_SM' as const) : cur.status,
      paidIdr: newBc,
      bankCharge: newBc,
      description: `${updates.description ?? current.description} - Bank Charge`,
      voucherNo: updated.voucherNo ? `${updated.voucherNo}_BC` : cur.voucherNo,
      syncStatus: 'pending_sync'
    };
    if (!affectedTxIds.includes(cur.txId)) affectedTxIds.push(cur.txId);
  } else if (newBc > 0 && bcChildIdx === -1) {
    // Create new _BC child
    const lastUrut = Math.max(0, ...allTx.filter(t => t.projectCode === current.projectCode).map(t => t.noUrut || 0));
    allTx.push({
      ...updated,
      txId: `${txId}_BC`,
      voucherNo: updated.voucherNo ? `${updated.voucherNo}_BC` : '',
      costCode: '660303 Financial Expenses-Bank Service Charge/Rounding',
      description: `${updates.description ?? current.description} - Bank Charge`,
      flow: 'OUT',
      paidIdr: newBc,
      receivedIdr: 0,
      ppn: 0,
      wht: 0,
      whtTaxName: '',
      bankCharge: newBc,
      simplifiedCategory: '9. Permits, Taxes & Bank Fees',
      noUrut: lastUrut + 1,
      status: wasApproved ? ('PENDING_SM' as const) : (current.status || 'PENDING_SM'),
      syncStatus: 'pending_sync'
    });
    if (!affectedTxIds.includes(`${txId}_BC`)) affectedTxIds.push(`${txId}_BC`);
  } else if (newBc === 0 && bcChildIdx >= 0) {
    // Delete _BC child
    if (!affectedTxIds.includes(allTx[bcChildIdx].txId)) affectedTxIds.push(allTx[bcChildIdx].txId);
    allTx.splice(bcChildIdx, 1);
  }

  saveTransactions(all);
  return {
    success: true,
    message: `Transaksi ${current.voucherNo || txId} berhasil diperbarui${newPpn !== oldPpn || newWht !== oldWht || newBc !== oldBc ? ' (baris pajak/biaya _VAT / _WHT / _BC ikut diselaraskan)' : ''}!`,
    updatedTx: updated,
    affectedTxIds
  };
}

/**
 * Deletes a transaction and its associated tax child rows (_PPN, _WHT).
 * Authorized for Super Admin anytime, or for the Maker while in PENDING status.
 */
export function deleteTransactionData(
  txId: string,
  user: UserProfile
): { success: boolean; message: string; deletedTxIds: string[] } {
  const all = getTransactions();
  const target = all.find(t => t.txId === txId);
  if (!target) {
    return { success: false, message: `Transaksi ${txId} tidak ditemukan.`, deletedTxIds: [] };
  }
  const isSuperAdmin = user.role === 'ADMIN';
  const isCreator = target.createdBy === user.email;
  const isPending = (target.status || '').startsWith('PENDING');

  if (!isSuperAdmin && (!isCreator || !isPending)) {
    return {
      success: false,
      message: 'Hanya Super Admin atau staf pembuat transaksi (sebelum disetujui) yang dapat menghapus transaksi ini.',
      deletedTxIds: []
    };
  }

  const toDeleteIds = all.filter(t => t.txId === txId || t.txId.startsWith(`${txId}_`)).map(t => t.txId);
  // SOFT DELETE: Tandai status sebagai DELETED (audit trail terpelihara di spreadsheet)
  const updatedAll = all.map(t => {
    if (toDeleteIds.includes(t.txId)) {
      return { ...t, status: 'DELETED' as const, syncStatus: 'pending_sync' as const };
    }
    return t;
  });
  saveTransactions(updatedAll);

  return {
    success: true,
    message: `Transaksi ${target.voucherNo || txId} (${toDeleteIds.length} baris) berhasil ditandai DELETED (soft delete).`,
    deletedTxIds: toDeleteIds
  };
}


