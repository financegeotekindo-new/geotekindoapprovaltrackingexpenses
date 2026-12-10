import React from 'react';
import { Wrench, RefreshCw, LogOut, ShieldCheck } from 'lucide-react';
import { SystemModeState } from '../services/systemModeService';
import { useLanguage } from '../utils/i18n';

interface MaintenanceOverlayProps {
  systemMode: SystemModeState;
  isLoggedIn: boolean;
  checking: boolean;
  onRefreshStatus: () => void;
  onLogoutOrAdminLogin: () => void;
}

export const MaintenanceOverlay: React.FC<MaintenanceOverlayProps> = ({
  systemMode,
  isLoggedIn,
  checking,
  onRefreshStatus,
  onLogoutOrAdminLogin
}) => {
  const { language } = useLanguage();

  const copy =
    language === 'zh'
      ? {
          badge: '系统维护中',
          title: 'GATE 正在进行系统维护',
          defaultMsg:
            '我们正在进行系统更新与数据维护以提升服务稳定性。请稍后点击下方按钮重新检查状态。',
          refreshBtn: '检查系统状态',
          checkingBtn: '正在检查...',
          logoutBtn: '退出登录 / 切换账号',
          adminLoginBtn: '超级管理员登录',
          updatedLabel: '更新时间'
        }
      : language === 'en'
      ? {
          badge: 'Maintenance Mode',
          title: 'GATE is Currently Under Maintenance',
          defaultMsg:
            'Scheduled system updates and data maintenance are currently in progress. Please check back shortly.',
          refreshBtn: 'Check Status',
          checkingBtn: 'Checking...',
          logoutBtn: 'Sign Out / Switch Account',
          adminLoginBtn: 'Super Admin Sign In',
          updatedLabel: 'Updated'
        }
      : {
          badge: 'Mode Maintenance',
          title: 'GATE Sedang Dalam Pemeliharaan',
          defaultMsg:
            'Saat ini sedang dilakukan pemeliharaan dan pembaruan sistem oleh administrator. Silakan periksa kembali beberapa saat lagi.',
          refreshBtn: 'Periksa Status',
          checkingBtn: 'Memeriksa...',
          logoutBtn: 'Keluar / Ganti Akun',
          adminLoginBtn: 'Login Super Admin',
          updatedLabel: 'Diperbarui'
        };

  const formattedTime = (() => {
    if (!systemMode.updatedAt) return '';
    try {
      const d = new Date(systemMode.updatedAt);
      if (isNaN(d.getTime())) return '';
      const locale = language === 'zh' ? 'zh-CN' : language === 'en' ? 'en-US' : 'id-ID';
      return d.toLocaleString(locale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  })();

  const noticeText = systemMode.message?.trim() || copy.defaultMsg;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4 sm:p-6 font-sans antialiased">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
        {/* Top Navy Accent */}
        <div className="h-1.5 bg-[#00204A] w-full" />

        <div className="p-6 sm:p-8 text-center space-y-5">
          {/* Brand Logo */}
          <div className="flex flex-col items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}logogate.png`}
              alt="GATE"
              className="h-11 w-auto object-contain"
            />
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
              <Wrench className="w-7 h-7" />
            </div>
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              {copy.badge}
            </span>
            <h1 className="text-xl font-extrabold text-[#00204A] tracking-tight">
              {copy.title}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              {noticeText}
            </p>
          </div>

          {formattedTime && (
            <p className="text-xs text-slate-400">
              {copy.updatedLabel}: {formattedTime}
            </p>
          )}

          <div className="pt-2 flex flex-col gap-2.5">
            <button
              type="button"
              disabled={checking}
              onClick={onRefreshStatus}
              className="w-full py-2.5 px-4 rounded-xl bg-[#00204A] hover:bg-[#00306E] text-white text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? copy.checkingBtn : copy.refreshBtn}</span>
            </button>

            <button
              type="button"
              onClick={onLogoutOrAdminLogin}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {isLoggedIn ? (
                <>
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{copy.logoutBtn}</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-[#00204A]" />
                  <span>{copy.adminLoginBtn}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
