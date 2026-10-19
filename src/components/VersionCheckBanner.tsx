import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { VERSION } from '../config/version';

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
 *  - Any fetch/parse failure is silent — the app keeps working and the
 *    next focus event retries.
 */

const DISMISS_STORAGE_KEY = 'gate_dismissed_version';
const MIN_CHECK_INTERVAL_MS = 60 * 1000;

function normalizeVersion(raw: string): string {
  return String(raw || '').trim().replace(/^v/i, '').toLowerCase();
}

/** Compare dotted versions: 1 if a > b, -1 if a < b, 0 if equal. */
function compareVersions(a: string, b: string): number {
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

function readDismissedVersion(): string {
  try {
    return localStorage.getItem(DISMISS_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export const VersionCheckBanner: React.FC = () => {
  const [newVersion, setNewVersion] = useState<string | null>(null);
  const lastCheckRef = useRef<number>(0);

  const checkVersion = useCallback(async () => {
    const now = Date.now();
    if (now - lastCheckRef.current < MIN_CHECK_INTERVAL_MS) return;
    lastCheckRef.current = now;

    try {
      const res = await fetch('/version.json', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const remote = String(data?.version || '').trim();
      if (!remote) return;

      const dismissed = normalizeVersion(readDismissedVersion());
      const isNewer = compareVersions(remote, VERSION) > 0;
      if (isNewer && dismissed !== normalizeVersion(remote)) {
        setNewVersion(remote);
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
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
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
        New version available ({newVersion}). Refresh to update.
      </span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="flex shrink-0 items-center gap-1 rounded-lg bg-teal-500 px-2.5 py-1 text-[11px] font-bold text-[#00204A] transition hover:bg-teal-400"
        title="Refresh aplikasi"
      >
        <RefreshCw className="h-3 w-3" />
        Refresh
      </button>
      <button
        type="button"
        onClick={dismiss}
        className="shrink-0 rounded p-0.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
        title="Tutup notifikasi"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};
