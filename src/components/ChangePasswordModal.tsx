import React, { useState, useEffect } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  X,
  Shield,
  FileSpreadsheet,
  Check,
  RefreshCw
} from 'lucide-react';
import { UserProfile } from '../types';
import { changeUserPassword } from '../services/passwordService';
import { useLanguage } from '../utils/i18n';
import { AnimatedModalShell } from './MotionPrimitives';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  onSuccessToast?: (msg: string) => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onSuccessToast
}) => {
  const { language } = useLanguage();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Calculate password strength
  const getStrength = (pass: string) => {
    if (!pass) return { score: 0, label: '', color: 'bg-slate-200' };
    let score = 0;
    if (pass.length >= 6) score += 1;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;

    if (score <= 1) return { score: 20, label: 'Sangat Lemah', color: 'bg-rose-500' };
    if (score <= 2) return { score: 40, label: 'Lemah', color: 'bg-amber-500' };
    if (score <= 4) return { score: 75, label: 'Sedang', color: 'bg-teal-500' };
    return { score: 100, label: 'Kuat & Aman', color: 'bg-emerald-500' };
  };

  const strength = getStrength(newPassword);
  const isMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!currentPassword) {
      setErrorMsg('Mohon masukkan kata sandi saat ini.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setIsLoading(true);

    try {
      const res = await changeUserPassword(
        currentUser.email,
        currentPassword,
        newPassword,
        {
          name: currentUser.name,
          role: currentUser.role,
          assignedProject: currentUser.assignedProject
        }
      );

      setIsLoading(false);

      if (res.success) {
        setSuccessMsg(res.message);
        if (onSuccessToast) {
          onSuccessToast('Kata sandi berhasil diperbarui!');
        }
        setTimeout(() => {
          onClose();
          // Reset fields
          setCurrentPassword('');
          setNewPassword('');
          setConfirmPassword('');
          setSuccessMsg(null);
        }, 1500);
      } else {
        setErrorMsg(res.message);
      }
    } catch (err: any) {
      setIsLoading(false);
      setErrorMsg(err.message || 'Terjadi kesalahan sistem saat memperbarui sandi.');
    }
  };

  // v3.11.0: ESC key to close modal
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  return (
    <AnimatedModalShell
      isOpen={isOpen}
      modalKey="change-password-modal"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      cardClassName="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col relative"
      onBackdropClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#00204A] to-[#003B7A] px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <Lock className="w-4 h-4 text-teal-300" />
            </div>
            <div>
              <h3 className="font-bold text-sm leading-tight">
                {language === 'zh' ? '修改密码' : language === 'en' ? 'Change Password' : 'Ganti Kata Sandi'}
              </h3>
              <p className="text-[11px] text-teal-200/80">
                {language === 'zh' ? '更新您的账户安全凭证' : language === 'en' ? 'Update your account security credentials' : 'Perbarui kata sandi akun sistem GATE'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* User Card Summary */}
        <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#00204A] truncate">{currentUser.name}</p>
            <p className="text-[11px] text-slate-500 truncate">{currentUser.email}</p>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-mono text-[10px] font-semibold">
              {currentUser.role.replace(/_/g, ' ')}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-teal-100 text-teal-800 font-mono text-[10px] font-bold">
              {currentUser.assignedProject}
            </span>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2 text-rose-700 animate-in fade-in">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-600" />
              <span className="text-[11px] font-medium leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2 text-emerald-800 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-600" />
              <span className="text-[11px] font-medium leading-relaxed">{successMsg}</span>
            </div>
          )}

          {/* Current Password */}
          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Kata Sandi Saat Ini <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                placeholder="Masukkan kata sandi saat ini"
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-600 focus:bg-white pr-9 transition"
              />
              <button
                type="button"
                onClick={() => setShowCurrent(!showCurrent)}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
              >
                {showCurrent ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              {/* v3.12.3: dual-alias dihapus. Hanya satu default per role.
                  Tampilkan sesuai email yang sedang login. */}
              {String(currentUser?.email || '').toLowerCase() === 'finance.geotekindo@gmail.com' ? (
                <>Kata sandi default awal super admin adalah <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-slate-600">1sampai8</code>.</>
              ) : (
                <>Kata sandi default awal adalah <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-slate-600">GEOTEKINDO!</code>.</>
              )}
            </p>
          </div>

          {/* New Password */}
          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Kata Sandi Baru <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                required
                minLength={6}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-600 focus:bg-white pr-9 transition"
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
              >
                {showNew ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Strength Meter */}
            {newPassword.length > 0 && (
              <div className="mt-1.5 space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-500 font-medium">Kekuatan Sandi:</span>
                  <span className="font-bold text-slate-700">{strength.label}</span>
                </div>
                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${strength.color}`}
                    style={{ width: `${strength.score}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Confirm Password */}
          <div>
            <label className="font-semibold text-slate-700 flex items-center justify-between mb-1">
              <span>Konfirmasi Kata Sandi Baru <span className="text-rose-500">*</span></span>
              {isMatch && (
                <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                  <Check className="w-3 h-3" /> Cocok
                </span>
              )}
            </label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Ketik ulang kata sandi baru"
                required
                className={`w-full bg-slate-50 border rounded-xl px-3 py-2 text-xs text-slate-800 outline-none pr-9 transition ${
                  confirmPassword && !isMatch
                    ? 'border-rose-300 focus:border-rose-500 bg-rose-50/30'
                    : 'border-slate-300 focus:border-teal-600 focus:bg-white'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
              >
                {showConfirm ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Google Sheets Sync Badge */}
          <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl flex items-center gap-2 text-teal-900">
            <FileSpreadsheet className="w-4 h-4 text-teal-700 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold leading-tight">Otomatis Terhubung ke Google Sheet</p>
              <p className="text-[10px] text-teal-700/90 leading-tight">
                Data perubahan sandi otomatis diperbarui di Tab <span className="font-mono font-bold">Users</span> pada Spreadsheet GATE.
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition text-center"
            >
              Batal
            </button>

            <button
              type="submit"
              disabled={isLoading || !isMatch || newPassword.length < 6}
              className="btn-tactile w-full sm:w-auto px-4 py-2 rounded-xl bg-[#00204A] hover:bg-[#002B7F] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs text-center"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Menyimpan ke Cloud...</span>
                </>
              ) : (
                <>
                  <Shield className="w-3.5 h-3.5 text-teal-300" />
                  <span>Simpan Kata Sandi</span>
                </>
              )}
            </button>
          </div>
        </form>
    </AnimatedModalShell>
  );
};
