import React, { useEffect, useRef, useState } from 'react';
import { GATE_LOGO_BASE64 } from '../constants/logoData';
import { useLanguage } from '../utils/i18n';

interface GateSplashScreenProps {
  onFinish?: () => void;
  minDurationMs?: number;
}

export const GateSplashScreen: React.FC<GateSplashScreenProps> = ({
  onFinish,
  minDurationMs = 1800
}) => {
  const { t } = useLanguage(); // v3.16.0 P1 — i18n
  const [progress, setProgress] = useState(0);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const onFinishRef = useRef(onFinish);
  const finishedRef = useRef(false);

  // Keep latest callback in ref so parent re-renders never reset the splash timer
  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  useEffect(() => {
    finishedRef.current = false;
    const startTime = performance.now();
    let fadeTimeout: ReturnType<typeof setTimeout> | null = null;
    let hardBackupTimeout: ReturnType<typeof setTimeout> | null = null;

    const completeNow = () => {
      if (onFinishRef.current) {
        onFinishRef.current();
      }
    };

    const triggerFinish = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setProgress(100);
      setIsFadingOut(true);
      fadeTimeout = setTimeout(completeNow, 260);
      hardBackupTimeout = setTimeout(completeNow, 500);
    };

    const tick = () => {
      const elapsed = Math.max(0, performance.now() - startTime);
      const pct = Math.min(100, Math.floor((elapsed / minDurationMs) * 100));
      setProgress(pct);

      if (elapsed >= minDurationMs) {
        clearInterval(interval);
        triggerFinish();
      }
    };

    const interval = setInterval(tick, 50);

    // Failsafe so background tab / mobile timer throttling never leaves the splash screen stuck
    const failsafe = setTimeout(() => {
      clearInterval(interval);
      triggerFinish();
    }, minDurationMs + 450);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      clearTimeout(failsafe);
      if (fadeTimeout) clearTimeout(fadeTimeout);
      if (hardBackupTimeout) clearTimeout(hardBackupTimeout);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [minDurationMs]);

  return (
    <div
      onClick={() => {
        if (progress >= 100 || isFadingOut) {
          onFinishRef.current?.();
        }
      }}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-br from-[#001129] via-[#00204A] to-[#000d20] text-white transition-opacity duration-300 ease-out select-none overflow-hidden ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Background Ambient Glow Orbs */}
      <div className="absolute w-[500px] h-[500px] rounded-full bg-teal-500/10 blur-[120px] pointer-events-none animate-pulse" />
      <div className="absolute w-[350px] h-[350px] rounded-full bg-cyan-400/10 blur-[90px] pointer-events-none" />

      {/* Main Container with Shining Logo */}
      <div className="relative z-10 flex flex-col items-center max-w-md w-full px-4 text-center space-y-6">
        
        {/* Logo Card with Shining Animation */}
        <div className="relative group p-6 rounded-3xl bg-white/[0.04] border border-white/10 shadow-[0_0_50px_rgba(15,158,142,0.25)] backdrop-blur-md overflow-hidden">
          {/* Animated Shining Light Beam across the logo */}
          <div className="absolute inset-0 -translate-x-full animate-[gateShine_1.8s_infinite] bg-gradient-to-r from-transparent via-white/40 to-transparent skew-x-[-25deg] pointer-events-none" />
          
          {/* Ambient border reflection glow */}
          <div className="absolute inset-0 rounded-3xl border border-teal-400/40 pointer-events-none animate-pulse" />

          {/* GATE Official Logo */}
          <img
            src={GATE_LOGO_BASE64}
            alt={t.brandAltGate}
            className="h-16 sm:h-20 w-auto object-contain drop-shadow-[0_4px_24px_rgba(15,158,142,0.45)] relative z-10 block"
          />
        </div>

        {/* Corporate Title & Status */}
        <div className="space-y-1.5 w-full">
          <div className="text-xs sm:text-sm font-bold tracking-[0.3em] text-teal-300 uppercase flex items-center justify-center gap-2">
            <span>{t.splashLoading}</span>
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-teal-400 animate-ping" />
          </div>
          <h1 className="text-xs sm:text-sm md:text-base font-bold text-white tracking-normal sm:tracking-wide leading-tight whitespace-nowrap">
            {t.splashFullTitle}
          </h1>
          <p className="text-xs font-semibold text-teal-200/90 tracking-wider uppercase">
            {t.brandSubtitle}
          </p>
          <p className="text-[11px] font-medium text-slate-300/80 tracking-widest uppercase">
            {t.splashPettyCashTagline}
          </p>
        </div>

        {/* Shimmering Progress Bar */}
        <div className="w-48 sm:w-56 space-y-1.5">
          <div className="h-1.5 w-full bg-slate-800/80 rounded-full overflow-hidden border border-white/10 p-[1px]">
            <div
              className="h-full bg-gradient-to-r from-teal-400 via-cyan-300 to-emerald-400 rounded-full transition-all duration-75 shadow-[0_0_12px_rgba(45,212,191,0.8)]"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono">
            <span>{t.splashVerifyingAccount}</span>
            <span>{progress}%</span>
          </div>
        </div>
      </div>

      {/* Embedded CSS for shining keyframe */}
      <style>{`
        @keyframes gateShine {
          0% {
            transform: translateX(-150%) skewX(-25deg);
          }
          50% {
            transform: translateX(150%) skewX(-25deg);
          }
          100% {
            transform: translateX(150%) skewX(-25deg);
          }
        }
      `}</style>
    </div>
  );
};


