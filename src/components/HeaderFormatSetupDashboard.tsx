import React, { useState, useEffect } from 'react';
import {
  Table,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Shield,
  Layers,
  Users,
  Database,
  Calendar,
  Type,
  Hash,
  Clock,
  ArrowRight,
  Info,
  Check,
  Zap,
  Lock,
  X,
  LogIn,
  AlertCircle
} from 'lucide-react';
import {
  inspectSheetsHeaderSetup,
  applyHeaderAndColumnFormatting,
  OverallSetupAudit,
  ColumnDefinition,
  ColumnFormatType
} from '../services/headerFormatService';
import { CONTAINER_SPREADSHEET_ID } from '../services/sheetInspector';
import { getWebhookUrl } from '../services/autoSyncService';
import { UserProfile } from '../types';

interface HeaderFormatSetupDashboardProps {
  currentUser: UserProfile;
  googleToken: string | null;
  showToast: (msg: string, type?: 'ok' | 'err' | 'info') => void;
  onConnectGoogle?: () => Promise<void>;
}

export const HeaderFormatSetupDashboard: React.FC<HeaderFormatSetupDashboardProps> = ({
  currentUser,
  googleToken,
  showToast,
  onConnectGoogle
}) => {
  const [activeTab, setActiveTab] = useState<'db' | 'users'>('db');
  const [auditData, setAuditData] = useState<OverallSetupAudit | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [applyProgressText, setApplyProgressText] = useState<string>('');

  // Custom in-app confirmation modal (eliminates iframe-blocked window.confirm)
  const [confirmTarget, setConfirmTarget] = useState<'all' | 'db' | 'users' | null>(null);

  // Result modal for explicit feedback
  const [resultModal, setResultModal] = useState<{
    isOpen: boolean;
    success: boolean;
    title: string;
    message: string;
    details: string[];
  } | null>(null);

  const [lastApplyResult, setLastApplyResult] = useState<{
    success: boolean;
    message: string;
    details: string[];
    timestamp: string;
  } | null>(null);

  // Super Admin validation: Only ADMIN or finance.geotekindo@gmail.com can view or use
  const isSuperAdmin =
    currentUser.role === 'ADMIN' ||
    (currentUser.email || '').trim().toLowerCase() === 'finance.geotekindo@gmail.com';

  const loadAudit = async (showSuccessToast = false) => {
    setIsLoading(true);
    try {
      const data = await inspectSheetsHeaderSetup(undefined, googleToken);
      setAuditData(data);
      if (showSuccessToast) {
        showToast('Audit header dan format sheet berhasil diperbarui!', 'ok');
      }
    } catch (err: any) {
      showToast(err.message || 'Gagal memeriksa header sheet.', 'err');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) {
      loadAudit(false);
    }
  }, [googleToken, isSuperAdmin]);

  const executeApply = async (target: 'all' | 'db' | 'users') => {
    setConfirmTarget(null); // Close confirmation modal
    setIsApplying(true);
    setApplyProgressText('1/3 Menghubungi Google Sheets API & memeriksa tab...');

    try {
      setTimeout(() => {
        setApplyProgressText('2/3 Menyesuaikan baris 1 header (posisi kolom asli dipertahankan)...');
      }, 700);

      setTimeout(() => {
        setApplyProgressText('3/3 Menyetel format sel kolom (DATE dd/mm/yyyy, NUMBER, TEXT)...');
      }, 1400);

      const res = await applyHeaderAndColumnFormatting({
        applyDb: target === 'all' || target === 'db',
        applyUsers: target === 'all' || target === 'users',
        explicitToken: googleToken
      });

      if (res.success) {
        showToast(res.message, 'ok');
        setLastApplyResult({
          success: true,
          message: res.message,
          details: res.details,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        });
        setResultModal({
          isOpen: true,
          success: true,
          title: 'Standardisasi Berhasil Diterapkan!',
          message: res.message,
          details: res.details
        });
        await loadAudit(false);
      } else {
        showToast(res.message, 'err');
        setLastApplyResult({
          success: false,
          message: res.message,
          details: res.details,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        });
        setResultModal({
          isOpen: true,
          success: false,
          title: 'Gagal Menerapkan ke Spreadsheet',
          message: res.message,
          details: res.details.length > 0 ? res.details : ['Pastikan akun Google Super Admin telah login dan memiliki akses editor ke spreadsheet.']
        });
      }
    } catch (e: any) {
      const errMsg = e.message || 'Terjadi kesalahan sistem saat menghubungi Google Sheets.';
      showToast(`Gagal: ${errMsg}`, 'err');
      setResultModal({
        isOpen: true,
        success: false,
        title: 'Terjadi Kesalahan',
        message: errMsg,
        details: ['Periksa koneksi jaringan atau coba otorisasi ulang Google Workspace.']
      });
    } finally {
      setIsApplying(false);
      setApplyProgressText('');
    }
  };

  const getFormatBadge = (type: ColumnFormatType, pattern?: string) => {
    switch (type) {
      case 'DATE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
            <Calendar className="w-3 h-3 text-amber-700" />
            <span>DATE ({pattern || 'dd/mm/yyyy'})</span>
          </span>
        );
      case 'NUMBER':
      case 'CURRENCY':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
            <Hash className="w-3 h-3 text-emerald-700" />
            <span>NUMBER ({pattern || '#,##0'})</span>
          </span>
        );
      case 'DATE_TIME':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-300">
            <Clock className="w-3 h-3 text-purple-700" />
            <span>DATE_TIME</span>
          </span>
        );
      case 'TEXT':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-300">
            <Type className="w-3 h-3 text-slate-600" />
            <span>TEXT (Plain)</span>
          </span>
        );
    }
  };

  const getStatusBadge = (status: ColumnDefinition['status']) => {
    switch (status) {
      case 'MATCH':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CheckCircle className="w-3 h-3 text-emerald-600" />
            <span>Sesuai Standar</span>
          </span>
        );
      case 'TITLE_UPDATE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
            <span>Judul Disesuaikan (Posisi Tetap)</span>
          </span>
        );
      case 'NEW_COLUMN':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
            <Info className="w-3 h-3 text-blue-600" />
            <span>Kolom Baru (Di Kolom Kosong/Akhir)</span>
          </span>
        );
      case 'CUSTOM_FIELD':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
            <Layers className="w-3 h-3 text-indigo-600" />
            <span>Kolom Kustom (Dipertahankan Utuh)</span>
          </span>
        );
    }
  };

  // RESTRICTION: Block anyone who is not a Super Admin
  if (!isSuperAdmin) {
    return (
      <div className="max-w-xl mx-auto p-8 bg-white rounded-2xl border border-slate-200 shadow-sm text-center space-y-4 my-10">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <h3 className="font-bold text-lg text-slate-900">Akses Ditolak (Khusus Super Admin)</h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          Menu Setup Header Title &amp; Format Kolom hanya dapat diakses dan digunakan oleh Super Admin (<code className="font-mono text-slate-800">finance.geotekindo@gmail.com</code>).
        </p>
        <div className="pt-2">
          <span className="text-xs text-slate-400">
            Peran akun Anda saat ini: <strong>{currentUser.role}</strong> ({currentUser.email})
          </span>
        </div>
      </div>
    );
  }

  const currentReport = activeTab === 'db' ? auditData?.dbReport : auditData?.usersReport;
  const currentColumns = [
    ...(currentReport?.columns || []),
    ...(currentReport?.customColumns || [])
  ].sort((a, b) => a.index - b.index);

  const dbMatchCount = auditData?.dbReport.columns.filter(c => c.status === 'MATCH').length || 0;
  const dbTotalCount = auditData?.dbReport.columns.length || 23;
  const usersMatchCount = auditData?.usersReport.columns.filter(c => c.status === 'MATCH').length || 0;
  const usersTotalCount = auditData?.usersReport.columns.length || 12;

  const isGoogleConnected = Boolean(googleToken);
  const hasWebhook = Boolean(getWebhookUrl());

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Super Admin Header Banner */}
      <div className="bg-gradient-to-r from-[#00204A] via-[#002B7F] to-[#00204A] text-white p-5 sm:p-6 rounded-2xl shadow-md border border-slate-700/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-400 text-slate-900 uppercase tracking-wider flex items-center gap-1">
              <Shield className="w-3 h-3 text-slate-900" />
              <span>Khusus Super Admin</span>
            </span>
            {isGoogleConnected ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                <CheckCircle className="w-3 h-3" />
                <span>Google OAuth Terhubung</span>
              </span>
            ) : hasWebhook ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 bg-teal-500/20 text-teal-300 border border-teal-400/40">
                <CheckCircle className="w-3 h-3" />
                <span>Webhook Aktif (Audit Siap)</span>
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 bg-amber-500/20 text-amber-300 border border-amber-400/40">
                <AlertTriangle className="w-3 h-3" />
                <span>Koneksi Belum Terhubung</span>
              </span>
            )}
            <span className="text-xs text-teal-200 font-medium">
              Sheet ID: {CONTAINER_SPREADSHEET_ID.slice(0, 14)}...
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
            <Table className="w-5 h-5 text-teal-400" />
            <span>Setup Header Title &amp; Format Kolom Spreadsheet</span>
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Menyesuaikan nama header baris 1 dan format tipe data kolom (<strong className="text-teal-200">DATE dd/mm/yyyy, TEXT, NUMBER</strong>) dengan mempertahankan posisi kolom asli di Google Spreadsheet sebagai <em className="text-teal-200">Single Source of Truth</em>.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start md:self-auto flex-shrink-0">
          {!isGoogleConnected && onConnectGoogle && (
            <button
              type="button"
              onClick={onConnectGoogle}
              className="px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-600 text-slate-900 text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
              title="Hubungkan akun Google Super Admin"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Login Google Super Admin</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => loadAudit(true)}
            disabled={isLoading || isApplying}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition border border-white/20 shadow-xs disabled:opacity-50"
            title="Periksa kondisi header & baris Google Sheets terkini"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Memeriksa...' : 'Periksa Sekarang'}</span>
          </button>

          <a
            href={`https://docs.google.com/spreadsheets/d/${CONTAINER_SPREADSHEET_ID}/edit#gid=0`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition border border-white/20 shadow-xs"
          >
            <ExternalLink className="w-3.5 h-3.5 text-teal-300" />
            <span>Buka Google Sheets</span>
          </a>
        </div>
      </div>

      {/* Safety Guarantee Banner */}
      <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-cyan-500/10 border-2 border-emerald-500/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-lg flex-shrink-0 shadow-xs">
            <Shield className="w-5 h-5" />
          </div>
          <div className="space-y-0.5 text-xs">
            <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <span>Garansi 100% Keamanan: Kolom Asli &amp; Data Baris 2+ Utuh</span>
              <span className="px-2 py-0.2 rounded text-[10px] font-bold bg-emerald-200 text-emerald-900">
                Non-Destructive
              </span>
            </h4>
            <p className="text-slate-600 leading-relaxed">
              Sistem <strong>menyesuaikan diri dengan spreadsheet yang ada</strong> (contoh: jika PIC di Kolom M, tetap di Kolom M). Tombol ini <strong>tidak akan menimpa data baris 2 ke bawah</strong>. Hanya teks judul di Baris 1 yang distandarkan dan format sel (DATE <code className="text-emerald-800 font-bold">dd/mm/yyyy</code>, NUMBER, dsb.) yang diterapkan.
            </p>
          </div>
        </div>

        {/* MASTER 1-CLICK BUTTON */}
        <div className="flex-shrink-0">
          <button
            type="button"
            onClick={() => setConfirmTarget('all')}
            disabled={isApplying || isLoading}
            className="w-full sm:w-auto px-5 py-3 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer"
            title="Terapkan standar header & format kolom untuk sheet db dan Users sekaligus"
          >
            <Zap className={`w-4 h-4 text-amber-300 ${isApplying ? 'animate-bounce' : ''}`} />
            <span>{isApplying ? 'Menerapkan...' : 'Terapkan ke Semua Sheet (1-Klik)'}</span>
          </button>
        </div>
      </div>

      {/* Tabs Selector: db vs Users */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('db')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'db'
                ? 'bg-[#00204A] text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Database className="w-4 h-4 text-teal-400" />
            <span>Sheet 'db' (Transaksi Kas)</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              activeTab === 'db' ? 'bg-teal-400 text-slate-900' : 'bg-slate-200 text-slate-700'
            }`}>
              {dbMatchCount}/{dbTotalCount} Kolom
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'users'
                ? 'bg-[#00204A] text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Users className="w-4 h-4 text-teal-400" />
            <span>Sheet 'Users' (Data Pengguna - Standar Tunggal)</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              activeTab === 'users' ? 'bg-teal-400 text-slate-900' : 'bg-slate-200 text-slate-700'
            }`}>
              {usersMatchCount}/{usersTotalCount} Kolom
            </span>
          </button>
        </div>

        {/* Tab-specific apply button */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setConfirmTarget(activeTab)}
            disabled={isApplying || isLoading}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-2xs disabled:opacity-50 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5 text-teal-300" />
            <span>Terapkan Khusus Sheet '{activeTab === 'db' ? 'db' : 'Users'}'</span>
          </button>
        </div>
      </div>

      {/* Sheet Summary Card */}
      {currentReport && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Nama Tab di Sheet
            </span>
            <span className="font-bold text-sm text-[#00204A] flex items-center gap-1.5 font-mono">
              <Table className="w-4 h-4 text-teal-600" />
              {currentReport.sheetTitle}
            </span>
          </div>

          <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Jumlah Baris Data Riil
            </span>
            <span className="font-bold text-sm text-emerald-800 flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              {currentReport.dataRowCount} Baris (Aman)
            </span>
          </div>

          <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Total Kolom Standar
            </span>
            <span className="font-bold text-sm text-[#00204A] font-mono">
              {currentReport.columns.length} Kolom
            </span>
          </div>

          <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Kolom Kustom Tambahan
            </span>
            <span className="font-bold text-sm text-indigo-700 font-mono">
              {currentReport.customColumns.length} Kolom (Utuh)
            </span>
          </div>
        </div>
      )}

      {/* Last Apply Results Log Banner if available */}
      {lastApplyResult && (
        <div className={`p-4 rounded-2xl border text-xs space-y-2 shadow-2xs ${
          lastApplyResult.success ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950' : 'bg-rose-50/80 border-rose-300 text-rose-950'
        }`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold">
              {lastApplyResult.success ? <CheckCircle className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-rose-600" />}
              <span>{lastApplyResult.message}</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">{lastApplyResult.timestamp}</span>
          </div>
          {lastApplyResult.details.length > 0 && (
            <ul className="list-disc list-inside space-y-0.5 text-[11px] text-slate-700 pl-1">
              {lastApplyResult.details.map((d, dIdx) => (
                <li key={dIdx}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Columns Detailed Mapping Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-[#00204A] flex items-center gap-2">
              <Table className="w-4 h-4 text-teal-600" />
              <span>
                Format &amp; Header Mapping untuk Tab '{activeTab === 'db' ? 'db (Transaksi)' : 'Users (Pengguna)'}'
              </span>
            </h3>
            <p className="text-xs text-slate-500 pt-0.5">
              Posisi kolom mengikuti posisi asli yang ditemukan di Google Sheets Anda. Kolom kustom dipertahankan utuh.
            </p>
          </div>

          <span className="text-xs text-slate-400 font-mono">
            {currentColumns.length} Total Kolom Terdaftar
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                <th className="py-3 px-3 w-16 text-center">Kolom</th>
                <th className="py-3 px-3">Judul Standar (Front-End)</th>
                <th className="py-3 px-3">Judul Saat Ini di Sheet</th>
                <th className="py-3 px-3">Format Tipe Kolom</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4">Deskripsi / Penggunaan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {currentColumns.map((col) => {
                const isMismatch = col.status === 'TITLE_UPDATE';
                const isNew = col.status === 'NEW_COLUMN';
                const isCustom = col.status === 'CUSTOM_FIELD';

                return (
                  <tr
                    key={`${col.letter}-${col.key}`}
                    className={`hover:bg-slate-50/70 transition ${
                      isMismatch ? 'bg-amber-50/40' : isNew ? 'bg-blue-50/30' : isCustom ? 'bg-indigo-50/30' : ''
                    }`}
                  >
                    {/* Column Letter */}
                    <td className="py-3 px-3 text-center">
                      <span className="w-7 h-7 rounded-lg bg-[#00204A] text-teal-300 font-bold font-mono text-xs inline-flex items-center justify-center shadow-2xs">
                        {col.letter}
                      </span>
                    </td>

                    {/* Standard Title */}
                    <td className="py-3 px-3">
                      <div className="space-y-0.5">
                        <span className="font-bold text-slate-900 font-mono text-xs block">
                          {col.standardTitle}
                        </span>
                        {col.isRequired && (
                          <span className="text-[9px] font-bold text-rose-600 uppercase">
                            Wajib (Mandatory)
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Current Title in Sheet */}
                    <td className="py-3 px-3">
                      {col.currentTitle ? (
                        <div className="flex items-center gap-1.5 font-mono text-xs">
                          <span className={`px-2 py-0.5 rounded font-medium ${
                            col.currentTitle.toUpperCase() === col.standardTitle.toUpperCase()
                              ? 'bg-slate-100 text-slate-800'
                              : 'bg-amber-100 text-amber-900 font-bold border border-amber-300'
                          }`}>
                            {col.currentTitle}
                          </span>
                          {isMismatch && (
                            <ArrowRight className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic text-xs">
                          (Belum ada di baris 1)
                        </span>
                      )}
                    </td>

                    {/* Format Type */}
                    <td className="py-3 px-3">
                      {getFormatBadge(col.formatType, col.numberFormatPattern)}
                    </td>

                    {/* Status Badge */}
                    <td className="py-3 px-3">
                      {getStatusBadge(col.status)}
                    </td>

                    {/* Description */}
                    <td className="py-3 px-4 text-slate-600 leading-relaxed text-[11px]">
                      {col.description}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 1. IN-APP CONFIRMATION MODAL (Replaces browser window.confirm)             */}
      {/* ========================================================================= */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center font-bold">
                  <Zap className="w-5 h-5 text-teal-700" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    Konfirmasi Terapkan Standarisasi
                  </h3>
                  <span className="text-xs text-slate-500">
                    Target: {confirmTarget === 'all' ? 'Sheet db & Users' : confirmTarget === 'db' ? 'Sheet db' : 'Sheet Users'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs text-slate-700 leading-relaxed">
              <div className="flex items-center gap-2 text-emerald-800 font-bold">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>Data Baris 2 ke Bawah 100% Aman</span>
              </div>
              <p>
                Sistem <strong>TIDAK AKAN menimpa atau menggeser data transaksi / pengguna</strong>.
              </p>
              <ul className="list-disc list-inside space-y-1 text-slate-600 pl-1">
                <li>Hanya menyelaraskan teks judul pada <strong>Baris 1 Header</strong>.</li>
                <li>Menyetel format tipe kolom (<code className="text-amber-700 font-semibold">DATE dd/mm/yyyy</code>, <code className="text-emerald-700 font-semibold">NUMBER #,##0</code>, dsb.).</li>
                <li>Membekukan baris 1 (freeze header) dan memberi latar styling rapi.</li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => executeApply(confirmTarget)}
                className="px-5 py-2.5 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold flex items-center gap-2 transition shadow-md cursor-pointer"
              >
                <Zap className="w-4 h-4 text-amber-300" />
                <span>Ya, Terapkan Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. LIVE APPLYING OVERLAY (Clear Loading Feedback)                          */}
      {/* ========================================================================= */}
      {isApplying && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-teal-50 text-[#0F9E8E] mx-auto flex items-center justify-center animate-pulse">
              <RefreshCw className="w-7 h-7 animate-spin text-[#0F9E8E]" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-base text-slate-900">
                Sedang Menerapkan ke Google Sheets...
              </h3>
              <p className="text-xs text-teal-700 font-medium font-mono">
                {applyProgressText || 'Memproses permintaan Google Sheets API...'}
              </p>
              <p className="text-[11px] text-slate-400 pt-1">
                Mohon jangan menutup halaman ini selama proses berlangsung.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. RESULT MODAL (Clear Success or Failure Feedback)                        */}
      {/* ========================================================================= */}
      {resultModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${
                  resultModal.success ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                }`}>
                  {resultModal.success ? <CheckCircle className="w-6 h-6" /> : <AlertCircle className="w-6 h-6" />}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {resultModal.title}
                  </h3>
                  <span className={`text-xs font-semibold ${resultModal.success ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {resultModal.success ? 'Status: Sukses' : 'Status: Gagal'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResultModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">
              {resultModal.message}
            </p>

            {resultModal.details.length > 0 && (
              <div className={`p-3 rounded-xl border text-xs space-y-1 ${
                resultModal.success ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950' : 'bg-rose-50/70 border-rose-200 text-rose-950'
              }`}>
                <span className="font-bold block mb-1">Rincian Hasil:</span>
                <ul className="list-disc list-inside space-y-0.5 pl-1 text-[11px]">
                  {resultModal.details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              {!resultModal.success && onConnectGoogle && (
                <button
                  type="button"
                  onClick={() => {
                    setResultModal(null);
                    onConnectGoogle();
                  }}
                  className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Login Google Super Admin</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setResultModal(null)}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-xs cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
