/**
 * GATE v3.16.1 — Reset Cache confirmation dialog (P2).
 * ============================================================================
 * Shared modal shown BEFORE resetAllLocalCacheAndReload() runs, from all
 * three Reset Cache entry points (LoginPage error alert, LoginPage footer,
 * VersionFreshnessPanel). Explains that only rebuildable caches are cleared
 * — transactions (incl. unsynced) and the login state are NOT affected.
 * All copy comes from i18n (`verFreshResetCacheTitle`, `resetCacheConfirmText`,
 * `resetCacheConfirmBtn`, `verFreshResettingCache`, `cancel`); this component
 * renders no hardcoded user-facing strings.
 */

import React from 'react';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { TranslationFunction } from '../utils/i18n';
import { AnimatedModalShell } from './MotionPrimitives';

interface ResetCacheConfirmModalProps {
  open: boolean;
  /** true while the reset is executing (page is about to reload). */
  busy?: boolean;
  t: TranslationFunction;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ResetCacheConfirmModal({
  open,
  busy,
  t,
  onConfirm,
  onCancel
}: ResetCacheConfirmModalProps) {
  return (
    <AnimatedModalShell
      isOpen={open}
      modalKey="reset-cache-confirm-modal"
      backdropClassName="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      cardClassName="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
      ariaLabelledBy="reset-cache-confirm-title"
      onBackdropClick={e => { if (e.target === e.currentTarget && !busy) onCancel(); }}
    >
        <div className="p-4 bg-gradient-to-r from-[#00204A] to-[#002B7F] text-white flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/30 flex items-center justify-center flex-shrink-0">
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
          </div>
          <h3 id="reset-cache-confirm-title" className="font-bold text-sm leading-tight">
            {t.verFreshResetCacheTitle}
          </h3>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-start gap-2.5 text-xs text-slate-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
            <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="leading-relaxed">{t.resetCacheConfirmText}</p>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition disabled:opacity-60"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={busy}
              className="btn-tactile px-3 py-2 rounded-lg bg-[#00204A] hover:bg-[#002B7F] text-white text-xs font-semibold disabled:opacity-60 flex items-center gap-1.5"
            >
              {busy ? (
                <span
                  className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              <span>{busy ? t.verFreshResettingCache : t.resetCacheConfirmBtn}</span>
            </button>
          </div>
        </div>
    </AnimatedModalShell>
  );
}
