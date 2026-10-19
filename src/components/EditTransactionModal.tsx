import React, { useState } from 'react';
import { X, Save, Edit3, DollarSign, Calendar, Building, FileText, User, Tag, Receipt, Info, Hash, CreditCard } from 'lucide-react';
import { Transaction } from '../types';
import { CATEGORIES } from '../services/coaEngine';
import { formatRupiah, parseCurrency, formatToYmd } from '../utils/formatters';

interface EditTransactionModalProps {
  tx: Transaction;
  onClose: () => void;
  onSave: (updates: Partial<Transaction>) => void;
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  tx,
  onClose,
  onSave
}) => {
  const [date, setDate] = useState(formatToYmd(tx.txDate) || tx.txDate || '');
  const [vendor, setVendor] = useState(tx.vendor || '');
  const [description, setDescription] = useState(tx.description || '');
  const [invNo, setInvNo] = useState(tx.invNo || '');
  const [category, setCategory] = useState(tx.simplifiedCategory || CATEGORIES[0]);
  const [pic, setPic] = useState(tx.pic || '');
  const [dept, setDept] = useState(tx.dept || '');

  // Mother transaction nominal in db tab is ALWAYS the DPP (Dasar Pengenaan Pajak)!
  // For OUT transactions, tx.paidIdr represents DPP. For IN transactions, tx.receivedIdr.
  const initDpp = tx.flow === 'IN' ? (tx.receivedIdr || 0) : (tx.paidIdr || 0);
  const [amount, setAmount] = useState<string>(initDpp > 0 ? String(initDpp) : '');

  // Tax state
  const hasPpn = (tx.ppn || 0) > 0;
  const hasWht = (tx.wht || 0) > 0;
  const [hasPpnFlag, setHasPpnFlag] = useState<boolean>(hasPpn);
  const [hasWhtFlag, setHasWhtFlag] = useState<boolean>(hasWht);

  // Normalize initial WHT tax article (avoids legacy "PPh", "PPh (PPh 23)", etc.)
  const normalizeWhtArticle = (raw?: string): string => {
    const r = (raw || '').toLowerCase();
    if (r.includes('21')) return 'PPh 21';
    if (r.includes('4')) return 'PPh 4(2)';
    return 'PPh 23';
  };

  const [whtType, setWhtType] = useState<string>(normalizeWhtArticle(tx.whtTaxName));
  const [tanpaNpwp, setTanpaNpwp] = useState<boolean>(!!tx.tanpaNpwp);
  const [vendorNpwp, setVendorNpwp] = useState<string>(tx.vendorNpwp || '');

  // Bank Charge state (bank transfer / service fee)
  const initBankCharge = tx.bankCharge || 0;
  const [bankCharge, setBankCharge] = useState<string>(initBankCharge > 0 ? String(initBankCharge) : '');

  // Rates
  const ppnRate = 11;
  const getBaseWhtRate = (type: string): number => {
    if (type === 'PPh 21') return 2.5; // PPh 21 standard 2.5% of DPP
    if (type === 'PPh 4(2)') return 10;
    return 2; // PPh 23 standard 2% of DPP
  };
  const effectiveWhtRate = tanpaNpwp ? getBaseWhtRate(whtType) * 2 : getBaseWhtRate(whtType);

  // Dynamic calculation based on DPP:
  // Bank charge is NOT subject to WHT withholding
  // Net Formula = (DPP + VAT - WHT) + Bank Charge
  const currentDpp = parseCurrency(amount) || 0;
  const calcPpn = hasPpnFlag ? Math.round(currentDpp * (ppnRate / 100)) : 0;
  const calcWht = hasWhtFlag ? Math.round(currentDpp * (effectiveWhtRate / 100)) : 0;
  const calcBankCharge = parseCurrency(bankCharge) || 0;
  // Net amount for voucher = (DPP + VAT - WHT) + Bank Charge
  const netVoucherAmount = Math.max(0, (currentDpp + calcPpn - calcWht) + calcBankCharge);

  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): Record<string, string> => {
    const e: Record<string, string> = {};
    if (!date || !date.trim()) e.date = 'Tanggal wajib diisi';
    if (!vendor || !vendor.trim()) e.vendor = 'Vendor wajib diisi';
    if (!description || !description.trim()) e.description = 'Deskripsi wajib diisi';
    if (!category || !category.trim()) e.category = 'Kategori wajib diisi';
    const amt = parseCurrency(amount);
    if (!amount || isNaN(amt) || amt <= 0) e.amount = 'Nominal DPP harus lebih dari 0';
    return e;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    const cleanDpp = parseCurrency(amount);

    const updates: Partial<Transaction> = {
      txDate: date,
      vendor: vendor.trim(),
      description: description.trim(),
      invNo: invNo.trim(),
      simplifiedCategory: category,
      pic: pic.trim(),
      dept: dept.trim()
    };

    if (tx.flow === 'IN') {
      updates.receivedIdr = cleanDpp;
    } else {
      // Mother transaction in db tab is ALWAYS the DPP!
      updates.paidIdr = cleanDpp;
      updates.ppn = calcPpn;
      updates.wht = calcWht;
      updates.whtTaxName = hasWhtFlag ? whtType : '';
      updates.tanpaNpwp = hasWhtFlag ? tanpaNpwp : false;
      updates.vendorNpwp = vendorNpwp.trim();
      updates.bankCharge = calcBankCharge;
    }
    onSave(updates);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="etm-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn"
    >
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-[#00204A] p-4 text-white flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/20 border border-teal-500/30">
              <Edit3 className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <h3 id="etm-title" className="text-sm font-bold">Edit Transaksi</h3>
              <p className="text-[11px] text-teal-200/80 font-mono">
                {tx.voucherNo || tx.txId} · {tx.projectCode}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label htmlFor="etm-date" className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Tanggal Transaksi</span>
              </label>
              <input
                id="etm-date"
                type="date"
                required
                value={date}
                onChange={e => { setDate(e.target.value); if (errors.date) setErrors(p => ({ ...p, date: '' })); }}
                aria-invalid={!!errors.date}
                className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white font-mono ${errors.date ? 'border-rose-500' : 'border-slate-300'}`}
              />
              {errors.date && <p role="alert" className="text-rose-600 text-[11px] mt-1">{errors.date}</p>}
            </div>

            <div>
              <label htmlFor="etm-amount" className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                <span>{tx.flow === 'OUT' ? 'Nominal — Tax Base (DPP)' : 'Nominal Kas Masuk'}</span>
              </label>
              <input
                id="etm-amount"
                type="text"
                required
                value={amount}
                onChange={e => {
                  setAmount(e.target.value);
                  if (errors.amount) setErrors(p => ({ ...p, amount: '' }));
                }}
                aria-invalid={!!errors.amount}
                placeholder="Example: 10000000"
                className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white font-mono font-bold ${errors.amount ? 'border-rose-500' : 'border-slate-300'}`}
              />
              {errors.amount && <p role="alert" className="text-rose-600 text-[11px] mt-1">{errors.amount}</p>}
              {tx.flow === 'OUT' && (
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  Stored as the mother transaction value in the db tab.
                </span>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="etm-vendor" className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                <Building className="w-3.5 h-3.5 text-slate-400" />
                <span>Dibayar Kepada / Rekanan / Toko</span>
              </label>
              <input
                id="etm-vendor"
                type="text"
                required
                value={vendor}
                onChange={e => { setVendor(e.target.value); if (errors.vendor) setErrors(p => ({ ...p, vendor: '' })); }}
                aria-invalid={!!errors.vendor}
                placeholder="Nama vendor / penerima"
                className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white ${errors.vendor ? 'border-rose-500' : 'border-slate-300'}`}
              />
              {errors.vendor && <p role="alert" className="text-rose-600 text-[11px] mt-1">{errors.vendor}</p>}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="etm-desc" className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>Uraian Keterangan Transaksi</span>
              </label>
              <textarea
                id="etm-desc"
                required
                rows={2}
                value={description}
                onChange={e => { setDescription(e.target.value); if (errors.description) setErrors(p => ({ ...p, description: '' })); }}
                aria-invalid={!!errors.description}
                className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white ${errors.description ? 'border-rose-500' : 'border-slate-300'}`}
              />
              {errors.description && <p role="alert" className="text-rose-600 text-[11px] mt-1">{errors.description}</p>}
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-slate-400" />
                <span>Kategori Operasional</span>
              </label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white text-xs"
              >
                {CATEGORIES.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>Nomor Invoice / Nota</span>
              </label>
              <input
                type="text"
                value={invNo}
                onChange={e => setInvNo(e.target.value)}
                placeholder="Nomor nota/bon (opsional)"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white font-mono"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>Nama PIC / Penanggung Jawab</span>
              </label>
              <input
                type="text"
                value={pic}
                onChange={e => setPic(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                <Building className="w-3.5 h-3.5 text-slate-400" />
                <span>Departemen</span>
              </label>
              <input
                type="text"
                value={dept}
                onChange={e => setDept(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
              />
            </div>
          </div>

          {/* Additional Tax & Fees (OUT flow only) */}
          {tx.flow === 'OUT' && (
            <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-teal-900">
                  <Receipt className="w-4 h-4 text-teal-700" />
                  <span>Additional Tax & Fees — Auto-calculated from Tax Base (DPP)</span>
                </div>
                <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-teal-200 text-teal-800 font-bold">
                  DPP: {formatRupiah(currentDpp)}
                </span>
              </div>

              {/* VAT & WHT Checkboxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* VAT Checkbox */}
                <div className={`p-2.5 rounded-lg border transition ${hasPpnFlag ? 'bg-white border-teal-400 shadow-2xs' : 'bg-slate-50/70 border-slate-200'}`}>
                  <label className="flex items-center justify-between gap-1.5 font-semibold text-slate-800 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={hasPpnFlag}
                        onChange={e => setHasPpnFlag(e.target.checked)}
                        className="rounded accent-teal-600 w-4 h-4 cursor-pointer"
                      />
                      <span>VAT 11%</span>
                    </div>
                    {hasPpnFlag && (
                      <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                        11%
                      </span>
                    )}
                  </label>
                  
                  {hasPpnFlag ? (
                    <div className="mt-2 pt-2 border-t border-teal-100 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">VAT 11% × DPP:</span>
                      <span className="font-mono font-bold text-slate-900 text-xs">
                        {formatRupiah(calcPpn)}
                      </span>
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-1.5">
                      Check to auto-calculate VAT 11% of DPP ({formatRupiah(currentDpp)})
                    </p>
                  )}
                </div>

                {/* WHT Checkbox */}
                <div className={`p-2.5 rounded-lg border transition ${hasWhtFlag ? 'bg-white border-teal-400 shadow-2xs' : 'bg-slate-50/70 border-slate-200'}`}>
                  <div className="flex items-center justify-between gap-1.5">
                    <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasWhtFlag}
                        onChange={e => setHasWhtFlag(e.target.checked)}
                        className="rounded accent-teal-600 w-4 h-4 cursor-pointer"
                      />
                      <span>WHT ({whtType})</span>
                    </label>
                    
                    {hasWhtFlag && (
                      <select
                        value={whtType}
                        onChange={e => setWhtType(e.target.value)}
                        className="bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-800 outline-none focus:border-teal-600"
                      >
                        <option value="PPh 23">PPh 23 (2%)</option>
                        <option value="PPh 21">PPh 21 (2.5%)</option>
                        <option value="PPh 4(2)">PPh 4(2) (10%)</option>
                      </select>
                    )}
                  </div>

                  {hasWhtFlag ? (
                    <div className="mt-2 pt-2 border-t border-teal-100 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">
                        WHT ({whtType}) ({effectiveWhtRate}% × DPP):
                      </span>
                      <span className="font-mono font-bold text-rose-700 text-xs">
                        - {formatRupiah(calcWht)}
                      </span>
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-1.5">
                      Check to auto-calculate WHT from DPP ({formatRupiah(currentDpp)})
                    </p>
                  )}
                </div>
              </div>

              {/* No NPWP & Vendor NPWP */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <label className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition ${hasWhtFlag ? 'bg-white border-slate-200 text-amber-900' : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60 cursor-not-allowed'}`}>
                  <input
                    type="checkbox"
                    checked={tanpaNpwp}
                    disabled={!hasWhtFlag}
                    onChange={e => setTanpaNpwp(e.target.checked)}
                    className="rounded accent-amber-600 w-3.5 h-3.5"
                  />
                  <div className="min-w-0">
                    <span className="font-bold text-xs block">Without NPWP (2× WHT Rate)</span>
                    <span className="text-[10px] text-slate-500 block">WHT rate doubled to {effectiveWhtRate}%</span>
                  </div>
                </label>

                <div className="p-2 rounded-lg bg-white border border-slate-200 space-y-1">
                  <label className="font-semibold text-slate-700 flex items-center gap-1 text-xs">
                    <Hash className="w-3 h-3 text-slate-400" />
                    <span>Vendor Tax ID (NPWP)</span>
                    {tanpaNpwp && <span className="text-amber-600 text-[10px] font-normal italic">(No NPWP)</span>}
                  </label>
                  <input
                    type="text"
                    disabled={tanpaNpwp}
                    value={vendorNpwp}
                    onChange={e => setVendorNpwp(e.target.value)}
                    placeholder={tanpaNpwp ? 'Disabled (vendor without NPWP)' : 'XX.XXX.XXX.X-XXX.XXX or 15 digits'}
                    className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-slate-800 outline-none focus:border-teal-600 focus:bg-white font-mono text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Bank Charge Input */}
              <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1">
                <label className="font-semibold text-slate-700 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-teal-700" />
                    <span>Bank Charge (optional)</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-normal">Not subject to WHT (_BC child)</span>
                </label>
                <input
                  type="text"
                  value={bankCharge}
                  onChange={e => setBankCharge(e.target.value)}
                  placeholder="Example: 6500"
                  className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 text-slate-800 outline-none focus:border-teal-600 focus:bg-white font-mono text-xs"
                />
              </div>

              {/* Live Summary Net Amount & Voucher Breakdown */}
              <div className="p-3 bg-white border border-teal-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between text-xs pb-1 border-b border-slate-100">
                  <span className="text-slate-600 font-medium">Tax Base (DPP):</span>
                  <span className="font-mono font-bold text-slate-900">{formatRupiah(currentDpp)}</span>
                </div>
                
                {hasPpnFlag && (
                  <div className="flex items-center justify-between text-xs text-emerald-700">
                    <span className="font-medium">+ VAT 11% of DPP:</span>
                    <span className="font-mono font-bold">+ {formatRupiah(calcPpn)}</span>
                  </div>
                )}

                {hasWhtFlag && (
                  <div className="flex items-center justify-between text-xs text-rose-700">
                    <span className="font-medium">- WHT ({whtType}) ({effectiveWhtRate}% of DPP):</span>
                    <span className="font-mono font-bold">- {formatRupiah(calcWht)}</span>
                  </div>
                )}

                {calcBankCharge > 0 && (
                  <div className="flex items-center justify-between text-xs text-indigo-700">
                    <span className="font-medium">+ Bank Charge:</span>
                    <span className="font-mono font-bold">+ {formatRupiah(calcBankCharge)}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-[#00204A] block">
                      Voucher Amount (Net):
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Formula: (DPP + VAT - {hasWhtFlag ? `WHT (${whtType})` : 'WHT'}) + Bank Charge
                    </span>
                  </div>
                  <span className="text-sm font-bold font-mono text-[#00204A] bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-200">
                    {formatRupiah(netVoucherAmount)}
                  </span>
                </div>

                <div className="mt-1.5 p-2 bg-amber-50/70 border border-amber-200 rounded-lg text-[10.5px] text-amber-900 flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 text-amber-700 mt-0.5 flex-shrink-0" />
                  <span>
                    <strong>System Note:</strong> In spreadsheet / database (tab <code>db</code>), the mother transaction remains at <strong>Tax Base (DPP: {formatRupiah(currentDpp)})</strong>. The <strong>Net Amount ({formatRupiah(netVoucherAmount)})</strong> applies to modal preview and printed Petty Cash Vouchers. Child rows _VAT, _WHT, and _BC will be automatically synchronized.
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800">
            Transaction updates will be saved to Cloud Firestore and synced to Google Spreadsheet tab db. Tax & fee child rows (_VAT, _WHT, and _BC) will be created, updated, or removed accordingly.
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#00204A] hover:bg-[#002B7F] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition"
            >
              <Save className="w-3.5 h-3.5 text-teal-300" />
              <span>Simpan Perubahan</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
