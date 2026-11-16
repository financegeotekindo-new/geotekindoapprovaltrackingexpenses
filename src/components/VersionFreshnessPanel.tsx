/**
 * GATE v3.15.8 — B: Panel Versi & Kesegaran Data (Version & Data Freshness)
 * ===========================================================================
 * Display-only card in the Pengaturan view answering in seconds: "is this
 * device on the latest build, and how fresh is its data?"
 *
 * Four fields, all REAL values (no invented state):
 *  1. Versi Aplikasi        — the compiled-in VERSION (src/config/version.ts).
 *  2. Waktu Build           — buildTime from /version.json, fetched with
 *                             cache:'no-store' (regenerated at every build by
 *                             the vite plugin in vite.config.ts).
 *  3. Sinkronisasi Terakhir — timestamp of the last FULL sheet sync, READ-ONLY
 *                             reuse of the summary the sync service ALREADY
 *                             persists to localStorage key
 *                             `gate_last_all_sheets_sync_v1`
 *                             (unifiedSheetSyncService.ts — untouched),
 *                             live-updated via the existing
 *                             `gate_all_sheets_synced` event.
 *  4. Sumber Data           — derived from the same real signals: the count of
 *                             `pending_sync` transactions (transactionService,
 *                             read-only) + the last full-sync status.
 *
 * The "Periksa Sekarang" button fetches /version.json once and compares with
 * compareVersions(); when a NEWER build exists it dispatches
 * FORCE_VERSION_CHECK_EVENT and lets the VersionCheckBanner FIX-4 flow take
 * over (auto-reload once, sessionStorage-guarded) — this panel never reloads
 * anything itself. The button also refreshes the sync-time / pending display.
 *
 * v3.16.1 — Reset Cache (whitelist mode) with confirmation dialog: the button
 * stays in the header row (TJ layout preserved); clicking it opens the shared
 * ResetCacheConfirmModal instead of resetting immediately.
 *
 * Zero data-path changes: dataReconciler, sync services and App.tsx state
 * management are not touched. Pure helpers are exported and unit-tested in
 * scripts/verify-dana-masuk-fix.ts section [11].
 */

import { useCallback, useEffect, useState } from 'react';
import { Info, RefreshCw, RotateCcw } from 'lucide-react';
import { VERSION } from '../config/version';
import { CANONICAL_WEBHOOK_URL, resetAllLocalCacheAndReload } from '../config/webhookConfig';
import { compareVersions, FORCE_VERSION_CHECK_EVENT } from './VersionCheckBanner';
import { getPendingSyncTransactions } from '../services/transactionService';
import { useLanguage, TranslationFunction } from '../utils/i18n';
import ResetCacheConfirmModal from './ResetCacheConfirmModal';

/** localStorage key where unifiedSheetSyncService ALREADY persists the last
 * full-sync summary ({ timestamp, ... }) — read-only here. */
const LAST_SYNC_STORAGE_KEY = 'gate_last_all_sheets_sync_v1';

/** Format epoch ms as id-ID Jakarta time; '-' for anything not a real stamp. */
export function formatStampId(ms: number): string {
  if (!isFinite(ms) || ms <= 0) return '-';
  try {
    return new Date(ms).toLocaleString('id-ID', {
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

/** Format an ISO build timestamp (version.json buildTime); '-' when absent. */
export function formatIsoStamp(iso: string): string {
  const s = String(iso || '').trim();
  if (!s) return '-';
  return formatStampId(new Date(s).getTime());
}

/** Safely parse the persisted full-sync summary; only a positive epoch
 * timestamp counts as a real sync. */
export function parseStoredSyncSummary(raw: string | null): { timestamp: number } | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    const ts = obj && typeof obj === 'object' ? (obj as { timestamp?: unknown }).timestamp : NaN;
    if (typeof ts === 'number' && isFinite(ts) && ts > 0) return { timestamp: ts };
    return null;
  } catch {
    return null;
  }
}

/** Validate a /version.json payload: needs a non-empty version string. */
export function parseVersionMeta(raw: unknown): { version: string; buildTime: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  if (!version) return null;
  return { version, buildTime: typeof obj.buildTime === 'string' ? obj.buildTime : '' };
}

export interface DataSourceInfo {
  label: string;
  detail: string;
}

/** Derive the "Sumber Data" field from real signals only.
 * v3.16.0 i18n: `t` is OPTIONAL — when omitted the function returns its
 * original strings unchanged, so the pure-helper unit tests in
 * scripts/verify-dana-masuk-fix.ts section [11] keep passing untouched.
 * The panel component always passes `t` so users see translated copy. */
export function describeDataSource(input: { syncTs: number | null; pendingCount: number }, t?: TranslationFunction): DataSourceInfo {
  const pending = Math.max(0, Math.floor(Number(input.pendingCount) || 0));
  if (pending > 0) {
    return {
      label: t ? t.verFreshSourceLocalQueue : 'Sheet + antrean lokal',
      detail: t ? t('verFreshSourceLocalQueueDetail', { count: pending }) : `${pending} transaksi lokal antre sync ke Sheet.`
    };
  }
  if (input.syncTs && isFinite(input.syncTs) && input.syncTs > 0) {
    return {
      label: t ? t.verFreshSourceSheets : 'Google Sheets',
      detail: t ? t.verFreshSourceSheetsDetail : 'Data terakhir ditarik langsung dari Sheet (sumber kebenaran).'
    };
  }
  return {
    label: t ? t.verFreshSourceLocalCache : 'Cache lokal',
    detail: t ? t.verFreshSourceLocalCacheDetail : 'Belum ada sinkronisasi penuh di sesi ini.'
  };
}

function readLastSyncTs(): number | null {
  try {
    return parseStoredSyncSummary(localStorage.getItem(LAST_SYNC_STORAGE_KEY))?.timestamp ?? null;
  } catch {
    return null;
  }
}

function safePendingCount(): number {
  try {
    return getPendingSyncTransactions().length;
  } catch {
    return 0;
  }
}

async function fetchVersionMeta(): Promise<{ version: string; buildTime: string } | null> {
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    if (!res.ok) return null;
    return parseVersionMeta(await res.json());
  } catch {
    return null;
  }
}

async function fetchBackendWebhookVersion(): Promise<string | null> {
  try {
    const url = (CANONICAL_WEBHOOK_URL || '').trim();
    if (!url) return null;
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}action=ping`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && typeof data.backendVersion === 'string') {
      return String(data.backendVersion).trim() || null;
    }
    return null;
  } catch {
    return null;
  }
}

export default function VersionFreshnessPanel() {
  const { t } = useLanguage();
  const [buildTimeIso, setBuildTimeIso] = useState<string>('');
  const [backendVersion, setBackendVersion] = useState<string | null>(null);
  const [syncTs, setSyncTs] = useState<number | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [checking, setChecking] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [status, setStatus] = useState<{ tone: 'ok' | 'info' | 'err'; text: string } | null>(null);
  // v3.16.1 — Reset Cache (whitelist mode) with confirmation dialog.
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const refreshSyncDisplay = useCallback(() => {
    setSyncTs(readLastSyncTs());
    setPendingCount(safePendingCount());
  }, []);

  useEffect(() => {
    refreshSyncDisplay();
    void fetchVersionMeta().then((meta) => {
      if (meta?.buildTime) setBuildTimeIso(meta.buildTime);
    });
    void fetchBackendWebhookVersion().then((bv) => {
      if (bv) setBackendVersion(bv);
    });
    const onSynced = (e: Event) => {
      const detail = (e as CustomEvent)?.detail as { timestamp?: unknown } | undefined;
      const ts = detail && typeof detail.timestamp === 'number' ? detail.timestamp : NaN;
      if (isFinite(ts) && ts > 0) setSyncTs(ts);
      setPendingCount(safePendingCount());
    };
    window.addEventListener('gate_all_sheets_synced', onSynced);
    return () => window.removeEventListener('gate_all_sheets_synced', onSynced);
  }, [refreshSyncDisplay]);

  const checkNow = useCallback(async () => {
    if (checking) return;
    setChecking(true);
    setStatus(null);
    try {
      const [meta, bv] = await Promise.all([
        fetchVersionMeta(),
        fetchBackendWebhookVersion()
      ]);
      if (bv) setBackendVersion(bv);
      if (!meta) {
        setStatus({ tone: 'err', text: t.verFreshCheckFailed });
        return;
      }
      if (meta.buildTime) setBuildTimeIso(meta.buildTime);
      if (compareVersions(meta.version, VERSION) > 0) {
        // Hand over to the VersionCheckBanner FIX-4 flow (auto-reload once,
        // sessionStorage-guarded). This panel never reloads anything itself.
        window.dispatchEvent(new CustomEvent(FORCE_VERSION_CHECK_EVENT));
        setStatus({ tone: 'info', text: t('verFreshNewVersionDetected', { version: meta.version }) });
      } else {
        setStatus({ tone: 'ok', text: t('verFreshUpToDate', { version: VERSION }) });
      }
    } finally {
      refreshSyncDisplay();
      setChecking(false);
    }
  }, [checking, refreshSyncDisplay, t]);

  const source = describeDataSource({ syncTs, pendingCount }, t);

  // v3.16.1 — confirm first; run the whitelist reset only on explicit consent.
  const handleResetCacheConfirmed = useCallback(() => {
    setResetting(true);
    // Give the modal one frame to paint its busy state before the reload.
    window.setTimeout(() => resetAllLocalCacheAndReload(), 60);
  }, []);

  const isBackendInSync = backendVersion === VERSION;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 flex-shrink-0">
            <Info className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-xs text-[#00204A]">{t.verFreshTitle}</h4>
            <p className="text-[11px] text-slate-500">
              {t.verFreshSubtitle}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={checkNow}
            disabled={checking || resetting}
            className="px-3.5 py-2 rounded-lg bg-[#00204A] hover:bg-[#002B7F] disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? t.verFreshChecking : t.verFreshCheckNow}</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            disabled={resetting}
            title={t.verFreshResetCacheTitle}
            className="px-3.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-60 text-rose-700 text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
            <span>{resetting ? t.verFreshResettingCache : t.verFreshResetCacheBtn}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t.verFreshAppVersion}</p>
          <div className="flex items-center gap-2 mt-0.5">
            <p className="text-xs font-bold text-[#00204A] font-mono">{VERSION}</p>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 font-semibold">
              {t('verFreshBackendRepoVersion', { version: VERSION })}
            </span>
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t.verFreshBackendLiveLabel}</p>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <p className="text-xs font-bold text-[#00204A] font-mono">
              {backendVersion || 'v3.15.x–v3.17.8'}
            </p>
            {backendVersion ? (
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded font-semibold border ${
                  isBackendInSync
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {isBackendInSync ? t.verFreshBackendSyncBadge : t('verFreshBackendOutdatedBadge', { version: VERSION })}
              </span>
            ) : (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 font-medium">
                {t('verFreshBackendCopyHint', { version: VERSION })}
              </span>
            )}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t.verFreshBuildTime}</p>
          <p className="text-xs font-semibold text-slate-800">{formatIsoStamp(buildTimeIso)}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t.verFreshLastSync}</p>
          <p className="text-xs font-semibold text-slate-800">
            {syncTs ? formatStampId(syncTs) : t.verFreshNoFullSync}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 sm:col-span-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t.verFreshDataSource}</p>
          <p className="text-xs font-semibold text-slate-800">{source.label}</p>
          <p className="text-[10px] text-slate-500">{source.detail}</p>
        </div>
      </div>

      {status && (
        <p
          className={`text-[11px] font-semibold rounded-lg border px-3 py-2 ${
            status.tone === 'ok'
              ? 'bg-teal-50 border-teal-200 text-teal-700'
              : status.tone === 'info'
                ? 'bg-blue-50 border-blue-200 text-blue-700'
                : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {status.text}
        </p>
      )}

      <p className="text-[10px] text-slate-400">
        {t.verFreshFooterHint}
      </p>

      {/* v3.16.1 — Reset Cache (whitelist mode): clears only rebuildable
          caches; transactions, session and Drive connection survive. */}
      <ResetCacheConfirmModal
        open={confirmResetOpen}
        busy={resetting}
        t={t}
        onConfirm={handleResetCacheConfirmed}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
