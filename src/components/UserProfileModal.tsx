import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  User,
  Mail,
  Shield,
  Briefcase,
  Layers,
  Key,
  CheckCircle,
  Eye,
  EyeOff,
  RefreshCw,
  FolderOpen,
  Camera,
  Globe,
  Upload,
  Phone
} from 'lucide-react';
import { UserProfile } from '../types';
import {
  getUserPassword,
  saveUserPasswordLocally,
  syncPasswordToGoogleSheet,
  updateUserProfileInGoogleSheet,
  upsertManagedUser,
  cleanProjectCode,
  changePasswordViaWebhook,
  getWebhookEndpoint
} from '../services/passwordService';
import { storeLocalSession } from '../services/sessionService';
import { compressAvatarImage } from '../utils/imageCompressor';
import { useTranslation } from '../utils/i18n';
import { AnimatedModalShell } from './MotionPrimitives';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  showToast: (msg: string, type: 'ok' | 'err' | 'info') => void;
  onPasswordChanged?: () => void;
  onUserUpdated?: (user: UserProfile) => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  showToast,
  onPasswordChanged,
  onUserUpdated
}) => {
  const { language, setLanguage } = useTranslation();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [profilePicture, setProfilePicture] = useState(currentUser.profilePicture || '');
  const [preferredLanguage, setPreferredLanguage] = useState<'id' | 'en' | 'zh'>(currentUser.preferredLanguage || 'id');
  const [position, setPosition] = useState(currentUser.position || '');
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentSavedPassword = getUserPassword(currentUser.email);

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'ADMIN':
        return 'Super Admin (Administrator Utama)';
      case 'SITE_MANAGER':
      case 'APPROVER_L1':
        return 'Site Manager';
      case 'PROJECT_MANAGER':
      case 'APPROVER_L2':
        return 'Project Manager';
      case 'MAKER':
        return 'Maker / Drafter Operasional';
      case 'VIEWER':
        return 'Viewer (Peninjau / Read-Only)';
      default:
        return role;
    }
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const compressed = await compressAvatarImage(file, 128, 0.75);
      setProfilePicture(compressed);
      showToast('Foto profil berhasil diunggah & dikompres!', 'ok');
    } catch (err: any) {
      showToast(`Gagal memproses gambar: ${err.message || 'Format tidak didukung'}`, 'err');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveProfileAndPass = async (e: React.FormEvent) => {
    e.preventDefault();

    const wantsPasswordChange = newPassword.trim().length > 0;
    if (wantsPasswordChange) {
      if (newPassword.length < 6) {
        showToast('Kata sandi baru minimal 6 karakter', 'err');
        return;
      }
      if (newPassword !== confirmPassword) {
        showToast('Konfirmasi kata sandi tidak cocok', 'err');
        return;
      }
      // [GATE default-reset] Jika webhook dikonfigurasi, pakai flow
      // changePasswordViaWebhook (server-side, sinkron ke sheet) — butuh
      // currentPassword sebagai bukti identitas.
      const { url: webhookUrl } = getWebhookEndpoint();
      if (webhookUrl) {
        if (!currentPassword) {
          showToast('Mohon masukkan kata sandi saat ini untuk verifikasi.', 'err');
          return;
        }
        if (currentPassword === newPassword) {
          showToast('Kata sandi baru tidak boleh sama dengan kata sandi saat ini.', 'err');
          return;
        }
      }
    }

    setIsSaving(true);
    try {
      const updatedUser: UserProfile = {
        ...currentUser,
        assignedProject: cleanProjectCode(currentUser.assignedProject, currentUser.email),
        profilePicture: profilePicture.trim() || undefined,
        preferredLanguage,
        position: position.trim() || undefined,
        phone: phone.trim() || undefined
      };

      // 1. Ganti password via webhook (jika dikonfigurasi) ATAU fallback lokal.
      //    Webhook path otomatis update local cache & sheet; lokal path pakai
      //    updateUserProfileInGoogleSheet di bawah.
      const { url: webhookUrl } = getWebhookEndpoint();
      if (wantsPasswordChange && webhookUrl) {
        const pwdRes = await changePasswordViaWebhook(
          currentUser.email,
          currentPassword.trim(),
          newPassword.trim()
        );
        if (!pwdRes.success) {
          showToast(pwdRes.message || 'Gagal memperbarui kata sandi.', 'err');
          return;
        }
        if (pwdRes.token && pwdRes.sessionId) {
          storeLocalSession({
            email: currentUser.email.trim().toLowerCase(),
            token: pwdRes.token,
            sessionId: pwdRes.sessionId,
            savedAt: new Date().toISOString()
          });
        }
        showToast('Kata sandi berhasil diperbarui & disinkronkan ke Google Sheet.', 'ok');
      } else {
        // Fallback lokal — sync via OAuth (tidak butuh currentPassword).
        if (wantsPasswordChange) {
          saveUserPasswordLocally(currentUser.email, newPassword.trim());
        }
        // 2. Sync ke Google Sheets via OAuth (untuk profile fields + password).
        const res = await updateUserProfileInGoogleSheet(currentUser.email, {
          ...updatedUser,
          newPassword: newPassword.trim() || undefined
        });
        if (res.success) {
          showToast(res.message, 'ok');
        } else {
          showToast(`Tersimpan di aplikasi. (${res.message})`, 'info');
        }
      }

      upsertManagedUser(updatedUser);
      if (preferredLanguage && preferredLanguage !== language) {
        setLanguage(preferredLanguage);
      }

      if (onUserUpdated) onUserUpdated(updatedUser);
      if (onPasswordChanged) onPasswordChanged();

      setNewPassword('');
      setConfirmPassword('');
      setCurrentPassword('');
      onClose();
    } catch (err: any) {
      showToast(`Gagal memperbarui profil: ${err.message}`, 'err');
    } finally {
      setIsSaving(false);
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
      modalKey="user-profile-modal"
      backdropClassName="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      cardClassName="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col"
      onBackdropClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#00204A] via-[#002B7F] to-[#00204A] text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative group/avatar">
              {profilePicture ? (
                <img
                  src={profilePicture}
                  alt={currentUser.name}
                  className="w-11 h-11 rounded-xl object-cover border-2 border-teal-400/80 shadow-xs"
                />
              ) : (
                <div className="w-11 h-11 rounded-xl bg-teal-500/20 border border-teal-400/40 text-teal-300 font-bold text-sm flex items-center justify-center shadow-xs">
                  {currentUser.initials || currentUser.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-1 -right-1 p-1 bg-white hover:bg-teal-50 border border-slate-200 text-teal-700 rounded-full shadow-xs transition"
                title="Ganti Foto Profil"
              >
                <Camera className="w-3 h-3" />
              </button>
            </div>
            <div>
              <h3 className="font-bold text-base">{currentUser.name}</h3>
              <p className="text-[11px] text-teal-200 truncate">{currentUser.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition"
            aria-label="Tutup profil"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSaveProfileAndPass} className="p-5 sm:p-6 space-y-4 text-xs overflow-y-auto max-h-[80vh]">
          {/* Identity Info Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="font-bold text-xs text-[#00204A] flex items-center gap-2">
              <User className="w-4 h-4 text-teal-600" />
              <span>Informasi Akun Personel</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
              <div className="space-y-0.5">
                <span className="text-slate-400 block font-medium">Email Terdaftar</span>
                <span className="font-bold text-slate-800 font-mono block truncate">
                  {currentUser.email}
                </span>
              </div>

              <div className="space-y-0.5">
                <span className="text-slate-400 block font-medium">Peran / Hak Akses</span>
                <span className="font-bold text-purple-900 block truncate">
                  {getRoleLabel(currentUser.role)}
                </span>
              </div>

              <div className="space-y-0.5">
                <span className="text-slate-400 block font-medium">Departemen</span>
                <span className="font-bold text-slate-800 block truncate">
                  {currentUser.department || 'Operasional Lapangan'}
                </span>
              </div>

              <div className="space-y-0.5">
                <span className="text-slate-400 block font-medium">Proyek Penugasan</span>
                <span className="font-bold text-teal-800 font-mono block truncate">
                  {currentUser.assignedProject || 'ALL'}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-teal-600" />
                <span>Google Drive &amp; Spreadsheet</span>
              </span>
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <CheckCircle className="w-3 h-3 text-emerald-600" />
                <span>Auto-Sync Aktif</span>
              </span>
            </div>
          </div>

          {/* Photo & Language Settings */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
            <h4 className="font-bold text-xs text-[#00204A] flex items-center gap-2">
              <Camera className="w-4 h-4 text-teal-600" />
              <span>Foto Profil &amp; Pilihan Bahasa</span>
            </h4>

            {/* Avatar Upload Field */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-700 block">Foto Profil</label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition shadow-2xs"
                >
                  <Upload className="w-3.5 h-3.5 text-teal-600" />
                  <span>{isUploading ? 'Memproses...' : 'Upload Foto Baru'}</span>
                </button>
                {profilePicture && (
                  <button
                    type="button"
                    onClick={() => setProfilePicture('')}
                    className="px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg text-xs"
                  >
                    Hapus
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarFile}
                className="hidden"
              />
              <input
                type="text"
                value={profilePicture}
                onChange={e => setProfilePicture(e.target.value)}
                placeholder="Atau masukkan tautan URL foto Google Drive / web..."
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-[11px] text-slate-700 outline-none focus:border-teal-500"
              />
            </div>

            {/* Preferred Language & Position */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Bahasa Pilihan (Preferred Language)
                </label>
                <select
                  value={preferredLanguage}
                  onChange={e => setPreferredLanguage(e.target.value as 'id' | 'en' | 'zh')}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-teal-500 font-medium"
                >
                  <option value="id">🇮🇩 Bahasa Indonesia (ID)</option>
                  <option value="en">🇬🇧 English (EN)</option>
                  <option value="zh">🇨🇳 中文 - Mandarin (ZH)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Posisi / Jabatan
                </label>
                <input
                  type="text"
                  value={position}
                  onChange={e => setPosition(e.target.value)}
                  placeholder="Contoh: Site Commercial Lead"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                No. WhatsApp / HP
              </label>
              <input
                type="text"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="Contoh: 08123456789"
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-teal-500"
              />
            </div>
          </div>

          {/* Change Password Form (Optional) */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-xs text-[#00204A] flex items-center gap-2">
                <Key className="w-4 h-4 text-teal-600" />
                <span>Ganti Kata Sandi (Kosongkan jika tidak diubah)</span>
              </h4>
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-[11px] text-teal-700 hover:text-teal-800 flex items-center gap-1"
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPassword ? 'Sembunyikan' : 'Lihat'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Kata Sandi Saat Ini
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  placeholder="Wajib diisi jika ganti sandi (webhook)"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Kata Sandi Baru
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Konfirmasi Sandi Baru
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition font-mono"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition text-center"
            >
              {language === 'zh' ? '取消' : language === 'en' ? 'Cancel' : 'Batal'}
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="btn-tactile w-full sm:w-auto px-4 py-2 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50 text-center"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>{language === 'zh' ? '正在同步到表格...' : language === 'en' ? 'Syncing to Sheet...' : 'Menyinkronkan ke Sheet...'}</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-3.5 h-3.5 text-teal-300" />
                  <span>{language === 'zh' ? '保存并同步到表格' : language === 'en' ? 'Save & Sync to Sheet' : 'Simpan & Sinkron ke Sheet'}</span>
                </>
              )}
            </button>
          </div>
        </form>
    </AnimatedModalShell>
  );
};
