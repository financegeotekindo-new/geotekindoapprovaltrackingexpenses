import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Link2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Sparkles,
  UserCheck,
  XCircle
} from 'lucide-react';
import {
  autoLookupFeishuOpenIds,
  FeishuAdminConfig,
  FeishuMappingEntry,
  FeishuNotificationLogEntry,
  FeishuScannedUser,
  fetchFeishuAdminData,
  saveFeishuAdminConfig,
  testFeishuAndEmailNotification,
  upsertFeishuMapping
} from '../services/feishuService';
import { useLanguage } from '../utils/i18n';
import { SpringToggleSwitch } from './MotionPrimitives';

interface FeishuEmailAdminPanelProps {
  currentUserEmail?: string;
  showToast: (text: string, type?: 'ok' | 'err' | 'info') => void;
}

type AdminSubTab = 'config' | 'mappings' | 'logs';
type LogFilter = 'ALL' | 'SUCCESS' | 'SKIPPED_OR_ERR';

export default function FeishuEmailAdminPanel({
  currentUserEmail,
  showToast
}: FeishuEmailAdminPanelProps) {
  const { t, language } = useLanguage();
  const [subTab, setSubTab] = useState<AdminSubTab>('config');
  const [loading, setLoading] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [lookingUpAll, setLookingUpAll] = useState(false);
  const [lookingUpEmail, setLookingUpEmail] = useState<string | null>(null);
  const [testingConn, setTestingConn] = useState(false);
  const [savingMapping, setSavingMapping] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Config state
  const [feishuEnabled, setFeishuEnabled] = useState(true);
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [cardMode, setCardMode] = useState<'INTERACTIVE' | 'TEXT'>('INTERACTIVE');
  const [accountantEmail, setAccountantEmail] = useState('finance.geotekindo@gmail.com');
  const [gateAppUrl, setGateAppUrl] = useState('');
  const [hasCredentials, setHasCredentials] = useState(false);
  const [feishuAppId, setFeishuAppId] = useState('');
  const [feishuAppSecret, setFeishuAppSecret] = useState('');

  // Data lists
  const [users, setUsers] = useState<FeishuScannedUser[]>([]);
  const [mappings, setMappings] = useState<FeishuMappingEntry[]>([]);
  const [logs, setLogs] = useState<FeishuNotificationLogEntry[]>([]);

  // Test connection state
  const [testOpenId, setTestOpenId] = useState('');
  const [testEmail, setTestEmail] = useState(currentUserEmail || 'finance.geotekindo@gmail.com');
  const [testResultMsg, setTestResultMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Mapping editor state
  const [mappingSearch, setMappingSearch] = useState('');
  const [editGateEmail, setEditGateEmail] = useState('');
  const [editOpenId, setEditOpenId] = useState('');
  const [editFeishuName, setEditFeishuName] = useState('');
  const [editFeishuEmail, setEditFeishuEmail] = useState('');
  const [editMobileForLookup, setEditMobileForLookup] = useState('');
  const [editMappingStatus, setEditMappingStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [editNotifyEnabled, setEditNotifyEnabled] = useState(true);
  const [showMappingForm, setShowMappingForm] = useState(false);

  // Logs filter
  const [logFilter, setLogFilter] = useState<LogFilter>('ALL');

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const applyResponseData = useCallback((cfg?: FeishuAdminConfig, uList?: FeishuScannedUser[], mList?: FeishuMappingEntry[], lList?: FeishuNotificationLogEntry[]) => {
    if (cfg) {
      setFeishuEnabled(cfg.feishuNotifyEnabled !== false);
      setEmailEnabled(cfg.emailNotifyEnabled !== false);
      setCardMode(cfg.feishuCardMode === 'TEXT' ? 'TEXT' : 'INTERACTIVE');
      setAccountantEmail(cfg.accountantEmail || 'finance.geotekindo@gmail.com');
      setGateAppUrl(cfg.gateAppUrl || '');
      setHasCredentials(!!cfg.hasCredentials);
      if (cfg.feishuAppId) setFeishuAppId(cfg.feishuAppId);
    }
    if (Array.isArray(uList)) setUsers(uList);
    if (Array.isArray(mList)) setMappings(mList);
    if (Array.isArray(lList)) setLogs(lList);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchFeishuAdminData();
      if (res.success) {
        applyResponseData(res.config, res.users, res.mappings, res.logs);
      } else {
        setLoadError(res.error || 'Gagal memuat data konfigurasi Feishu & Email dari Webhook.');
      }
    } catch (e: any) {
      setLoadError(e?.message || 'Gagal memuat data Feishu & Email.');
    } finally {
      setLoading(false);
    }
  }, [applyResponseData]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSetCurrentAiStudioUrl = async () => {
    if (!currentOrigin) return;
    setGateAppUrl(currentOrigin);
    setSavingConfig(true);
    try {
      const res = await saveFeishuAdminConfig({ gateAppUrl: currentOrigin });
      if (res.success) {
        applyResponseData(res.config, res.users, res.mappings, res.logs);
        showToast(`GATE_APP_URL berhasil dikunci ke URL AI Studio: ${currentOrigin}`, 'ok');
      } else {
        showToast(res.error || 'Gagal menyimpan URL AI Studio.', 'err');
      }
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await saveFeishuAdminConfig({
        feishuNotifyEnabled: feishuEnabled,
        emailNotifyEnabled: emailEnabled,
        feishuCardMode: cardMode,
        accountantEmail: accountantEmail.trim(),
        gateAppUrl: gateAppUrl.trim(),
        feishuAppId: feishuAppId.trim() || undefined,
        feishuAppSecret: feishuAppSecret.trim() || undefined
      });
      if (res.success) {
        setFeishuAppSecret('');
        applyResponseData(res.config, res.users, res.mappings, res.logs);
        showToast('Konfigurasi Notifikasi Feishu & Email berhasil disimpan ke Google Sheets & Script Properties!', 'ok');
      } else {
        showToast(res.error || 'Gagal menyimpan konfigurasi.', 'err');
      }
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setTestResultMsg(null);
    try {
      const res = await testFeishuAndEmailNotification({
        targetOpenId: testOpenId.trim() || undefined,
        targetEmail: testEmail.trim() || undefined
      });
      const text = res.message || res.error || 'Pengujian selesai.';
      setTestResultMsg({ ok: !!res.success, text });
      showToast(text, res.success ? 'ok' : 'err');
      loadData();
    } finally {
      setTestingConn(false);
    }
  };

  const handleAutoLookupAll = async () => {
    setLookingUpAll(true);
    try {
      const allEmails = Array.from(
        new Set([
          ...users.map(u => u.email.trim().toLowerCase()),
          ...mappings.map(m => (m.feishuEmail || m.gateEmail).trim().toLowerCase())
        ].filter(Boolean))
      );
      const res = await autoLookupFeishuOpenIds({ emails: allEmails });
      if (res.success) {
        if (Array.isArray(res.mappings)) setMappings(res.mappings);
        showToast(res.message || 'Auto-Lookup selesai.', (res.matchedCount || 0) > 0 ? 'ok' : 'info');
      } else {
        showToast(res.error || 'Auto-Lookup gagal.', 'err');
      }
    } finally {
      setLookingUpAll(false);
    }
  };

  const handleSingleLookup = async (gateEmail: string, feishuEmail?: string, mobile?: string) => {
    const targetEmail = (feishuEmail || gateEmail).trim().toLowerCase();
    setLookingUpEmail(gateEmail);
    try {
      const res = await autoLookupFeishuOpenIds({
        gateEmail: gateEmail.trim().toLowerCase(),
        emails: targetEmail ? [targetEmail] : [],
        mobiles: mobile && mobile.trim() ? [mobile.trim()] : []
      });
      if (res.success) {
        if (Array.isArray(res.mappings)) {
          setMappings(res.mappings);
          const found = res.mappings.find(m => m.gateEmail === gateEmail.toLowerCase());
          if (found && found.openId && editGateEmail.toLowerCase() === gateEmail.toLowerCase()) {
            setEditOpenId(found.openId);
          }
        }
        showToast(res.message || 'Lookup selesai.', (res.matchedCount || 0) > 0 ? 'ok' : 'info');
      } else {
        showToast(res.error || 'Gagal mencari Open ID dari API Feishu.', 'err');
      }
    } finally {
      setLookingUpEmail(null);
    }
  };

  const handleOpenEditMapping = (row: {
    gateEmail: string;
    openId?: string;
    feishuName?: string;
    feishuEmail?: string;
    mappingStatus?: string;
    notifyEnabled?: boolean;
  }) => {
    setEditGateEmail(row.gateEmail);
    setEditOpenId(row.openId || '');
    setEditFeishuName(row.feishuName || '');
    setEditFeishuEmail(row.feishuEmail || row.gateEmail);
    setEditMappingStatus(row.mappingStatus === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE');
    setEditNotifyEnabled(row.notifyEnabled !== false);
    setShowMappingForm(true);
  };

  const handleSaveMappingForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editGateEmail.trim()) {
      showToast('Email akun GATE wajib diisi.', 'err');
      return;
    }
    setSavingMapping(true);
    try {
      const res = await upsertFeishuMapping({
        gateEmail: editGateEmail.trim().toLowerCase(),
        openId: editOpenId.trim(),
        feishuName: editFeishuName.trim(),
        feishuEmail: (editFeishuEmail || editGateEmail).trim().toLowerCase(),
        mappingStatus: editMappingStatus,
        notifyEnabled: editNotifyEnabled
      });
      if (res.success) {
        if (Array.isArray(res.mappings)) setMappings(res.mappings);
        showToast(res.message || 'Mapping berhasil disimpan!', 'ok');
        setShowMappingForm(false);
      } else {
        showToast(res.error || 'Gagal menyimpan mapping.', 'err');
      }
    } finally {
      setSavingMapping(false);
    }
  };

  const handleToggleNotify = async (row: FeishuMappingEntry) => {
    const res = await upsertFeishuMapping({
      ...row,
      notifyEnabled: !row.notifyEnabled
    });
    if (res.success && Array.isArray(res.mappings)) {
      setMappings(res.mappings);
      showToast(
        `Notifikasi Feishu untuk ${row.gateEmail} diubah menjadi ${!row.notifyEnabled ? 'AKTIF' : 'NONAKTIF'}.`,
        'ok'
      );
    } else {
      showToast(res.error || 'Gagal memperbarui status notifikasi.', 'err');
    }
  };

  // Merge Users sheet with Feishu_Mappings so every GATE user appears in the table
  const combinedRows = useMemo(() => {
    const mapByEmail = new Map<string, FeishuMappingEntry>();
    mappings.forEach(m => {
      mapByEmail.set(m.gateEmail.toLowerCase(), m);
    });

    const rows: Array<{
      gateEmail: string;
      userName: string;
      role: string;
      projectsRaw: string;
      openId: string;
      feishuName: string;
      feishuEmail: string;
      mappingStatus: string;
      notifyEnabled: boolean;
      lastSyncedAt: string;
      hasMappingRow: boolean;
    }> = [];

    const seen = new Set<string>();
    users.forEach(u => {
      const em = u.email.toLowerCase();
      seen.add(em);
      const m = mapByEmail.get(em);
      rows.push({
        gateEmail: em,
        userName: u.name || em,
        role: u.role || '-',
        projectsRaw: u.projectsRaw || 'ALL',
        openId: m?.openId || '',
        feishuName: m?.feishuName || u.name || '',
        feishuEmail: m?.feishuEmail || em,
        mappingStatus: m?.mappingStatus || 'ACTIVE',
        notifyEnabled: m ? m.notifyEnabled : true,
        lastSyncedAt: m?.lastSyncedAt || '-',
        hasMappingRow: !!m
      });
    });

    mappings.forEach(m => {
      const em = m.gateEmail.toLowerCase();
      if (!seen.has(em)) {
        rows.push({
          gateEmail: em,
          userName: m.feishuName || em,
          role: 'EXTERNAL / CUSTOM',
          projectsRaw: '-',
          openId: m.openId || '',
          feishuName: m.feishuName || '',
          feishuEmail: m.feishuEmail || em,
          mappingStatus: m.mappingStatus || 'ACTIVE',
          notifyEnabled: m.notifyEnabled,
          lastSyncedAt: m.lastSyncedAt || '-',
          hasMappingRow: true
        });
      }
    });

    const q = mappingSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      r =>
        r.gateEmail.includes(q) ||
        r.userName.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q) ||
        r.openId.toLowerCase().includes(q)
    );
  }, [users, mappings, mappingSearch]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'SUCCESS') return logs.filter(l => l.success);
    if (logFilter === 'SKIPPED_OR_ERR') return logs.filter(l => !l.success);
    return logs;
  }, [logs, logFilter]);

  const mappedActiveCount = useMemo(
    () => mappings.filter(m => m.openId && m.mappingStatus === 'ACTIVE' && m.notifyEnabled).length,
    [mappings]
  );

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#00204A] flex items-center justify-center text-teal-300 flex-shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-sm text-[#00204A]">
              {t.feishuPanelTitle}
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              {t.feishuPanelSub}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? t.settingsLoading : t.feishuRefreshBtn}</span>
          </button>
        </div>
      </div>

      {/* Status Bar Ringkas */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70">
          <span className="text-[11px] text-slate-500 block">{t.feishuStatusBotCard}</span>
          <div className="flex items-center gap-1.5 mt-1">
            {feishuEnabled && hasCredentials ? (
              <CheckCircle2 className="w-4 h-4 text-[#00A859] shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span className="text-xs font-bold text-[#00204A]">
              {!feishuEnabled
                ? t.feishuStatusInactive
                : hasCredentials
                  ? `${t.feishuStatusActive} (${cardMode === 'INTERACTIVE' ? (language === 'zh' ? '交互卡片' : language === 'en' ? 'Interactive Card' : 'Kartu Interaktif') : (language === 'zh' ? '文本' : language === 'en' ? 'Text' : 'Teks')})`
                  : t.feishuSecretMissing}
            </span>
          </div>
        </div>

        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70">
          <span className="text-[11px] text-slate-500 block">{t.feishuStatusEmailCard}</span>
          <div className="flex items-center gap-1.5 mt-1">
            {emailEnabled ? (
              <CheckCircle2 className="w-4 h-4 text-[#00A859] shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <span className="text-xs font-bold text-[#00204A]">
              {emailEnabled ? t.feishuStatusActive : t.feishuStatusInactive}
            </span>
          </div>
        </div>

        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70">
          <span className="text-[11px] text-slate-500 block">{t.feishuStatusMappingCard}</span>
          <span className="text-xs font-bold font-mono tabular-nums text-[#00204A] mt-1 block">
            {mappedActiveCount} / {combinedRows.length} {t.feishuMappedUsersUnit}
          </span>
        </div>

        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70">
          <span className="text-[11px] text-slate-500 block">Deep-Link AI Studio</span>
          <span className="text-xs font-bold text-[#00204A] mt-1 block truncate" title={gateAppUrl || '-'}>
            {gateAppUrl === currentOrigin
              ? t.feishuConnectedBadge
              : gateAppUrl
                ? gateAppUrl
                : t.feishuUnmappedBadge}
          </span>
        </div>
      </div>

      {loadError && (
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="font-bold">Webhook:</p>
            <p className="mt-0.5">{loadError}</p>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1.5 rounded-lg bg-amber-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {t.feishuRefreshBtn}
          </button>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
        <button
          type="button"
          onClick={() => setSubTab('config')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            subTab === 'config' ? 'bg-white text-[#00204A] shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>1. {t.feishuTabConfig}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('mappings')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            subTab === 'mappings' ? 'bg-white text-[#00204A] shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>2. {t.feishuTabMappings} ({mappedActiveCount}/{combinedRows.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('logs')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            subTab === 'logs' ? 'bg-white text-[#00204A] shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>3. {t.feishuTabLogs} ({logs.length})</span>
        </button>
      </div>

      {/* TAB 1: KONFIGURASI & UJI KONEKSI */}
      {subTab === 'config' && (
        <div className="space-y-5">
          <form onSubmit={handleSaveConfig} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Toggle Feishu */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h5 className="text-xs font-bold text-[#00204A]">{t.feishuEnableBotTitle}</h5>
                    <p className="text-[11px] text-slate-500">
                      {t.feishuEnableBotSub}
                    </p>
                  </div>
                  <SpringToggleSwitch
                    checked={feishuEnabled}
                    onChange={setFeishuEnabled}
                    ariaLabel={t.feishuEnableBotTitle}
                    onColorClass="bg-[#00A859]"
                    size="md"
                  />
                </div>

                <div className="pt-2 border-t border-slate-200/70">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {language === 'zh' ? '飞书消息卡片模式' : language === 'en' ? 'Feishu Bot Message Format' : 'Format Pesan Bot Feishu'}
                  </label>
                  <select
                    value={cardMode}
                    onChange={e => setCardMode(e.target.value as 'INTERACTIVE' | 'TEXT')}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-800 font-medium"
                  >
                    <option value="INTERACTIVE">
                      {language === 'zh' ? '交互式卡片 (含批准与驳回按钮)' : language === 'en' ? 'Interactive Card (Approve & Reject Buttons)' : 'Kartu Interaktif (Tombol Setujui & Tolak Langsung ke AI Studio)'}
                    </option>
                    <option value="TEXT">{language === 'zh' ? '纯文本消息 (Plain Text)' : language === 'en' ? 'Plain Text Message' : 'Pesan Teks Biasa (Plain Text)'}</option>
                  </select>
                </div>
              </div>

              {/* Toggle Email Internal */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h5 className="text-xs font-bold text-[#00204A]">{t.feishuEnableEmailTitle}</h5>
                    <p className="text-[11px] text-slate-500">
                      {t.feishuEnableEmailSub}
                    </p>
                  </div>
                  <SpringToggleSwitch
                    checked={emailEnabled}
                    onChange={setEmailEnabled}
                    ariaLabel={t.feishuEnableEmailTitle}
                    onColorClass="bg-[#00A859]"
                    size="md"
                  />
                </div>

                <div className="pt-2 border-t border-slate-200/70">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {t.feishuEmailSenderLabel}
                  </label>
                  <input
                    type="email"
                    value={accountantEmail}
                    onChange={e => setAccountantEmail(e.target.value)}
                    placeholder="finance.geotekindo@gmail.com"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-800 font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Deep-Link AI Studio URL */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#00204A]">
                    {t.feishuGateAppUrlLabel} (<span className="font-mono">GATE_APP_URL</span>)
                  </label>
                  <p className="text-[11px] text-slate-500">
                    {t.feishuAutoSyncDesc}
                  </p>
                </div>
                {currentOrigin && (
                  <button
                    type="button"
                    onClick={handleSetCurrentAiStudioUrl}
                    disabled={savingConfig}
                    className="px-3 py-1.5 rounded-lg bg-[#002B7F] hover:bg-[#00204A] text-white text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{t.feishuUseCurrentUrlBtn}</span>
                  </button>
                )}
              </div>
              <input
                type="url"
                value={gateAppUrl}
                onChange={e => setGateAppUrl(e.target.value)}
                placeholder={currentOrigin || 'https://ais-pre-...run.app'}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-800 font-mono"
              />
            </div>

            {/* Kredensial Feishu App ID & App Secret (Disimpan di Script Properties GAS) */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#00204A]" />
                  <h5 className="text-xs font-bold text-[#00204A]">
                    {t.feishuAutoSyncTitle} (<span className="font-mono">ScriptProperties</span>)
                  </h5>
                </div>
                <span className="text-[11px] font-semibold text-slate-600">
                  {hasCredentials ? t.feishuSecretConfigured : t.feishuSecretMissing}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {t.feishuCallbackNote}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {t.feishuAppIdLabel}
                  </label>
                  <input
                    type="text"
                    value={feishuAppId}
                    onChange={e => setFeishuAppId(e.target.value)}
                    placeholder="cli_a6xxxxxxxxxxxx"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {t.feishuAppSecretLabel}
                  </label>
                  <input
                    type="password"
                    value={feishuAppSecret}
                    onChange={e => setFeishuAppSecret(e.target.value)}
                    placeholder={hasCredentials ? '••••••••••••••••••••••••' : 'App Secret'}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-800 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={savingConfig}
                className="btn-tactile px-4 py-2 rounded-lg bg-[#00A859] hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{savingConfig ? t.feishuSavingBtn : t.feishuSaveConfigBtn}</span>
              </button>
            </div>
          </form>

          {/* Box Uji Koneksi & Kirim Kartu/Email Uji Coba */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <h5 className="text-xs font-bold text-[#00204A] flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 text-[#0F9E8E]" />
              <span>{t.feishuTestTitle}</span>
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {t.feishuTestOpenIdLabel}
                </label>
                <input
                  type="text"
                  value={testOpenId}
                  onChange={e => setTestOpenId(e.target.value)}
                  placeholder="ou_xxxxxxxxxxxxxxxx"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {t.feishuTestEmailTargetLabel}
                </label>
                <input
                  type="email"
                  value={testEmail}
                  onChange={e => setTestEmail(e.target.value)}
                  placeholder="nama@geotekindo.com"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-800 font-mono"
                />
              </div>
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testingConn}
                className="px-4 py-2 rounded-lg bg-[#00204A] hover:bg-[#002B7F] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{testingConn ? t.feishuTestSendingBtn : t.feishuTestSendBtn}</span>
              </button>
            </div>

            {testResultMsg && (
              <div
                className={`p-3 rounded-lg border text-xs font-medium ${
                  testResultMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {testResultMsg.text}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PEMETAAN AKUN FEISHU (Feishu_Mappings) */}
      {subTab === 'mappings' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={mappingSearch}
                onChange={e => setMappingSearch(e.target.value)}
                placeholder={t.feishuSearchMappingPlaceholder}
                className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-800"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleAutoLookupAll}
                disabled={lookingUpAll}
                className="px-3.5 py-2 rounded-lg bg-[#002B7F] hover:bg-[#00204A] text-white text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <Sparkles className={`w-3.5 h-3.5 ${lookingUpAll ? 'animate-spin' : ''}`} />
                <span>
                  {lookingUpAll ? t.settingsLoading : t.feishuAutoLookupAllBtn}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditGateEmail('');
                  setEditOpenId('');
                  setEditFeishuName('');
                  setEditFeishuEmail('');
                  setEditMobileForLookup('');
                  setEditMappingStatus('ACTIVE');
                  setEditNotifyEnabled(true);
                  setShowMappingForm(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.feishuManualAddBtn}</span>
              </button>
            </div>
          </div>

          {/* Form Edit / Tambah Mapping Manual */}
          {showMappingForm && (
            <form
              onSubmit={handleSaveMappingForm}
              className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold text-[#00204A]">
                  {t.feishuManualFormTitle}
                </h5>
                <button
                  type="button"
                  onClick={() => setShowMappingForm(false)}
                  className="text-xs text-slate-500 hover:text-slate-800 underline"
                >
                  {t.feishuCloseBtn}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {t.userEmailLabel} (GATE)
                  </label>
                  <input
                    type="email"
                    required
                    value={editGateEmail}
                    onChange={e => setEditGateEmail(e.target.value)}
                    placeholder="user@geotekindo.com"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {t.userEmailLabel} / {t.userPhoneLabel} (Feishu)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={editMobileForLookup || editFeishuEmail}
                      onChange={e => {
                        const v = e.target.value;
                        if (v.includes('@')) {
                          setEditFeishuEmail(v);
                          setEditMobileForLookup('');
                        } else {
                          setEditMobileForLookup(v);
                        }
                      }}
                      placeholder="Email Feishu / +62812..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleSingleLookup(editGateEmail, editFeishuEmail, editMobileForLookup)
                      }
                      disabled={!editGateEmail || lookingUpEmail === editGateEmail}
                      className="px-2.5 py-2 rounded-lg bg-[#00204A] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      {t.feishuLookupBtn}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {t.feishuThOpenId} (<span className="font-mono">ou_...</span>)
                  </label>
                  <input
                    type="text"
                    value={editOpenId}
                    onChange={e => setEditOpenId(e.target.value)}
                    placeholder="ou_xxxxxxxxxxxxxxxx"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {t.userNameLabel} (Feishu)
                  </label>
                  <input
                    type="text"
                    value={editFeishuName}
                    onChange={e => setEditFeishuName(e.target.value)}
                    placeholder={t.userNameLabel}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div className="flex items-center gap-4 pt-2">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editNotifyEnabled}
                      onChange={e => setEditNotifyEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#00A859] rounded"
                    />
                    <span>{t.feishuStatusActive}</span>
                  </label>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingMapping}
                    className="px-4 py-2 rounded-lg bg-[#00A859] hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    {savingMapping ? t.feishuSavingBtn : t.feishuSaveMappingBtn}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Tabel Daftar User & Mapping Feishu */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                  <th className="py-2.5 px-3">{t.feishuThUser}</th>
                  <th className="py-2.5 px-3">{t.feishuThRoleProject}</th>
                  <th className="py-2.5 px-3">{t.feishuThOpenId}</th>
                  <th className="py-2.5 px-3">{t.feishuThNotifyStatus}</th>
                  <th className="py-2.5 px-3 text-right">{t.feishuThActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {combinedRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      {t.umEmptyList}
                    </td>
                  </tr>
                ) : (
                  combinedRows.map(r => {
                    const isMapped = !!r.openId && r.mappingStatus === 'ACTIVE';
                    return (
                      <tr key={r.gateEmail} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{r.userName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{r.gateEmail}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-800">{r.role}</div>
                          <div className="font-mono text-[11px] text-slate-500">{r.projectsRaw}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {r.openId ? (
                            <span className="text-[#00204A] font-semibold">{r.openId}</span>
                          ) : (
                            <span className="text-slate-400">{t.feishuUnmappedBadge}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-[11px] text-slate-700">
                            <span>
                              Feishu: {isMapped && r.notifyEnabled ? t.feishuStatusActive : t.feishuStatusInactive}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>Email: {emailEnabled ? t.feishuStatusActive : t.feishuStatusInactive}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSingleLookup(r.gateEmail, r.feishuEmail)}
                              disabled={lookingUpEmail === r.gateEmail}
                              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold whitespace-nowrap shrink-0"
                              title={t.feishuLookupBtn}
                            >
                              {lookingUpEmail === r.gateEmail ? t.settingsLoading : t.feishuLookupBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditMapping(r)}
                              className="px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-[#002B7F] text-[11px] font-semibold whitespace-nowrap shrink-0"
                            >
                              {t.feishuEditBtn}
                            </button>
                            {r.openId && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleNotify({
                                    gateEmail: r.gateEmail,
                                    openId: r.openId,
                                    feishuName: r.feishuName,
                                    feishuEmail: r.feishuEmail,
                                    mappingStatus: r.mappingStatus,
                                    notifyEnabled: r.notifyEnabled
                                  })
                                }
                                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold whitespace-nowrap shrink-0"
                              >
                                {r.notifyEnabled ? t.feishuStatusInactive : t.feishuStatusActive}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: RIWAYAT LOG NOTIFIKASI (Notification_Log) */}
      {subTab === 'logs' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setLogFilter('ALL')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition whitespace-nowrap shrink-0 ${
                  logFilter === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t.feishuLogFilterAll} ({logs.length})
              </button>
              <button
                type="button"
                onClick={() => setLogFilter('SUCCESS')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition whitespace-nowrap shrink-0 ${
                  logFilter === 'SUCCESS' ? 'bg-white text-[#00A859] shadow-xs' : 'text-slate-600'
                }`}
              >
                {t.feishuSuccessCountUnit} ({logs.filter(l => l.success).length})
              </button>
              <button
                type="button"
                onClick={() => setLogFilter('SKIPPED_OR_ERR')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition whitespace-nowrap shrink-0 ${
                  logFilter === 'SKIPPED_OR_ERR' ? 'bg-white text-amber-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                {language === 'zh' ? '跳过 / 失败' : language === 'en' ? 'Skipped / Failed' : 'Dilewati / Gagal'} ({logs.filter(l => !l.success).length})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                  <th className="py-2.5 px-3">{t.feishuThTime}</th>
                  <th className="py-2.5 px-3">{t.feishuThChannel}</th>
                  <th className="py-2.5 px-3">{t.colVoucher} & {t.colStatus}</th>
                  <th className="py-2.5 px-3">{t.feishuThTarget}</th>
                  <th className="py-2.5 px-3">{t.feishuThDetail}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      {t.feishuLogEmpty}
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((l, idx) => {
                    const isEmailChannel = l.idempotencyKey.startsWith('email_notify:');
                    return (
                      <tr key={`${l.idempotencyKey}_${idx}`} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[11px] text-slate-600 whitespace-nowrap">
                          {l.sentAt}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                            {isEmailChannel ? (
                              <>
                                <Mail className="w-3.5 h-3.5 text-blue-700" />
                                <span>Email</span>
                              </>
                            ) : (
                              <>
                                <MessageSquare className="w-3.5 h-3.5 text-teal-700" />
                                <span>Feishu</span>
                              </>
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          <div className="font-bold text-[#00204A]">{l.voucherNo || '-'}</div>
                          <div className="text-[11px] text-slate-500">{l.status}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                          {l.recipientEmail || '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          {l.success ? (
                            <span className="text-[#00A859] font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.feishuSuccessCountUnit} ({l.messageId || 'OK'})</span>
                            </span>
                          ) : (
                            <span className="text-amber-700 text-[11px]">
                              {l.error || '-'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
