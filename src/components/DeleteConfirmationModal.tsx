import React from 'react';
import { Trash2, AlertTriangle, X } from 'lucide-react';
import { Transaction } from '../types';
import { formatRupiah } from '../utils/formatters';
import { useLanguage } from '../utils/i18n';
import { AnimatedModalBackdrop, AnimatedModalCard } from './MotionPrimitives';

interface DeleteConfirmationModalProps {
  tx: Transaction;
  onClose: () => void;
  onConfirm: () => void;
}

export const DeleteConfirmationModal: React.FC<DeleteConfirmationModalProps> = ({
  tx,
  onClose,
  onConfirm
}) => {
  const { t } = useLanguage(); // v3.16.0 P1 — i18n
  const amount = tx.paidIdr > 0 ? tx.paidIdr : tx.receivedIdr;

  return (
    <AnimatedModalBackdrop
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <AnimatedModalCard className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-rose-200 overflow-hidden">
        {/* Header */}
        <div className="bg-rose-700 p-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/20">
              <Trash2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-bold">{t.delTitle}</h3>
              <p className="text-[11px] text-rose-200 font-mono">
                {tx.voucherNo || tx.txId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-rose-200 hover:text-white hover:bg-white/10 rounded-lg transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="flex items-start gap-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 text-xs">
            <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold">{t.delConfirmQuestion}</strong>
              <p className="text-[11px] text-rose-700 mt-1 leading-relaxed">
                {t.delWarningDetail}
              </p>
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>{t.delVoucherNoLabel}</span>
              <span className="font-mono font-bold text-[#00204A]">{tx.voucherNo || tx.txId}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{t.delDateLabel}</span>
              <span className="font-mono text-slate-700">{tx.txDate}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{t.delVendorLabel}</span>
              <span className="font-semibold text-slate-800">{tx.vendor}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{t.delDescriptionLabel}</span>
              <span className="text-slate-800 truncate max-w-[200px]">{tx.description}</span>
            </div>
            <div className="flex justify-between text-slate-500 pt-1 border-t border-slate-200">
              <span>{t.delAmountLabel}</span>
              <span className="font-mono font-bold text-rose-700">{formatRupiah(amount)}</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="btn-tactile px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.delConfirmBtn}</span>
            </button>
          </div>
        </div>
      </AnimatedModalCard>
    </AnimatedModalBackdrop>
  );
};
