/**
 * GATE v3.17.13 (Cleanup Batch C, DL-03) — shared /version.json fetch +
 * validation.
 *
 * Previously this fetch-and-validate logic was duplicated between
 * VersionCheckBanner.tsx (inline fetch inside checkVersion) and
 * VersionFreshnessPanel.tsx (module-local fetchVersionMeta). Both now use
 * this single module.
 *
 * Behavior is identical to v3.17.12:
 *   - `cache: 'no-store'` on every fetch (same as both original sites);
 *   - `!res.ok` → null; any fetch/parse failure → null (callers stay silent);
 *   - a payload without a non-empty `version` string is rejected (null);
 *   - `buildTime` is optional and empty-string when absent.
 *
 * Note: parseVersionMeta is re-exported from VersionFreshnessPanel.tsx so the
 * existing unit-test import path (scripts/verify-dana-masuk-fix.ts §11)
 * keeps working unchanged.
 */

export interface VersionMeta {
  version: string;
  buildTime: string;
}

/** Validate a /version.json payload: needs a non-empty version string. */
export function parseVersionMeta(raw: unknown): VersionMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  if (!version) return null;
  return { version, buildTime: typeof obj.buildTime === 'string' ? obj.buildTime : '' };
}

/** Fetch /version.json (no-store) and validate it; null on any failure. */
export async function fetchVersionMeta(): Promise<VersionMeta | null> {
  try {
    // v3.18.0 P3: base-aware — works at root AND under a '/repo/' sub-path
    // (import.meta.env.BASE_URL is set from gate.config.json deployBase).
    const base = (import.meta.env.BASE_URL || './').replace(/\/$/, '');
    const res = await fetch(`${base}/version.json`, { cache: 'no-store' });
    if (!res.ok) return null;
    return parseVersionMeta(await res.json());
  } catch {
    return null;
  }
}
