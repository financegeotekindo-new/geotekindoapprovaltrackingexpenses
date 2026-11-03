import {
  detectWhtArticleName,
  resolveTaxPercentage,
  normalizeProjectMonthlyVouchers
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
      receivedIdr: 60000,
      paidIdr: 0,
      balance: 8060000
    },
    {
      ...baseRow,
      txId: 'TX3_BC',
      voucherNo: '26IN04/0326/001_BC',
      costCode: '621501',
      description: 'Upah harian borongan 4 orang tgl 23 - Bank Charge',
      receivedIdr: 0,
      paidIdr: 6500,
      balance: 8053500
    }
  ];

  const normalized = normalizeProjectMonthlyVouchers(sheetRows);
  const hydratedParent = normalized.find(r => r.txId === 'TX3')!;

  assertEqual(hydratedParent.wht, 60000, 'Parent wht hydrated from _WHT child');
  assertEqual(hydratedParent.whtTaxName, 'PPh 21', 'Parent whtTaxName hydrated as PPh 21 from _WHT child');
  assertEqual(hydratedParent.tanpaNpwp, true, 'Parent tanpaNpwp hydrated from (No NPWP) tag');
  assertEqual(hydratedParent.bankCharge, 6500, 'Parent bankCharge hydrated from _BC child');
}

// 5. Test exact user scenario: PPh 21 (2.5%) clicked in modal, even if a stale _WHT child row had PPh 23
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

console.log('\nAll WHT & Tax note verification checks passed!');
