import React, { useEffect, useState } from 'react';
import {
  Radio,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Save,
  Loader2,
  ShieldCheck
} from 'lucide-react';
import { SpringToggleSwitch } from './MotionPrimitives';
import {
  AppSystemMode,
  MAX_MAINTENANCE_MESSAGE_LENGTH,
  SystemModeState
} from '../services/systemModeService';
import { useLanguage } from '../utils/i18n';

interface SystemModeControlCardProps {
  systemMode: SystemModeState;
  updating: boolean;
  onChangeMode: (nextMode: AppSystemMode, customMessage: string) => Promise<void>;
  onSaveMessage: (customMessage: string) => Promise<void>;
}

function formatUpdatedAt(iso?: string, lang: 'id' | 'en' | 'zh' = 'id'): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const locale = lang === 'zh' ? 'zh-CN' : lang === 'en' ? 'en-US' : 'id-ID';
    return d.toLocaleString(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

export const SystemModeControlCard: React.FC<SystemModeControlCardProps> = ({
  systemMode,
  updating,
  onChangeMode,
  onSaveMessage
}) => {
  const { language } = useLanguage();
  const isMaintenance = systemMode.mode === 'maintenance';
  const [draftMessage, setDraftMessage] = useState<string>(systemMode.message || '');
  const [confirmMaintenance, setConfirmMaintenance] = useState<boolean>(false);

  useEffect(() => {
    setDraftMessage(systemMode.message || '');
  }, [systemMode.message]);

  useEffect(() => {
    if (isMaintenance) {
      setConfirmMaintenance(false);
    }
  }, [isMaintenance]);

  const copy =
    language === 'zh'
      ? {
          title: '系统运行模式',
          subtitle: '控制所有非超级管理员用户的系统访问权限',
          liveLabel: 'Live',
          maintenanceLabel: 'Maintenance',
          statusLiveDesc: '系统正常运行中，所有已注册用户均可访问。',
          statusMaintDesc: '维护模式已开启。非超级管理员用户将看到维护提示页，超级管理员仍可正常操作。',
          msgLabel: '维护通知内容（可选）',
          msgPlaceholder: '例如：正在进行财务数据同步与系统升级，预计 30 分钟后恢复。',
          saveMsgBtn: '保存通知内容',
          confirmTitle: '确认切换到维护模式？',
          confirmDesc: '启用后，所有 Maker、Checker、Approver 和 Viewer 将暂时无法使用应用，直到您切回 Live 模式。',
          confirmCancel: '取消',
          confirmProceed: '确认开启 Maintenance',
          updatedByPrefix: '最后更新：'
        }
      : language === 'en'
      ? {
          title: 'System Operational Mode',
          subtitle: 'Control application availability for all non-Super Admin users',
          liveLabel: 'Live',
          maintenanceLabel: 'Maintenance',
          statusLiveDesc: 'System is operating normally. All authorized users can access the app.',
          statusMaintDesc: 'Maintenance mode is active. Non-Super Admin users see a maintenance screen while Super Admin retains full access.',
          msgLabel: 'Maintenance Notice (Optional)',
          msgPlaceholder: 'e.g. Scheduled database synchronization in progress. Estimated recovery in 30 minutes.',
          saveMsgBtn: 'Save Notice',
          confirmTitle: 'Switch application to Maintenance mode?',
          confirmDesc: 'All Maker, Checker, Approver, and Viewer users will be temporarily paused until you switch back to Live.',
          confirmCancel: 'Cancel',
          confirmProceed: 'Activate Maintenance',
          updatedByPrefix: 'Last updated:'
        }
      : {
          title: 'Mode Operasional Sistem',
          subtitle: 'Atur ketersediaan aplikasi untuk seluruh pengguna non-Super Admin',
          liveLabel: 'Live',
          maintenanceLabel: 'Maintenance',
          statusLiveDesc: 'Sistem berjalan normal. Seluruh pengguna terdaftar dapat mengakses aplikasi.',
          statusMaintDesc: 'Mode Maintenance aktif. Pengguna non-Super Admin akan melihat halaman pemeliharaan, sementara Super Admin tetap dapat mengakses penuh.',
          msgLabel: 'Pesan Pemeliharaan (Opsional)',
          msgPlaceholder: 'Contoh: Sedang dilakukan pembaruan sistem & sinkronisasi data. Estimasi selesai 30 menit.',
          saveMsgBtn: 'Simpan Pesan',
          confirmTitle: 'Aktifkan Mode Maintenance?',
          confirmDesc: 'Seluruh pengguna Maker, Checker, Approver, dan Viewer tidak dapat mengakses aplikasi sementara hingga mode dikembalikan ke Live.',
          confirmCancel: 'Batal',
          confirmProceed: 'Ya, Aktifkan Maintenance',
          updatedByPrefix: 'Terakhir diubah:'
        };

  const requestModeChange = async (target: AppSystemMode) => {
    if (updating) return;
    if (target === systemMode.mode) return;
    if (target === 'maintenance') {
      setConfirmMaintenance(true);
      return;
    }
    setConfirmMaintenance(false);
    await onChangeMode('live', draftMessage);
  };

  const handleConfirmMaintenance = async () => {
    if (updating) return;
    setConfirmMaintenance(false);
    await onChangeMode('maintenance', draftMessage);
  };

  const isMessageDirty = draftMessage.trim() !== (systemMode.message || '').trim();
  const formattedTime = formatUpdatedAt(systemMode.updatedAt, language);

  return (
    <div
      className={`rounded-xl border p-4 sm:p-5 shadow-xs space-y-4 transition-colors ${
        isMaintenance
          ? 'bg-amber-50/60 border-amber-300'
          : 'bg-white border-slate-200'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
              isMaintenance
                ? 'bg-amber-100 text-amber-700 border border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            {isMaintenance ? <Wrench className="w-5 h-5" /> : <Radio className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-bold text-[#00204A]">{copy.title}</h4>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold tracking-wide uppercase border ${
                  isMaintenance
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isMaintenance ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                  }`}
                />
                {isMaintenance ? copy.maintenanceLabel : copy.liveLabel}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">{copy.subtitle}</p>
          </div>
        </div>

        {/* Toggle Control: Maintenance <-> Live */}
        <div className="flex items-center justify-between sm:justify-end gap-3 bg-white/90 border border-slate-200 rounded-xl px-3.5 py-2 self-start sm:self-center">
          <button
            type="button"
            disabled={updating}
            onClick={() => requestModeChange('maintenance')}
            className={`text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              isMaintenance ? 'text-amber-700' : 'text-slate-400 hover:text-slate-700'
            }`}
          >
            {copy.maintenanceLabel}
          </button>

          <SpringToggleSwitch
            checked={!isMaintenance}
            onChange={(nextIsLive) => requestModeChange(nextIsLive ? 'live' : 'maintenance')}
            ariaLabel={`${copy.liveLabel} / ${copy.maintenanceLabel}`}
            disabled={updating}
            size="md"
            onColorClass="bg-emerald-600"
            offColorClass="bg-amber-500"
          />

          <button
            type="button"
            disabled={updating}
            onClick={() => requestModeChange('live')}
            className={`text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              !isMaintenance ? 'text-emerald-700' : 'text-slate-400 hover:text-slate-700'
            }`}
          >
            {copy.liveLabel}
          </button>

          {updating && <Loader2 className="w-3.5 h-3.5 text-slate-500 animate-spin" />}
        </div>
      </div>

      {/* Status Explanation */}
      <div
        className={`flex items-start gap-2.5 px-3 py-2.5 rounded-lg text-xs border ${
          isMaintenance
            ? 'bg-amber-100/60 border-amber-200 text-amber-900'
            : 'bg-slate-50 border-slate-200/80 text-slate-600'
        }`}
      >
        {isMaintenance ? (
          <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
        )}
        <p className="leading-relaxed">{isMaintenance ? copy.statusMaintDesc : copy.statusLiveDesc}</p>
      </div>

      {/* Inline Confirmation when switching Live -> Maintenance */}
      {confirmMaintenance && !isMaintenance && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-amber-950">{copy.confirmTitle}</p>
              <p className="text-xs text-amber-800 leading-relaxed">{copy.confirmDesc}</p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={updating}
              onClick={() => setConfirmMaintenance(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
            >
              {copy.confirmCancel}
            </button>
            <button
              type="button"
              disabled={updating}
              onClick={handleConfirmMaintenance}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {updating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{copy.confirmProceed}</span>
            </button>
          </div>
        </div>
      )}

      {/* Optional Custom Maintenance Message */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="gate-maintenance-message"
            className="text-xs font-semibold text-slate-700"
          >
            {copy.msgLabel}
          </label>
          <span className="text-[11px] font-mono text-slate-400">
            {draftMessage.length}/{MAX_MAINTENANCE_MESSAGE_LENGTH}
          </span>
        </div>
        <textarea
          id="gate-maintenance-message"
          rows={2}
          maxLength={MAX_MAINTENANCE_MESSAGE_LENGTH}
          value={draftMessage}
          onChange={(e) => setDraftMessage(e.target.value)}
          placeholder={copy.msgPlaceholder}
          disabled={updating}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00204A]/20 focus:border-[#00204A] resize-none disabled:opacity-60"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="text-[11px] text-slate-500">
            {(systemMode.updatedBy || formattedTime) && (
              <span>
                {copy.updatedByPrefix}{' '}
                <span className="font-semibold text-slate-700">
                  {[systemMode.updatedBy, formattedTime].filter(Boolean).join(' • ')}
                </span>
              </span>
            )}
          </div>

          {isMessageDirty && (
            <button
              type="button"
              disabled={updating}
              onClick={() => onSaveMessage(draftMessage)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00204A] hover:bg-[#00306E] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              {updating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{copy.saveMsgBtn}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
