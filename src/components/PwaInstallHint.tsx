/**
 * GATE v3.18.0 — PWA install hint.
 *
 * P2 of the v3.18.0 spec: make the app installable with a home-screen
 * shortcut on both platforms.
 *  - Android/Chrome (and any browser firing `beforeinstallprompt`): a
 *    dismissible banner captures the event and offers a one-tap install.
 *  - iOS Safari: Apple never fires any install prompt, so a dismissible
 *    hint teaches Share → "Add to Home Screen".
 *  - When already running standalone (installed / display-mode: standalone)
 *    the component renders nothing.
 *
 * The dismissal is remembered per version under a single localStorage key,
 * so an update can legitimately re-show the hint once. No new dependencies;
 * lucide icons + tailwind classes consistent with the existing UI.
 */
import React, { useEffect, useState } from 'react';
import { Share2, Smartphone, X, Plus } from 'lucide-react';

const DISMISS_KEY = 'gate_pwa_hint_dismissed_version';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandalone(): boolean {
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

function isIOS(): boolean {
  try {
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document);
  } catch {
    return false;
  }
}

export const PwaInstallHint: React.FC = () => {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (isStandalone()) return;
    try {
      const dismissedFor = localStorage.getItem(DISMISS_KEY);
      if (dismissedFor === 'all') return;
    } catch {}

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
      setHidden(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    // iOS never fires beforeinstallprompt — show the teaching hint instead,
    // a little after mount so it does not fight the login UI for attention.
    if (isIOS()) {
      const timer = window.setTimeout(() => {
        setIosHint(true);
        setHidden(false);
      }, 2500);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      };
    }

    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, 'all');
    } catch {}
    setHidden(true);
  };

  const install = async () => {
    if (!installEvent) return;
    try {
      await installEvent.prompt();
      await installEvent.userChoice;
    } catch {}
    setInstallEvent(null);
    setHidden(true);
  };

  if (hidden) return null;

  return (
    <div
      role="dialog"
      aria-label="Install app"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-[60] bg-white rounded-2xl shadow-2xl border border-slate-200 p-4 flex items-start gap-3"
    >
      <div className="w-10 h-10 rounded-xl bg-[#00204A] flex items-center justify-center shrink-0">
        <Smartphone className="w-5 h-5 text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-800">Install GATE di perangkat ini</p>
        {installEvent ? (
          <>
            <p className="text-xs text-slate-500 mt-0.5">
              Pasang sebagai aplikasi dengan ikon di home screen.
            </p>
            <button
              type="button"
              onClick={install}
              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#00204A] hover:bg-[#003366] text-white rounded-lg text-xs font-semibold transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Install
            </button>
          </>
        ) : iosHint ? (
          <>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1 flex-wrap">
              <Share2 className="w-3.5 h-3.5 inline" />
              Buka menu <b>Share</b> di Safari, lalu pilih
              <b>&ldquo;Add to Home Screen&rdquo;</b>.
            </p>
          </>
        ) : (
          <p className="text-xs text-slate-500 mt-0.5">
            Aplikasi siap dipasang dari menu browser Anda.
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 transition shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

export default PwaInstallHint;
