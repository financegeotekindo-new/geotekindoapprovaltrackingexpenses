import React, { useState, useRef } from 'react';
import {
  X,
  Save,
  Edit3,
  DollarSign,
  Calendar,
  Building,
  FileText,
  User,
  Tag,
  Receipt,
  Info,
  Hash,
  CreditCard,
  Paperclip,
  Camera,
  ExternalLink,
  RefreshCw,
  Trash2,
  Eye,
  Image as ImageIcon
} from 'lucide-react';
import { Transaction } from '../types';
import { CATEGORIES } from '../services/coaEngine';
import {
  getTransactions,
  getSettings,
  detectWhtArticleName,
  findTaxChildRow,
  extractYmFromTxDate,
  generateProjectVoucherNo,
  parseVoucherMeta
} from '../services/transactionService';
import { getSavedProjects } from '../services/projectService';
import { formatRupiah, parseCurrency, formatToYmd } from '../utils/formatters';
import { ReceiptScannerModal } from './ReceiptScannerModal';
import { useLanguage } from '../utils/i18n';
import { AnimatedModalBackdrop, AnimatedModalCard } from './MotionPrimitives';

export interface EditAttachedFile {
  name: string;
  size: string;
  blob: Blob;
  previewUrl?: string;
}

interface EditTransactionModalProps {
  tx: Transaction;
  onClose: () => void;
  onSave: (updates: Partial<Transaction>, newFiles?: EditAttachedFile[]) => Promise<void> | void;
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  tx,
  onClose,
  onSave
}) => {
  const { t } = useLanguage();
  const [date, setDate] = useState(formatToYmd(tx.txDate) || tx.txDate || '');
  const [projectCode, setProjectCode] = useState((tx.projectCode || '26IN04').trim().toUpperCase());
  const [vendor, setVendor] = useState(tx.vendor || '');
  const [description, setDescription] = useState(tx.description || '');
  const [invNo, setInvNo] = useState(tx.invNo || '');
  const [category, setCategory] = useState(tx.simplifiedCategory || CATEGORIES[0]);
  const [pic, setPic] = useState(tx.pic || '');
  const [dept, setDept] = useState(tx.dept || '');

  // Attachment state (existing + newly uploaded/scanned files + custom Drive URL)
  const [attachmentUrlInput, setAttachmentUrlInput] = useState(tx.attachmentUrls || '');
  const [showDriveLinkInput, setShowDriveLinkInput] = useState(false);
  const [newFiles, setNewFiles] = useState<EditAttachedFile[]>([]);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scannerInitialFile, setScannerInitialFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Mother transaction nominal in db tab is ALWAYS the DPP (Dasar Pengenaan Pajak)!
  // For OUT transactions, tx.paidIdr represents DPP. For IN transactions, tx.receivedIdr.
  const initDpp = tx.flow === 'IN' ? (tx.receivedIdr || 0) : (tx.paidIdr || 0);
  const [amount, setAmount] = useState<string>(initDpp > 0 ? String(initDpp) : '');

  // Look up child rows (_PPN, _WHT, _BC) so editing after a Sheet sync
  // preserves the exact WHT article (PPh 21 / 23 / 4(2)), Tanpa NPWP, and Bank Charge.
  const allStored = (() => {
    try { return getTransactions(); } catch { return []; }
  })();
  const projectOptions = Array.from(
    new Set([
      (tx.projectCode || '26IN04').trim().toUpperCase(),
      ...getSavedProjects().map(p => (p.code || '').trim().toUpperCase()).filter(Boolean),
      ...(getSettings().ACTIVE_PROJECTS || '').split(',').map(p => p.trim().toUpperCase()).filter(Boolean),
      ...allStored.map(item => (item.projectCode || '').trim().toUpperCase()).filter(Boolean)
    ])
  );

  const oldProj = (tx.projectCode || '26IN04').trim().toUpperCase();
  const nextProj = (projectCode || oldProj).trim().toUpperCase();
  const oldYm = extractYmFromTxDate(tx.txDate);
  const nextYm = extractYmFromTxDate(date || tx.txDate);
  const currentVoucherMeta = parseVoucherMeta(tx.voucherNo);
  const willUpdateVoucher =
    nextProj !== oldProj ||
    nextYm !== oldYm ||
    !currentVoucherMeta ||
    currentVoucherMeta.projectCode !== nextProj ||
    currentVoucherMeta.ym !== nextYm;
  const previewVoucherNo = willUpdateVoucher
    ? generateProjectVoucherNo(
        allStored.filter(c => c.txId !== tx.txId),
        nextProj,
        date || tx.txDate,
        tx.flow === 'IN' || tx.type === 'TOPUP'
      )
    : (tx.voucherNo || tx.txId);

  const childPpn = findTaxChildRow(allStored, tx, 'PPN');
  const childWht = findTaxChildRow(allStored, tx, 'WHT');
  const childBc = findTaxChildRow(allStored, tx, 'BC');

  // v3.17.18: WHT percentage math must use the PPh base as denominator when
  // one exists (tx.whtBase → child _WHT row's whtBase → full DPP), matching
  // the voucher card / PDF voucher print denominator. Previously this used
  // initDpp (full DPP) directly, so opening the edit modal and saving without
  // touching anything silently recalculated the WHT % from the wrong
  // denominator and wrote the polluted values back to the sheet.
  const initWhtDenom = (tx.whtBase && tx.whtBase > 0)
    ? tx.whtBase
    : ((childWht?.whtBase && childWht.whtBase > 0) ? childWht.whtBase : initDpp);

  // Tax state
  const initPpn = tx.ppn || (childPpn ? childPpn.paidIdr || childPpn.receivedIdr || 0 : 0);
  const initWht = tx.wht || (childWht ? childWht.receivedIdr || childWht.paidIdr || 0 : 0);
  const hasPpn = initPpn > 0;
  const hasWht = initWht > 0;
  const [hasPpnFlag, setHasPpnFlag] = useState<boolean>(hasPpn);

  const initialWhtArticle = detectWhtArticleName({
    whtTaxName: tx.whtTaxName,
    childWhtTaxName: childWht?.whtTaxName,
    childCostCode: childWht?.costCode,
    childDescription: childWht?.description,
    childCategory: childWht?.simplifiedCategory,
    parentDescription: tx.description,
    whtAmount: initWht,
    dppAmount: initWhtDenom
  });

  const initPct = initWht > 0 && initWhtDenom > 0 ? (initWht / initWhtDenom) * 100 : 0;
  const inferred2xRate =
    (initialWhtArticle === 'PPh 23' && Math.abs(initPct - 4) <= 0.15) ||
    (initialWhtArticle === 'PPh 21' && Math.abs(initPct - 5) <= 0.15) ||
    (initialWhtArticle === 'PPh 4(2)' && Math.abs(initPct - 20) <= 0.25);

  const initTanpaNpwp =
    tx.tanpaNpwp !== undefined
      ? !!tx.tanpaNpwp
      : Boolean(
          childWht?.tanpaNpwp ||
            (childWht?.description && /no\s*npwp|tanpa\s*npwp/i.test(childWht.description)) ||
            inferred2xRate
        );

  const [whtPph23, setWhtPph23] = useState<boolean>(hasWht && initialWhtArticle === 'PPh 23');
  const [whtPph21, setWhtPph21] = useState<boolean>(hasWht && initialWhtArticle === 'PPh 21');
  const [whtPph42, setWhtPph42] = useState<boolean>(hasWht && initialWhtArticle === 'PPh 4(2)');
  const hasWhtFlag = whtPph23 || whtPph21 || whtPph42;
  const whtType = whtPph23 ? 'PPh 23' : whtPph21 ? 'PPh 21' : whtPph42 ? 'PPh 4(2)' : initialWhtArticle;
  const [tanpaNpwp, setTanpaNpwp] = useState<boolean>(initTanpaNpwp);
  const [vendorNpwp, setVendorNpwp] = useState<string>(tx.vendorNpwp || '');

  // Bank Charge state (bank transfer / service fee)
  const initBankCharge = tx.bankCharge || (childBc ? childBc.paidIdr || childBc.receivedIdr || 0 : 0);
  const [bankCharge, setBankCharge] = useState<string>(initBankCharge > 0 ? String(initBankCharge) : '');

  // Rates
  const ppnRate = 11;
  const getBaseWhtRate = (type: string): number => {
    if (type === 'PPh 21') return 2.5;
    if (type === 'PPh 4(2)') return 10;
    return 2;
  };
  const effectiveWhtRate = tanpaNpwp ? getBaseWhtRate(whtType) * 2 : getBaseWhtRate(whtType);

  // v3.17.16: optional smaller PPh base — prefilled from the stored whtBase.
  // v3.17.19 (F5): initial value must align with initWhtDenom — when the base
  // lives only on the child _WHT row, prefill from childWht?.whtBase. Previously
  // the text started empty while initWhtDenom used the child base, so the modal
  // displayed wht/whtBase consistency but saving recomputed from the full DPP and
  // wrote updates.whtBase = 0, silently clearing the child-stored base.
  const initWhtBaseText = (tx.whtBase && tx.whtBase > 0)
    ? String(tx.whtBase)
    : ((childWht?.whtBase && childWht.whtBase > 0) ? String(childWht.whtBase) : '');
  const [whtBaseText, setWhtBaseText] = useState<string>(initWhtBaseText);
  const whtBaseVal = parseCurrency(whtBaseText) || 0;

  // Dynamic calculation based on DPP:
  const currentDpp = parseCurrency(amount) || 0;
  // v3.17.16: PPh uses the smaller base when set; PPN keeps the full DPP.
  const whtDenom = whtBaseVal > 0 ? whtBaseVal : currentDpp;
  const whtBaseExceeds = hasWhtFlag && whtBaseVal > 0 && currentDpp > 0 && whtBaseVal > currentDpp;
  const calcPpn = hasPpnFlag ? Math.round(currentDpp * (ppnRate / 100)) : 0;
  const calcWht = hasWhtFlag ? Math.round(whtDenom * (effectiveWhtRate / 100)) : 0;
  const calcBankCharge = parseCurrency(bankCharge) || 0;
  const netVoucherAmount = Math.max(0, (currentDpp + calcPpn - calcWht) + calcBankCharge);

  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selected: EditAttachedFile[] = Array.from(e.target.files).map(f => ({
        name: f.name,
        size: `${Math.max(1, Math.round(f.size / 1024))} KB`,
        blob: f,
        previewUrl: URL.createObjectURL(f)
      }));
      setNewFiles(prev => [...prev, ...selected]);
      e.target.value = '';
    }
  };

  const handleCameraCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setScannerInitialFile(file);
      setShowScannerModal(true);
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const validationErrors: Record<string, string> = {};
    if (!date || !date.trim()) validationErrors.date = t.editTxErrDate;
    if (!vendor || !vendor.trim()) validationErrors.vendor = t.editTxErrVendor;
    if (!description || !description.trim()) validationErrors.description = t.editTxErrDesc;
    if (!category || !category.trim()) validationErrors.category = t.editTxErrCategory;
    const amt = parseCurrency(amount);
    if (!amount || isNaN(amt) || amt <= 0) validationErrors.amount = t.editTxErrAmount;
    // v3.17.16: the PPh base may shrink, never exceed the gross DPP
    if (hasWhtFlag && whtBaseVal > 0 && amt > 0 && whtBaseVal > amt) {
      validationErrors.whtBase = t.whtBaseExceeds;
    }

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    const cleanDpp = parseCurrency(amount);

    const updates: Partial<Transaction> = {
      txDate: date,
      projectCode: nextProj,
      vendor: vendor.trim(),
      description: description.trim(),
      invNo: invNo.trim(),
      simplifiedCategory: category,
      pic: pic.trim(),
      dept: dept.trim()
    };

    if (attachmentUrlInput.trim() !== (tx.attachmentUrls || '').trim()) {
      updates.attachmentUrls = attachmentUrlInput.trim();
    }

    if (tx.flow === 'IN') {
      updates.receivedIdr = cleanDpp;
    } else {
      updates.paidIdr = cleanDpp;
      updates.ppn = calcPpn;
      updates.wht = calcWht;
      updates.whtTaxName = hasWhtFlag ? whtType : '';
      updates.tanpaNpwp = hasWhtFlag ? tanpaNpwp : false;
      updates.vendorNpwp = vendorNpwp.trim();
      updates.bankCharge = calcBankCharge;
      // v3.17.16: 0/absent clears the base back to full-DPP behaviour
      updates.whtBase = hasWhtFlag && whtBaseVal > 0 ? whtBaseVal : 0;
    }

    setIsSaving(true);
    try {
      await onSave(updates, newFiles);
    } finally {
      setIsSaving(false);
    }
  };

  const hasExistingAttachment = Boolean(tx.attachmentUrls || tx.attachmentIds);

  return (
    <>
      <AnimatedModalBackdrop
        ariaLabelledBy="etm-title"
        className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs"
        onClick={e => { if (e.target === e.currentTarget && !isSaving) onClose(); }}
      >
        <AnimatedModalCard className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[94vh] sm:max-h-[90vh]">
          {/* Header */}
          <div className="bg-[#00204A] px-4 py-3.5 text-white flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-teal-500/20 border border-teal-500/30 flex-shrink-0">
                <Edit3 className="w-4 h-4 sm:w-5 sm:h-5 text-teal-300" />
              </div>
              <div className="min-w-0">
                <h3 id="etm-title" className="text-sm font-bold truncate">{t.editTxTitle}</h3>
                <p className="text-[11px] text-teal-200/80 font-mono truncate">
                  {previewVoucherNo} · {nextProj} · {tx.status}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition flex-shrink-0"
              aria-label={t.editTxCloseAria}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form Body */}
          <form onSubmit={handleSubmit} className="p-3.5 sm:p-5 space-y-4 overflow-y-auto flex-1">
            {/* LAMPIRAN BUKTI NOTA SECTION (Prominent at Top for Mobile Convenience) */}
            <div className="p-3.5 rounded-xl bg-teal-50/60 border border-teal-200 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-[#0F9E8E] flex-shrink-0" />
                  <div>
                    <span className="text-xs font-bold text-[#00204A] block">
                      {t.editTxAttachmentTitle}
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      {t.editTxAttachmentHint}
                    </span>
                  </div>
                </div>
                {hasExistingAttachment ? (
                  <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded border border-emerald-200">
                    {t.editTxAttachedBadge}
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded border border-amber-200">
                    {t.editTxNoAttachmentBadge}
                  </span>
                )}
              </div>

              {/* Existing Attachment Info */}
              {hasExistingAttachment && (
                <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] text-slate-400 block">{t.editTxCurrentAttachment}</span>
                    <span className="font-mono font-semibold text-slate-700 truncate block">
                      {tx.attachmentIds || tx.attachmentUrls}
                    </span>
                  </div>
                  {tx.attachmentUrls && (
                    <a
                      href={tx.attachmentUrls.split(',')[0].trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-teal-50 text-teal-800 font-semibold text-[11px] flex items-center gap-1 flex-shrink-0 transition"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>{t.editTxOpenBtn}</span>
                    </a>
                  )}
                </div>
              )}

              {/* Action Buttons: Scan Kamera (Direct Camera App), Upload Nota Galeri (Gallery -> FairScan Deskew), Pilih File (Direct File Manager), Link Drive */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleCameraCapture}
                />
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="px-3 py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-2xs"
                >
                  <Camera className="w-3.5 h-3.5 text-teal-300 flex-shrink-0" />
                  <span>{t.editTxScanCameraBtn}</span>
                </button>

                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleCameraCapture}
                />
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="px-3 py-2.5 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-2xs"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-white flex-shrink-0" />
                  <span>{t.editTxUploadGalleryBtn}</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="application/pdf,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-2xs"
                >
                  <Paperclip className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                  <span>{t.editTxPickFileBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDriveLinkInput(prev => !prev)}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                  <span>{showDriveLinkInput ? t.editTxDriveLinkCloseBtn : t.editTxDriveLinkBtn}</span>
                </button>
              </div>

              {/* Optional Google Drive URL Input */}
              {showDriveLinkInput && (
                <div className="pt-1 space-y-1">
                  <label className="text-[11px] font-semibold text-slate-700 block">
                    {t.editTxDriveLinkLabel}
                  </label>
                  <input
                    type="url"
                    value={attachmentUrlInput}
                    onChange={e => setAttachmentUrlInput(e.target.value)}
                    placeholder="https://drive.google.com/file/d/.../view"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 outline-none focus:border-[#0F9E8E]"
                  />
                </div>
              )}

              {/* Newly Selected / Scanned Files List */}
              {newFiles.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-teal-200/70">
                  <span className="text-[11px] font-bold text-teal-900 block">
                    {t('editTxNewFilesReady', { count: newFiles.length })}
                  </span>
                  {newFiles.map((f, idx) => (
                    <div
                      key={idx}
                      className="bg-white p-2 rounded-lg border border-teal-300 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-teal-50 text-teal-700 font-mono flex-shrink-0">
                          {t.editTxNewBadge}
                        </span>
                        <span className="font-mono text-xs text-slate-800 truncate">{f.name}</span>
                        <span className="text-[10px] text-slate-400 flex-shrink-0">({f.size})</span>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {f.previewUrl && (
                          <a
                            href={f.previewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                            title={t.editTxPreviewTitle}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setNewFiles(prev => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                          title={t.editTxRemoveFileTitle}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Core Transaction Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label htmlFor="etm-project" className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t.projectCode} (PROJECT_SITE_ID)</span>
                </label>
                <select
                  id="etm-project"
                  value={projectCode}
                  onChange={e => setProjectCode(e.target.value.toUpperCase())}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white font-mono font-bold text-xs"
                >
                  {projectOptions.map(code => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="etm-date" className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t.editTxDateLabel}</span>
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
                  <span>{tx.flow === 'OUT' ? t.editTxAmountDppLabel : t.editTxAmountInLabel}</span>
                </label>
                <input
                  id="etm-amount"
                  type="text"
                  inputMode="numeric"
                  required
                  value={amount}
                  onChange={e => {
                    setAmount(e.target.value);
                    if (errors.amount) setErrors(p => ({ ...p, amount: '' }));
                  }}
                  aria-invalid={!!errors.amount}
                  placeholder={t.editTxAmountPlaceholder}
                  className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white font-mono font-bold ${errors.amount ? 'border-rose-500' : 'border-slate-300'}`}
                />
                {errors.amount && <p role="alert" className="text-rose-600 text-[11px] mt-1">{errors.amount}</p>}
              </div>

              {willUpdateVoucher && previewVoucherNo !== tx.voucherNo && (
                <div className="sm:col-span-3 px-3 py-2 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-between gap-2 text-[11px] text-teal-900">
                  <span className="font-semibold">VOUCHER_NO otomatis disesuaikan dengan Proyek & Tanggal:</span>
                  <span className="font-mono font-bold text-[#00204A]">
                    {tx.voucherNo || '—'} → {previewVoucherNo}
                  </span>
                </div>
              )}

              <div className="sm:col-span-3">
                <label htmlFor="etm-vendor" className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                  <Building className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t.editTxVendorLabel}</span>
                </label>
                <input
                  id="etm-vendor"
                  type="text"
                  required
                  value={vendor}
                  onChange={e => { setVendor(e.target.value); if (errors.vendor) setErrors(p => ({ ...p, vendor: '' })); }}
                  aria-invalid={!!errors.vendor}
                  placeholder={t.editTxVendorPlaceholder}
                  className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white ${errors.vendor ? 'border-rose-500' : 'border-slate-300'}`}
                />
                {errors.vendor && <p role="alert" className="text-rose-600 text-[11px] mt-1">{errors.vendor}</p>}
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="etm-desc" className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t.editTxDescLabel}</span>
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
                  <span>{t.editTxCategoryLabel}</span>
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
                  <span>{t.editTxInvNoLabel}</span>
                </label>
                <input
                  type="text"
                  value={invNo}
                  onChange={e => setInvNo(e.target.value)}
                  placeholder={t.editTxInvNoPlaceholder}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 outline-none focus:border-teal-600 focus:bg-white font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>{t.editTxPicLabel}</span>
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
                  <span>{t.editTxDeptLabel}</span>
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
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-[#00204A]">
                    <Receipt className="w-4 h-4 text-teal-700" />
                    <span>{t.editTxTaxTitle}</span>
                  </div>
                  <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-700 font-bold">
                    {t.editTxDppTag} {formatRupiah(currentDpp)}
                  </span>
                </div>

                {/* VAT & WHT Checkboxes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* VAT Checkbox */}
                  <div className={`p-2.5 rounded-lg border transition ${hasPpnFlag ? 'bg-white border-teal-400 shadow-2xs' : 'bg-white/70 border-slate-200'}`}>
                    <label className="flex items-center justify-between gap-1.5 font-semibold text-slate-800 cursor-pointer">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={hasPpnFlag}
                          onChange={e => setHasPpnFlag(e.target.checked)}
                          className="rounded accent-teal-600 w-4 h-4 cursor-pointer"
                        />
                        <span>{t.editTxVatLabel}</span>
                      </div>
                      {hasPpnFlag && (
                        <span className="font-mono font-bold text-emerald-700 text-xs">
                          + {formatRupiah(calcPpn)}
                        </span>
                      )}
                    </label>
                  </div>

                  {/* WHT Checkboxes — memilih satu pasal PPh langsung mengaktifkan pasal & tarif tersebut */}
                  <div className={`p-2.5 rounded-lg border transition ${hasWhtFlag ? 'bg-white border-teal-400 shadow-2xs' : 'bg-white/70 border-slate-200'}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-800 text-[11px] mr-0.5">{t.editTxWhtLabel}:</span>
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer bg-white px-2 py-1 rounded-md border border-slate-200">
                        <input
                          type="checkbox"
                          checked={whtPph23}
                          onChange={e => {
                            const checked = e.target.checked;
                            setWhtPph23(checked);
                            if (checked) {
                              setWhtPph21(false);
                              setWhtPph42(false);
                            }
                          }}
                          className="rounded accent-teal-600 w-3.5 h-3.5 cursor-pointer"
                        />
                        <span>PPh 23 ({tanpaNpwp ? '4%' : '2%'})</span>
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer bg-white px-2 py-1 rounded-md border border-slate-200">
                        <input
                          type="checkbox"
                          checked={whtPph21}
                          onChange={e => {
                            const checked = e.target.checked;
                            setWhtPph21(checked);
                            if (checked) {
                              setWhtPph23(false);
                              setWhtPph42(false);
                            }
                          }}
                          className="rounded accent-teal-600 w-3.5 h-3.5 cursor-pointer"
                        />
                        <span>PPh 21 ({tanpaNpwp ? '5%' : '2.5%'})</span>
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer bg-white px-2 py-1 rounded-md border border-slate-200">
                        <input
                          type="checkbox"
                          checked={whtPph42}
                          onChange={e => {
                            const checked = e.target.checked;
                            setWhtPph42(checked);
                            if (checked) {
                              setWhtPph23(false);
                              setWhtPph21(false);
                            }
                          }}
                          className="rounded accent-teal-600 w-3.5 h-3.5 cursor-pointer"
                        />
                        <span>PPh 4(2) ({tanpaNpwp ? '20%' : '10%'})</span>
                      </label>
                    </div>

                    {hasWhtFlag && (
                      <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[10px] text-slate-500">
                          {t('editTxWhtDeduction', { rate: effectiveWhtRate })} — {whtType}
                        </span>
                        <span className="font-mono font-bold text-rose-700 text-xs">
                          - {formatRupiah(calcWht)}
                        </span>
                      </div>
                    )}

                    {/* v3.17.16: optional smaller PPh base — only meaningful when a PPh is on */}
                    {hasWhtFlag && (
                      <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex flex-col gap-1">
                        <label className="flex items-center gap-2">
                          <span className="text-[10px] text-slate-500">{t.whtBaseLabel}</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={whtBaseText}
                            onChange={e => setWhtBaseText(e.target.value)}
                            placeholder={t.whtBasePlaceholder}
                            className={`flex-1 min-w-0 bg-white border rounded-md px-2 py-1 text-slate-800 font-mono text-[11px] focus:outline-none ${whtBaseExceeds ? 'border-red-400 focus:border-red-500' : 'border-slate-200 focus:border-teal-500'}`}
                          />
                        </label>
                        {whtBaseExceeds && (
                          <span className="text-red-600 font-semibold text-[10px]">{t.whtBaseExceeds}</span>
                        )}
                        {whtBaseVal > 0 && !whtBaseExceeds && (
                          <span className="text-[10px] text-slate-500">
                            PPh = {formatRupiah(whtBaseVal)} × {effectiveWhtRate}% = {formatRupiah(calcWht)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* No NPWP, Vendor NPWP & Bank Charge */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition ${hasWhtFlag ? 'bg-white border-slate-200 text-amber-900' : 'bg-slate-100 border-slate-200 text-slate-400 opacity-60 cursor-not-allowed'}`}>
                    <input
                      type="checkbox"
                      checked={tanpaNpwp}
                      disabled={!hasWhtFlag}
                      onChange={e => setTanpaNpwp(e.target.checked)}
                      className="rounded accent-amber-600 w-3.5 h-3.5"
                    />
                    <span className="font-semibold text-[11px]">{t.editTxNoNpwpLabel}</span>
                  </label>

                  <input
                    type="text"
                    disabled={tanpaNpwp}
                    value={vendorNpwp}
                    onChange={e => setVendorNpwp(e.target.value)}
                    placeholder={t.editTxNpwpPlaceholder}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 outline-none focus:border-teal-600 font-mono text-xs disabled:opacity-50"
                  />

                  <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={bankCharge}
                      onChange={e => setBankCharge(e.target.value)}
                      placeholder={t.editTxBankChargePlaceholder}
                      className="w-full text-slate-800 outline-none font-mono text-xs"
                    />
                  </div>
                </div>

                {(hasPpnFlag || hasWhtFlag || calcBankCharge > 0) && (
                  <div className="p-2.5 bg-white border border-teal-200 rounded-lg flex items-center justify-between">
                    <span className="text-xs font-bold text-[#00204A]">{t.editTxNetLabel}</span>
                    <span className="text-xs font-bold font-mono text-[#00204A] bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                      {formatRupiah(netVoucherAmount)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Modal Footer Actions */}
            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="btn-tactile px-4 py-2.5 bg-[#0F9E8E] hover:bg-[#0C8678] disabled:opacity-60 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>{t.editTxSavingBtn}</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>{t.editTxSaveBtn}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </AnimatedModalCard>
      </AnimatedModalBackdrop>

      {/* Camera / Receipt Scanner Modal for Edit Transaction */}
      <ReceiptScannerModal
        isOpen={showScannerModal}
        initialFile={scannerInitialFile}
        onClose={() => {
          setShowScannerModal(false);
          setScannerInitialFile(null);
        }}
        onAttachFile={attached => {
          setNewFiles(prev => [...prev, attached]);
          setScannerInitialFile(null);
        }}
        transactionContext={{
          vendor,
          projectCode: nextProj,
          date,
          voucherNo: previewVoucherNo,
          pettyCashNo: previewVoucherNo,
          description,
          amount: currentDpp
        }}
      />
    </>
  );
};

