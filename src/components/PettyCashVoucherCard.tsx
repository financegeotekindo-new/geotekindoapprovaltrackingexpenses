import React, { useState, useEffect } from 'react';
import { Printer, QrCode, Sparkles } from 'lucide-react';
import { Transaction } from '../types';
import { GEOTEKINDO_WARNA_LOGO_BASE64 } from '../constants/logoData';
import { formatRupiah, formatVoucherDateEn } from '../utils/formatters';
import { buildApprovalLogQrUrl, generateQrDataUrl } from '../utils/approvalLogHelper';
import { getSettings } from '../services/transactionService';
import { useTranslation } from '../utils/i18n';

interface PettyCashVoucherCardProps {
  tx: Transaction;
  allTransactions?: Transaction[];
  onOpenApprovalLog?: () => void;
  onPrint?: () => void;
  showToolbar?: boolean;
}

export const PettyCashVoucherCard: React.FC<PettyCashVoucherCardProps> = ({
  tx,
  allTransactions = [],
  onOpenApprovalLog,
  onPrint,
  showToolbar = true
}) => {
  const { t, language } = useTranslation();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let isCancelled = false;
    if (tx.status === 'APPROVED') {
      const url = buildApprovalLogQrUrl(tx);
      generateQrDataUrl(url).then(dataUrl => {
        if (!isCancelled) setQrDataUrl(dataUrl);
      });
    }
    return () => {
      isCancelled = true;
    };
  }, [tx.voucherNo, tx.txId, tx.status]);

  // Tax calculations
  const childPpn = allTransactions.find(
    c =>
      c.txId === `${tx.txId}_PPN` ||
      c.voucherNo === `${tx.voucherNo}_VAT` ||
      (c.txId?.endsWith('_PPN') && (c.voucherNo === tx.voucherNo || c.voucherNo === `${tx.voucherNo}_VAT`))
  );
  const childWht = allTransactions.find(
    c =>
      c.txId === `${tx.txId}_WHT` ||
      c.voucherNo === `${tx.voucherNo}_WHT` ||
      (c.txId?.endsWith('_WHT') && (c.voucherNo === tx.voucherNo || c.voucherNo === `${tx.voucherNo}_WHT`))
  );
  const childBc = allTransactions.find(
    c =>
      c.txId === `${tx.txId}_BC` ||
      c.voucherNo === `${tx.voucherNo}_BC` ||
      (c.txId?.endsWith('_BC') && (c.voucherNo === tx.voucherNo || c.voucherNo === `${tx.voucherNo}_BC`))
  );

  const effPpn = tx.ppn || (childPpn ? childPpn.paidIdr || childPpn.receivedIdr : 0);
  const effWht = tx.wht || (childWht ? childWht.paidIdr || childWht.receivedIdr : 0);
  const effBankCharge = tx.bankCharge || (childBc ? childBc.paidIdr || childBc.receivedIdr : 0) || 0;
  const effWhtName =
    tx.whtTaxName ||
    (childWht?.simplifiedCategory?.includes('23')
      ? 'PPh 23'
      : childWht?.simplifiedCategory?.includes('21')
      ? 'PPh 21'
      : childWht?.simplifiedCategory?.includes('4')
      ? 'PPh 4(2)'
      : 'PPh 23');

  const hasTax = Boolean((effPpn && effPpn > 0) || (effWht && effWht > 0));

  // v3.12.15: Tax now affects the voucher total: (DPP + PPN - PPh) + Bank Charge.
  // Bank charge is not subject to PPh withholding.
  // For an IN (receipt) voucher, tax/charge is not applied — show gross received.
  const baseAmount = (tx.paidIdr || tx.receivedIdr || 0);
  const isOutflow = tx.flow === 'OUT';
  const totalAmount = isOutflow
    ? Math.max(0, (baseAmount + (effPpn || 0) - (effWht || 0)) + effBankCharge)
    : baseAmount;

  // Cleanly identify WHT tax article ("PPh 23", "PPh 21", "PPh 4(2)") and format fractional rates (e.g. 2.5%)
  const cleanWhtArticle = (() => {
    const raw = `${effWhtName || ''} ${childWht?.description || ''} ${tx.description || ''}`.toLowerCase();
    if (raw.includes('21')) return 'PPh 21';
    if (raw.includes('4')) return 'PPh 4(2)';
    return 'PPh 23';
  })();

  const ppnPct =
    effPpn > 0 && baseAmount > 0
      ? (Math.round((effPpn / baseAmount) * 1000) / 10).toString().replace(/\.0$/, '')
      : '11';
  const whtPct =
    effWht > 0 && baseAmount > 0
      ? (Math.round((effWht / baseAmount) * 1000) / 10).toString().replace(/\.0$/, '')
      : '2';

  const pmName = tx.approvalPm || 'Sun Songkang';
  const smName = tx.approvalSm || 'Adhitya Mahaputera';
  const prepName = 'DJOLLY. P';
  const recName = tx.pic || '-';

  return (
    <div className="w-full space-y-3">
      {/* Top Action Toolbar if enabled */}
      {showToolbar && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-200">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-bold text-[10px] uppercase tracking-wider">
              {language === 'zh' ? '1. 备用金凭证单 (A5)' : language === 'en' ? '1. Petty Cash Voucher (A5)' : '1. Formulir Kas Kecil (A5)'}
            </span>
            <span className="text-xs font-mono font-bold text-slate-700">{tx.voucherNo || tx.txId}</span>
          </div>
          <div className="flex items-center gap-2">
            {tx.status === 'APPROVED' && onOpenApprovalLog && (
              <button
                type="button"
                onClick={onOpenApprovalLog}
                className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-[#00204A] border border-teal-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-2xs"
                title={language === 'zh' ? '查看数字审批日志' : language === 'en' ? 'Open Digital Approval Log' : 'Buka Metadata Log Persetujuan Digital'}
              >
                <QrCode className="w-3.5 h-3.5 text-teal-700" />
                <span>{language === 'zh' ? '二维码审批日志' : language === 'en' ? 'QR Audit Log' : 'Log Metadata QR'}</span>
              </button>
            )}
            {onPrint && (
              <button
                type="button"
                onClick={onPrint}
                className="px-3.5 py-1.5 bg-[#0F9E8E] hover:bg-[#0C8678] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                title={t.printPdfA5}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t.printPdfA5}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* A5 Landscape Sheet Canvas with Responsive Horizontal Overflow */}
      <div className="bg-slate-100/90 p-2 sm:p-4 rounded-xl border border-slate-200 overflow-x-auto">
        <div className="min-w-[620px] max-w-[760px] mx-auto bg-white p-6 sm:p-8 rounded-lg shadow-sm border border-slate-300 font-sans text-black select-none text-xs">
          {/* Header Row: PT. Geotekindo Logo (Left) & Form Number Box (Right) */}
          <div className="flex items-center justify-between gap-4 mb-3">
            <img
              src={GEOTEKINDO_WARNA_LOGO_BASE64}
              alt="Logo Geotekindo"
              className="h-7 sm:h-8 w-auto max-w-[140px] object-contain block"
            />
            <div className="border border-black px-2.5 py-0.5 text-[9px] sm:text-[10px] font-mono font-bold whitespace-nowrap">
              Form No. FI-FIN-0213-04-RO
            </div>
          </div>

          {/* Centered Official Title */}
          <div className="text-center my-3 sm:my-4">
            <h2 className="text-sm sm:text-base font-bold tracking-wider underline underline-offset-4 text-black uppercase">
              {tx.flow === 'IN' ? 'RECEIPT VOUCHER' : 'PETTY CASH EXPENSE'}
            </h2>
          </div>

          {/* Body Section: 2 Columns Fixed Proportion (Left: 62%, Right: 38%) */}
          <div className="grid grid-cols-12 gap-5 my-3 items-start">
            {/* Left Column: To, Amount, Descriptions */}
            <div className="col-span-7 space-y-2 text-xs">
              <div className="flex items-baseline gap-2">
                <span className="w-24 flex-shrink-0 font-medium text-slate-700">To</span>
                <span className="flex-shrink-0 font-medium text-slate-700">:</span>
                <span className="font-bold text-black break-words min-w-0">{tx.vendor || '-'}</span>
              </div>
              {/* v3.12.9: NPWP of the payee — only shown when present and a
                  tax transaction is in scope. Small font so it doesn't
                  dominate the vendor line. */}
              {tx.vendorNpwp && (tx.ppn || tx.wht) ? (
                <div className="flex items-baseline gap-2 -mt-1">
                  <span className="w-24 flex-shrink-0 font-medium text-slate-500 text-[11px]">NPWP</span>
                  <span className="flex-shrink-0 font-medium text-slate-500 text-[11px]">:</span>
                  <span className="font-mono text-[11px] text-slate-600 break-words min-w-0">{tx.vendorNpwp}</span>
                </div>
              ) : null}

              <div className="flex items-baseline gap-2">
                <span className="w-24 flex-shrink-0 font-medium text-slate-700">Amount</span>
                <span className="flex-shrink-0 font-medium text-slate-700">:</span>
                <span className="font-bold font-mono text-[#00204A] break-words min-w-0 text-sm">
                  {formatRupiah(totalAmount)}
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="w-24 flex-shrink-0 font-medium text-slate-700">Descriptions</span>
                <span className="flex-shrink-0 font-medium text-slate-700">:</span>
              </div>

              <div className="pl-4 text-slate-800 leading-relaxed text-xs break-words whitespace-pre-wrap">
                {tx.description || '-'}
              </div>

              {/* Tax & Bank Charge Details note (DPP / VAT / WHT / BC) */}
              {(hasTax || effBankCharge > 0) && (
                <div className="mt-2 text-[10px] text-slate-600 italic bg-slate-50 p-2 rounded border border-slate-200 leading-relaxed">
                  <div className="not-italic font-semibold text-slate-700 mb-1">*Additional Tax &amp; Fee Information:</div>
                  {isOutflow && (
                    <div>Tax Base (DPP) : {formatRupiah(baseAmount)}</div>
                  )}
                  {effPpn > 0 && (
                    <div>VAT {ppnPct}% : {formatRupiah(effPpn)}</div>
                  )}
                  {effWht > 0 && (
                    <div>WHT ({cleanWhtArticle}) {whtPct}% : {formatRupiah(effWht)}</div>
                  )}
                  {effBankCharge > 0 && (
                    <div>Bank Charge : {formatRupiah(effBankCharge)}</div>
                  )}
                  {isOutflow && (
                    <div className="not-italic text-slate-500 mt-1">(amount on voucher is net)</div>
                  )}
                </div>
              )}
            </div>

            {/* Right Column: No, Date & Official Verification QR Code */}
            <div className="col-span-5 flex flex-col justify-between items-end gap-3 text-xs pl-2">
              <div className="space-y-2 w-full">
                <div className="flex items-baseline gap-2 justify-end">
                  <span className="w-14 flex-shrink-0 text-right font-medium text-slate-700">No</span>
                  <span className="flex-shrink-0 font-medium text-slate-700">:</span>
                  <span className="font-mono font-bold text-black text-right break-words min-w-0">
                    {tx.voucherNo || '-'}
                  </span>
                </div>

                <div className="flex items-baseline gap-2 justify-end">
                  <span className="w-14 flex-shrink-0 text-right font-medium text-slate-700">Date</span>
                  <span className="flex-shrink-0 font-medium text-slate-700">:</span>
                  <span className="font-medium text-slate-800 text-right break-words min-w-0 text-[11px] sm:text-xs">
                    {formatVoucherDateEn(tx.txDate, false)}
                  </span>
                </div>
              </div>

              {/* QR Code placed under Date down to line above signatures */}
              {/* v3.12.14: hide QR entirely if Super Admin disabled SHOW_QR_ON_VOUCHER */}
              {tx.status === 'APPROVED' && getSettings().SHOW_QR_ON_VOUCHER !== 'FALSE' && (
                <div
                  onClick={onOpenApprovalLog}
                  className="w-full flex flex-col items-center justify-center pt-2 cursor-pointer group"
                  title="Klik untuk membuka metadata log persetujuan"
                >
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="QR Approval Log"
                      className="w-24 h-24 object-contain group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <div className="w-24 h-24 bg-slate-100 animate-pulse rounded" />
                  )}
                  <span className="text-[7px] font-mono font-bold text-slate-500 tracking-wider mt-0.5">
                    SCAN AUDIT LOG
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Clean Horizontal Separator Line */}
          <div className="border-t border-black mt-5 mb-3" />

          {/* 4 Signature Columns Grid */}
          <div className="grid grid-cols-4 gap-3 text-center text-xs">
            <div className="flex flex-col justify-between h-20">
              <span className="block font-medium text-slate-600 text-[11px]">Approve By,</span>
              <div>
                <span className="block font-bold text-black border-t border-black/50 pt-1 text-[11px] leading-tight">
                  {pmName}
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between h-20">
              <span className="block font-medium text-slate-600 text-[11px]">Checked By,</span>
              <div>
                <span className="block font-bold text-black border-t border-black/50 pt-1 text-[11px] leading-tight">
                  {smName}
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between h-20">
              <span className="block font-medium text-slate-600 text-[11px]">Prepared By,</span>
              <div>
                <span className="block font-bold text-black border-t border-black/50 pt-1 text-[11px] leading-tight">
                  {prepName}
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between h-20">
              <span className="block font-medium text-slate-600 text-[11px]">Received By,</span>
              <div>
                <span className="block font-bold text-black border-t border-black/50 pt-1 text-[11px] leading-tight">
                  {recName}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
