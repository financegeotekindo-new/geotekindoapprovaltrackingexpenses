/**
 * v3.16.5 verification — WHT article label on the printed voucher PDF.
 *
 * Bug (task 7702725746413816827): tx 22IN06/1026/068 (AC maintenance, PPh 21
 * 2.5%, WHT Rp 2.125) printed as "WHT (PPh 23) 2.5%" because tx.whtTaxName
 * does not survive the Sheets round-trip and pdfService fell through to the
 * 'PPh 23' default, while PettyCashVoucherCard (which also scans the _WHT
 * child's description) showed PPh 21 correctly.
 *
 * Fix under test (src/services/pdfService.ts, renderVoucherPage):
 *   (1) child lookup also runs when the WHT name is unknown (not only when
 *       amounts are missing);
 *   (2) effectiveWhtName prefers whtChild.whtTaxName before the
 *       simplifiedCategory guess;
 *   (3) cleanWhtArticlePdf also scans whtChild.description (parity with
 *       PettyCashVoucherCard).
 *
 * Renders the REAL renderVoucherPage against a recording doc mock and asserts
 * the printed lines. Amount math (DPP + PPN - WHT + Bank Charge) is asserted
 * unchanged. No backend/webhook logic is involved in this script at all.
 *
 * Run: npx tsx scripts/verify-wht-pdf-fix.ts   (or: bun run scripts/verify-wht-pdf-fix.ts)
 */

// Stub browser globals before importing any module that may touch them.
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear()
};
(globalThis as any).window = (globalThis as any).window || globalThis;

import { renderVoucherPage } from '../src/services/pdfService';
import { Transaction } from '../src/types';

const STORAGE_KEY = 'gate_petty_cash_transactions_v40_clean';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let passed = 0;
let failed = 0;
function assert(cond: boolean, label: string): void {
  if (cond) {
    passed++;
    console.log(`  PASS  ${label}`);
  } else {
    failed++;
    console.log(`  FAIL  ${label}`);
  }
}

function makeMockDoc(): { texts: string[] } {
  const texts: string[] = [];
  const noop = () => {};
  return Object.assign(
    {
      texts,
      text: (s: string) => {
        texts.push(String(s));
      }
    },
    {
      addImage: noop,
      setDrawColor: noop,
      setLineWidth: noop,
      rect: noop,
      line: noop,
      setFont: noop,
      setFontSize: noop,
      setTextColor: noop,
      addPage: noop
    }
  );
}

function seedStorage(rows: Transaction[]): void {
  store.set(STORAGE_KEY, JSON.stringify(rows));
}

function baseTx(): Transaction {
  return {
    txId: 'T1',
    voucherNo: '22IN06/1026/068',
    txDate: '2026-10-26',
    vendor: 'Berkah Teknik',
    costCode: '710101 Site Office & Utilities',
    description: 'AC Maintenance Berkah Teknik',
    receivedIdr: 0,
    paidIdr: 85000,
    balance: 0,
    invNo: '',
    pic: 'SOMEONE',
    dept: 'PROYEK',
    type: 'PETTY_CASH',
    source: 'spreadsheet',
    noUrut: 68,
    approvalSm: '',
    approvalPm: '',
    status: 'PENDING_SM',
    simplifiedCategory: '7. Site Office & Utilities',
    createdBy: 'maker@site',
    projectCode: '22IN06',
    flow: 'OUT',
    ppn: 0,
    wht: 0,
    whtTaxName: undefined,
    bankCharge: 0
  };
}

/**
 * Main-row shape after the Sheets round-trip: amounts present, whtTaxName
 * gone (webhook read_transactions does not carry it) — the bug's precondition.
 */
function mainTx(over: Partial<Transaction>): Transaction {
  return Object.assign(baseTx(), over);
}

function whtChild(over: Partial<Transaction>): Transaction {
  return Object.assign(
    baseTx(),
    {
      txId: 'T1_WHT',
      voucherNo: '22IN06/1026/068_WHT',
      flow: 'IN' as const,
      paidIdr: 0,
      receivedIdr: 0
    },
    over
  );
}

function renderAndGetLines(tx: Transaction): string[] {
  const doc: any = makeMockDoc();
  renderVoucherPage(doc, tx, 'DJOLLY.P');
  return doc.texts;
}

function hasLine(lines: string[], needle: string): boolean {
  return lines.some((l) => l === needle);
}

// ---------------------------------------------------------------------------
// [1] Reported bug — PPh 21 2.5% after Sheets round-trip (child has whtTaxName)
// ---------------------------------------------------------------------------
console.log('[1] PPh 21 2.5% round-trip (reported tx 22IN06/1026/068)');
{
  seedStorage([
    mainTx({ wht: 2125, bankCharge: 2500 }),
    whtChild({
      receivedIdr: 2125,
      whtTaxName: 'PPh 21',
      description: 'AC Maintenance Berkah Teknik - WHT (PPh 21) 2.5%'
    }),
    mainTx({ txId: 'T1_BC', voucherNo: '22IN06/1026/068_BC', paidIdr: 2500 })
  ]);
  const lines = renderAndGetLines(mainTx({ wht: 2125, bankCharge: 2500 }));
  assert(hasLine(lines, 'WHT (PPh 21) 2.5% : Rp 2.125'), 'prints "WHT (PPh 21) 2.5% : Rp 2.125"');
  assert(!lines.some((l) => l.includes('PPh 23')), 'no PPh 23 label anywhere');
  // Amount = DPP + PPN - WHT + Bank Charge = 85.000 + 0 - 2.125 + 2.500 = 85.375
  assert(hasLine(lines, 'Rp 85.375'), 'Amount unchanged: Rp 85.375 (85.000 + 0 − 2.125 + 2.500)');
  assert(hasLine(lines, 'Tax Base (DPP) : Rp 85.000'), 'DPP line unchanged: Rp 85.000');
  assert(hasLine(lines, 'Bank Charge : Rp 2.500'), 'Bank Charge line unchanged: Rp 2.500');
}

// ---------------------------------------------------------------------------
// [2] PPh 23 2% round-trip — must stay PPh 23
// ---------------------------------------------------------------------------
console.log('[2] PPh 23 2% round-trip');
{
  seedStorage([
    mainTx({ txId: 'T2', voucherNo: '22IN06/1026/069', wht: 1700 }),
    whtChild({
      txId: 'T2_WHT',
      voucherNo: '22IN06/1026/069_WHT',
      receivedIdr: 1700,
      whtTaxName: 'PPh 23',
      description: 'Sewa Alat - WHT (PPh 23) 2%'
    })
  ]);
  const lines = renderAndGetLines(
    mainTx({ txId: 'T2', voucherNo: '22IN06/1026/069', wht: 1700 })
  );
  assert(hasLine(lines, 'WHT (PPh 23) 2% : Rp 1.700'), 'prints "WHT (PPh 23) 2% : Rp 1.700"');
  assert(!lines.some((l) => l.includes('PPh 21')), 'no PPh 21 label anywhere');
  // Amount = 85.000 + 0 - 1.700 + 0 = 83.300
  assert(hasLine(lines, 'Rp 83.300'), 'Amount unchanged: Rp 83.300');
}

// ---------------------------------------------------------------------------
// [3] PPh 4(2) 10% round-trip — must show PPh 4(2)
// ---------------------------------------------------------------------------
console.log('[3] PPh 4(2) 10% round-trip');
{
  seedStorage([
    mainTx({ txId: 'T3', voucherNo: '22IN06/1026/070', wht: 8500 }),
    whtChild({
      txId: 'T3_WHT',
      voucherNo: '22IN06/1026/070_WHT',
      receivedIdr: 8500,
      whtTaxName: 'PPh 4(2)',
      description: 'Jasa Konstruksi - WHT (PPh 4(2)) 10%'
    })
  ]);
  const lines = renderAndGetLines(
    mainTx({ txId: 'T3', voucherNo: '22IN06/1026/070', wht: 8500 })
  );
  assert(hasLine(lines, 'WHT (PPh 4(2)) 10% : Rp 8.500'), 'prints "WHT (PPh 4(2)) 10% : Rp 8.500"');
}

// ---------------------------------------------------------------------------
// [4] Legacy child — no whtTaxName anywhere, only the child description
//     carries the article (created before whtTaxName existed)
// ---------------------------------------------------------------------------
console.log('[4] Legacy child without whtTaxName (description-only signal)');
{
  seedStorage([
    mainTx({ txId: 'T4', voucherNo: '22IN06/1026/071', wht: 2125 }),
    whtChild({
      txId: 'T4_WHT',
      voucherNo: '22IN06/1026/071_WHT',
      receivedIdr: 2125,
      // no whtTaxName on purpose
      description: 'AC Maintenance Berkah Teknik - WHT (PPh 21) 2.5%'
    })
  ]);
  const lines = renderAndGetLines(
    mainTx({ txId: 'T4', voucherNo: '22IN06/1026/071', wht: 2125 })
  );
  assert(hasLine(lines, 'WHT (PPh 21) 2.5% : Rp 2.125'), 'description-only path still yields PPh 21');
}

// ---------------------------------------------------------------------------
// [5] Direct path — main row HAS whtTaxName, no children in storage
// ---------------------------------------------------------------------------
console.log('[5] Direct tx.whtTaxName path (no children in storage)');
{
  seedStorage([mainTx({ txId: 'T5', voucherNo: '22IN06/1026/072', wht: 2125, whtTaxName: 'PPh 21' })]);
  const lines = renderAndGetLines(
    mainTx({ txId: 'T5', voucherNo: '22IN06/1026/072', wht: 2125, whtTaxName: 'PPh 21' })
  );
  assert(hasLine(lines, 'WHT (PPh 21) 2.5% : Rp 2.125'), 'main-row whtTaxName honored without children');
}

// ---------------------------------------------------------------------------
// [6] Regression control — no tax at all: no tax block, plain Amount
// ---------------------------------------------------------------------------
console.log('[6] No-tax control (no tax block printed)');
{
  seedStorage([mainTx({ txId: 'T6', voucherNo: '22IN06/1026/073' })]);
  const lines = renderAndGetLines(mainTx({ txId: 'T6', voucherNo: '22IN06/1026/073' }));
  assert(!lines.some((l) => l.startsWith('*Additional Tax & Fee Information')), 'no tax block for plain tx');
  assert(hasLine(lines, 'Rp 85.000'), 'Amount = gross Rp 85.000');
}

// ---------------------------------------------------------------------------
console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
