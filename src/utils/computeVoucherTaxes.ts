/**
 * GATE v3.17.13 (Cleanup Batch C, DL-01) — pure voucher tax math.
 *
 * This ~20-line block was previously duplicated VERBATIM in two App.tsx
 * render sites (the expense-form tax preview panel and the submit-warning
 * modal's voucher summary table). Both sites now call this single function;
 * the math below is moved as-is — no rounding, precedence, or NPWP-doubling
 * rule was changed. Expected outputs are captured from the original inline
 * code and pinned in computeVoucherTaxes.test.ts.
 */

import { parseCurrency } from './formatters';

export interface VoucherTaxInput {
  /** Raw amount field text; digits-only are extracted, like the original inline code. */
  amountText: string;
  hasPpn: boolean;
  ppnPct: number;
  hasPph23: boolean;
  pph23Pct: number;
  hasPph21: boolean;
  pph21Pct: number;
  hasPph42: boolean;
  pph42Pct: number;
  /** "Tanpa NPWP" toggle — doubles the effective PPh rate (surcharge). */
  tanpaNpwp: boolean;
  /** Raw bank-charge field text (parsed via parseCurrency). */
  bankChargeText: string;
}

export interface VoucherTaxBreakdown {
  /** DPP — the amount field with non-digits stripped. */
  dpp: number;
  /** PPN amount (0 when PPN toggle is off). */
  ppnAmt: number;
  /** Bank charge parsed from the raw field (0 when absent/unparseable). */
  rawBc: number;
  /** WHT amount withheld. */
  whtAmt: number;
  /** WHT article label ('PPh 23' / 'PPh 21' / 'PPh 4(2)' / '' when none). */
  whtArticle: string;
  /** Effective WHT percent (doubled when tanpaNpwp, following the original rule). */
  effWhtPct: number;
  /** Net voucher = max(0, (dpp + ppnAmt − whtAmt) + rawBc). */
  netVoucher: number;
}

export function computeVoucherTaxes(input: VoucherTaxInput): VoucherTaxBreakdown {
  const {
    amountText,
    hasPpn, ppnPct,
    hasPph23, pph23Pct,
    hasPph21, pph21Pct,
    hasPph42, pph42Pct,
    tanpaNpwp,
    bankChargeText
  } = input;
  const dpp = Number(amountText.replace(/\D/g, '')) || 0;
  const ppnAmt = hasPpn ? Math.round(dpp * (ppnPct / 100)) : 0;
  const rawBc = parseCurrency(bankChargeText) || 0;
  let whtAmt = 0;
  let whtArticle = '';
  let effWhtPct = 0;
  if (hasPph23) {
    effWhtPct = tanpaNpwp ? pph23Pct * 2 : pph23Pct;
    whtAmt = Math.round(dpp * (effWhtPct / 100));
    whtArticle = 'PPh 23';
  } else if (hasPph21) {
    effWhtPct = tanpaNpwp ? pph21Pct * 2 : pph21Pct;
    whtAmt = Math.round(dpp * (effWhtPct / 100));
    whtArticle = 'PPh 21';
  } else if (hasPph42) {
    effWhtPct = tanpaNpwp ? pph42Pct * 2 : pph42Pct;
    whtAmt = Math.round(dpp * (effWhtPct / 100));
    whtArticle = 'PPh 4(2)';
  }
  const netVoucher = Math.max(0, (dpp + ppnAmt - whtAmt) + rawBc);
  return { dpp, ppnAmt, rawBc, whtAmt, whtArticle, effWhtPct, netVoucher };
}
