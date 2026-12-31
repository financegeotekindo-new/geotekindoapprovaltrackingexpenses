import React, { useState, useEffect } from 'react';
import { Printer, QrCode } from 'lucide-react';
import { Transaction } from '../types';
import { GEOTEKINDO_WARNA_LOGO_BASE64 } from '../constants/logoData';
import { formatRupiah, formatVoucherDateEn } from '../utils/formatters';
import { buildApprovalLogQrUrl, generateQrDataUrl } from '../utils/approvalLogHelper';
import { resolveSignerDisplay } from '../utils/signerRegistry';
import { getSettings, resolveEffectiveWhtMeta } from '../services/transactionService';
import { useTranslation } from '../utils/i18n';

interface PettyCashVoucherCardProps {
  tx: Transaction;
  allTransactions?: Transaction[];
  onOpenApprovalLog?: () => void;
  onPrint?: () => void;
  showToolbar?: boolean;
  /** Compact proportion for split-screen modal preview so the full A5 sheet fits without clipping. */
  compact?: boolean;
}

export const PettyCashVoucherCard: React.FC<PettyCashVoucherCardProps> = ({
  tx,
  allTransactions = [],
  onOpenApprovalLog,
  onPrint,
  showToolbar = true,
  compact = false
}) => {
  const { t, language } = useTranslation();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const pmDisp = resolveSignerDisplay(tx.approvalPm, false, 'PM');
  const smDisp = resolveSignerDisplay(tx.approvalSm, false, 'SM');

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
  }, [tx.voucherNo, tx.txId, tx.status, tx.approvalSm, tx.approvalPm, smDisp.cleared, pmDisp.cleared]);

  // Tax calculations — v3.17.18: resolveEffectiveWhtMeta is the SHARED
  // resolver (also used by pdfService), so modal preview and PDF print can
  // never drift.
  const whtMeta = resolveEffectiveWhtMeta(tx, allTransactions);
  const effPpn = whtMeta.effPpn;
  const effWht = whtMeta.effWht;
  const effBankCharge = whtMeta.effBankCharge;

  const hasTax = Boolean((effPpn && effPpn > 0) || (effWht && effWht > 0));

  const baseAmount = whtMeta.baseAmount;
  const isOutflow = tx.flow === 'OUT';
  const totalAmount = isOutflow
    ? Math.max(0, (baseAmount + (effPpn || 0) - (effWht || 0)) + effBankCharge)
    : baseAmount;

  const whtBaseCard = whtMeta.whtBase;
  const cleanWhtArticle = whtMeta.whtTaxName;
  const whtPct = whtMeta.whtPct;
  const ppnPct = whtMeta.ppnPct;

  // Blank-safe (REQ 1) + signer-registry aware (v3.19.0): absent approval
  // renders as a neutral "-" so the on-screen voucher card never disagrees
  // with the printed voucher; a RESIGNED signer shows name + "(Resign)";
  // a CLEARED signer shows "-", never a hardcoded person name.
  // Prepared By stays out of scope.
  const pmName = pmDisp.cleared ? '-' : pmDisp.display;
  const smName = smDisp.cleared ? '-' : smDisp.display;
  const prepName = 'DJOLLY. P';
  const recName = tx.pic || '-';

  return (
    <div className="w-full space-y-3">
      {/* Top Action Toolbar if enabled */}
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-bold text-[#00204A] whitespace-nowrap">
              {language === 'zh'
                ? '1. 备用金凭证单 (A5)'
                : language === 'en'
                  ? '1. Petty Cash Voucher (A5)'
                  : '1. Formulir Kas Kecil (A5)'}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-xs font-mono tabular-nums font-semibold text-slate-600 truncate">
              {tx.voucherNo || tx.txId}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {tx.status === 'APPROVED' && onOpenApprovalLog && (
              <button
                type="button"
                onClick={onOpenApprovalLog}
                className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-[#00204A] border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap"
                title={
                  language === 'zh'
                    ? '查看数字审批日志'
                    : language === 'en'
                      ? 'Open Digital Approval Log'
                      : 'Buka Metadata Log Persetujuan Digital'
                }
              >
                <QrCode className="w-3.5 h-3.5 text-[#0F9E8E]" />
                <span>
                  {language === 'zh' ? '审批日志' : language === 'en' ? 'QR Log' : 'Log QR'}
                </span>
              </button>
            )}
            {onPrint && (
              <button
                type="button"
                onClick={onPrint}
                className="px-3 py-1.5 bg-[#0F9E8E] hover:bg-[#0C8678] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap"
                title={t.printPdfA5}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t.printPdfA5}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Single Clean Paper Stage Around the A5 Landscape Sheet */}
      <div className={`bg-slate-100/80 ${compact ? 'p-2.5 sm:p-3.5' : 'p-3 sm:p-5'} rounded-xl border border-slate-200 overflow-x-auto`}>
        <div
          className={`w-full ${
            compact ? 'min-w-[440px] max-w-[740px] p-4 sm:p-5' : 'min-w-[520px] max-w-[780px] p-5 sm:p-7'
          } mx-auto bg-white rounded-lg shadow-xs border border-slate-300/90 font-sans text-black select-none text-xs`}
        >
          {/* Header Row: PT. Geotekindo Logo (Left) & Form Number Box (Right) */}
          <div className="flex items-center justify-between gap-3 mb-3">
            <img
              src={GEOTEKINDO_WARNA_LOGO_BASE64}
              alt="Logo Geotekindo"
              className={`${compact ? 'h-6 sm:h-7' : 'h-7 sm:h-8'} w-auto max-w-[136px] object-contain block flex-shrink-0`}
            />
            <div className="border border-slate-900 px-2 py-0.5 text-[9px] sm:text-[10px] font-mono font-bold whitespace-nowrap flex-shrink-0">
              Form No. FI-FIN-0213-04-RO
            </div>
          </div>

          {/* Centered Official Title */}
          <div className={`text-center ${compact ? 'my-2.5' : 'my-3 sm:my-4'}`}>
            <h2 className={`${compact ? 'text-sm' : 'text-sm sm:text-base'} font-bold tracking-wider underline underline-offset-4 text-black uppercase`}>
              {tx.flow === 'IN' ? 'RECEIPT VOUCHER' : 'PETTY CASH EXPENSE'}
            </h2>
          </div>

          {/* Body Section: 2 Balanced Columns */}
          <div className={`grid grid-cols-12 ${compact ? 'gap-3 my-2.5' : 'gap-4 sm:gap-5 my-3.5'} items-start`}>
            {/* Left Column: To, Amount, Descriptions */}
            <div className="col-span-7 space-y-2 text-xs min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className={`${compact ? 'w-20' : 'w-24'} flex-shrink-0 font-medium text-slate-600`}>To</span>
                <span className="flex-shrink-0 font-medium text-slate-500">:</span>
                <span className="font-bold text-black break-words min-w-0">{tx.vendor || '-'}</span>
              </div>

              {tx.vendorNpwp && (tx.ppn || tx.wht) ? (
                <div className="flex items-baseline gap-1.5 -mt-1">
                  <span className={`${compact ? 'w-20' : 'w-24'} flex-shrink-0 font-medium text-slate-500 text-[11px]`}>NPWP</span>
                  <span className="flex-shrink-0 font-medium text-slate-400 text-[11px]">:</span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-600 break-words min-w-0">{tx.vendorNpwp}</span>
                </div>
              ) : null}

              <div className="flex items-baseline gap-1.5">
                <span className={`${compact ? 'w-20' : 'w-24'} flex-shrink-0 font-medium text-slate-600`}>Amount</span>
                <span className="flex-shrink-0 font-medium text-slate-500">:</span>
                <span className={`font-bold font-mono tabular-nums text-[#00204A] break-words min-w-0 ${compact ? 'text-xs sm:text-sm' : 'text-sm'}`}>
                  {formatRupiah(totalAmount)}
                </span>
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className={`${compact ? 'w-20' : 'w-24'} flex-shrink-0 font-medium text-slate-600`}>Descriptions</span>
                <span className="flex-shrink-0 font-medium text-slate-500">:</span>
              </div>

              <div className="pl-3 text-slate-800 leading-relaxed text-xs break-words whitespace-pre-wrap">
                {tx.description || '-'}
              </div>

              {/* Tax & Bank Charge Details note (DPP / VAT / WHT / BC) */}
              {(hasTax || effBankCharge > 0) && (
                <div className="mt-2 text-[10px] text-slate-600 bg-slate-50 px-2.5 py-2 rounded-md border border-slate-200 leading-relaxed space-y-0.5 font-mono tabular-nums">
                  <div className="font-sans font-semibold text-slate-700 mb-0.5">*Additional Tax &amp; Fee Information:</div>
                  {isOutflow && (
                    <div>Tax Base (DPP) : {formatRupiah(baseAmount)}</div>
                  )}
                  {effPpn > 0 && (
                    <div>VAT {ppnPct}% : {formatRupiah(effPpn)}</div>
                  )}
                  {effWht > 0 && whtMeta.whtBaseIsUserInput && (
                    <div>PPh Base : {formatRupiah(whtBaseCard)}</div>
                  )}
                  {effWht > 0 && (
                    <div>
                      WHT ({cleanWhtArticle}) {whtPct}% : {formatRupiah(effWht)}
                      {whtMeta.whtAnomaly === 'rate_mismatch' && (
                        <span className="font-sans text-amber-700 font-semibold">
                          {' '}— expected {whtMeta.whtExpectedArticle} {whtMeta.whtExpectedPct}%
                        </span>
                      )}
                    </div>
                  )}
                  {effBankCharge > 0 && (
                    <div>Bank Charge : {formatRupiah(effBankCharge)}</div>
                  )}
                  {isOutflow && (
                    <div className="font-sans text-slate-500 pt-0.5">(amount on voucher is net)</div>
                  )}
                </div>
              )}
            </div>

            {/* Right Column: No, Date & Official Verification QR Code */}
            <div className="col-span-5 flex flex-col justify-between items-end gap-2.5 text-xs min-w-0">
              <div className="space-y-1.5 w-full">
                <div className="flex items-baseline gap-1.5 justify-end">
                  <span className="w-10 flex-shrink-0 text-right font-medium text-slate-600">No</span>
                  <span className="flex-shrink-0 font-medium text-slate-500">:</span>
                  <span className="font-mono tabular-nums font-bold text-black text-right break-all min-w-0">
                    {tx.voucherNo || '-'}
                  </span>
                </div>

                <div className="flex items-baseline gap-1.5 justify-end">
                  <span className="w-10 flex-shrink-0 text-right font-medium text-slate-600">Date</span>
                  <span className="flex-shrink-0 font-medium text-slate-500">:</span>
                  <span className="font-medium text-slate-800 text-right break-words min-w-0 text-[11px]">
                    {formatVoucherDateEn(tx.txDate, compact)}
                  </span>
                </div>
              </div>

              {/* QR Code placed under Date down to line above signatures */}
              {tx.status === 'APPROVED' && getSettings().SHOW_QR_ON_VOUCHER !== 'FALSE' && (
                <div
                  onClick={onOpenApprovalLog}
                  className="w-full flex flex-col items-center justify-center pt-1.5 cursor-pointer group"
                  title="Klik untuk membuka metadata log persetujuan"
                >
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="QR Approval Log"
                      className={`${compact ? 'w-20 h-20' : 'w-24 h-24'} object-contain group-hover:scale-105 transition-transform`}
                    />
                  ) : (
                    <div className={`${compact ? 'w-20 h-20' : 'w-24 h-24'} bg-slate-100 rounded`} />
                  )}
                  <span className="text-[7px] font-mono font-bold text-slate-500 tracking-wider mt-0.5">
                    SCAN AUDIT LOG
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Clean Horizontal Separator Line */}
          <div className={`border-t border-slate-900 ${compact ? 'mt-4 mb-2.5' : 'mt-5 mb-3'}`} />

          {/* 4 Signature Columns Grid */}
          <div className="grid grid-cols-4 gap-2.5 sm:gap-3 text-center text-xs">
            <div className={`flex flex-col justify-between ${compact ? 'min-h-[68px]' : 'min-h-[76px]'} min-w-0`}>
              <span className="block font-medium text-slate-600 text-[10px] sm:text-[11px]">Approve By,</span>
              <div className="pt-4">
                <span className="block font-bold text-black border-t border-black/50 pt-1 text-[10px] sm:text-[11px] leading-tight break-words">
                  {pmName}
                </span>
              </div>
            </div>

            <div className={`flex flex-col justify-between ${compact ? 'min-h-[68px]' : 'min-h-[76px]'} min-w-0`}>
              <span className="block font-medium text-slate-600 text-[10px] sm:text-[11px]">Checked By,</span>
              <div className="pt-4">
                <span className="block font-bold text-black border-t border-black/50 pt-1 text-[10px] sm:text-[11px] leading-tight break-words">
                  {smName}
                </span>
              </div>
            </div>

            <div className={`flex flex-col justify-between ${compact ? 'min-h-[68px]' : 'min-h-[76px]'} min-w-0`}>
              <span className="block font-medium text-slate-600 text-[10px] sm:text-[11px]">Prepared By,</span>
              <div className="pt-4">
                <span className="block font-bold text-black border-t border-black/50 pt-1 text-[10px] sm:text-[11px] leading-tight break-words">
                  {prepName}
                </span>
              </div>
            </div>

            <div className={`flex flex-col justify-between ${compact ? 'min-h-[68px]' : 'min-h-[76px]'} min-w-0`}>
              <span className="block font-medium text-slate-600 text-[10px] sm:text-[11px]">Received By,</span>
              <div className="pt-4">
                <span className="block font-bold text-black border-t border-black/50 pt-1 text-[10px] sm:text-[11px] leading-tight break-words">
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
