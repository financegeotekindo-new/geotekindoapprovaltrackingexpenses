/**
 * GATE v3.14.0 — SettingsPanel: Sesi Aktif & Logout Semua Device (Paket 1)
 * =========================================================================
 * Menampilkan daftar sesi login aktif (dari Firestore via webhook) dan tombol
 * "Logout Semua Device" yang mencabut seluruh sesi user di semua perangkat.
 * Dipasang di view Pengaturan, tepat di bawah card Keamanan Akun.
 */

import { useCallback, useEffect, useState } from 'react';
import { MonitorSmartphone, RefreshCw, LogOut, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../types';
import { getActiveSessionList, logoutAllDevices, SessionInfo } from '../services/sessionService';

interface SettingsPanelProps {
  currentUser: UserProfile | null;
  onAllSessionsRevoked: () => void;
  showToast: (text: string, type?: 'ok' | 'err' | 'info') => void;
}

/** Parse userAgent menjadi label perangkat yang mudah dibaca. */
function describeDevice(ua?: string): { device: string; browser: string } {
  const s = String(ua || '').toLowerCase();
  if (!s) return { device: 'Perangkat tidak dikenal', browser: '-' };
  let device = 'Desktop';
  if (/iphone|ipad|ipod/.test(s)) device = 'iPhone / iPad';
  else if (/android/.test(s)) device = 'Android';
  else if (/mobile/.test(s)) device = 'Perangkat mobile';
  else if (/macintosh|mac os/.test(s)) device = 'Mac';
  else if (/windows/.test(s)) device = 'Windows';
  else if (/linux/.test(s)) device = 'Linux';
  let browser = 'Browser lain';
  if (s.indexOf('edg/') !== -1) browser = 'Microsoft Edge';
  else if (s.indexOf('opr/') !== -1 || s.indexOf('opera') !== -1) browser = 'Opera';
  else if (s.indexOf('chrome') !== -1 || s.indexOf('crios') !== -1) browser = 'Chrome';
  else if (s.indexOf('firefox') !== -1 || s.indexOf('fxios') !== -1) browser = 'Firefox';
  else if (s.indexOf('safari') !== -1) browser = 'Safari';
  return { device, browser };
}

function formatTs(iso?: string): string {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '-';
  }
}

export default function SettingsPanel({ currentUser, onAllSessionsRevoked, showToast }: SettingsPanelProps) {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    if (!currentUser?.email) return;
    setLoading(true);
    try {
      const list = await getActiveSessionList(currentUser.email);
      setSessions(list);
    } catch {
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, [currentUser?.email]);

  useEffect(() => {
    load();
  }, [load]);

  const handleLogoutAll = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setRevoking(true);
    try {
      const res = await logoutAllDevices();
      if (res.success) {
        showToast(`Semua sesi dicabut (${res.sessionsRevoked ?? 0} sesi). Anda akan keluar.`, 'ok');
        setConfirming(false);
        onAllSessionsRevoked();
      } else {
        showToast(res.message, 'err');
      }
    } catch {
      showToast('Gagal menghubungi server.', 'err');
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 flex-shrink-0">
            <MonitorSmartphone className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-xs text-[#00204A]">Sesi Aktif</h4>
            <p className="text-[11px] text-slate-500">
              Perangkat yang sedang login ke akun ini.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="px-3.5 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Memuat...' : 'Muat Ulang'}</span>
        </button>
      </div>

      {/* Daftar sesi */}
      <div className="space-y-2">
        {sessions.length === 0 && (
          <p className="text-[11px] text-slate-400 italic">
            {loading ? 'Memuat...' : 'Tidak ada sesi aktif.'}
          </p>
        )}
        {sessions.map((s) => {
          const { device, browser } = describeDevice(s.deviceInfo?.userAgent);
          return (
            <div
              key={s.sessionId}
              className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 ${
                s.current ? 'border-teal-300 bg-teal-50/50' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  {device} · {browser}
                  {s.current && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 border border-teal-300 text-teal-700 px-1.5 py-0.5 text-[10px] font-bold">
                      <ShieldCheck className="w-3 h-3" /> Perangkat ini
                    </span>
                  )}
                </p>
                <p className="text-[10px] text-slate-500">
                  Login: {formatTs(s.createdAt)} · Aktivitas terakhir: {formatTs(s.lastActivity)}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Logout semua device */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleLogoutAll}
          disabled={revoking}
          className={`px-3.5 py-2 font-semibold text-xs rounded-lg border flex items-center gap-1.5 transition ${
            confirming
              ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600'
              : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
          }`}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>
            {revoking
              ? 'Mencabut sesi...'
              : confirming
                ? 'Klik lagi untuk konfirmasi'
                : 'Logout Semua Device'}
          </span>
        </button>
        {confirming && !revoking && (
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="text-[11px] text-slate-500 hover:text-slate-700 underline"
          >
            Batal
          </button>
        )}
      </div>
    </div>
  );
}
