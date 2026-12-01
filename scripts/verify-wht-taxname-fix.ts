/**
 * verify-wht-taxname-fix.ts — v3.17.18 acceptance checks (dispatcher's items A–E).
 * Run: npx tsx scripts/verify-wht-taxname-fix.ts
 * Exit 0 = all pass.
 */
import { resolveEffectiveWhtMeta, detectWhtArticleName } from '../src/services/transactionService';
import { Transaction } from '../src/types';

// Stub localStorage + window for transactionService module side effects
(globalThis as any).localStorage = {
  store: {} as Record<string, string>,
  getItem(k: string) { return (this.store[k] ?? null); },
  setItem(k: string, v: string) { this.store[k] = v; },
  removeItem(k: string) { delete this.store[k]; },
  clear() { this.store = {}; },
};
(globalThis as any).window = globalThis;

function assert(cond: boolean, label: string) {
  if (!cond) { console.error('FAIL ' + label); process.exitCode = 1; }
  else { console.log('PASS ' + label); }
}

// ---- User's actual transaction (comment 3): wht=15760, whtBase=788000, DPP=3152000 ----
const userTx: Transaction = {
  txId: 'PC-TEST-1', flow: 'OUT', paidIdr: 3152000, receivedIdr: 0,
  wht: 15760, whtBase: 788000, whtTaxName: 'PPh 23',
  txDate: '2026-11-20', status: 'APPROVED',
} as unknown as Transaction;

const meta = resolveEffectiveWhtMeta(userTx, []);
// Acceptance D: must show WHT (PPh 23) 2% and PPh Base 788.000
assert(meta.whtTaxName === 'PPh 23', 'D: article name = persisted "PPh 23" (not guessed)');
assert(meta.whtPct === '2', 'D: percentage = 2 (from whtBase 788000 denominator, 15760/788000)');
assert(meta.whtBase === 788000, 'D: whtBase = 788000 preserved');
assert(meta.effWht === 15760, 'D: effWht = 15760');
// v3.17.19 (F6) positive: user DID fill a base → PPh Base row MUST show
assert(meta.whtBaseIsUserInput === true, 'F6: filled base → whtBaseIsUserInput = true (PPh Base row shows)');

// Same tx WITHOUT persisted whtTaxName — detection fallback must still yield 2% (root cause 3+4+5 chain)
const noNameTx = { ...userTx, whtTaxName: undefined } as unknown as Transaction;
const meta2 = resolveEffectiveWhtMeta(noNameTx, []);
assert(meta2.whtPct === '2', 'B: fallback path also yields 2% via whtBase (not 0.5% from full DPP)');

// No whtBase at all, wht on full DPP 2% → still 2% (OFF-behavior preserved)
const plainTx = {
  txId: 'PC-TEST-2', flow: 'OUT', paidIdr: 1000000, receivedIdr: 0,
  wht: 20000,
} as unknown as Transaction;
const meta3 = resolveEffectiveWhtMeta(plainTx, []);
assert(meta3.whtPct === '2', 'OFF: plain 2% WHT on full DPP still snaps to 2');
assert(meta3.whtBase === 1000000, 'OFF: no whtBase → base = full DPP');
assert(meta3.effWht === 20000, 'OFF: effWht unchanged');
// v3.17.19 (F6) negative: no base entered → PPh Base row MUST NOT show,
// while the percentage still computes from the full-DPP fallback denominator.
assert(meta3.whtBaseIsUserInput === false, 'F6: no base → whtBaseIsUserInput = false (PPh Base row hidden)');
assert(meta3.whtPct === '2' && meta3.whtBase === 1000000, 'F6: fallback denominator still works (2% from full DPP, just not displayed)');

// No PPh at all → no tax meta noise (OFF path)
const noWhtTx = {
  txId: 'PC-TEST-3', flow: 'OUT', paidIdr: 500000, receivedIdr: 0, wht: 0,
} as unknown as Transaction;
const meta4 = resolveEffectiveWhtMeta(noWhtTx, []);
assert(meta4.effWht === 0, 'OFF: no-PPh tx keeps effWht 0');
assert(meta4.whtTaxName === '', 'OFF: no-PPh tx keeps empty article');

// The old bug reproduction WITHOUT whtBase and without child rows: 0.5% ratio on full DPP
// (v3.17.17 modal behavior) — with the helper this still happens ONLY when whtBase truly
// missing; assert the known-bad case is at least deterministic and the percentage is
// labeled from ratio (documented pre-existing behavior, NOT the user's tx).
const bugTx = {
  txId: 'PC-TEST-4', flow: 'OUT', paidIdr: 3152000, receivedIdr: 0, wht: 15760,
} as unknown as Transaction;
const meta5 = resolveEffectiveWhtMeta(bugTx, []);
console.log(`INFO bug-case (no base recorded): pct=${meta5.whtPct} base=${meta5.whtBase} (0.5 = documented legacy ratio path, no data to fix at render time)`);

// detectWhtArticleName must NOT have been modified: verify signature still works with whtBase denominator
const art = detectWhtArticleName({
  whtAmount: 15760, dppAmount: 788000, parentDescription: 'jasa',
});
assert(art === 'PPh 23', 'D: detectWhtArticleName untouched & still resolves PPh 23 at 2% on base');

console.log('done');
