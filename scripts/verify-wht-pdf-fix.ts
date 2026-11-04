import {
  detectWhtArticleName,
  resolveTaxPercentage,
  normalizeProjectMonthlyVouchers,
  findTaxChildRow
} from '../src/services/transactionService';
import { Transaction } from '../src/types';

function assertEqual<T>(actual: T, expected: T, message: string) {
  if (actual !== expected) {
    throw new Error(`FAIL: ${message}\n  Expected: ${JSON.stringify(expected)}\n  Actual:   ${JSON.stringify(actual)}`);
  }
  console.log(`PASS: ${message} -> ${JSON.stringify(actual)}`);
}

// 1. Test false-positive numbers in transaction description ("tgl 21", "4 galon", "2024")
{
  assertEqual(
    detectWhtArticleName({
      parentDescription: 'Sewa alat tanggal 21 April 2024 sebanyak 4 unit',
      childCostCode: '22211601 + JTW4300143 PPh 23',
      childDescription: 'Sewa alat tanggal 21 April 2024 sebanyak 4 unit - WHT (PPh 23) 2%',
      whtAmount: 20000,
      dppAmount: 1000000
    }),
    'PPh 23',
    'Description with "21", "2024", and "4" should NOT override PPh 23 to PPh 21 or PPh 4(2)'
  );

  // Even without child row or whtTaxName, 2% with numbers "21" and "4" in description must remain PPh 23
  assertEqual(
    detectWhtArticleName({
      parentDescription: 'Sewa alat tanggal 21 April 2024 sebanyak 4 unit',
      whtAmount: 20000,
      dppAmount: 1000000
    }),
    'PPh 23',
    'Parent row alone with 2% rate and "21"/"4" in description remains PPh 23'
  );
}

// 2. Test PPh 21 2.5% detection & percentage resolution
{
  const childDesc = 'Jasa Tenaga Ahli tgl 23 Maret - WHT (PPh 21) 2.5%';
  const pct = resolveTaxPercentage(25000, 1000000, childDesc);
  assertEqual(pct, '2.5', 'Fractional WHT rate 2.5% is preserved accurately');
  assertEqual(
    detectWhtArticleName({
      parentDescription: 'Jasa Tenaga Ahli tgl 23 Maret',
      childCostCode: '22211601 + JTW4300141 PPh 21',
      childDescription: childDesc,
      whtAmount: 25000,
      dppAmount: 1000000
    }),
    'PPh 21',
    'PPh 21 detected accurately even when description has "tgl 23"'
  );
}

// 3. Test IDR rounding tolerance on odd DPP amounts (e.g. DPP = 333,333 with 11% VAT = 36,667)
{
  const vatPct = resolveTaxPercentage(36667, 333333, 'Pembelian Material - VAT 11%');
  assertEqual(vatPct, '11', 'Explicit child description VAT 11% is used cleanly');

  const vatPctFromMath = resolveTaxPercentage(36667, 333333, 'Pembelian Material');
  assertEqual(vatPctFromMath, '11', '11% VAT snaps cleanly within ±2 IDR tolerance on odd DPP');
}

// 4. Test normalizeProjectMonthlyVouchers hydration of parent fields from child rows after Sheet sync
{
  const baseRow: Omit<Transaction, 'txId' | 'voucherNo' | 'costCode' | 'description' | 'receivedIdr' | 'paidIdr' | 'balance'> = {
    txDate: '2026-03-15',
    vendor: 'CV Karya Mandiri',
    invNo: 'INV-001',
    pic: 'Budi',
    dept: 'Engineering',
    type: 'EXPENSE',
    noUrut: 1,
    approvalSm: 'APPROVED',
    approvalPm: 'PENDING',
    status: 'PENDING_PM',
    simplifiedCategory: 'Service',
    createdBy: 'budi@geotekindo.com',
    projectCode: '26IN04',
    flow: 'OUT',
    source: 'spreadsheet'
  };

  const sheetRows: Transaction[] = [
    {
      ...baseRow,
      txId: 'TX3',
      voucherNo: '26IN04/0326/001',
      costCode: '510101',
      description: 'Upah harian borongan 4 orang tgl 23',
      receivedIdr: 0,
      paidIdr: 2000000,
      balance: 8000000
      // Note: wht, whtTaxName, bankCharge are missing on raw Sheet parent row!
    },
    {
      ...baseRow,
      txId: 'TX3_WHT',
      voucherNo: '26IN04/0326/001_WHT',
      costCode: '22211601 + JTW4300141 PPh 21',
      description: 'Upah harian borongan 4 orang tgl 23 - WHT (PPh 21) 2.5% (No NPWP)',
      receivedIdr: 50000,
      paidIdr: 0,
      balance: 8050000
    },
    {
      ...baseRow,
      txId: 'TX3_BC',
      voucherNo: '26IN04/0326/001_BC',
      costCode: '621501',
      description: 'Upah harian borongan 4 orang tgl 23 - Bank Charge',
      receivedIdr: 0,
      paidIdr: 6500,
      balance: 8043500
    }
  ];

  const normalized = normalizeProjectMonthlyVouchers(sheetRows);
  const hydratedParent = normalized.find(r => r.txId === 'TX3')!;

  assertEqual(hydratedParent.wht, 50000, 'Parent wht hydrated from _WHT child');
  assertEqual(hydratedParent.whtTaxName, 'PPh 21', 'Parent whtTaxName hydrated as PPh 21 from _WHT child');
  assertEqual(hydratedParent.tanpaNpwp, true, 'Parent tanpaNpwp hydrated from (No NPWP) tag');
  assertEqual(hydratedParent.bankCharge, 6500, 'Parent bankCharge hydrated from _BC child');
}

// 5. Test exact user scenario: PPh 21 (2.5%) clicked in modal, even if a stale _WHT child row had PPh 23 or PPh 4(2)
{
  // Case A: Parent has explicit whtTaxName = 'PPh 21' and 2.5% WHT, stale child has PPh 23
  assertEqual(
    detectWhtArticleName({
      whtTaxName: 'PPh 21',
      childWhtTaxName: 'PPh 23',
      childCostCode: '22211601 + JTW4300143 PPh 23',
      childDescription: 'Jasa Konsultan - WHT (PPh 23) 2%',
      parentDescription: 'Jasa Konsultan',
      whtAmount: 25000,
      dppAmount: 1000000
    }),
    'PPh 21',
    'Explicit parent whtTaxName = PPh 21 overrides stale PPh 23 child row'
  );

  // Case B: Sheet sync stripped parent whtTaxName (undefined), parent WHT is 2.5% (25,000 of 1,000,000),
  // and stale child row in Sheet still says PPh 23 -> 2.5% rate must still resolve to PPh 21!
  assertEqual(
    detectWhtArticleName({
      whtTaxName: undefined,
      childCostCode: '22211601 + JTW4300143 PPh 23',
      childDescription: 'Jasa Konsultan - WHT (PPh 23) 2%',
      parentDescription: 'Jasa Konsultan',
      whtAmount: 25000,
      dppAmount: 1000000
    }),
    'PPh 21',
    '2.5% WHT rate unambiguously resolves to PPh 21 even when stale child row says PPh 23'
  );

  // Case C: Parent WHT edited to PPh 4(2) 10% (100,000 of 1,000,000), stale child says PPh 23 2%
  assertEqual(
    detectWhtArticleName({
      whtTaxName: undefined,
      childCostCode: '22211601 + JTW4300143 PPh 23',
      childDescription: 'Sewa Gedung - WHT (PPh 23) 2%',
      parentDescription: 'Sewa Gedung',
      whtAmount: 100000,
      dppAmount: 1000000
    }),
    'PPh 4(2)',
    '10% WHT rate overrides stale 2% PPh 23 child row'
  );
}

// 6. Test exact PDF vs Modal Preview bug: PPh 21 transaction with colliding voucherNo or polluted whtTaxName = 'PPh 4(2)'
{
  const dummyBase: Omit<Transaction, 'txId' | 'voucherNo' | 'costCode' | 'description' | 'receivedIdr' | 'paidIdr' | 'balance'> = {
    txDate: '2026-10-05',
    vendor: 'Bapak Ahmad',
    invNo: 'INV-21',
    pic: 'Djolly',
    dept: 'Operation',
    type: 'EXPENSE',
    noUrut: 10,
    approvalSm: 'APPROVED',
    approvalPm: 'APPROVED',
    status: 'APPROVED',
    simplifiedCategory: 'Service',
    createdBy: 'admin@geotekindo.com',
    projectCode: '26IN04',
    flow: 'OUT',
    source: 'spreadsheet'
  };

  // Earlier row in localStorage is a PPh 4(2) child row that happened to share voucherNo '26IN04/1026/005_WHT'
  // while our target parent transaction TX_PPH21 also has voucherNo '26IN04/1026/005' and its own TX_PPH21_WHT child row!
  const listInStorage: Transaction[] = [
    {
      ...dummyBase,
      txId: 'TX_OLD_SEWA_WHT',
      voucherNo: '26IN04/1026/005_WHT',
      costCode: '22211601 + JTW4300148 PPh 4(2)',
      description: 'Sewa Gudang - WHT (PPh 4(2)) 10%',
      whtTaxName: 'PPh 4(2)',
      receivedIdr: 500000,
      paidIdr: 0,
      balance: 0
    },
    {
      ...dummyBase,
      txId: 'TX_PPH21',
      voucherNo: '26IN04/1026/005',
      costCode: '510101',
      description: 'Upah Konsultan PPh 21',
      receivedIdr: 0,
      paidIdr: 1000000,
      wht: 25000,
      balance: 0
    },
    {
      ...dummyBase,
      txId: 'TX_PPH21_WHT',
      voucherNo: '26IN04/1026/005_WHT',
      costCode: '22211601 + JTW4300141 PPh 21',
      description: 'Upah Konsultan PPh 21 - WHT (PPh 21) 2.5%',
      whtTaxName: 'PPh 21',
      receivedIdr: 25000,
      paidIdr: 0,
      balance: 0
    }
  ];

  const parentTx = listInStorage[1];
  const matchedWhtChild = findTaxChildRow(listInStorage, parentTx, 'WHT');
  assertEqual(
    matchedWhtChild?.txId,
    'TX_PPH21_WHT',
    'findTaxChildRow prioritizes exact txId match (TX_PPH21_WHT) over earlier colliding voucherNo (TX_OLD_SEWA_WHT)'
  );

  // Even if parent whtTaxName or childWhtTaxName was polluted with 'PPh 4(2)' on a 2.5% (or 5%) PPh 21 transaction,
  // detectWhtArticleName must return 'PPh 21' (never 'PPh 4(2)')
  assertEqual(
    detectWhtArticleName({
      whtTaxName: 'PPh 4(2)',
      childWhtTaxName: 'PPh 4(2)',
      childCostCode: '22211601 + JTW4300148 PPh 4(2)',
      childDescription: 'Sewa Gudang - WHT (PPh 4(2)) 10%',
      parentDescription: 'Upah Tenaga Ahli',
      whtAmount: 25000,
      dppAmount: 1000000
    }),
    'PPh 21',
    'Even when whtTaxName is polluted with PPh 4(2), 2.5% WHT/DPP ratio resolves to PPh 21'
  );

  assertEqual(
    detectWhtArticleName({
      whtTaxName: 'PPh 4(2)',
      childWhtTaxName: 'PPh 21',
      childCostCode: '22211601 + JTW4300141 PPh 21',
      childDescription: 'Upah Tenaga Ahli - WHT (PPh 21) 5% - No NPWP',
      parentDescription: 'Upah Tenaga Ahli',
      whtAmount: 50000,
      dppAmount: 1000000
    }),
    'PPh 21',
    '5% PPh 21 Tanpa NPWP resolves to PPh 21 even if parent whtTaxName had stale PPh 4(2)'
  );

  // And 4% PPh 23 Tanpa NPWP with "PPh 4%" in description must resolve to PPh 23, NEVER PPh 4(2)
  assertEqual(
    detectWhtArticleName({
      whtTaxName: undefined,
      childCostCode: '22211601 + JTW4300143 PPh 23',
      childDescription: 'Jasa Perbaikan Alat - WHT (PPh 23) 4% - No NPWP',
      parentDescription: 'Jasa Perbaikan Alat potongan PPh 4%',
      whtAmount: 40000,
      dppAmount: 1000000
    }),
    'PPh 23',
    '4% PPh 23 Tanpa NPWP with "PPh 4%" text resolves to PPh 23, not PPh 4(2)'
  );
}

console.log('\nAll WHT & Tax note verification checks passed!');
