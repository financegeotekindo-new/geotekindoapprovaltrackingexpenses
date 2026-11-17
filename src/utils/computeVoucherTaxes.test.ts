/**
 * GATE v3.17.13 (Cleanup Batch C, DL-01) — unit tests for the extracted
 * computeVoucherTaxes() pure function.
 *
 * Every expected value below was CAPTURED FROM THE ORIGINAL App.tsx inline
 * block by running it verbatim against the real parseCurrency (see
 * scripts/capture-batchc-expected.ts, run on the v3.17.12 base). The
 * extraction must be behavior-identical — these tests pin that.
 *
 * Run: bun test src/utils/computeVoucherTaxes.test.ts
 */
import { describe, expect, test } from 'bun:test';
import { computeVoucherTaxes } from './computeVoucherTaxes';

// Base inputs mirror the form's neutral state (all tax toggles off).
const base = {
  amountText: '10.000.000',
  hasPpn: false, ppnPct: 11,
  hasPph23: false, pph23Pct: 2,
  hasPph21: false, pph21Pct: 2.5,
  hasPph42: false, pph42Pct: 10,
  tanpaNpwp: false,
  bankChargeText: ''
};

describe('computeVoucherTaxes (extracted from App.tsx, Batch C DL-01)', () => {
  test('PPN OFF — amount only, no taxes, no bank charge', () => {
    expect(computeVoucherTaxes(base)).toEqual({
      dpp: 10000000, ppnAmt: 0, rawBc: 0, whtAmt: 0,
      whtArticle: '', effWhtPct: 0, netVoucher: 10000000
    });
  });

  test('PPN ON — 11% of DPP added, net = dpp + ppn', () => {
    expect(computeVoucherTaxes({ ...base, hasPpn: true })).toEqual({
      dpp: 10000000, ppnAmt: 1100000, rawBc: 0, whtAmt: 0,
      whtArticle: '', effWhtPct: 0, netVoucher: 11100000
    });
  });

  test('PPh 23 WITH NPWP — 2% withheld', () => {
    expect(computeVoucherTaxes({ ...base, hasPph23: true })).toEqual({
      dpp: 10000000, ppnAmt: 0, rawBc: 0, whtAmt: 200000,
      whtArticle: 'PPh 23', effWhtPct: 2, netVoucher: 9800000
    });
  });

  test('PPh 23 TANPA NPWP — rate ×2 (4%) surcharge', () => {
    expect(computeVoucherTaxes({ ...base, hasPph23: true, tanpaNpwp: true })).toEqual({
      dpp: 10000000, ppnAmt: 0, rawBc: 0, whtAmt: 400000,
      whtArticle: 'PPh 23', effWhtPct: 4, netVoucher: 9600000
    });
  });

  test('PPh 21 — 3% withheld', () => {
    expect(computeVoucherTaxes({
      ...base, amountText: '7.500.000', hasPph21: true, pph21Pct: 3
    })).toEqual({
      dpp: 7500000, ppnAmt: 0, rawBc: 0, whtAmt: 225000,
      whtArticle: 'PPh 21', effWhtPct: 3, netVoucher: 7275000
    });
  });

  test('PPh 21 TANPA NPWP — rate ×2 (6%) surcharge', () => {
    expect(computeVoucherTaxes({
      ...base, amountText: '7.500.000', hasPph21: true, pph21Pct: 3, tanpaNpwp: true
    })).toEqual({
      dpp: 7500000, ppnAmt: 0, rawBc: 0, whtAmt: 450000,
      whtArticle: 'PPh 21', effWhtPct: 6, netVoucher: 7050000
    });
  });

  test('PPh 4(2) — 2.5% withheld', () => {
    expect(computeVoucherTaxes({
      ...base, amountText: '50.000.000', hasPph42: true, pph42Pct: 2.5
    })).toEqual({
      dpp: 50000000, ppnAmt: 0, rawBc: 0, whtAmt: 1250000,
      whtArticle: 'PPh 4(2)', effWhtPct: 2.5, netVoucher: 48750000
    });
  });

  test('PPh 4(2) TANPA NPWP — rate ×2 (5%) surcharge', () => {
    expect(computeVoucherTaxes({
      ...base, amountText: '50.000.000', hasPph42: true, pph42Pct: 2.5, tanpaNpwp: true
    })).toEqual({
      dpp: 50000000, ppnAmt: 0, rawBc: 0, whtAmt: 2500000,
      whtArticle: 'PPh 4(2)', effWhtPct: 5, netVoucher: 47500000
    });
  });

  test('bank charge only — parsed via parseCurrency ("6.500" → 6500), added to net', () => {
    expect(computeVoucherTaxes({
      ...base, amountText: '1.000.000', bankChargeText: '6.500'
    })).toEqual({
      dpp: 1000000, ppnAmt: 0, rawBc: 6500, whtAmt: 0,
      whtArticle: '', effWhtPct: 0, netVoucher: 1006500
    });
  });

  test('net voucher floor — Math.max(0, ...) never goes negative', () => {
    expect(computeVoucherTaxes({
      ...base, amountText: '100.000', hasPph23: true, pph23Pct: 50, tanpaNpwp: true
    })).toEqual({
      dpp: 100000, ppnAmt: 0, rawBc: 0, whtAmt: 100000,
      whtArticle: 'PPh 23', effWhtPct: 100, netVoucher: 0
    });
  });

  test('combined — PPN + PPh 23 tanpa NPWP + bank charge, rounding preserved', () => {
    expect(computeVoucherTaxes({
      ...base, amountText: '12.345.678', hasPpn: true, hasPph23: true, tanpaNpwp: true, bankChargeText: '5.500'
    })).toEqual({
      dpp: 12345678, ppnAmt: 1358025, rawBc: 5500, whtAmt: 493827,
      whtArticle: 'PPh 23', effWhtPct: 4, netVoucher: 13215376
    });
  });

  test('precedence — PPh 23 wins over PPh 21 and PPh 4(2) when all toggles on', () => {
    expect(computeVoucherTaxes({
      ...base, hasPph23: true, hasPph21: true, hasPph42: true
    })).toEqual({
      dpp: 10000000, ppnAmt: 0, rawBc: 0, whtAmt: 200000,
      whtArticle: 'PPh 23', effWhtPct: 2, netVoucher: 9800000
    });
  });

  test('empty amount — everything zero, net voucher 0', () => {
    expect(computeVoucherTaxes({ ...base, amountText: '' })).toEqual({
      dpp: 0, ppnAmt: 0, rawBc: 0, whtAmt: 0,
      whtArticle: '', effWhtPct: 0, netVoucher: 0
    });
  });
});
