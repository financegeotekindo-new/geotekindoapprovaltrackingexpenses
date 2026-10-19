import React from 'react';
import { Trash2, AlertTriangle, X } from 'lucide-react';
import { Transaction } from '../types';
import { formatRupiah } from '../utils/formatters';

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
  const amount = tx.paidIdr > 0 ? tx.paidIdr : tx.receivedIdr;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-rose-200 overflow-hidden">
        {/* Header */}
        <div className="bg-rose-700 p-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/20">
              <Trash2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-bold">Hapus Transaksi</h3>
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
              <strong className="block font-bold">Apakah Anda yakin ingin menghapus transaksi ini?</strong>
              <p className="text-[11px] text-rose-700 mt-1 leading-relaxed">
                Tindakan ini akan menghapus voucher dari sistem pembukuan Cloud Firestore, antrean sinkronisasi, dan menghapus baris terkait di spreadsheet tab db.
              </p>
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>Nomor Voucher:</span>
              <span className="font-mono font-bold text-[#00204A]">{tx.voucherNo || tx.txId}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Tanggal:</span>
              <span className="font-mono text-slate-700">{tx.txDate}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Penerima / Toko:</span>
              <span className="font-semibold text-slate-800">{tx.vendor}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Uraian:</span>
              <span className="text-slate-800 truncate max-w-[200px]">{tx.description}</span>
            </div>
            <div className="flex justify-between text-slate-500 pt-1 border-t border-slate-200">
              <span>Nominal:</span>
              <span className="font-mono font-bold text-rose-700">{formatRupiah(amount)}</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Ya, Hapus Transaksi</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
