import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, AlertCircle, Mail, ChevronRight, KeyRound, CheckCircle2, RefreshCw, RotateCcw } from 'lucide-react';
import { UserProfile } from '../types';
import { useLanguage, LanguageSwitcher } from '../utils/i18n';
import { GeotekindoPolosLogo, GeoharbourPolosLogo } from './BrandLogos';
import { GATE_LOGO_BASE64 } from '../constants/logoData';
import {
  verifyUserPasswordViaWebhook,
  changePasswordViaWebhook
} from '../services/passwordService';
import { storeLocalSession, clearLocalSession } from '../services/sessionService';
import { getWebhookUrl, saveWebhookUrl, saveWebhookAuthKey } from '../services/autoSyncService';
import { subscribeToSharedWorkspace, fetchSharedWorkspaceFromCloud } from '../services/firestoreService';
import { resetAllLocalCacheAndReload, sanitizeWebhookUrl, getSiteWebhookDiagnostics } from '../config/webhookConfig';
import { VERSION } from '../config/version';
import { DEMO_VIEWER_PROFILE } from '../utils/demoViewerMask';
import ResetCacheConfirmModal from './ResetCacheConfirmModal';
import { AnimatePresence } from 'framer-motion';
import { AnimatedModalBackdrop, AnimatedModalCard } from './MotionPrimitives';

interface LoginPageProps {
  // v3.14.0: param kedua = sesi persisten (token 64-hex + sessionId), opsional.
  onLoginSuccess: (user: UserProfile, session?: { token: string; sessionId: string }) => void;
  webhookUrl?: string | null;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess, webhookUrl }) => {
  const { t, setLanguage } = useLanguage();

  // Always default the Login Page to English (GB) on mount; users can still
  // switch languages freely with the LanguageSwitcher on the login screen.
  useEffect(() => {
    setLanguage('en');
  }, []);
  const [hasWebhook, setHasWebhook] = useState<boolean>(() => {
    try {
      return getSiteWebhookDiagnostics().ok && Boolean(webhookUrl || getWebhookUrl());
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let isMounted = true;
    const siteOk = getSiteWebhookDiagnostics().ok;

    if (webhookUrl && webhookUrl.trim().length > 0) {
      const clean = sanitizeWebhookUrl(webhookUrl);
      setHasWebhook(siteOk && Boolean(clean));
      saveWebhookUrl(clean);
    } else {
      try {
        const local = getWebhookUrl();
        if (local && local.trim().length > 0) {
          setHasWebhook(siteOk);
        }
      } catch {
        setHasWebhook(false);
      }
    }

    // Direct cloud fetch from Firestore — ensures incognito & fresh browsers sync immediately
    fetchSharedWorkspaceFromCloud().then(session => {
      if (!isMounted) return;
      if (session?.webhookUrl) {
        const clean = sanitizeWebhookUrl(session.webhookUrl);
        setHasWebhook(getSiteWebhookDiagnostics().ok && Boolean(clean));
        saveWebhookUrl(clean);
        if (session.authKey) {
          saveWebhookAuthKey(session.authKey);
        }
      }
    }).catch(() => {});

    // Real-time listener for any webhook connection updates
    const unsub = subscribeToSharedWorkspace((session) => {
      if (!isMounted) return;
      if (session.isConnected && session.webhookUrl) {
        const clean = sanitizeWebhookUrl(session.webhookUrl);
        setHasWebhook(getSiteWebhookDiagnostics().ok && Boolean(clean));
        saveWebhookUrl(clean);
        if (session.authKey) {
          saveWebhookAuthKey(session.authKey);
        }
      } else if (!session.isConnected) {
        try {
          setHasWebhook(getSiteWebhookDiagnostics().ok && Boolean(getWebhookUrl()));
        } catch {
          setHasWebhook(false);
        }
      }
    });

    return () => {
      isMounted = false;
      if (typeof unsub === 'function') unsub();
    };
  }, [webhookUrl]);

  const [email, setEmail] = useState(() => localStorage.getItem('gate_remembered_email') || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => localStorage.getItem('gate_remember_me') !== 'false');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  // v3.16.1 — Reset Cache now requires explicit confirmation before the
  // (whitelist-mode) cache reset runs.
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resettingCache, setResettingCache] = useState(false);

  // [GATE default-reset] Full-screen modal paksa ganti sandi.
  // Muncul setelah login berhasil jika server mengirim mustChangePassword=true.
  // User TIDAK BISA close modal atau masuk ke aplikasi sebelum ganti sandi.
  const [mustChangeOpen, setMustChangeOpen] = useState(false);
  const [mustChangeProfile, setMustChangeProfile] = useState<UserProfile | null>(null);
  const [mustOldPass, setMustOldPass] = useState('');
  const [mustNewPass, setMustNewPass] = useState('');
  const [mustConfirmPass, setMustConfirmPass] = useState('');
  const [mustShowNew, setMustShowNew] = useState(false);
  const [mustError, setMustError] = useState<string | null>(null);
  const [mustLoading, setMustLoading] = useState(false);

  const handleDemoAccountLogin = () => {
    if (isLoading) return;
    setErrorMsg(null);
    clearLocalSession();
    onLoginSuccess(DEMO_VIEWER_PROFILE, undefined);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);
    try {
      // [P0-1 Round 2] Verifikasi via webhook (server-side, hash SHA-256).
      // Password mentah tidak pernah dikirim maupun dibandingkan di client.
      const res = await verifyUserPasswordViaWebhook(email, password);
      if (!res.ok || !res.profile) {
        setErrorMsg(res.error || t.invalidCreds);
        return;
      }

      // Persist or clear rememberMe preference
      if (rememberMe) {
        localStorage.setItem('gate_remembered_email', email.trim().toLowerCase());
        localStorage.setItem('gate_remember_me', 'true');
      } else {
        localStorage.removeItem('gate_remembered_email');
        localStorage.setItem('gate_remember_me', 'false');
      }

      // [GATE default-reset] Jika server memaksa ganti sandi (mis. user
      // baru / setelah reset_all_passwords), TUNGGU ganti dulu sebelum
      // izinkan masuk ke aplikasi. Modal full-screen & tidak dismissable.
      if (res.mustChangePassword) {
        setMustChangeProfile(res.profile);
        setMustOldPass(password.trim());
        setMustNewPass('');
        setMustConfirmPass('');
        setMustError(null);
        setMustChangeOpen(true);
        // Jangan panggil onLoginSuccess di sini — aplikasi belum boleh masuk.
        return;
      }

      // Successful login — profil otoritatif dari sheet Users (via webhook).
      // v3.14.0 Paket 1: simpan sesi persisten lokal bila webhook berhasil
      // menyimpan sesi ke Firestore / server store (token 64-hex).
      const session =
        res.token && res.sessionId ? { token: res.token, sessionId: res.sessionId } : undefined;
      if (!res.offlineFallback && (!session || !session.token)) {
        clearLocalSession();
        setErrorMsg(
          'Server tidak mengeluarkan token sesi login. Pastikan webhook.gs terbaru sudah di-deploy di Google Apps Script.'
        );
        return;
      }
      if (session) {
        storeLocalSession({
          email: email.trim().toLowerCase(),
          token: session.token,
          sessionId: session.sessionId,
          savedAt: new Date().toISOString()
        });
      } else {
        clearLocalSession();
      }
      onLoginSuccess(res.profile, session);
    } finally {
      setIsLoading(false);
    }
  };

  const handleMustChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mustChangeProfile) return;
    setMustError(null);
    if (!mustOldPass) {
      setMustError('Mohon masukkan kata sandi default Anda.');
      return;
    }
    if (mustNewPass.length < 6) {
      setMustError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (mustNewPass !== mustConfirmPass) {
      setMustError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    if (mustNewPass === mustOldPass) {
      setMustError('Kata sandi baru tidak boleh sama dengan kata sandi lama.');
      return;
    }
    setMustLoading(true);
    try {
      const res = await changePasswordViaWebhook(
        mustChangeProfile.email,
        mustOldPass,
        mustNewPass
      );
      if (!res.success) {
        setMustError(res.message || 'Gagal memperbarui kata sandi.');
        return;
      }
      // Sukses — gunakan sesi baru dari change_password (atau login ulang sekali).
      let freshSession: { token: string; sessionId: string } | undefined =
        res.token && res.sessionId ? { token: res.token, sessionId: res.sessionId } : undefined;
      let nextProfile: UserProfile = res.userProfile || mustChangeProfile;
      let isOfflineFallback = false;

      if (freshSession) {
        storeLocalSession({
          email: mustChangeProfile.email.trim().toLowerCase(),
          token: freshSession.token,
          sessionId: freshSession.sessionId,
          savedAt: new Date().toISOString()
        });
        setMustChangeOpen(false);
        onLoginSuccess(nextProfile, freshSession);
        return;
      }

      try {
        const relogin = await verifyUserPasswordViaWebhook(mustChangeProfile.email, mustNewPass);
        isOfflineFallback = Boolean(relogin.offlineFallback);
        if (relogin.ok && relogin.profile) {
          nextProfile = relogin.profile;
        }
        if (relogin.ok && relogin.token && relogin.sessionId) {
          freshSession = { token: relogin.token, sessionId: relogin.sessionId };
          storeLocalSession({
            email: mustChangeProfile.email.trim().toLowerCase(),
            token: freshSession.token,
            sessionId: freshSession.sessionId,
            savedAt: new Date().toISOString()
          });
          setMustChangeOpen(false);
          onLoginSuccess(nextProfile, freshSession);
          return;
        }
        if (relogin.ok && isOfflineFallback) {
          clearLocalSession();
          setMustChangeOpen(false);
          onLoginSuccess(nextProfile, undefined);
          return;
        }
      } catch {}

      // Server online tetapi token sesi belum terbentuk: jangan masuk tanpa token!
      clearLocalSession();
      setMustChangeOpen(false);
      setPassword('');
      setErrorMsg('Kata sandi berhasil diperbarui. Silakan masuk kembali dengan kata sandi baru Anda.');
    } catch (err: any) {
      setMustError(err?.message || 'Terjadi kesalahan tak terduga.');
    } finally {
      setMustLoading(false);
    }
  };

  // v3.16.1 P2 — confirm first; run the whitelist reset only on consent.
  const handleResetCacheConfirmed = () => {
    setResettingCache(true);
    // Give the modal one frame to paint its busy state before the reload.
    window.setTimeout(() => resetAllLocalCacheAndReload(), 60);
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#000d20] via-[#001738] to-[#01224f] text-slate-100 flex flex-col justify-between items-center p-3 sm:p-6 relative font-sans overflow-x-hidden selection:bg-emerald-500 selection:text-white">
      {/* Luxury Ambient Lighting & Grid */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(16,185,129,0.18)_0%,rgba(6,182,212,0.08)_40%,transparent_75%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_100%_100%,rgba(14,165,233,0.12)_0%,transparent_60%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff08_1px,transparent_1px),linear-gradient(to_bottom,#ffffff08_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none" />

      {/* v3.16.2 — Small corner hard-refresh button. Opens the v3.16.1 whitelist
          Reset Cache confirmation dialog (no direct wipe). Placed bottom-right on
          purpose: the top-right corner is occupied by the logo bar + language
          switcher. z-30 = above page content (z-10/z-20), below all modals
          (z-[100]+). Same small size on desktop & mobile. */}
      <button
        type="button"
        onClick={() => setConfirmResetOpen(true)}
        title={t.verFreshResetCacheBtn}
        aria-label={t.verFreshResetCacheBtn}
        className="fixed bottom-3 right-3 z-30 w-8 h-8 rounded-full bg-white/10 border border-white/20 text-slate-300 hover:text-emerald-300 hover:border-emerald-400/50 hover:bg-white/15 backdrop-blur-sm shadow-lg flex items-center justify-center transition"
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>

      {/* TOP BAR: LOGO GEOPOLOS (TOP-LEFT), STATUS WEBSITE (CENTER), & LOGO GEOHARBOURPOLOS (TOP-RIGHT) */}
      <header className="w-full max-w-7xl relative z-20 grid grid-cols-1 sm:grid-cols-3 items-center gap-3 pt-2 pb-4 sm:py-4 px-2">
        {/* Top-Left: Logo GEOPOLOS (PT. Geotekindo Polos) - Clean Logo Only, Left-aligned */}
        <div className="flex items-center justify-center sm:justify-start">
          <GeotekindoPolosLogo className="h-7 sm:h-9 transition-transform hover:scale-105" />
        </div>

        {/* Center: Website Status (LIVE / MAINTENANCE) — 100% mathematically centered on the page */}
        <div className="flex items-center justify-center w-full">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border backdrop-blur-md transition-all shadow-xs ${
              hasWebhook
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-400'
                : 'bg-rose-950/60 border-rose-500/40 text-rose-400'
            }`}
            title={hasWebhook ? 'Status: LIVE' : 'Status: MAINTENANCE'}
          >
            <span className="relative flex h-2.5 w-2.5 items-center justify-center">
              {hasWebhook ? (
                <>
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 duration-1000" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-[pulse_2.5s_cubic-bezier(0.4,0,0.6,1)_infinite]" />
                </>
              ) : (
                <>
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75 duration-700" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)] animate-pulse" />
                </>
              )}
            </span>
            <span className="text-[11px] font-bold font-mono tracking-wider">
              {hasWebhook ? 'LIVE' : 'MAINTENANCE'}
            </span>
          </div>
        </div>

        {/* Top-Right: Logo GEOHARBOURPOLOS & Language Switcher - Clean Logo Only, Right-aligned */}
        <div className="flex items-center justify-center sm:justify-end gap-3 sm:gap-4">
          <GeoharbourPolosLogo className="h-7 sm:h-9 transition-transform hover:scale-105" />
          <div className="h-6 w-px bg-white/20 hidden sm:block" />
          <LanguageSwitcher variant="dark" size="sm" />
        </div>
      </header>

      {/* CENTER LUXURY FINANCIAL LOGIN CONTAINER */}
      <main className="relative z-10 w-full max-w-md my-auto py-4">
        {/* Glowing Decorative Outer Aura */}
        <div className="absolute -inset-1 rounded-2xl bg-gradient-to-r from-emerald-500/30 via-teal-500/20 to-cyan-500/30 blur-lg opacity-70 transition duration-500 pointer-events-none" />

        {/* Main Glassmorphic Login Card */}
        <div className="relative w-full bg-white/95 backdrop-blur-xl text-[#0F172A] rounded-2xl shadow-2xl p-6 sm:p-8 space-y-5 border border-emerald-500/20">
          
          {/* Brand Header with GATE Logo Only with Shining Animation */}
          <div className="text-center space-y-2.5">
            {/* Official GATE App Logo with shining shimmer effect */}
            <div className="relative inline-block mx-auto overflow-hidden rounded-2xl p-2 group">
              <div className="absolute inset-0 -translate-x-full animate-[gateShine_2.5s_infinite] bg-gradient-to-r from-transparent via-white/50 to-transparent skew-x-[-25deg] pointer-events-none" />
              <img
                src={GATE_LOGO_BASE64}
                alt="GATE - Geotekindo Approvals & Tracking for Expenses"
                className="h-16 sm:h-20 w-auto max-w-[320px] object-contain block mx-auto transition-transform hover:scale-102 duration-300 drop-shadow-sm"
              />
            </div>

            {/* Subtitle */}
            <div className="text-center pt-0.5">
              <p className="text-xs font-semibold text-slate-600 tracking-wide">
                Geotekindo Approval &amp; Tracking Expenses
              </p>
            </div>
          </div>

          {/* Setup Notice when gate.config.json still uses template placeholders */}
          {!getSiteWebhookDiagnostics().ok && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 p-3 rounded-xl text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">
                <span className="font-semibold block">Konfigurasi situs belum diisi</span>
                <span className="text-amber-800">
                  Mode pratinjau berjalan tanpa koneksi backend (status <span className="font-mono font-semibold">MAINTENANCE</span>). Isi <span className="font-mono">gate.config.json</span> atau <span className="font-mono">gate.config.local.json</span> untuk mengaktifkan login &amp; sinkronisasi.
                </span>
              </div>
            </div>
          )}

          {/* Error Alert */}
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs space-y-2 animate-fadeIn">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <span className="font-semibold block">{t.accessDenied}</span>
                  <span className="break-words">{errorMsg}</span>
                </div>
              </div>
              <div className="pt-1 border-t border-rose-200/60 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold text-rose-800 bg-rose-200/80 hover:bg-rose-200 rounded-md transition shadow-2xs"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{t.verFreshResetCacheBtn}</span>
                </button>
              </div>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                {t.emailLabel}
              </label>
              <div className="relative">
                <input
                  type="email"
                  autoComplete="email"
                  name="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="nama@geotekindo.com"
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-[#00204A] font-medium outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 transition shadow-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                {t.passwordLabel}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  name="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-[#00204A] font-medium outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 transition pr-10 shadow-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-0.5">
              <label className="flex items-center gap-2 cursor-pointer text-slate-600 font-medium select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={e => setRememberMe(e.target.checked)}
                  className="rounded accent-emerald-600 w-3.5 h-3.5"
                />
                <span>{t.rememberMe}</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="btn-tactile w-full bg-gradient-to-r from-[#00204A] via-[#002B7F] to-[#00204A] hover:from-[#002B7F] hover:to-[#0F9E8E] text-white py-2.5 rounded-xl font-bold text-xs tracking-wide shadow-md shadow-slate-900/10 disabled:opacity-70 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>{t.signingIn}</span>
                </>
              ) : (
                <>
                  <span>{t.signInBtn}</span>
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Request Access (WhatsApp) & Reset Cache */}
          <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between text-xs text-slate-500">
            <a
              href="https://wa.me/6285720274340"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-700 hover:text-emerald-800 font-semibold hover:underline flex items-center gap-1.5 text-xs transition"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{t.requestAccess}</span>
            </a>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="text-[11px] text-slate-400 hover:text-slate-600 flex items-center gap-1 transition cursor-pointer"
              title={t.verFreshResetCacheBtn}
            >
              <RefreshCw className="w-3 h-3 text-slate-400" />
              <span>{t.verFreshResetCacheBtn}</span>
            </button>
          </div>

          {/* Neat Demo Account (DEMO VIEWER) Quick Login */}
          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={handleDemoAccountLogin}
              disabled={isLoading}
              className="w-full group bg-slate-50 hover:bg-emerald-50/80 disabled:opacity-60 border border-slate-200 hover:border-emerald-300 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition cursor-pointer shadow-2xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#00204A]/10 group-hover:bg-emerald-600 text-[#00204A] group-hover:text-white flex items-center justify-center flex-shrink-0 transition">
                  <Eye className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-[#00204A] group-hover:text-emerald-900 transition">
                      {t.loginDemoAccountBtn}
                    </span>
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-200/80 group-hover:bg-emerald-100 text-slate-600 group-hover:text-emerald-800 transition">
                      {t.loginDemoAccountBadge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {t.loginDemoAccountSub}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition flex-shrink-0" />
            </button>
          </div>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="w-full max-w-2xl relative z-20 pt-4 pb-3 px-4 text-center space-y-1 select-none">
        <p className="text-[11px] font-medium text-slate-300">
          Managed by{' '}
          <a
            href="mailto:djolly.pranata@geotekindo.com"
            className="text-emerald-400 hover:text-emerald-300 font-semibold transition underline underline-offset-2"
          >
            djolly.pranata@geotekindo.com
          </a>
        </p>
        <p className="text-[10px] text-slate-400/80">
          Internal Project Finance App
        </p>
        {/* v3.16.2 — Small version text at the bottom of the login page. */}
        <p className="text-[10px] font-mono tracking-wide text-slate-500/80">
          {VERSION}
        </p>
      </footer>

      {/* FULL-SCREEN MUST-CHANGE-PASSWORD MODAL */}
      <AnimatePresence>
        {mustChangeOpen && mustChangeProfile && (
          <AnimatedModalBackdrop
            key="must-change-password-modal"
            className="fixed inset-0 z-[100] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
            ariaLabelledBy="must-change-title"
          >
            <AnimatedModalCard className="w-full max-w-md bg-white rounded-2xl shadow-2xl border-2 border-amber-400/60 overflow-hidden">
            <div className="p-4 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/40 flex items-center justify-center flex-shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 id="must-change-title" className="font-bold text-base leading-tight">
                  Ganti Kata Sandi Default
                </h2>
                <p className="text-[11px] text-amber-50/90">
                  {mustChangeProfile.email}
                </p>
              </div>
            </div>

            <form onSubmit={handleMustChangeSubmit} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Kata Sandi Baru <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={mustShowNew ? 'text' : 'password'}
                    value={mustNewPass}
                    onChange={e => setMustNewPass(e.target.value)}
                    placeholder="Min. 6 karakter"
                    autoFocus
                    required
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-[#00204A] font-medium outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 transition shadow-xs pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setMustShowNew(!mustShowNew)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    aria-label="Toggle password visibility"
                  >
                    {mustShowNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  Konfirmasi Sandi <span className="text-rose-500">*</span>
                </label>
                <input
                  type={mustShowNew ? 'text' : 'password'}
                  value={mustConfirmPass}
                  onChange={e => setMustConfirmPass(e.target.value)}
                  placeholder="Ulangi sandi baru"
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-[#00204A] font-medium outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 transition shadow-xs font-mono"
                />
                {mustNewPass && mustConfirmPass && mustNewPass === mustConfirmPass && (
                  <p className="text-[10px] text-emerald-700 mt-1 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Cocok
                  </p>
                )}
              </div>

              {mustError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-start gap-2.5 animate-fadeIn">
                  <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  <span>{mustError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={mustLoading || !mustNewPass || !mustConfirmPass}
                className="btn-tactile w-full bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-600 hover:via-orange-600 hover:to-amber-700 text-white py-2.5 rounded-xl font-bold text-xs tracking-wide shadow-md shadow-amber-900/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {mustLoading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Simpan &amp; Masuk</span>
                  </>
                )}
              </button>
            </form>
            </AnimatedModalCard>
          </AnimatedModalBackdrop>
        )}
      </AnimatePresence>

      {/* v3.16.1 P2 — Reset Cache confirmation dialog (whitelist reset:
          transactions & login state survive, only rebuildable caches go). */}
      <ResetCacheConfirmModal
        open={confirmResetOpen}
        busy={resettingCache}
        t={t}
        onConfirm={handleResetCacheConfirmed}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
};
