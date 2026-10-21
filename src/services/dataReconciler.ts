/**
 * v3.15.7 FIX-1 — Data Reconciliation Layer (single source of truth arbiter).
 *
 * Problem solved: dashboard numbers "flickering / rerolling" after login.
 * Multiple async sources (initial localStorage cache, per-login auto-sync,
 * tab-switch syncs, focus re-syncs) each fetch the Google Sheet via webhook
 * and overwrite React state whenever their response lands — out of order,
 * with no dedup. The user sees numbers jump back and forth.
 *
 * Rules (pure, unit-tested in scripts/verify-dana-masuk-fix.ts section [8]):
 *  1. EQUAL-CONTENT SKIP — if the incoming payload serializes identically to
 *     what is already applied, it is dropped WITHOUT triggering a re-render.
 *     (This alone kills most flicker: N sources carrying the same sheet state
 *     produce exactly one render.)
 *  2. STALE-LATE DROP — every fetch stamps `Date.now()` when it STARTS. A
 *     response from an older fetch arriving after a newer one was applied is
 *     dropped. (Out-of-order race protection.)
 *  3. SOURCE PRIORITY — for same-stamp conflicts the sheet-derived source
 *     wins over the cache placeholder; a local user mutation always wins
 *     (it also bumps the stamp so an in-flight stale response can no longer
 *     clobber what the user just saved).
 *
 * Single source of truth ordering (per user directive 2026-10-21):
 *   Google Spreadsheet (webhook) > autosync > localStorage placeholder.
 */

export type ReconcileSource = 'local' | 'autosync' | 'sheet' | 'mutation';

export const SOURCE_PRIORITY: Record<ReconcileSource, number> = {
  local: 0,      // localStorage first-paint placeholder only
  autosync: 1,   // background sheet sync result
  sheet: 2,      // direct sheet/webhook fetch result (authoritative)
  mutation: 3    // local user action (save/approve/delete) — always wins
};

export interface ReconcileVerdict {
  action: 'apply' | 'skip-equal' | 'skip-stale';
  epoch: number;
}

interface ChannelState {
  lastHash: string | null;
  lastStamp: number;
  lastPriority: number;
  epoch: number;
}

function freshChannel(): ChannelState {
  return { lastHash: null, lastStamp: -1, lastPriority: -1, epoch: 0 };
}

const channels: Record<'transactions' | 'cashOnHand', ChannelState> = {
  transactions: freshChannel(),
  cashOnHand: freshChannel()
};

/**
 * Deterministic content hash: items sorted by a stable key, then JSON-stringified.
 * Sorting neutralizes harmless row-order jitter between fetch paths so equal
 * data never causes a re-render.
 */
export function stableContentHash<T>(items: T[], keyOf: (item: T) => string): string {
  try {
    const sorted = [...items].sort((a, b) => {
      const ka = keyOf(a);
      const kb = keyOf(b);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    return JSON.stringify(sorted);
  } catch {
    // Non-serializable payload: treat as always-different (apply path stays live).
    return `__nonserializable_${Date.now()}_${Math.random()}`;
  }
}

/**
 * Core arbitration. Pure — no React, no side effects beyond channel bookkeeping.
 *
 * @param channel   'transactions' | 'cashOnHand'
 * @param hash      stableContentHash of the incoming payload
 * @param source    where the payload came from
 * @param stamp     Date.now() captured when the originating fetch STARTED
 *                  (mutations pass Date.now() at action time)
 */
export function reconcile(
  channel: 'transactions' | 'cashOnHand',
  hash: string,
  source: ReconcileSource,
  stamp: number
): ReconcileVerdict {
  const ch = channels[channel];
  const priority = SOURCE_PRIORITY[source];

  // Rule 1: identical content — never re-render, regardless of source.
  if (hash === ch.lastHash) {
    return { action: 'skip-equal', epoch: ch.epoch };
  }

  // Rule 2 + 3: staleness check. Mutations bypass it (user intent is truth).
  if (source !== 'mutation') {
    const incoming = stamp * 10 + priority;
    const current = ch.lastStamp * 10 + ch.lastPriority;
    if (incoming < current) {
      return { action: 'skip-stale', epoch: ch.epoch };
    }
  }

  ch.lastHash = hash;
  ch.lastStamp = stamp;
  ch.lastPriority = priority;
  ch.epoch += 1;
  return { action: 'apply', epoch: ch.epoch };
}

/** Test helper — restore pristine channel state between assertions. */
export function resetReconcilerForTest(): void {
  channels.transactions = freshChannel();
  channels.cashOnHand = freshChannel();
}

/** Debug/test introspection. */
export function getReconcilerState(): Record<'transactions' | 'cashOnHand', ChannelState> {
  return {
    transactions: { ...channels.transactions },
    cashOnHand: { ...channels.cashOnHand }
  };
}
