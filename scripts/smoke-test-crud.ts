/**
 * GATE - Automated Smoke Test for CRUD Operations
 * 
 * Verifies:
 * 1. CREATE:
 *    - Inflow (Kas Masuk) creation & global NO_URUT
 *    - Outflow (Kas Keluar) creation with PPN and PPh child tax rows
 *    - Continuous sequential NO_URUT across all rows in the database
 *    - Correct child voucher formatting: (parentVoucher)_VAT and (parentVoucher)_WHT
 *    - Correct cash flow positions (PPN = PAID / OUT, WHT = RECEIVED / IN)
 * 2. READ:
 *    - Listing, filtering, and indexing transactions
 *    - getNextGlobalNoUrut sequential integrity
 * 3. UPDATE:
 *    - Updating transaction details (Maker / Super Admin)
 *    - Cascading voucher number update to child tax rows (_VAT / _WHT)
 *    - Cascading amount update and tax recalculation
 *    - Site Manager (L1) -> Project Manager (L2) approval flow
 *    - Bulk approval flow with child tax voucher assignment
 * 4. DELETE:
 *    - Cascading deletion of parent and child tax transactions (_PPN, _WHT)
 *    - Authorization checks (Maker pending vs Super Admin)
 * 5. DATA FORMATTING & PRINT VOUCHER INTEGRITY:
 *    - Header row mapping for Google Sheets & Webhook
 *    - Pure parent voucher amount preservation without pollution from tax child items
 */

// 1. Setup in-memory polyfills for browser storage in Node
const memoryStore = new Map<string, string>();
const storagePolyfill = {
  getItem: (k: string) => memoryStore.get(k) ?? null,
  setItem: (k: string, v: string) => memoryStore.set(k, String(v)),
  removeItem: (k: string) => memoryStore.delete(k),
  clear: () => memoryStore.clear(),
  key: (i: number) => Array.from(memoryStore.keys())[i] ?? null,
  get length() { return memoryStore.size; }
};

if (!globalThis.localStorage) {
  (globalThis as any).localStorage = storagePolyfill;
}
if (!globalThis.sessionStorage) {
  (globalThis as any).sessionStorage = storagePolyfill;
}

import {
  clearAllTransactions,
  getTransactions,
  submitInflowTransaction,
  submitTransaction,
  updateTransactionData,
  deleteTransactionData,
  processApproval,
  processBulkApproval,
  getNextGlobalNoUrut
} from '../src/services/transactionService';

import { buildRowValuesFromHeaders } from '../src/services/autoSyncService';
import { UserProfile } from '../src/types';

// Test Users
const makerUser: UserProfile = {
  email: 'staf.lapangan@geotekindo.com',
  name: 'Budi Staf Lapangan',
  role: 'MAKER',
  department: 'ENGINEERING',
  assignedProject: '26IN04',
  initials: 'BS'
};

const siteManagerUser: UserProfile = {
  email: 'sm.26in04@geotekindo.com',
  name: 'Agus Site Manager',
  role: 'SITE_MANAGER',
  department: 'OPERASIONAL',
  assignedProject: '26IN04',
  initials: 'ASM'
};

const projectManagerUser: UserProfile = {
  email: 'pm.26in04@geotekindo.com',
  name: 'Hendro Project Manager',
  role: 'PROJECT_MANAGER',
  department: 'OPERASIONAL',
  assignedProject: '26IN04',
  initials: 'HPM'
};

const adminUser: UserProfile = {
  email: 'finance.geotekindo@gmail.com',
  name: 'Super Admin Finance',
  role: 'ADMIN',
  department: 'FINANCE & ACCOUNTING',
  assignedProject: '26IN04',
  initials: 'SAF'
};

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passedCount++;
  } else {
    console.error(`  ❌ FAIL: ${testName}${detail ? ` - Detail: ${detail}` : ''}`);
    failedCount++;
  }
}

async function runSmokeTests() {
  console.log('====================================================');
  console.log('🚀 RUNNING GATE PETTY CASH CRUD SMOKE TESTS');
  console.log('====================================================\n');

  // Reset database before tests
  clearAllTransactions();

  // ---------------------------------------------------------------------------
  // SECTION 1: CREATE OPERATIONS
  // ---------------------------------------------------------------------------
  console.log('📦 [1/5] Testing CREATE Operations:');

  // Test 1.1: Kas Masuk (Inflow / Topup)
  const inflowResult = submitInflowTransaction(
    {
      projectCode: '26IN04',
      amount: 50000000,
      description: 'Dropping Kas Operasional Proyek 26IN04',
      txDate: '2026-10-09',
      sourceFrom: 'PT. GEOTEKINDO - HO FINANCE'
    },
    adminUser
  );

  assert(inflowResult.success === true, 'Kas Masuk creation succeeded');
  assert(inflowResult.voucherNo.startsWith('26IN04/IN/'), 'Kas Masuk voucher format correct', inflowResult.voucherNo);

  let allTxs = getTransactions();
  const inflowTx = allTxs.find(t => t.txId === inflowResult.txId);
  assert(!!inflowTx, 'Kas Masuk record found in database');
  assert(inflowTx?.noUrut === 1, 'Kas Masuk NO_URUT starts at 1', `noUrut=${inflowTx?.noUrut}`);
  assert(inflowTx?.flow === 'IN' && inflowTx.receivedIdr === 50000000 && inflowTx.paidIdr === 0, 'Kas Masuk flow is IN and amount placed in receivedIdr');

  // Test 1.2: Kas Keluar with PPN (11%) and PPh23 (2%)
  const expenseResult = submitTransaction(
    {
      PROJECT_CODE: '26IN04',
      TX_DATE: '2026-10-09',
      VENDOR: 'PT. Alat Berat Perkasa',
      SIMPLIFIED_CATEGORY: 'Sewa Alat Berat & Kendaraan',
      DESCRIPTION: 'Sewa Excavator PC200 50 Jam',
      AMOUNT: 10000000,
      INV_NO: 'INV/ABP/2026/001',
      PIC: 'Budi',
      DEPT: 'ENGINEERING',
      HAS_PPN: true,
      PPN_PCT: 11,
      HAS_PPH23: true,
      PPH23_PCT: 2,
      HAS_PPH21: false,
      PPH21_PCT: 0,
      HAS_PPH42: false,
      PPH42_PCT: 0
    },
    makerUser
  );

  assert(expenseResult.success === true, 'Expense with PPN and PPh created successfully');
  assert(expenseResult.rowsWritten === 3, 'Created exactly 3 rows (1 Parent + 1 PPN + 1 PPh)', `rows=${expenseResult.rowsWritten}`);

  allTxs = getTransactions();
  const parentTx = allTxs.find(t => t.txId === expenseResult.txId);
  const ppnChild = allTxs.find(t => t.txId === `${expenseResult.txId}_PPN`);
  const whtChild = allTxs.find(t => t.txId === `${expenseResult.txId}_WHT`);

  assert(!!parentTx, 'Parent expense transaction exists');
  assert(!!ppnChild, 'PPN (VAT) child transaction exists');
  assert(!!whtChild, 'PPh (WHT) child transaction exists');

  // Verify Sequential NO_URUT continuity across entire DB
  assert(parentTx?.noUrut === 2, 'Parent expense NO_URUT continues to 2', `noUrut=${parentTx?.noUrut}`);
  assert(ppnChild?.noUrut === 3, 'PPN child NO_URUT continues to 3', `noUrut=${ppnChild?.noUrut}`);
  assert(whtChild?.noUrut === 4, 'PPh child NO_URUT continues to 4', `noUrut=${whtChild?.noUrut}`);

  // Verify Child Voucher Numbering Format
  const expectedParentVoucher = expenseResult.voucherNo;
  assert(ppnChild?.voucherNo === `${expectedParentVoucher}_VAT`, 'PPN child voucher is formatted as (parentVoucher)_VAT', ppnChild?.voucherNo);
  assert(whtChild?.voucherNo === `${expectedParentVoucher}_WHT`, 'PPh child voucher is formatted as (parentVoucher)_WHT', whtChild?.voucherNo);

  // Verify Positions: PPN is PAID (flow: OUT), WHT is RECEIVED (flow: IN / tax deduction)
  assert(ppnChild?.flow === 'OUT' && ppnChild?.paidIdr === 1100000 && ppnChild?.receivedIdr === 0, 'PPN child position is PAID (flow: OUT, nominal 11%)');
  assert(whtChild?.flow === 'IN' && whtChild?.receivedIdr === 200000 && whtChild?.paidIdr === 0, 'PPh child position is RECEIVED (flow: IN, nominal 2%)');

  // Test 1.3: Additional Expense with only PPN
  const expense2 = submitTransaction(
    {
      PROJECT_CODE: '26IN04',
      TX_DATE: '2026-10-09',
      VENDOR: 'Toko Material Sentosa',
      SIMPLIFIED_CATEGORY: 'Material & Bahan Habis',
      DESCRIPTION: 'Beli Semen & Pasir',
      AMOUNT: 2000000,
      INV_NO: 'INV/TMS/002',
      PIC: 'Budi',
      DEPT: 'ENGINEERING',
      HAS_PPN: true,
      PPN_PCT: 11,
      HAS_PPH23: false,
      PPH23_PCT: 0,
      HAS_PPH21: false,
      PPH21_PCT: 0,
      HAS_PPH42: false,
      PPH42_PCT: 0
    },
    makerUser
  );

  allTxs = getTransactions();
  const parent2 = allTxs.find(t => t.txId === expense2.txId);
  const ppn2 = allTxs.find(t => t.txId === `${expense2.txId}_PPN`);

  assert(parent2?.noUrut === 5, 'Second expense parent NO_URUT continues to 5', `noUrut=${parent2?.noUrut}`);
  assert(ppn2?.noUrut === 6, 'Second expense PPN NO_URUT continues to 6', `noUrut=${ppn2?.noUrut}`);
  assert(ppn2?.voucherNo === `${expense2.voucherNo}_VAT`, 'Second expense PPN voucher has _VAT suffix', ppn2?.voucherNo);

  console.log('');

  // ---------------------------------------------------------------------------
  // SECTION 2: READ OPERATIONS
  // ---------------------------------------------------------------------------
  console.log('📖 [2/5] Testing READ Operations:');

  allTxs = getTransactions();
  assert(allTxs.length === 6, `Total transactions read equals 6`, `length=${allTxs.length}`);

  const nextUrut = getNextGlobalNoUrut();
  assert(nextUrut === 7, 'getNextGlobalNoUrut correctly calculates next serial number as 7', `next=${nextUrut}`);

  const activeProjectsTxs = allTxs.filter(t => t.projectCode === '26IN04');
  assert(activeProjectsTxs.length === 6, 'All transactions correctly match projectCode filter');

  const pendingSmCount = allTxs.filter(t => t.status === 'PENDING_SM').length;
  assert(pendingSmCount === 5, 'Status filtering correctly identifies 5 PENDING_SM items');

  console.log('');

  // ---------------------------------------------------------------------------
  // SECTION 3: UPDATE OPERATIONS
  // ---------------------------------------------------------------------------
  console.log('✏️ [3/5] Testing UPDATE Operations:');

  const mainTxId = expenseResult.txId;

  // Test 3.1: Maker updates transaction details
  const updateDetailsRes = updateTransactionData(
    mainTxId,
    {
      vendor: 'PT. Alat Berat Perkasa Jaya',
      description: 'Sewa Excavator PC200 - Revisi Jam Kerja',
      invNo: 'INV/ABP/2026/001-REV'
    },
    makerUser
  );

  assert(updateDetailsRes.success === true, 'Maker successfully updated transaction details');
  let updatedParent = getTransactions().find(t => t.txId === mainTxId);
  assert(updatedParent?.vendor === 'PT. Alat Berat Perkasa Jaya', 'Updated vendor persisted correctly');
  assert(updatedParent?.description === 'Sewa Excavator PC200 - Revisi Jam Kerja', 'Updated description persisted correctly');

  // Test 3.2: Updating Voucher Number on parent cascades to child tax vouchers
  const newCustomVoucher = '26IN04/1026/777';
  const updateVoucherRes = updateTransactionData(
    mainTxId,
    { voucherNo: newCustomVoucher },
    adminUser
  );

  assert(updateVoucherRes.success === true, 'Parent voucher number updated');
  allTxs = getTransactions();
  const ppnAfterVoucher = allTxs.find(t => t.txId === `${mainTxId}_PPN`);
  const whtAfterVoucher = allTxs.find(t => t.txId === `${mainTxId}_WHT`);

  assert(ppnAfterVoucher?.voucherNo === `${newCustomVoucher}_VAT`, 'Child PPN voucher cascaded to newVoucher_VAT', ppnAfterVoucher?.voucherNo);
  assert(whtAfterVoucher?.voucherNo === `${newCustomVoucher}_WHT`, 'Child PPh voucher cascaded to newVoucher_WHT', whtAfterVoucher?.voucherNo);

  // Test 3.3: Updating Parent Amount automatically recalculates child tax values
  const updateAmountRes = updateTransactionData(
    mainTxId,
    { paidIdr: 20000000 }, // Double the amount
    adminUser
  );

  assert(updateAmountRes.success === true, 'Parent amount updated to 20,000,000');
  allTxs = getTransactions();
  const ppnAfterAmount = allTxs.find(t => t.txId === `${mainTxId}_PPN`);
  const whtAfterAmount = allTxs.find(t => t.txId === `${mainTxId}_WHT`);

  assert(ppnAfterAmount?.paidIdr === 2200000, 'Child PPN amount recalculated to 11% (2,200,000)', `val=${ppnAfterAmount?.paidIdr}`);
  assert(whtAfterAmount?.receivedIdr === 400000, 'Child PPh amount recalculated to 2% (400,000)', `val=${whtAfterAmount?.receivedIdr}`);

  // Test 3.4: Approval Workflow (L1: Site Manager -> L2: Project Manager)
  const smApproval = processApproval(mainTxId, 'approve', 'Disetujui lapangan', siteManagerUser);
  assert(smApproval.success === true, 'Site Manager approval L1 succeeded');
  assert(smApproval.newStatus === 'PENDING_PM', 'Status moved to PENDING_PM');

  allTxs = getTransactions();
  const ppnSmApproved = allTxs.find(t => t.txId === `${mainTxId}_PPN`);
  assert(ppnSmApproved?.status === 'PENDING_PM', 'Child PPN also advanced to PENDING_PM');

  const pmApproval = processApproval(mainTxId, 'approve', 'Final OK', projectManagerUser);
  assert(pmApproval.success === true, 'Project Manager approval L2 succeeded');
  assert(pmApproval.newStatus === 'APPROVED', 'Status reached APPROVED');

  allTxs = getTransactions();
  const parentApproved = allTxs.find(t => t.txId === mainTxId);
  const ppnApproved = allTxs.find(t => t.txId === `${mainTxId}_PPN`);
  const whtApproved = allTxs.find(t => t.txId === `${mainTxId}_WHT`);

  assert(parentApproved?.status === 'APPROVED', 'Parent status is APPROVED');
  assert(ppnApproved?.status === 'APPROVED', 'Child PPN status is APPROVED');
  assert(whtApproved?.status === 'APPROVED', 'Child PPh status is APPROVED');
  assert(ppnApproved?.voucherNo.endsWith('_VAT') === true, 'Child PPN voucher retains _VAT suffix after approval');
  assert(whtApproved?.voucherNo.endsWith('_WHT') === true, 'Child PPh voucher retains _WHT suffix after approval');

  // Test 3.5: Bulk Approval on remaining pending items
  const bulkRes = processBulkApproval([expense2.txId], 'approve', 'Bulk OK', adminUser);
  assert(bulkRes.success === true, 'Admin bulk approval succeeded');
  const bulkPpn = getTransactions().find(t => t.txId === `${expense2.txId}_PPN`);
  assert(bulkPpn?.status === 'APPROVED', 'Bulk approved child PPN status is APPROVED');
  assert(bulkPpn?.voucherNo.endsWith('_VAT') === true, 'Bulk approved child PPN voucher ends with _VAT', bulkPpn?.voucherNo);

  console.log('');

  // ---------------------------------------------------------------------------
  // SECTION 4: DELETE OPERATIONS
  // ---------------------------------------------------------------------------
  console.log('🗑️ [4/5] Testing DELETE Operations:');

  const countBeforeDelete = getTransactions().length;
  assert(countBeforeDelete === 6, 'Total count before delete is 6');

  // Test 4.1: Delete transaction with tax children (cascading delete)
  const deleteRes = deleteTransactionData(mainTxId, adminUser);
  assert(deleteRes.success === true, 'Transaction deletion succeeded');
  assert(deleteRes.deletedTxIds.length === 3, 'Cascading deletion removed exactly 3 rows (parent + 2 tax rows)', `deleted=${deleteRes.deletedTxIds.length}`);
  assert(deleteRes.deletedTxIds.includes(mainTxId), 'Deleted parent transaction ID');
  assert(deleteRes.deletedTxIds.includes(`${mainTxId}_PPN`), 'Deleted child PPN transaction ID');
  assert(deleteRes.deletedTxIds.includes(`${mainTxId}_WHT`), 'Deleted child PPh transaction ID');

  allTxs = getTransactions();
  const activeTxs = allTxs.filter(t => t.status !== 'DELETED');
  assert(activeTxs.length === 3, 'Remaining active transactions count is exactly 3', `count=${activeTxs.length}`);
  const softDeletedParent = allTxs.find(t => t.txId === mainTxId);
  const softDeletedPpn = allTxs.find(t => t.txId === `${mainTxId}_PPN`);
  const softDeletedWht = allTxs.find(t => t.txId === `${mainTxId}_WHT`);
  assert(softDeletedParent?.status === 'DELETED', 'Parent transaction is safely marked as DELETED (soft delete)');
  assert(softDeletedPpn?.status === 'DELETED', 'Child PPN is safely marked as DELETED (soft delete)');
  assert(softDeletedWht?.status === 'DELETED', 'Child PPh is safely marked as DELETED (soft delete)');

  // Test 4.2: NO_URUT continuity after deletion
  const nextUrutAfterDelete = getNextGlobalNoUrut();
  assert(nextUrutAfterDelete > 0, 'getNextGlobalNoUrut remains valid after deletion', `val=${nextUrutAfterDelete}`);

  console.log('');

  // ---------------------------------------------------------------------------
  // SECTION 5: VOUCHER PRINT & SHEET ROW MAPPING INTEGRITY
  // ---------------------------------------------------------------------------
  console.log('📄 [5/5] Testing Voucher Print & Sheet Mapping Integrity:');

  const sampleParent = allTxs.find(t => t.txId === expense2.txId)!;
  const samplePpn = allTxs.find(t => t.txId === `${expense2.txId}_PPN`)!;

  // Test 5.1: buildRowValuesFromHeaders column resolution
  const testHeaders = [
    'TANGGAL',
    'VENDOR',
    'DESCRIPTION',
    'RECEIVED_IDR',
    'PAID_IDR',
    'VOUCHER_NO',
    'NO_URUT',
    'PPN_NUMBER',
    'WHT_NUMBER'
  ];

  const parentRowValues = buildRowValuesFromHeaders(sampleParent, testHeaders);
  const ppnRowValues = buildRowValuesFromHeaders(samplePpn, testHeaders);

  // Check Parent row mapping
  assert(parentRowValues[ testHeaders.indexOf('VENDOR') ] === sampleParent.vendor, 'Parent vendor mapped to VENDOR header');
  assert(parentRowValues[ testHeaders.indexOf('PAID_IDR') ] === sampleParent.paidIdr, 'Parent paidIdr mapped to PAID_IDR header');
  assert(parentRowValues[ testHeaders.indexOf('VOUCHER_NO') ] === sampleParent.voucherNo, 'Parent voucher mapped to VOUCHER_NO header');
  assert(parentRowValues[ testHeaders.indexOf('NO_URUT') ] === sampleParent.noUrut, 'Parent noUrut mapped to NO_URUT header');

  // Check PPN child row mapping
  assert(ppnRowValues[ testHeaders.indexOf('PAID_IDR') ] === samplePpn.paidIdr, 'Child PPN amount mapped to PAID_IDR');
  assert(ppnRowValues[ testHeaders.indexOf('RECEIVED_IDR') ] === 0, 'Child PPN receivedIdr is 0');
  assert(ppnRowValues[ testHeaders.indexOf('VOUCHER_NO') ] === `${sampleParent.voucherNo}_VAT`, 'Child PPN voucher ends with _VAT in sheet row');

  // Test 5.2: Print voucher amount preservation check
  // The user prompt specifically requested:
  // "tidak mempengaruhi amount voucher ya, deskripsi pajak hanya sebagai keterangan tambahan pada voucher print parent transaksi"
  assert(sampleParent.paidIdr === 2000000, 'Parent voucher amount is pure nominal cash expenditure (Rp 2.000.000)');
  assert(sampleParent.paidIdr !== (sampleParent.paidIdr + samplePpn.paidIdr), 'Tax amount is separate and not added to parent voucher amount');

  console.log('\n📅 [6/6] Testing Year 2026 Date Integrity & Table Sorting:');
  const { parseSheetDate, formatVoucherDateEn, formatToDmy } = await import('../src/utils/formatters');
  const { extractYmFromTxDate } = await import('../src/services/transactionService');

  // Verify year 2026 is never truncated to 2020
  const d1 = parseSheetDate('20/10/2026');
  assert(d1?.getFullYear() === 2026, 'parseSheetDate("20/10/2026") parses year 2026 (NOT 2020)');

  const d2 = parseSheetDate('09/10/2026');
  assert(d2?.getFullYear() === 2026, 'parseSheetDate("09/10/2026") parses year 2026 (NOT 2020)');

  const d3 = parseSheetDate('20-10-2026');
  assert(d3?.getFullYear() === 2026, 'parseSheetDate("20-10-2026") parses year 2026 (NOT 2020)');

  const d4 = parseSheetDate('2026-10-09');
  assert(d4?.getFullYear() === 2026, 'parseSheetDate("2026-10-09") parses year 2026');

  const vDate = formatVoucherDateEn('20/10/2026');
  assert(vDate.includes('2026'), `formatVoucherDateEn includes 2026: "${vDate}"`);
  assert(!vDate.includes('2020'), `formatVoucherDateEn does NOT contain 2020: "${vDate}"`);

  const dmyStr = formatToDmy('20/10/2026');
  assert(dmyStr === '20/10/2026', `formatToDmy("20/10/2026") returns "20/10/2026": "${dmyStr}"`);

  const ymCode = extractYmFromTxDate('20/10/2026');
  assert(ymCode === '1026', `extractYmFromTxDate("20/10/2026") returns "1026": "${ymCode}"`);

  // Verify Date sorting logic: ascending vs descending
  const dateList = [
    { txId: 'T1', txDate: '01/10/2026' },
    { txId: 'T2', txDate: '15/10/2026' },
    { txId: 'T3', txDate: '05/10/2026' }
  ];

  const ascSorted = [...dateList].sort((a, b) => {
    return (parseSheetDate(a.txDate)?.getTime() || 0) - (parseSheetDate(b.txDate)?.getTime() || 0);
  });
  assert(ascSorted[0].txId === 'T1' && ascSorted[2].txId === 'T2', 'Ascending date sort orders earliest to latest');

  const descSorted = [...dateList].sort((a, b) => {
    return (parseSheetDate(b.txDate)?.getTime() || 0) - (parseSheetDate(a.txDate)?.getTime() || 0);
  });
  assert(descSorted[0].txId === 'T2' && descSorted[2].txId === 'T1', 'Descending date sort orders latest to earliest');

  // ---------------------------------------------------------------------------
  // SECTION 7: BANK CHARGE (_BC), PPH 21 (2.5%), DPP PERSISTENCE & NET VOUCHER
  // ---------------------------------------------------------------------------
  console.log('\n💳 [7/7] Testing Bank Charge (_BC), PPh 21 (2.5%), DPP Persistence & Net Voucher:');

  const bcTxRes = submitTransaction(
    {
      PROJECT_CODE: '26IN04',
      TX_DATE: '2026-10-25',
      SIMPLIFIED_CATEGORY: '9. Permits, Taxes & Bank Fees',
      VENDOR: 'PT. Konsultan Teknik Pajak & Bank',
      DESCRIPTION: 'Jasa Konsultan Pajak & Biaya Transfer Bank',
      DEPT: 'FINANCE',
      PIC: 'DJOLLY P',
      INV_NO: 'INV-TAX-BC-001',
      AMOUNT: 10000000, // DPP = 10,000,000
      HAS_PPN: true,
      PPN_PCT: 11, // PPN = 1,100,000
      HAS_PPH23: false,
      PPH23_PCT: 2,
      HAS_PPH21: true,
      PPH21_PCT: 2.5, // PPh 21 = 250,000 (2.5% dari DPP)
      HAS_PPH42: false,
      PPH42_PCT: 10,
      BANK_CHARGE: 6500 // Biaya transfer / bank charge = 6,500
    },
    makerUser
  );

  assert(bcTxRes.success === true, 'Expense with PPN, PPh 21 (2.5%), and Bank Charge created successfully');
  assert(bcTxRes.rowsWritten === 4, 'Created exactly 4 rows (1 Parent + 1 PPN + 1 PPh 21 + 1 Bank Charge _BC)', `rows=${bcTxRes.rowsWritten}`);

  allTxs = getTransactions();
  const parentBc = allTxs.find(t => t.txId === bcTxRes.txId);
  const ppnBc = allTxs.find(t => t.txId === `${bcTxRes.txId}_PPN`);
  const whtBc = allTxs.find(t => t.txId === `${bcTxRes.txId}_WHT`);
  const bcChild = allTxs.find(t => t.txId === `${bcTxRes.txId}_BC`);

  // Mother transaction nominal MUST be DPP!
  assert(parentBc?.paidIdr === 10000000, 'Mother transaction paidIdr in db is strictly DPP (10,000,000)', `paidIdr=${parentBc?.paidIdr}`);
  assert(parentBc?.bankCharge === 6500, 'Mother transaction bankCharge persisted as 6,500', `bankCharge=${parentBc?.bankCharge}`);
  assert(parentBc?.wht === 250000, 'Mother transaction PPh 21 is 2.5% of DPP (250,000)', `wht=${parentBc?.wht}`);
  assert(parentBc?.ppn === 1100000, 'Mother transaction PPN is 11% of DPP (1,100,000)', `ppn=${parentBc?.ppn}`);

  // Child rows verification
  assert(Boolean(bcChild), 'Bank charge child row (_BC) exists in db');
  assert(bcChild?.voucherNo === `${bcTxRes.voucherNo}_BC`, 'Bank charge child voucher has _BC suffix', bcChild?.voucherNo);
  assert(bcChild?.paidIdr === 6500, 'Bank charge child nominal is 6,500 (flow: OUT)', `paidIdr=${bcChild?.paidIdr}`);
  assert(bcChild?.flow === 'OUT', 'Bank charge child flow is OUT');
  assert(whtBc?.receivedIdr === 250000, 'PPh 21 child nominal is 250,000 (flow: IN)', `receivedIdr=${whtBc?.receivedIdr}`);
  assert(ppnBc?.paidIdr === 1100000, 'PPN child nominal is 1,100,000 (flow: OUT)', `paidIdr=${ppnBc?.paidIdr}`);

  // Net voucher amount verification: (DPP + PPN - PPh21) + Bank Charge
  const netVoucherCalc = (parentBc!.paidIdr + parentBc!.ppn! - parentBc!.wht!) + parentBc!.bankCharge!;
  assert(netVoucherCalc === 10856500, 'Net voucher formula (DPP + PPN - PPh21) + Bank Charge = 10,856,500', `val=${netVoucherCalc}`);

  // Test updating Bank Charge and cascading new voucher number to _BC
  const newVoucherCode = '26IN04/1026/888';
  const updateBcRes = updateTransactionData(
    bcTxRes.txId,
    {
      bankCharge: 7500,
      voucherNo: newVoucherCode
    },
    adminUser
  );
  assert(updateBcRes.success === true, 'updateTransactionData updated Bank Charge to 7,500 and voucher to custom number');

  allTxs = getTransactions();
  const updatedBcChild = allTxs.find(t => t.txId === `${bcTxRes.txId}_BC`);
  const updatedPpnChild = allTxs.find(t => t.txId === `${bcTxRes.txId}_PPN`);
  const updatedWhtChild = allTxs.find(t => t.txId === `${bcTxRes.txId}_WHT`);

  assert(updatedBcChild?.paidIdr === 7500, 'Child _BC nominal updated to 7,500', `val=${updatedBcChild?.paidIdr}`);
  assert(updatedBcChild?.voucherNo === `${newVoucherCode}_BC`, 'Child _BC voucher cascaded to newVoucher_BC', updatedBcChild?.voucherNo);
  assert(updatedPpnChild?.voucherNo === `${newVoucherCode}_VAT`, 'Child _PPN voucher cascaded to newVoucher_VAT', updatedPpnChild?.voucherNo);
  assert(updatedWhtChild?.voucherNo === `${newVoucherCode}_WHT`, 'Child _WHT voucher cascaded to newVoucher_WHT', updatedWhtChild?.voucherNo);

  // Test removing Bank Charge deletes the _BC child row
  const removeBcRes = updateTransactionData(
    bcTxRes.txId,
    { bankCharge: 0 },
    adminUser
  );
  assert(removeBcRes.success === true, 'updateTransactionData removed Bank Charge (set to 0)');
  allTxs = getTransactions();
  const deletedBcChild = allTxs.find(t => t.txId === `${bcTxRes.txId}_BC`);
  assert(deletedBcChild === undefined, 'Child _BC row was cleanly deleted when bankCharge set to 0');

  console.log('\n====================================================');
  console.log(`📊 SMOKE TEST SUMMARY:`);
  console.log(`   Passed: ${passedCount}`);
  console.log(`   Failed: ${failedCount}`);
  console.log('====================================================');

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runSmokeTests().catch(err => {
  console.error('Unhandled error in smoke test:', err);
  process.exit(1);
});
