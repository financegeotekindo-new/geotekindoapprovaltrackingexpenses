import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { VERSION } from '../config/version';
import { reloadWithCacheBypass } from '../config/webhookConfig';
import { useLanguage } from '../utils/i18n';
// v3.17.13 (Batch C DL-03): shared /version.json fetch+validation (previously
// duplicated inline here and in VersionFreshnessPanel).
import { fetchVersionMeta } from '../utils/versionMeta';

/**
 * GATE v3.14.3 — P1-4 Data Freshness Indicator
 *
 * Detects that a NEWER build has been deployed while the user's tab is
 * still open on an old bundle, and shows a dismissible banner asking the
 * user to refresh.
 *
 * Mechanics:
 *  - `public/version.json` is regenerated at every build by the
 *    `generateVersionJson()` plugin in vite.config.ts
 *    ({ version, buildTime }).
 *  - On mount and whenever the window regains focus (throttled to one
 *    check per minute), this component fetches `/version.json` with
 *    `cache: 'no-store'` and compares the remote version with the
 *    compiled-in VERSION.
 *  - The banner only appears when the remote version is strictly NEWER
 *    (numeric tuple compare), so a rollback deploy never triggers it.
 *  - Dismissing stores the remote version under the
 *    `gate_dismissed_version` localStorage key; the banner will not
 *    reappear for that same version (it reappears for any later version).
 *  - v3.15.8 FIX-4: when a strictly newer version is detected, the tab
 *    AUTO-RELOADS ONCE so every device self-updates on access — no manual
 *    click needed. A sessionStorage guard (`gate_auto_reloaded_<version>`)
 *    guarantees at most one auto-reload per tab per version; if the tab is
 *    STILL on the old bundle after that reload (pathological proxy caching
 *    of the no-store HTML), it falls back to the dismissible banner instead
 *    of reloading again — that is the infinite-loop guard. The reload only
 *    fires when the guard actually persisted; when storage is unavailable
 *    the reload is skipped entirely and the banner is shown.
 *  - Any fetch/parse failure is silent — the app keeps working and the
 *    next focus event retries. An unknown/unparseable remote version or a
 *    rollback deploy never triggers a reload.
 *  - v3.15.8 B: the Settings "Versi & Kesegaran Data" panel's
 *    "Periksa Sekarang" button dispatches FORCE_VERSION_CHECK_EVENT; this
 *    component handles it with a FORCED check (bypassing the 60s throttle)
 *    so the exact same FIX-4 decision flow (auto-reload once / banner
 *    fallback) runs. All update logic stays in this one place.
 */

const DISMISS_STORAGE_KEY = 'gate_dismissed_version';
// v3.15.8 FIX-4: per-tab, per-version auto-reload guard (sessionStorage).
const AUTO_RELOAD_GUARD_PREFIX = 'gate_auto_reloaded_';
const MIN_CHECK_INTERVAL_MS = 60 * 1000;

/** v3.15.8 B: dispatched by VersionFreshnessPanel's "Periksa Sekarang". */
export const FORCE_VERSION_CHECK_EVENT = 'gate_force_version_check';

function normalizeVersion(raw: string): string {
  return String(raw || '').trim().replace(/^v/i, '').toLowerCase();
}

/** Compare dotted versions: 1 if a > b, -1 if a < b, 0 if equal. */
export function compareVersions(a: string, b: string): number {
  const pa = normalizeVersion(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

export type VersionRefreshAction = 'auto-reload' | 'banner' | 'none';

/**
 * v3.15.8 FIX-4 — pure decision for version-freshness handling (unit-tested
 * in scripts/verify-dana-masuk-fix.ts section [10]; the component below runs
 * exactly this function, so the tests exercise the real production logic).
 *
 *  - 'auto-reload': remote is strictly NEWER and this tab has not yet
 *    auto-reloaded for that version → reload once (self-update on access).
 *  - 'banner'     : remote is strictly newer but this tab ALREADY
 *    auto-reloaded once for it and is still on the old bundle → fall back
 *    to the manual banner. Never a second automatic reload: that is the
 *    infinite-loop guard.
 *  - 'none'       : same version, rollback (remote older), or unknown /
 *    unparseable version → do nothing. Never force-reload on unknown.
 */
export function decideVersionAction(
  remoteVersion: string,
  currentVersion: string,
  autoReloadAlreadyDone: boolean
): VersionRefreshAction {
  const remote = normalizeVersion(remoteVersion);
  const current = normalizeVersion(currentVersion);
  if (!remote || !current) return 'none';
  if (compareVersions(remote, current) <= 0) return 'none';
  return autoReloadAlreadyDone ? 'banner' : 'auto-reload';
}

function autoReloadGuardKey(version: string): string {
  return AUTO_RELOAD_GUARD_PREFIX + normalizeVersion(version);
}

function readAutoReloadGuard(version: string): boolean {
  try {
    return sessionStorage.getItem(autoReloadGuardKey(version)) === '1';
  } catch {
    return false;
  }
}

/** Returns true only if the guard actually persisted — only then may we reload. */
function setAutoReloadGuard(version: string): boolean {
  try {
    const key = autoReloadGuardKey(version);
    sessionStorage.setItem(key, '1');
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function readDismissedVersion(): string {
  try {
    return localStorage.getItem(DISMISS_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export const VersionCheckBanner: React.FC = () => {
  const { t } = useLanguage();
  const [newVersion, setNewVersion] = useState<string | null>(null);
  const lastCheckRef = useRef<number>(0);

  // v3.15.8 B: force=true bypasses the 60s throttle (manual "Periksa
  // Sekarang" from the Settings panel); focus/mount checks stay throttled.
  const checkVersion = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastCheckRef.current < MIN_CHECK_INTERVAL_MS) return;
    lastCheckRef.current = now;

    try {
      // v3.17.13 (Batch C DL-03): shared fetch+validate — identical semantics
      // to the previous inline fetch (!ok → silent skip; empty version →
      // silent skip; fetch/parse error → silent skip).
      const meta = await fetchVersionMeta();
      if (!meta) return;
      const remote = meta.version;

      // v3.15.8 FIX-4: auto-force-refresh when a newer build is deployed.
      const action = decideVersionAction(remote, VERSION, readAutoReloadGuard(remote));
      if (action === 'auto-reload') {
        // Guard first, reload second: if the guard cannot be persisted we
        // must NOT reload — the persisted guard is the only thing that
        // prevents a reload loop if a hostile proxy keeps serving the old
        // bundle. In that case fall through to the manual banner.
        if (setAutoReloadGuard(remote)) {
          reloadWithCacheBypass(remote);
          return;
        }
      }
      // Banner fallback (post-reload still-stale case, or reload not safe):
      // honor the user's previous dismissal choice exactly as before.
      if (action !== 'none') {
        const dismissed = normalizeVersion(readDismissedVersion());
        if (dismissed !== normalizeVersion(remote)) {
          setNewVersion(remote);
        }
      }
    } catch {
      // Offline / network error / malformed JSON — stay silent, retry on next focus.
    }
  }, []);

  useEffect(() => {
    void checkVersion();
    const onFocus = () => {
      void checkVersion();
    };
    // v3.15.8 B: manual check from the Settings "Versi & Kesegaran Data"
    // panel — forced (no throttle), same FIX-4 decision flow.
    const onForceCheck = () => {
      void checkVersion(true);
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener(FORCE_VERSION_CHECK_EVENT, onForceCheck);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(FORCE_VERSION_CHECK_EVENT, onForceCheck);
    };
  }, [checkVersion]);

  if (!newVersion) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, newVersion);
    } catch {
      // storage unavailable (incognito/quota) — banner just hides for now
    }
    setNewVersion(null);
  };

  return (
    <div className="fixed top-3 left-1/2 z-50 flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-xl border border-teal-500/30 bg-[#00204A] px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
      <Sparkles className="h-4 w-4 shrink-0 text-teal-400" />
      <span>
        {t('verBannerNewVersion', { version: newVersion })}
      </span>
      <button
        type="button"
        onClick={() => reloadWithCacheBypass(newVersion)}
        className="flex shrink-0 items-center gap-1 rounded-lg bg-teal-500 px-2.5 py-1 text-[11px] font-bold text-[#00204A] transition hover:bg-teal-400"
        title={t.verBannerRefreshTitle}
      >
        <RefreshCw className="h-3 w-3" />
        {t.verBannerRefreshBtn}
      </button>
      <button
        type="button"
        onClick={dismiss}
        className="shrink-0 rounded p-0.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
        title={t.verBannerDismissTitle}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};
