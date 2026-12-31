import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  UserPlus,
  Key,
  Shield,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  ExternalLink,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  Lock,
  Building,
  Check,
  X,
  Sparkles,
  LogIn,
  Camera,
  Globe,
  Upload,
  User,
  Layers,
  Copy
} from 'lucide-react';
import { UserProfile, AppRole } from '../types';
import {
  getManagedUsers,
  upsertManagedUser,
  deleteManagedUser,
  getUserPassword,
  saveUserPasswordLocally,
  syncAllUsersToGoogleSheet,
  fetchUsersFromGoogleSheet,
  syncPasswordToGoogleSheet,
  updateUserProfileInGoogleSheet,
  updateUserProfileViaWebhook,
  cleanProjectCode
} from '../services/passwordService';
import { compressAvatarImage } from '../utils/imageCompressor';
import { CONTAINER_SPREADSHEET_ID } from '../services/sheetInspector';
import { useLanguage } from '../utils/i18n';
import { AnimatePresence } from 'framer-motion';
import { AnimatedModalBackdrop, AnimatedModalCard } from './MotionPrimitives';
// ---- v3.16.4 Phase 1 MVP: project scoping (surfaces 5 & 8) ----
import { ProjectAssignmentModal } from './ProjectAssignmentModal';
import {
  SUPER_ADMIN_EMAIL,
  ScopingProject,
  parseAssignedProjectList,
  joinAssignedProjectList,
  persistProjectAccessViaWebhook
} from '../services/projectScopingService';

interface UserManagementDashboardProps {
  currentUser: UserProfile;
  googleToken?: string | null;
  onSwitchUser?: (user: UserProfile) => void;
  onUserUpdated?: (user: UserProfile) => void;
  showToast: (msg: string, type: 'ok' | 'err' | 'info') => void;
  // ---- v3.16.4 Phase 1 MVP: project scoping ----
  // Both props are OPTIONAL and flag-gated: absent/false = v3.16.3 baseline
  // behavior, zero new DOM nodes (additivity contract).
  projectScopingEnabled?: boolean;
  scopingProjects?: ScopingProject[];
}

export const UserManagementDashboard: React.FC<UserManagementDashboardProps> = ({
  currentUser,
  googleToken,
  onSwitchUser,
  onUserUpdated,
  showToast,
  projectScopingEnabled,
  scopingProjects
}) => {
  const { t } = useLanguage();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [detectedTab, setDetectedTab] = useState<string>('Users');
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [isFetchingSheet, setIsFetchingSheet] = useState(false);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});

  // Add / Edit Modal State
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [formEmail, setFormEmail] = useState('');
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState<AppRole>('VIEWER');
  const [formDept, setFormDept] = useState('');
  const [formProject, setFormProject] = useState('ALL');
  const [formPassword, setFormPassword] = useState('');
  const [formProfilePicture, setFormProfilePicture] = useState('');
  const [formLanguage, setFormLanguage] = useState<'id' | 'en' | 'zh'>('id');
  const [formPosition, setFormPosition] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formCustomFields, setFormCustomFields] = useState<Record<string, string>>({});
  const [newCustomKey, setNewCustomKey] = useState('');
  const [newCustomVal, setNewCustomVal] = useState('');
  const [showAddCustomField, setShowAddCustomField] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Password Reset Modal State
  const [resetModalUser, setResetModalUser] = useState<UserProfile | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  // ---- v3.16.4 Phase 1 MVP: project scoping ----
  // Surface 5: Project Access column + assignment modal (Admin-or-above).
  const [assignmentUser, setAssignmentUser] = useState<UserProfile | null>(null);

  // Derived scoping predicates — ALL flag-gated. When projectScopingEnabled is
  // false/absent, scopingOn=false → projectMode=false → every gated surface
  // below renders nothing and handleOpenAdd/handleSaveUser run the baseline
  // path byte-for-byte (additivity contract).
  const scopingOn = !!projectScopingEnabled;
  const scopingProjectsList: ScopingProject[] = scopingProjects || [];
  const scopingNormEmail = (currentUser?.email || '').trim().toLowerCase();
  const scopingIsAdminOrAbove = currentUser.role === 'ADMIN';
  const scopingPaCode = (currentUser.assignedProject || '').trim().toUpperCase();
  const scopingIsProjectAdmin =
    scopingOn &&
    currentUser.role === 'ADMIN' &&
    scopingNormEmail !== SUPER_ADMIN_EMAIL.toLowerCase() &&
    scopingPaCode !== '' &&
    scopingPaCode !== 'ALL';
  // Surface 8: Project Admin creating a NEW user gets the scoped create flow.
  const projectMode = scopingOn && scopingIsProjectAdmin && !editingEmail;

  // Surface 8 helper: 12-char temporary password, safe alphabet (no 0/O/1/l/I).
  const generateTemporaryPassword = () => {
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%';
    let out = '';
    for (let i = 0; i < 12; i++) {
      out += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return out;
  };

  const handleCopyFormPassword = async () => {
    try {
      await navigator.clipboard.writeText(formPassword);
      showToast(t('passwordCopied'), 'ok');
    } catch {
      showToast('Clipboard tidak tersedia — salin manual dari field.', 'err');
    }
  };

  // v3.11.0: ESC key to close modals
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showUserModal) {
          setShowUserModal(false);
          setShowFormPassword(false);
        } else if (resetModalUser) {
          setResetModalUser(null);
          setShowResetPassword(false);
        }
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [showUserModal, resetModalUser]);

  useEffect(() => {
    loadUsers();
    // Auto-fetch from Google Sheet on mount / token change
    handleFetchFromSheet(true);

    const handleUsersUpdated = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        setUsers([...e.detail]);
      } else {
        loadUsers();
      }
    };
    window.addEventListener('gate_users_updated', handleUsersUpdated);
    return () => {
      window.removeEventListener('gate_users_updated', handleUsersUpdated);
    };
  }, [googleToken]);

  const loadUsers = () => {
    const list = getManagedUsers();
    setUsers([...list]);
  };

  const toggleShowPassword = (email: string) => {
    setVisiblePasswords(prev => ({ ...prev, [email]: !prev[email] }));
  };

  const handleOpenAdd = () => {
    setEditingEmail(null);
    setFormEmail('');
    setFormName('');
    setFormRole('VIEWER');
    setFormDept('DEMO & SHOWCASE');
    setFormProject('ALL');
    // [GATE default-reset v3.12.3] Default password user baru adalah
    // 'GEOTEKINDO!'. Super admin 'finance.geotekindo@gmail.com'
    // ditentukan di resetAllPasswords() (webhook.gs) dengan password
    // '1sampai8'. Saat user pertama kali login, server memaksa ganti
    // sandi jika flag must_change_password = TRUE.
    setFormPassword('GEOTEKINDO!');
    setFormProfilePicture('');
    setFormLanguage('id');
    setFormPosition('');
    setFormPhone('');
    setFormCustomFields({});
    setShowAddCustomField(false);
    setShowFormPassword(false);
    // ---- v3.16.4 Phase 1 (surface 8): projectMode presets ----
    // Project Admin creating a new user starts scoped to their own project:
    // locked project, MAKER default role, auto-generated temporary password.
    // Flag OFF → scopingIsProjectAdmin=false → baseline defaults untouched.
    if (scopingOn && scopingIsProjectAdmin) {
      setFormProject(currentUser.assignedProject || 'ALL');
      setFormRole('MAKER');
      setFormPassword(generateTemporaryPassword());
      setShowFormPassword(true);
    }
    setShowUserModal(true);
  };

  const handleOpenEdit = (u: UserProfile) => {
    setEditingEmail(u.email);
    setFormEmail(u.email);
    setFormName(u.name);
    setFormRole(u.role);
    setFormDept(u.department || '');
    setFormProject(u.assignedProject || 'ALL');
    setFormPassword('');
    setFormProfilePicture(u.profilePicture || '');
    setFormLanguage(u.preferredLanguage || 'id');
    setFormPosition(u.position || '');
    setFormPhone(u.phone || '');
    setFormCustomFields(u.customFields ? { ...u.customFields } : {});
    setShowAddCustomField(false);
    setShowFormPassword(false);
    setShowUserModal(true);
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingImage(true);
    try {
      const compressedDataUrl = await compressAvatarImage(file, 128, 0.75);
      setFormProfilePicture(compressedDataUrl);
      showToast('Foto profil berhasil diproses & dikompres!', 'ok');
    } catch (err: any) {
      showToast(t('umImgProcessFail') + (err?.message ? `: ${err.message}` : ''), 'err');
    } finally {
      setIsProcessingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formEmail.trim() || !formName.trim()) {
      showToast(t('umEmailNameRequired'), 'err');
      return;
    }

    const normEmail = formEmail.trim().toLowerCase();

    // ---- v3.16.4 Phase 1 (surface 8): email uniqueness guard ----
    // GATED to projectMode so OFF-state behavior stays byte-identical.
    // projectMode already implies !editingEmail (new user only).
    if (projectMode) {
      const emailExists = users.some(u => u.email.trim().toLowerCase() === normEmail);
      if (emailExists) {
        showToast(t('emailAlreadyExists'), 'err');
        return;
      }
    }

    const initials = formName
      .split(' ')
      .map(p => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'US';

    const cleanFormPass = formPassword.trim();
    if (cleanFormPass && cleanFormPass.length < 6) {
      showToast('Kata sandi minimal 6 karakter', 'err');
      return;
    }

    const updatedProfile: UserProfile = {
      email: normEmail,
      name: formName.trim().toUpperCase(),
      role: formRole,
      department: formDept.trim(),
      assignedProject: cleanProjectCode(formProject.trim().toUpperCase(), normEmail),
      initials,
      profilePicture: formProfilePicture.trim() || undefined,
      preferredLanguage: formLanguage,
      position: formPosition.trim() || undefined,
      phone: formPhone.trim() || undefined,
      customFields: Object.keys(formCustomFields).length > 0 ? formCustomFields : undefined
    };

    upsertManagedUser(updatedProfile, cleanFormPass || undefined);
    loadUsers();
    setShowUserModal(false);
    setShowFormPassword(false);

    if (onUserUpdated && normEmail === currentUser.email.toLowerCase()) {
      onUserUpdated(updatedProfile);
    }

    showToast(`Pengguna ${formName} berhasil disimpan secara lokal!`, 'ok');

    // [GATE default-reset] Saat membuat user BARU (bukan edit), set flag
    // must_change_password = TRUE di sheet sehingga server memaksa ganti
    // sandi pada login pertama. Saat edit user yang sudah ada: hanya ubah
    // password bila admin mengisi kolom sandi, dan reset mustChangePassword=false
    // agar user langsung bisa login dengan sandi baru tersebut.
    const isNewUser = !editingEmail;
    const sheetUpdates = {
      ...updatedProfile,
      newPassword: cleanFormPass || undefined,
      mustChangePassword:
        isNewUser && cleanFormPass.length > 0
          ? true
          : !isNewUser && cleanFormPass.length > 0
          ? false
          : undefined
    };

    // v3.14.0 P0-2: sync WEBHOOK-FIRST (aksi `update_user`, ADMIN-only,
    // divalidasi server-side). Fallback ke legacy OAuth path hanya bila
    // webhook belum dikonfigurasi.
    const wbRes = await updateUserProfileViaWebhook(normEmail, sheetUpdates, currentUser.email, {
      createIfMissing: isNewUser
    });
    if (wbRes.viaWebhook) {
      if (wbRes.success) {
        showToast(wbRes.message, 'ok');
      } else {
        showToast(`Sheet sync gagal: ${wbRes.message}`, 'err');
      }
    } else {
      // Auto-sync user profile, photo, and language to Google Sheets (legacy)
      const res = await updateUserProfileInGoogleSheet(normEmail, sheetUpdates);
      if (res.success) {
        showToast(res.message, 'ok');
      } else {
        showToast(`Sheet sync: ${res.message}`, 'info');
      }
    }
  };

  const handleDelete = (u: UserProfile) => {
    if (u.email.toLowerCase() === 'finance.geotekindo@gmail.com') {
      showToast('Super Admin utama tidak dapat dihapus!', 'err');
      return;
    }
    if (confirm(`Yakin ingin menghapus pengguna ${u.name} (${u.email})?`)) {
      deleteManagedUser(u.email);
      loadUsers();
      showToast(`Pengguna ${u.name} berhasil dihapus.`, 'info');
    }
  };

  const handleSyncAllToSheet = async () => {
    setIsSyncingSheet(true);
    try {
      const res = await syncAllUsersToGoogleSheet();
      if (res.success) {
        showToast(res.message, 'ok');
      } else {
        showToast(res.message, 'err');
      }
    } catch (e: any) {
      showToast(`Gagal sync: ${e.message}`, 'err');
    } finally {
      setIsSyncingSheet(false);
    }
  };

  const handleFetchFromSheet = async (isAuto = false) => {
    setIsFetchingSheet(true);
    try {
      const res = await fetchUsersFromGoogleSheet();
      if (res.success && res.users.length > 0) {
        setUsers([...res.users]);
        if (res.detectedTab) {
          setDetectedTab(res.detectedTab);
        }
        if (!isAuto) {
          showToast(res.message, 'ok');
        }
      } else if (!isAuto) {
        showToast(res.message, 'info');
      }
    } catch (e: any) {
      if (!isAuto) {
        showToast(`Gagal membaca sheet Users: ${e.message}`, 'err');
      }
    } finally {
      setIsFetchingSheet(false);
    }
  };

  const handleSaveResetPassword = async () => {
    if (!resetModalUser) return;
    const cleanPass = newPasswordInput.trim();
    if (!cleanPass) return;
    if (cleanPass.length < 6) {
      showToast('Kata sandi minimal 6 karakter', 'err');
      return;
    }

    setIsSavingPassword(true);
    try {
      const cleanProj = cleanProjectCode(resetModalUser.assignedProject, resetModalUser.email);
      const wbRes = await updateUserProfileViaWebhook(
        resetModalUser.email,
        {
          newPassword: cleanPass,
          mustChangePassword: false
        },
        currentUser.email,
        {
          createIfMissing: true,
          defaultProfile: {
            name: resetModalUser.name,
            role: resetModalUser.role,
            assignedProject: cleanProj
          }
        }
      );

      if (wbRes.viaWebhook) {
        if (wbRes.success) {
          saveUserPasswordLocally(resetModalUser.email, cleanPass);
          const updatedName = resetModalUser.name;
          setResetModalUser(null);
          setNewPasswordInput('');
          setShowResetPassword(false);
          loadUsers();
          showToast(`Kata sandi ${updatedName} berhasil diperbarui & disinkronkan ke Google Sheet!`, 'ok');
        } else {
          showToast(`Gagal memperbarui kata sandi di Google Sheet: ${wbRes.message}`, 'err');
        }
        return;
      }

      // Fallback legacy OAuth path hanya bila webhook belum dikonfigurasi
      const res = await syncPasswordToGoogleSheet(resetModalUser.email, cleanPass, {
        name: resetModalUser.name,
        role: resetModalUser.role,
        assignedProject: cleanProj
      });

      if (res.success) {
        saveUserPasswordLocally(resetModalUser.email, cleanPass);
        const updatedName = resetModalUser.name;
        setResetModalUser(null);
        setNewPasswordInput('');
        setShowResetPassword(false);
        loadUsers();
        showToast(`Kata sandi ${updatedName} berhasil diperbarui & disinkronkan ke Google Sheet!`, 'ok');
      } else {
        showToast(`Gagal memperbarui kata sandi di Google Sheet: ${res.message}`, 'err');
      }
    } finally {
      setIsSavingPassword(false);
    }
  };

  const getRoleBadge = (role: AppRole) => {
    switch (role) {
      case 'ADMIN':
        return (
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-200 flex items-center gap-1">
            <Shield className="w-3 h-3 text-purple-700" />
            <span>Super Admin</span>
          </span>
        );
      case 'SITE_MANAGER':
      case 'APPROVER_L1':
        return (
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-blue-100 text-blue-900 border border-blue-200 flex items-center gap-1">
            <CheckCircle className="w-3 h-3 text-blue-700" />
            <span>Site Manager</span>
          </span>
        );
      case 'PROJECT_MANAGER':
      case 'APPROVER_L2':
        return (
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-200 flex items-center gap-1">
            <CheckCircle className="w-3 h-3 text-emerald-700" />
            <span>Project Manager</span>
          </span>
        );
      case 'OPERATOR':
        return (
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-200 flex items-center gap-1">
            <Layers className="w-3 h-3 text-indigo-700" />
            <span>Operator</span>
          </span>
        );
      case 'MAKER':
        return (
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200 flex items-center gap-1">
            <Edit2 className="w-3 h-3 text-amber-700" />
            <span>Maker / Drafter</span>
          </span>
        );
      case 'VIEWER':
      default:
        return (
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-cyan-100 text-cyan-900 border border-cyan-300 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-cyan-700" />
            <span>Viewer (Demo Showcase)</span>
          </span>
        );
    }
  };

  const normCurrentEmail = (currentUser?.email || '').trim().toLowerCase();
  const isSuperAdmin =
    currentUser.role === 'ADMIN' ||
    normCurrentEmail === 'finance.geotekindo@gmail.com';
  const isSiteManager =
    currentUser.role === 'SITE_MANAGER' || currentUser.role === 'APPROVER_L1';
  const isProjectManager =
    currentUser.role === 'PROJECT_MANAGER' || currentUser.role === 'APPROVER_L2';

  // "kelola pengguna hanya bisa lihat punya dia sendiri berdasarkan email login, kecuali super admin dan Site Manager (L1) dan Project Manager (L2) bisa lihat semua"
  const canViewAllUsers = isSuperAdmin || isSiteManager || isProjectManager;
  const isRestrictedToSelf = !canViewAllUsers;

  // Filter users displayed in the table strictly by email login for non-admin/managers
  const selfUsers = users.filter(u => u.email.trim().toLowerCase() === normCurrentEmail);
  const displayedUsers = canViewAllUsers
    ? users
    : (selfUsers.length > 0 ? selfUsers : [currentUser]);

  return (
    <div className="w-full space-y-5">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#00204A] via-[#002B7F] to-[#00204A] text-white p-5 rounded-2xl shadow-md border border-slate-700/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-400 text-slate-900 uppercase tracking-wider">
              {canViewAllUsers ? t('umTitleAdmin') : t('umTitleSelf')}
            </span>
            <span className="text-xs text-teal-200 font-medium">Tab '{detectedTab}'</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
            <Users className="w-5 h-5 text-teal-400" />
            <span>
              {canViewAllUsers ? 'Kelola Pengguna' : currentUser.name}
            </span>
          </h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start md:self-auto">
          {!canViewAllUsers && (
            <button
              type="button"
              onClick={() => {
                const selfMatch = users.find(u => u.email.trim().toLowerCase() === normCurrentEmail) || currentUser;
                handleOpenEdit(selfMatch);
              }}
              className="px-4 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-900 text-xs font-bold flex items-center gap-1.5 transition shadow-sm"
            >
              <Camera className="w-3.5 h-3.5 text-slate-900" />
              <span>Edit Profil</span>
            </button>
          )}

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => handleFetchFromSheet(false)}
              disabled={isFetchingSheet}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition border border-white/20 shadow-xs"
              title={`Tarik data pengguna terbaru dari tab '${detectedTab}' Google Sheets`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetchingSheet ? 'animate-spin' : ''}`} />
              <span>{isFetchingSheet ? t('umPullFromSheetBusy') : t('umPullFromSheet')}</span>
            </button>
          )}

          {canViewAllUsers && (
            <>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={handleSyncAllToSheet}
                  disabled={isSyncingSheet}
                  className="btn-tactile px-3.5 py-2 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
                  title={`Kirim seluruh daftar pengguna ke Google Sheets tab '${detectedTab}'`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSyncingSheet ? t('umSyncToSheetBusy') : t('umSyncToSheet')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenAdd}
                className="btn-tactile px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-[#00204A] text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <UserPlus className="w-3.5 h-3.5 text-teal-700" />
                <span>{t('umAddUser')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sync Status Banner */}
      {canViewAllUsers ? (
        users.length > 6 ? (
          <div className="bg-emerald-500/10 border border-emerald-400/50 rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3 text-emerald-900 shadow-2xs">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span className="text-xs font-bold">
                Tersinkronisasi {users.length} Akun dari Google Sheets (Tab '{detectedTab}')
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200 text-emerald-900">
              Aktif &amp; Terverifikasi
            </span>
          </div>
        ) : (
          <div className="bg-amber-500/10 border border-amber-400/50 rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3 text-amber-900 shadow-2xs">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span className="text-xs font-bold">
                {users.length} Akun Tersimpan (Mode Lokal / Offline)
              </span>
            </div>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => handleFetchFromSheet(false)}
                className="text-[11px] font-bold text-amber-900 underline hover:text-amber-950"
              >
                Tarik dari Sheet
              </button>
            )}
          </div>
        )
      ) : (
        <div className="bg-emerald-500/10 border border-emerald-400/50 rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3 text-emerald-900 shadow-2xs">
          <div className="flex items-center gap-2 truncate">
            <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span className="text-xs font-bold truncate">
              Akun Aktif: {currentUser.name} ({currentUser.role.replace(/_/g, ' ')}) · Proyek: {currentUser.assignedProject}
            </span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200 text-emerald-900 flex-shrink-0">
            Terverifikasi
          </span>
        </div>
      )}

      {/* Main Users Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-bold text-sm text-[#00204A] flex items-center gap-2">
            <Users className="w-4 h-4 text-teal-600" />
            <span>
              {canViewAllUsers
                ? `Pengguna (${displayedUsers.length})`
                : `Akun Saya (${currentUser.name})`}
            </span>
          </h3>

          {isSuperAdmin && (
            <div className="flex items-center gap-2">
              {CONTAINER_SPREADSHEET_ID ? (
                <a
                  href={`https://docs.google.com/spreadsheets/d/${CONTAINER_SPREADSHEET_ID}/edit#gid=0`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                  <span>Tab '{detectedTab}'</span>
                </a>
              ) : (
                // v3.18.4 (A1): id kosong -> tidak ada tautan /d//edit.
                <span
                  className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold flex items-center gap-1.5"
                  title="Isi spreadsheetId di gate.config.local.json (atau GitHub variable GATE_SPREADSHEET_ID), lalu rebuild aplikasi."
                >
                  <span>{t.sheetIdMissing}</span>
                </span>
              )}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                <th className="py-3 px-4">Pengguna</th>
                <th className="py-3 px-3">Peran (Role)</th>
                <th className="py-3 px-3">Proyek</th>
                {/* v3.16.4 Phase 1 (surface 5): flag-gated Project Access column.
                    Same gate condition as the matching <td> below → table
                    structure stays consistent in every state. */}
                {scopingOn && scopingIsAdminOrAbove && (
                  <th className="py-3 px-3">{t('projectAccess')}</th>
                )}
                <th className="py-3 px-3">Departemen</th>
                <th className="py-3 px-3">Bahasa</th>
                <th className="py-3 px-3">Kata Sandi</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedUsers.map(u => {
                const isCurrent = currentUser.email.toLowerCase() === u.email.toLowerCase();
                const pwd = getUserPassword(u.email);
                const isPassVisible = !!visiblePasswords[u.email];

                return (
                  <tr
                    key={u.email}
                    className={`hover:bg-slate-50/80 transition ${
                      isCurrent ? 'bg-teal-50/40' : ''
                    }`}
                  >
                    {/* User Identity & Avatar */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="relative group/avatar flex-shrink-0">
                          {u.profilePicture ? (
                            <img
                              src={u.profilePicture}
                              alt={u.name}
                              className="w-10 h-10 rounded-xl object-cover border border-teal-400/80 shadow-2xs"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-[#00204A] text-teal-300 flex items-center justify-center font-bold text-xs shadow-2xs">
                              {u.initials || u.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          {(isCurrent || canViewAllUsers) && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(u)}
                              className="absolute -bottom-1 -right-1 p-1 bg-white hover:bg-teal-50 border border-slate-200 text-teal-700 rounded-full shadow-2xs transition"
                              title="Ganti Foto Profil"
                            >
                              <Camera className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900 truncate">{u.name}</span>
                            {isCurrent && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-teal-100 text-teal-800">
                                Anda
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-slate-500 truncate block">
                            {u.email}
                          </span>
                          {u.position && (
                            <span className="text-[10px] text-slate-400 truncate block">
                              {u.position}
                            </span>
                          )}
                          {u.phone && (
                            <span className="text-[10px] text-slate-400 truncate block">
                              WA: {u.phone}
                            </span>
                          )}
                          {u.customFields && Object.keys(u.customFields).length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1 max-w-xs">
                              {Object.entries(u.customFields).map(([k, v]) => (
                                <span
                                  key={k}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
                                  title={`Kolom sheet: '${k}'`}
                                >
                                  <span className="font-semibold text-teal-800 mr-1">{k}:</span>
                                  <span className="truncate max-w-[120px]">{v}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-3 px-3">
                      {getRoleBadge(u.role)}
                    </td>

                    {/* Assigned Project */}
                    <td className="py-3 px-3">
                      <span className="font-mono font-bold text-xs text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        {u.assignedProject || 'ALL'}
                      </span>
                    </td>

                    {/* v3.16.4 Phase 1 (surface 5): Project Access cell (flag-gated).
                        Gate mirrors the <th> above exactly. */}
                    {scopingOn && scopingIsAdminOrAbove && (() => {
                      const isAllAccess = !u.assignedProject || u.assignedProject.trim().toUpperCase() === 'ALL';
                      const accessCodes = isAllAccess
                        ? []
                        : u.assignedProject.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
                      return (
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            {isAllAccess ? (
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200 whitespace-nowrap">
                                {t('allProjects')}
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {accessCodes.map(code => (
                                  <span
                                    key={code}
                                    className="px-2 py-0.5 rounded-lg text-[10px] font-bold font-mono bg-teal-50 text-teal-800 border border-teal-200"
                                  >
                                    {code}
                                  </span>
                                ))}
                              </div>
                            )}
                            {canViewAllUsers && (
                              <button
                                type="button"
                                onClick={() => setAssignmentUser(u)}
                                className="p-1 text-slate-400 hover:text-teal-700 rounded transition"
                                title={t('assignProjectAccess')}
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                      );
                    })()}

                    {/* Department */}
                    <td className="py-3 px-3 text-slate-600 font-medium truncate max-w-[150px]">
                      {u.department || '-'}
                    </td>

                    {/* Preferred Language */}
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        <Globe className="w-3 h-3 text-slate-500" />
                        <span>
                          {u.preferredLanguage === 'zh'
                            ? '🇨🇳 中文'
                            : u.preferredLanguage === 'en'
                            ? '🇬🇧 EN'
                            : '🇮🇩 ID'}
                        </span>
                      </span>
                    </td>

                    {/* Password */}
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs text-slate-800 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 min-w-[70px]">
                          {(isCurrent || canViewAllUsers) && isPassVisible ? pwd : '••••••••'}
                        </span>
                        {(isCurrent || canViewAllUsers) && (
                          <button
                            type="button"
                            onClick={() => toggleShowPassword(u.email)}
                            className="p-1 text-slate-400 hover:text-slate-600 rounded"
                            title={isPassVisible ? t('umHidePassword') : t('umShowPassword')}
                          >
                            {isPassVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {canViewAllUsers && onSwitchUser && (
                          <button
                            type="button"
                            onClick={() => {
                              onSwitchUser(u);
                              showToast(`Beralih akun ke ${u.name}`, 'info');
                            }}
                            className="p-1.5 text-teal-700 hover:bg-teal-50 rounded-lg transition"
                            title={`Beralih ke akun ${u.name}`}
                          >
                            <LogIn className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {/* Reset Password Button: Maker can ONLY change their own password */}
                        {(canViewAllUsers || isCurrent) && (
                          <button
                            type="button"
                            onClick={() => {
                              setResetModalUser(u);
                              setNewPasswordInput('');
                            }}
                            className={`p-1.5 rounded-lg transition ${
                              isCurrent
                                ? 'bg-teal-50 text-teal-700 hover:bg-teal-100 font-bold'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                            title={isCurrent ? t('umChangeMyPassword') : `${t('umChangeResetPassword')} ${u.name}`}
                          >
                            <Key className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {/* Edit Profile & Photo Button: accessible by Admin or Current User */}
                        {(canViewAllUsers || isCurrent) && (
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(u)}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition"
                            title={isCurrent ? 'Ubah Profil & Foto Saya' : `Edit Pengguna ${u.name}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {canViewAllUsers && u.email.toLowerCase() !== 'finance.geotekindo@gmail.com' && (
                          <button
                            type="button"
                            onClick={() => handleDelete(u)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition"
                            title="Hapus Pengguna"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: ADD / EDIT USER */}
      <AnimatePresence>
      {showUserModal && (
        <AnimatedModalBackdrop
          key="um-add-edit-modal"
          ariaLabelledBy="um-add-edit-title"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={e => { if (e.target === e.currentTarget) setShowUserModal(false); }}
        >
          <AnimatedModalCard className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-[#00204A]">
                <UserPlus className="w-5 h-5 text-teal-600" />
                <h3 id="um-add-edit-title" className="font-bold text-base">
                  {editingEmail
                    ? t('umEditUserModal')
                    : projectMode
                    // v3.16.4 Phase 1 (surface 8): "Tambah User ke {project}"
                    ? t('addUserToProject', { project: scopingPaCode })
                    : t('umAddNewUser')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowUserModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="space-y-3.5 text-xs">
              {/* Profile Picture Uploader */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <label className="font-semibold text-slate-700 block">Foto Profil (Profile Picture)</label>
                <div className="flex items-center gap-3">
                  {formProfilePicture ? (
                    <img
                      src={formProfilePicture}
                      alt="Preview"
                      className="w-12 h-12 rounded-xl object-cover border-2 border-teal-500 shadow-xs flex-shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-slate-200 text-slate-500 flex items-center justify-center font-bold text-sm flex-shrink-0">
                      <User className="w-6 h-6 text-slate-400" />
                    </div>
                  )}

                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isProcessingImage}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition shadow-2xs"
                      >
                        <Upload className="w-3.5 h-3.5 text-teal-600" />
                        <span>{isProcessingImage ? t('umUploadPhotoBusy') : t('umUploadPhoto')}</span>
                      </button>

                      {formProfilePicture && (
                        <button
                          type="button"
                          onClick={() => setFormProfilePicture('')}
                          className="px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg text-xs"
                        >
                          Hapus Foto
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
                      value={formProfilePicture}
                      onChange={e => setFormProfilePicture(e.target.value)}
                      placeholder="Atau tautan URL foto Google Drive / web..."
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-[11px] text-slate-700 outline-none focus:border-teal-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Email Pengguna</label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={e => setFormEmail(e.target.value)}
                  disabled={!!editingEmail}
                  placeholder="nama@geotekindo.com"
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-500 focus:bg-white font-medium"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder="Nama Lengkap Karyawan"
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-500 focus:bg-white font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Tingkat Peran (Role)</label>
                  <select
                    value={formRole}
                    onChange={e => setFormRole(e.target.value as AppRole)}
                    disabled={!canViewAllUsers}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-500 focus:bg-white font-medium"
                  >
                    {/* v3.16.4 Phase 1 (surface 8): in projectMode, PA can only
                        create mid-level roles for their own project — VIEWER and
                        ADMIN options are hidden. Flag OFF → all 6 options, same
                        order as v3.16.3 baseline. */}
                    {!projectMode && <option value="VIEWER">VIEWER (Demo Showcase)</option>}
                    <option value="OPERATOR">OPERATOR (Lihat Semua Dept & Cetak, Tanpa Approval)</option>
                    <option value="MAKER">MAKER (Pembuat Pengajuan)</option>
                    <option value="SITE_MANAGER">Site Manager (Persetujuan Tahap 1)</option>
                    <option value="PROJECT_MANAGER">Project Manager (Persetujuan Tahap 2)</option>
                    {!projectMode && <option value="ADMIN">ADMIN (Super Admin)</option>}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Proyek Ditugaskan</label>
                  <input
                    type="text"
                    value={formProject}
                    onChange={e => setFormProject(e.target.value)}
                    disabled={!canViewAllUsers || projectMode}
                    placeholder="26IN04, 22IN06, atau ALL"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-500 focus:bg-white font-medium font-mono"
                  />
                  {/* v3.16.4 Phase 1 (surface 8): project locked to PA's own
                      project in projectMode (read-only badge). */}
                  {projectMode && (
                    <span className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                      <Lock className="w-3 h-3 text-slate-400" />
                      <span className="font-mono">{formProject}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Departemen</label>
                  <input
                    type="text"
                    value={formDept}
                    onChange={e => setFormDept(e.target.value)}
                    placeholder="Contoh: COMMERCIAL ENGINEERING"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-500 focus:bg-white font-medium"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Bahasa Pilihan (Preferred Language)
                  </label>
                  <select
                    value={formLanguage}
                    onChange={e => setFormLanguage(e.target.value as 'id' | 'en' | 'zh')}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-500 focus:bg-white font-medium"
                  >
                    <option value="id">🇮🇩 Bahasa Indonesia (ID)</option>
                    <option value="en">🇬🇧 English (EN)</option>
                    <option value="zh">🇨🇳 中文 - Mandarin (ZH)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Posisi / Jabatan</label>
                  <input
                    type="text"
                    value={formPosition}
                    onChange={e => setFormPosition(e.target.value)}
                    placeholder="Contoh: Commercial Engineer"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-500 focus:bg-white font-medium"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">No. WhatsApp / HP</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={e => setFormPhone(e.target.value)}
                    placeholder="Contoh: 08123456789"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-500 focus:bg-white font-medium"
                  />
                </div>
              </div>

              {/* Custom Columns / Data Tambahan dari Sheet */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 text-xs">
                    Kolom Data Tambahan (Google Sheets)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddCustomField(prev => !prev)}
                    className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 underline"
                  >
                    {showAddCustomField ? t('umCustomColsToggleCancel') : t('umCustomColsToggleAdd')}
                  </button>
                </div>

                {Object.keys(formCustomFields).length === 0 && !showAddCustomField ? (
                  <p className="text-[11px] text-slate-400 italic">
                    Belum ada kolom khusus tambahan. Semua kolom baru dari sheet Users akan otomatis terbaca di sini.
                  </p>
                ) : (
                  <div className="space-y-2 pt-1">
                    {Object.entries(formCustomFields).map(([key, val]) => (
                      <div key={key} className="flex items-center gap-2">
                        <label className="text-[11px] font-semibold text-slate-600 w-1/3 truncate" title={key}>
                          {key}:
                        </label>
                        <input
                          type="text"
                          value={val}
                          onChange={e =>
                            setFormCustomFields(prev => ({ ...prev, [key]: e.target.value }))
                          }
                          className="flex-1 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-800 outline-none focus:border-teal-500"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...formCustomFields };
                            delete next[key];
                            setFormCustomFields(next);
                          }}
                          className="text-slate-400 hover:text-rose-500 p-1"
                          title="Hapus atribut ini"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {showAddCustomField && (
                  <div className="pt-2 border-t border-slate-200 flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Nama Header Kolom..."
                      value={newCustomKey}
                      onChange={e => setNewCustomKey(e.target.value)}
                      className="w-1/3 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs outline-none focus:border-teal-500"
                    />
                    <input
                      type="text"
                      placeholder="Nilai data..."
                      value={newCustomVal}
                      onChange={e => setNewCustomVal(e.target.value)}
                      className="flex-1 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs outline-none focus:border-teal-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newCustomKey.trim()) {
                          setFormCustomFields(prev => ({
                            ...prev,
                            [newCustomKey.trim()]: newCustomVal.trim()
                          }));
                          setNewCustomKey('');
                          setNewCustomVal('');
                          setShowAddCustomField(false);
                        }
                      }}
                      className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold"
                    >
                      OK
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Kata Sandi {editingEmail ? '(Biarkan jika tidak diubah)' : ''}
                </label>
                <div className="relative">
                  <input
                    type={showFormPassword ? "text" : "password"}
                    value={formPassword}
                    onChange={e => setFormPassword(e.target.value)}
                    placeholder="Minimal 6 karakter (Default: GEOTEKINDO!)"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 pr-10 text-slate-800 outline-none focus:border-teal-500 focus:bg-white font-mono font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFormPassword(!showFormPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition"
                    tabIndex={-1}
                  >
                    {showFormPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* v3.16.4 Phase 1 (surface 8): temporary password tools —
                  projectMode only. Phase 2 handoff: webhook already receives
                  mustChangePassword=TRUE for new users (existing logic below). */}
              {projectMode && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                      {t('temporaryPassword')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormPassword(generateTemporaryPassword())}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold flex items-center gap-1.5 transition"
                    >
                      <RefreshCw className="w-3 h-3 text-teal-600" />
                      <span>{t('generatePassword')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyFormPassword}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold flex items-center gap-1.5 transition"
                    >
                      <Copy className="w-3 h-3 text-teal-600" />
                      <span>{t('copyPassword')}</span>
                    </button>
                  </div>
                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                    <span>{t('mustChangePassword')}</span>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-tactile px-4 py-2 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold shadow-xs flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 text-teal-300" />
                  <span>Simpan Pengguna</span>
                </button>
              </div>
            </form>
          </AnimatedModalCard>
        </AnimatedModalBackdrop>
      )}
      </AnimatePresence>

      {/* v3.16.4 Phase 1 (surface 5): Project Access assignment modal.
          v3.17.2 Phase 2: persistence is REAL — webhook `update_user`
          (nested updates.assignedProject, W4 assignment chain server-side).
          Local state only refreshes AFTER the server confirms; on rejection
          the modal stays open with the server's error toast. */}
      <AnimatePresence>
      {scopingOn && assignmentUser && (
        <ProjectAssignmentModal
          key={assignmentUser.email}
          user={assignmentUser}
          projects={scopingProjectsList}
          selectedProjects={parseAssignedProjectList(assignmentUser.assignedProject || '')}
          canAssignAll={scopingIsAdminOrAbove}
          canRemove={canViewAllUsers}
          onSave={next => {
            // Canonical backend form: ';'-joined (webhook.gs canonicaliseProjectField).
            const value = joinAssignedProjectList(next);
            const target = assignmentUser;
            persistProjectAccessViaWebhook(target.email, value)
              .then(res => {
                if (!res.success) {
                  showToast(res.message || 'Gagal menyimpan akses proyek.', 'err');
                  return; // modal stays open — nothing was written
                }
                const updated: UserProfile = { ...target, assignedProject: value };
                upsertManagedUser(updated, undefined);
                loadUsers();
                setAssignmentUser(null);
                showToast(`${t('projectAccess')} ${updated.name}: ${value}`, 'ok');
              })
              .catch(() => showToast('Gagal menyimpan akses proyek.', 'err'));
          }}
          onClose={() => setAssignmentUser(null)}
        />
      )}
      </AnimatePresence>

      {/* MODAL: RESET PASSWORD */}
      <AnimatePresence>
      {resetModalUser && (
        <AnimatedModalBackdrop
          key={`um-reset-${resetModalUser.email}`}
          ariaLabelledBy="um-reset-pwd-title"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={e => { if (e.target === e.currentTarget) { setResetModalUser(null); setShowResetPassword(false); } }}
        >
          <AnimatedModalCard className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-[#00204A]">
                <Key className="w-5 h-5 text-teal-600" />
                <h4 id="um-reset-pwd-title" className="font-bold text-sm">Ganti Kata Sandi</h4>
              </div>
              <button
                type="button"
                onClick={() => { setResetModalUser(null); setShowResetPassword(false); }}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1">
              <span className="text-xs text-slate-500 block">Pengguna:</span>
              <span className="font-bold text-xs text-slate-900 block">{resetModalUser.name}</span>
              <span className="font-mono text-[11px] text-slate-500 block">{resetModalUser.email}</span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">Kata Sandi Baru</label>
              <div className="relative">
                <input
                  type={showResetPassword ? "text" : "password"}
                  value={newPasswordInput}
                  onChange={e => setNewPasswordInput(e.target.value)}
                  placeholder="Minimal 6 karakter..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-3 pr-9 py-2 text-xs font-mono text-slate-800 outline-none focus:border-teal-500 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPassword(!showResetPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  tabIndex={-1}
                >
                  {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {/* v3.12.3: hanya ada dua default — superadmin '1sampai8', sisanya 'GEOTEKINDO!' */}
                {['1sampai8', 'GEOTEKINDO!'].map(preset => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNewPasswordInput(preset)}
                    className="text-[10px] px-2 py-0.5 rounded bg-slate-100 hover:bg-teal-50 text-slate-600 hover:text-teal-800 font-mono"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => { setResetModalUser(null); setShowResetPassword(false); }}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveResetPassword}
                disabled={isSavingPassword || !newPasswordInput}
                className="btn-tactile px-3.5 py-1.5 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold shadow-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isSavingPassword ? t('umSavingPassword') : t('umUpdatePassword')}</span>
              </button>
            </div>
          </AnimatedModalCard>
        </AnimatedModalBackdrop>
      )}
      </AnimatePresence>
    </div>
  );
};
