import React from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
  X,
  FileText,
  User,
  Clock
} from 'lucide-react';
import { Transaction } from '../types';
import { formatRupiah, extractDriveFileId } from '../utils/formatters';
import { GEOTEKINDO_WARNA_LOGO_BASE64 } from '../constants/logoData';
import { useTranslation } from '../utils/i18n';
import { AnimatedModalBackdrop, AnimatedModalCard } from './MotionPrimitives';

interface ApprovalLogModalProps {
  transaction: Transaction | {
    voucherNo: string;
    txId: string;
    amount: number;
    projectCode: string;
    vendor: string;
    date: string;
    description: string;
    approvalSm: string;
    approvalPm: string;
    pic: string;
    smApproveTime?: string;
    pmApproveTime?: string;
    attachmentUrls?: string;
    /** v3.17.15: PM direct-approved at stage 1 (SM auto-approved) — shown only on scan page. */
    smBypassed?: boolean;
  };
  onClose?: () => void;
  isStandalonePage?: boolean;
}

export const ApprovalLogModal: React.FC<ApprovalLogModalProps> = ({
  transaction,
  onClose,
  isStandalonePage = false
}) => {
  const { t, language } = useTranslation();
  const tx = transaction;
  const amountVal = 'amount' in tx ? tx.amount : (tx.paidIdr || tx.receivedIdr || 0);
  const formattedAmount = formatRupiah(amountVal);
  const txDateStr = 'date' in tx ? tx.date : (tx.txDate || '-');
  const picName = tx.pic || '-';

  const content = (
    <AnimatedModalCard className="bg-white rounded-2xl max-w-sm sm:max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden text-slate-800 flex flex-col">
      {/* 1. Header Sangat Ringkas dengan Tombol Tutup di Pojok Kanan Atas */}
      <div className="bg-[#00204A] text-white px-3.5 py-2.5 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="bg-white p-0.5 rounded flex-shrink-0">
            <img
              src={GEOTEKINDO_WARNA_LOGO_BASE64}
              alt="PT Geotekindo"
              className="h-4 w-auto object-contain"
            />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-white truncate flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
              <span>Verifikasi Dokumen Resmi</span>
            </h2>
            <span className="text-[9px] text-teal-300 font-mono block">
              Form No. FI-FIN-0213-04-RO
            </span>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-slate-200 hover:text-white p-1 rounded-lg bg-white/10 hover:bg-white/20 transition flex-shrink-0"
            aria-label="Tutup"
            title="Tutup Modal"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 2. Isi Ringkas (1 Layar Penuh Tanpa Perlu Scroll) */}
      <div className="p-3 space-y-2.5 flex-1">
        {/* Ringkasan Voucher Utama */}
        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
          <div>
            <span className="text-[9.5px] text-slate-400 block font-medium">No. Voucher</span>
            <span className="font-bold text-[#00204A] font-mono text-xs truncate block">
              {tx.voucherNo || tx.txId}
            </span>
          </div>
          <div>
            <span className="text-[9.5px] text-slate-400 block font-medium">Nominal</span>
            <span className="font-bold text-emerald-700 font-mono text-xs block">
              {formattedAmount}
            </span>
          </div>
          <div>
            <span className="text-[9.5px] text-slate-400 block font-medium">Proyek &amp; Tgl</span>
            <span className="font-semibold text-slate-700 text-[11px] truncate block">
              {tx.projectCode} · {txDateStr}
            </span>
          </div>
          <div>
            <span className="text-[9.5px] text-slate-400 block font-medium">PIC (Maker)</span>
            <span className="font-semibold text-slate-700 text-[11px] truncate block">
              {picName}
            </span>
          </div>
        </div>

        {/* Approval Log - Site Manager & Project Manager */}
        <div className="space-y-1.5">
          <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
            {language === 'zh' ? '审批记录 (Approval Log)' : language === 'en' ? 'Approval Audit Log' : 'Jejak Persetujuan (Approval Log)'}
          </span>

          {/* Site Manager */}
          <div className="p-2 rounded-lg border border-blue-200 bg-blue-50/70 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] text-blue-900 block font-medium leading-none">
                  Checked By (Site Manager)
                </span>
                <span className="font-bold text-slate-800 text-[11px] truncate block mt-0.5">
                  {tx.approvalSm || 'Adhitya Mahaputera'}
                </span>
              </div>
            </div>
            <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-blue-100 text-blue-800 border border-blue-300 flex-shrink-0">
              {t.statusApproved}
            </span>
          </div>

          {/* v3.17.15: jejak bypass hanya di halaman scan (isStandalonePage), tidak pernah di voucher kertas */}
          {isStandalonePage && tx.smBypassed === true && (
            <div className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[9.5px] text-amber-800 flex items-center gap-1.5">
              <Clock className="w-3 h-3 flex-shrink-0" />
              <span>{t.smBypassNote.replace('{time}', tx.smApproveTime || '-')}</span>
            </div>
          )}

          {/* Project Manager */}
          <div className="p-2 rounded-lg border border-emerald-200 bg-emerald-50/70 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] text-emerald-900 block font-medium leading-none">
                  Approve By (Project Manager)
                </span>
                <span className="font-bold text-slate-800 text-[11px] truncate block mt-0.5">
                  {tx.approvalPm || 'Sun Songkang'}
                </span>
              </div>
            </div>
            <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex-shrink-0">
              {t.statusApproved}
            </span>
          </div>
        </div>

        {/* Attachment (Lampiran Google Drive) — v3.12.11: added thumbnail
            preview so a scanned QR shows the receipt image inline, not just
            a text link. Falls back gracefully when the Drive file ID cannot
            be extracted or the thumbnail fails to load (e.g. private file). */}
        {tx.attachmentUrls ? (
          <div className="p-2 bg-teal-50 border border-teal-200 rounded-lg space-y-1.5">
            <div className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-teal-700 flex-shrink-0" />
              <span className="font-bold text-teal-950 text-[10px]">Lampiran Nota (Google Drive)</span>
            </div>
            {(() => {
              const fileId = extractDriveFileId(tx.attachmentUrls);
              if (!fileId) return null;
              const thumbUrl = `https://drive.google.com/thumbnail?id=${fileId}&sz=w320`;
              return (
                <a
                  href={tx.attachmentUrls}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Ketuk untuk membuka nota di Google Drive"
                  className="block"
                >
                  <img
                    src={thumbUrl}
                    alt="Preview Lampiran"
                    loading="lazy"
                    className="w-full h-24 object-cover rounded border border-teal-200 bg-white hover:opacity-90 transition"
                    onError={(e) => {
                      // v3.12.11: graceful fallback when thumbnail 404s
                      // (e.g. private file, deleted, not yet indexed by Drive).
                      const el = e.currentTarget as HTMLImageElement;
                      el.style.display = 'none';
                      const parent = el.parentElement;
                      if (parent && !parent.querySelector('.att-fallback')) {
                        const fb = document.createElement('div');
                        fb.className = 'att-fallback w-full h-12 flex items-center justify-center bg-white border border-teal-200 rounded text-[10px] text-teal-700 gap-1.5';
                        fb.innerHTML = '<span>📎</span><span>Thumbnail tidak tersedia — ketuk untuk membuka di Drive</span>';
                        parent.appendChild(fb);
                      }
                    }}
                  />
                </a>
              );
            })()}
            <a
              href={tx.attachmentUrls}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full px-2.5 py-1 bg-[#0F9E8E] hover:bg-[#0C8678] text-white rounded text-[11px] font-bold flex items-center justify-center gap-1 shadow-xs transition"
            >
              <span>Buka Nota di Drive</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        ) : (
          <div className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[10px] text-slate-500 flex items-center gap-1.5">
            <FileText className="w-3 h-3 text-slate-400 flex-shrink-0" />
            <span className="truncate">Tidak ada arsip nota digital terlampir.</span>
          </div>
        )}
      </div>

      {/* 3. Tombol Tutup di Bawah (Selalu Terlihat di Layar Ponsel) */}
      <div className="p-2.5 bg-slate-50 border-t border-slate-200 flex justify-end flex-shrink-0">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile w-full px-4 py-1.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white text-xs font-bold shadow-xs text-center"
          >
            {t.closeBtn}
          </button>
        )}
      </div>
    </AnimatedModalCard>
  );

  if (isStandalonePage) {
    return (
      <AnimatedModalBackdrop className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs p-3 flex flex-col items-center justify-center overflow-hidden">
        {content}
      </AnimatedModalBackdrop>
    );
  }

  return (
    <AnimatedModalBackdrop
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={e => { if (e.target === e.currentTarget && onClose) onClose(); }}
    >
      {content}
    </AnimatedModalBackdrop>
  );
};
