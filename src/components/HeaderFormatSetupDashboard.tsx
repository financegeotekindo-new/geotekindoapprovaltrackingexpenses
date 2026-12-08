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
import { useLanguage } from '../utils/i18n';
import { AnimatePresence } from 'framer-motion';
import { AnimatedModalBackdrop, AnimatedModalCard } from './MotionPrimitives';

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
  const { t } = useLanguage();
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
        showToast(t.hdrAuditRefreshed, 'ok');
      }
    } catch (err: any) {
      showToast(err.message || t.hdrAuditFailed, 'err');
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
    setApplyProgressText(t.hdrProgress1);

    try {
      setTimeout(() => {
        setApplyProgressText(t.hdrProgress2);
      }, 700);

      setTimeout(() => {
        setApplyProgressText(t.hdrProgress3);
      }, 1400);

      const res = await applyHeaderAndColumnFormatting({
        applyDb: target === 'all' || target === 'db',
        applyUsers: target === 'all' || target === 'users',
        explicitToken: googleToken
      });

      if (res.success) {
        showToast(res.message, 'ok'); // v3.16.0: res.message comes from headerFormatService (out of i18n scope)
        setLastApplyResult({
          success: true,
          message: res.message,
          details: res.details,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        });
        setResultModal({
          isOpen: true,
          success: true,
          title: t.hdrResultSuccessTitle,
          message: res.message,
          details: res.details
        });
        await loadAudit(false);
      } else {
        showToast(res.message, 'err'); // v3.16.0: res.message comes from headerFormatService (out of i18n scope)
        setLastApplyResult({
          success: false,
          message: res.message,
          details: res.details,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        });
        setResultModal({
          isOpen: true,
          success: false,
          title: t.hdrResultFailTitle,
          message: res.message,
          details: res.details.length > 0 ? res.details : [t.hdrEnsureAdminAccess]
        });
      }
    } catch (e: any) {
      const errMsg = e.message || t.hdrSystemError;
      showToast(t('hdrFailedWith', { msg: errMsg }), 'err');
      setResultModal({
        isOpen: true,
        success: false,
        title: t.hdrErrorTitle,
        message: errMsg,
        details: [t.hdrCheckNetwork]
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
            <span>TEXT {t.hdrTextPlain}</span>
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
            <span>{t.hdrStatusMatch}</span>
          </span>
        );
      case 'TITLE_UPDATE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
            <span>{t.hdrStatusTitleUpdate}</span>
          </span>
        );
      case 'NEW_COLUMN':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
            <Info className="w-3 h-3 text-blue-600" />
            <span>{t.hdrStatusNewColumn}</span>
          </span>
        );
      case 'CUSTOM_FIELD':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
            <Layers className="w-3 h-3 text-indigo-600" />
            <span>{t.hdrStatusCustom}</span>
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
        <h3 className="font-bold text-lg text-slate-900">{t.hdrAccessDeniedTitle}</h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          {t.hdrAccessDeniedPre}<code className="font-mono text-slate-800">finance.geotekindo@gmail.com</code>{t.hdrAccessDeniedPost}
        </p>
        <div className="pt-2">
          <span className="text-xs text-slate-400">
            {t.hdrYourRole} <strong>{currentUser.role}</strong> ({currentUser.email})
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
    <div className="w-full space-y-5">
      {/* Super Admin Header Banner */}
      <div className="bg-gradient-to-r from-[#00204A] via-[#002B7F] to-[#00204A] text-white p-5 sm:p-6 rounded-2xl shadow-md border border-slate-700/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-400 text-slate-900 uppercase tracking-wider flex items-center gap-1">
              <Shield className="w-3 h-3 text-slate-900" />
              <span>{t.hdrSuperAdminOnly}</span>
            </span>
            {isGoogleConnected ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                <CheckCircle className="w-3 h-3" />
                <span>{t.hdrGoogleConnected}</span>
              </span>
            ) : hasWebhook ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 bg-teal-500/20 text-teal-300 border border-teal-400/40">
                <CheckCircle className="w-3 h-3" />
                <span>{t.hdrWebhookActive}</span>
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 bg-amber-500/20 text-amber-300 border border-amber-400/40">
                <AlertTriangle className="w-3 h-3" />
                <span>{t.hdrNotConnected}</span>
              </span>
            )}
            <span className="text-xs text-teal-200 font-medium">
              {/* v3.18.4 (C6): id kosong -> pesan fail-loud, bukan '...' */}
              {t.hdrSheetId}: {CONTAINER_SPREADSHEET_ID ? `${CONTAINER_SPREADSHEET_ID.slice(0, 14)}...` : t.sheetIdMissing}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
            <Table className="w-5 h-5 text-teal-400" />
            <span>{t.hdrPageTitle}</span>
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            {t.hdrPageDescPre}<strong className="text-teal-200">{t.hdrPageDescStrong}</strong>{t.hdrPageDescMid}<em className="text-teal-200">{t.hdrPageDescEm}</em>{t.hdrPageDescPost}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start md:self-auto flex-shrink-0">
          {!isGoogleConnected && onConnectGoogle && (
            <button
              type="button"
              onClick={onConnectGoogle}
              className="px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-600 text-slate-900 text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
              title={t.hdrLoginAdminTitle}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t.hdrLoginAdminBtn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => loadAudit(true)}
            disabled={isLoading || isApplying}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition border border-white/20 shadow-xs disabled:opacity-50"
            title={t.hdrCheckNowTitle}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? t.hdrChecking : t.hdrCheckNow}</span>
          </button>

          {CONTAINER_SPREADSHEET_ID ? (
            <a
              href={`https://docs.google.com/spreadsheets/d/${CONTAINER_SPREADSHEET_ID}/edit#gid=0`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition border border-white/20 shadow-xs"
            >
              <ExternalLink className="w-3.5 h-3.5 text-teal-300" />
              <span>{t.hdrOpenSheets}</span>
            </a>
          ) : (
            // v3.18.4 (A1): id kosong -> tidak ada tautan /d//edit.
            <span
              className="px-3.5 py-2 rounded-xl bg-amber-500/20 text-amber-300 text-xs font-semibold flex items-center gap-1.5 border border-amber-400/40"
              title="Isi spreadsheetId di gate.config.local.json (atau GitHub variable GATE_SPREADSHEET_ID), lalu rebuild aplikasi."
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{t.sheetIdMissing}</span>
            </span>
          )}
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
              <span>{t.hdrSafetyTitle}</span>
              <span className="px-2 py-0.2 rounded text-[10px] font-bold bg-emerald-200 text-emerald-900">
                {t.hdrNonDestructive}
              </span>
            </h4>
            <p className="text-slate-600 leading-relaxed">
              {t.hdrSafetyDescPre1}<strong>{t.hdrSafetyDescEm1}</strong>{t.hdrSafetyDescMid1}<strong>{t.hdrSafetyDescEm2}</strong>{t.hdrSafetyDescMid2}<code className="text-emerald-800 font-bold">dd/mm/yyyy</code>{t.hdrSafetyDescPost}
            </p>
          </div>
        </div>

        {/* MASTER 1-CLICK BUTTON */}
        <div className="flex-shrink-0">
          <button
            type="button"
            onClick={() => setConfirmTarget('all')}
            disabled={isApplying || isLoading}
            className="btn-tactile w-full sm:w-auto px-5 py-3 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md disabled:opacity-50 cursor-pointer"
            title={t.hdrApplyAllTitle}
          >
            <Zap className={`w-4 h-4 text-amber-300 ${isApplying ? 'animate-bounce' : ''}`} />
            <span>{isApplying ? t.hdrApplying : t.hdrApplyAllBtn}</span>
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
            <span>{t.hdrTabDb}</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              activeTab === 'db' ? 'bg-teal-400 text-slate-900' : 'bg-slate-200 text-slate-700'
            }`}>
              {dbMatchCount}/{dbTotalCount} {t.hdrColumnsUnit}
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
            <span>{t.hdrTabUsers}</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              activeTab === 'users' ? 'bg-teal-400 text-slate-900' : 'bg-slate-200 text-slate-700'
            }`}>
              {usersMatchCount}/{usersTotalCount} {t.hdrColumnsUnit}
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
            <span>{t('hdrApplyTabBtn', { sheet: activeTab === 'db' ? 'db' : 'Users' })}</span>
          </button>
        </div>
      </div>

      {/* Sheet Summary Card */}
      {currentReport && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              {t.hdrSumTabName}
            </span>
            <span className="font-bold text-sm text-[#00204A] flex items-center gap-1.5 font-mono">
              <Table className="w-4 h-4 text-teal-600" />
              {currentReport.sheetTitle}
            </span>
          </div>

          <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              {t.hdrSumDataRows}
            </span>
            <span className="font-bold text-sm text-emerald-800 flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              {t('hdrSumDataRowsValue', { count: currentReport.dataRowCount })}
            </span>
          </div>

          <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              {t.hdrSumStdCols}
            </span>
            <span className="font-bold text-sm text-[#00204A] font-mono">
              {t('hdrSumStdColsValue', { count: currentReport.columns.length })}
            </span>
          </div>

          <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              {t.hdrSumCustomCols}
            </span>
            <span className="font-bold text-sm text-indigo-700 font-mono">
              {t('hdrSumCustomColsValue', { count: currentReport.customColumns.length })}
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
                {t('hdrMappingTitle', { tab: activeTab === 'db' ? t.hdrMappingTabDb : t.hdrMappingTabUsers })}
              </span>
            </h3>
            <p className="text-xs text-slate-500 pt-0.5">
              {t.hdrMappingSubtitle}
            </p>
          </div>

          <span className="text-xs text-slate-400 font-mono">
            {t('hdrMappingTotalCols', { count: currentColumns.length })}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                <th className="py-3 px-3 w-16 text-center">{t.hdrThColumn}</th>
                <th className="py-3 px-3">{t.hdrThStdTitle}</th>
                <th className="py-3 px-3">{t.hdrThCurrentTitle}</th>
                <th className="py-3 px-3">{t.hdrThFormat}</th>
                <th className="py-3 px-3">{t.hdrThStatus}</th>
                <th className="py-3 px-4">{t.hdrThDescription}</th>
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
                            {t.hdrMandatory}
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
                          {t.hdrNotInRow1}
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
      <AnimatePresence>
      {confirmTarget && (
        <AnimatedModalBackdrop
          key="hdr-confirm-modal"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={e => { if (e.target === e.currentTarget) setConfirmTarget(null); }}
        >
          <AnimatedModalCard className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center font-bold">
                  <Zap className="w-5 h-5 text-teal-700" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {t.hdrConfirmTitle}
                  </h3>
                  <span className="text-xs text-slate-500">
                    {t.hdrConfirmTarget} {confirmTarget === 'all' ? t.hdrConfirmTargetAll : confirmTarget === 'db' ? t.hdrConfirmTargetDb : t.hdrConfirmTargetUsers}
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
                <span>{t.hdrConfirmSafe}</span>
              </div>
              <p>
                {t.hdrConfirmNoOverwritePre}<strong>{t.hdrConfirmNoOverwriteEm}</strong>{t.hdrConfirmNoOverwritePost}
              </p>
              <ul className="list-disc list-inside space-y-1 text-slate-600 pl-1">
                <li>{t.hdrConfirmLi1Pre}<strong>{t.hdrConfirmLi1Em}</strong>{t.hdrConfirmLi1Post}</li>
                <li>{t.hdrConfirmLi2Pre}<code className="text-amber-700 font-semibold">DATE dd/mm/yyyy</code>{t.hdrConfirmLi2Sep}<code className="text-emerald-700 font-semibold">NUMBER #,##0</code>{t.hdrConfirmLi2Post}</li>
                <li>{t.hdrConfirmLi3}</li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => executeApply(confirmTarget)}
                className="btn-tactile px-5 py-2.5 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer"
              >
                <Zap className="w-4 h-4 text-amber-300" />
                <span>{t.hdrConfirmApplyBtn}</span>
              </button>
            </div>
          </AnimatedModalCard>
        </AnimatedModalBackdrop>
      )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* 2. LIVE APPLYING OVERLAY (Clear Loading Feedback)                          */}
      {/* ========================================================================= */}
      <AnimatePresence>
      {isApplying && (
        <AnimatedModalBackdrop
          key="hdr-applying-modal"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <AnimatedModalCard className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-teal-50 text-[#0F9E8E] mx-auto flex items-center justify-center animate-pulse">
              <RefreshCw className="w-7 h-7 animate-spin text-[#0F9E8E]" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-base text-slate-900">
                {t.hdrApplyingTitle}
              </h3>
              <p className="text-xs text-teal-700 font-medium font-mono">
                {applyProgressText || t.hdrProcessingApi}
              </p>
              <p className="text-[11px] text-slate-400 pt-1">
                {t.hdrDontClose}
              </p>
            </div>
          </AnimatedModalCard>
        </AnimatedModalBackdrop>
      )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* 3. RESULT MODAL (Clear Success or Failure Feedback)                        */}
      {/* ========================================================================= */}
      <AnimatePresence>
      {resultModal && (
        <AnimatedModalBackdrop
          key="hdr-result-modal"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={e => { if (e.target === e.currentTarget) setResultModal(null); }}
        >
          <AnimatedModalCard className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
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
                    {resultModal.success ? t.hdrStatusOk : t.hdrStatusFail}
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
                <span className="font-bold block mb-1">{t.hdrDetailsLabel}</span>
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
                  className="btn-tactile px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{t.hdrLoginAdminBtn}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setResultModal(null)}
                className="btn-tactile px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                {t.hdrCloseBtn}
              </button>
            </div>
          </AnimatedModalCard>
        </AnimatedModalBackdrop>
      )}
      </AnimatePresence>
    </div>
  );
};
