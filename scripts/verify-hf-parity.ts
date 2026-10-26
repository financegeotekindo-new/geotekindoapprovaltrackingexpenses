/**
 * v3.15.10 verification — header-format layout algorithm parity.
 *
 * Proves the NEW backend hfMatchAndBuildLayout_ (webhook.gs, ES5) produces
 * byte-identical layouts to the existing frontend matchAndBuildColumnLayout
 * (headerFormatService.ts), so the "blind apply" path (client-computed layout
 * sent to apply_header_format) and the server-side fallback cannot diverge.
 *
 * Sections:
 *   [1] DB sheet: exact standard headers in shuffled order → all MATCH.
 *   [2] DB sheet: casing/whitespace variants + alias + custom columns +
 *       empty mid-slot + 8 missing standards → TITLE_UPDATE/MATCH/CUSTOM_FIELD
 *       statuses preserved in place; missing fill empty slot first, then append.
 *   [3] Users sheet: legacy alias + custom column + missing standards.
 *
 * Run: npx tsx --loader ./scripts/gs-raw-loader.mjs scripts/verify-hf-parity.ts
 */

// Stub browser globals before importing any module that may touch them.
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear()
};
(globalThis as any).window = (globalThis as any).window || globalThis;

import vm from 'node:vm';
import gsSource from '../webhook.gs?raw';
import {
  DB_STANDARD_FIELDS,
  USERS_STANDARD_FIELDS,
  matchAndBuildColumnLayout,
  StandardFieldDefinition,
  ColumnDefinition
} from '../src/services/headerFormatService';

// ---------------------------------------------------------------------------
// Extract the backend block from webhook.gs source and eval it in a VM.
// ---------------------------------------------------------------------------
function extractBalanced(src: string, startToken: string, open: string, close: string): string {
  const start = src.indexOf(startToken);
  if (start < 0) throw new Error('token not found: ' + startToken);
  let i = src.indexOf(open, start);
  if (i < 0) throw new Error('open char not found for: ' + startToken);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === open) depth++;
    else if (src[i] === close) {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error('unbalanced for: ' + startToken);
}

const backendCode = [
  extractBalanced(gsSource, 'var HF_DB_STANDARD_FIELDS = [', '[', ']'),
  extractBalanced(gsSource, 'var HF_USERS_STANDARD_FIELDS = [', '[', ']'),
  extractBalanced(gsSource, 'function hfNormalize_(', '{', '}'),
  extractBalanced(gsSource, 'function hfColumnToLetter_(', '{', '}'),
  extractBalanced(gsSource, 'function hfMatchAndBuildLayout_(', '{', '}')
].join('\n;\n') + ';';

const ctx: any = {};
vm.createContext(ctx);
vm.runInContext(backendCode, ctx);

const backendMatch: (h: string[], d: any[]) => any[] = ctx.hfMatchAndBuildLayout_;

// ---------------------------------------------------------------------------
// Compare helper — normalize both layouts to comparable tuples.
// ---------------------------------------------------------------------------
function toTuples(layout: any[]): string[] {
  return layout
    .slice()
    .sort((a, b) => a.index - b.index)
    .map((c) =>
      [c.index, c.letter, c.key || '', c.standardTitle || '', c.formatType, c.status].join('|')
    );
}

let pass = 0;
let fail = 0;
function check(name: string, fe: any[], be: any[], extraAsserts?: (layout: any[]) => void) {
  const feT = toTuples(fe);
  const beT = toTuples(be);
  const same = feT.length === beT.length && feT.every((t, i) => t === beT[i]);
  if (same) {
    pass++;
    console.log('PASS  ' + name + '  (' + feT.length + ' columns)');
    if (extraAsserts) {
      try {
        extraAsserts(fe);
        pass++;
        console.log('PASS  ' + name + ' :: semantic asserts');
      } catch (e: any) {
        fail++;
        console.log('FAIL  ' + name + ' :: semantic asserts :: ' + e.message);
      }
    }
  } else {
    fail++;
    console.log('FAIL  ' + name);
    for (let i = 0; i < Math.max(feT.length, beT.length); i++) {
      if (feT[i] !== beT[i]) console.log('   fe: ' + feT[i] + '\n   be: ' + beT[i]);
    }
  }
}

// ---------------------------------------------------------------------------
// [1] DB sheet: exact standard headers, shuffled order → all MATCH.
// ---------------------------------------------------------------------------
{
  const shuffled = DB_STANDARD_FIELDS.map((d) => d.key).reverse();
  const fe = matchAndBuildColumnLayout(shuffled, DB_STANDARD_FIELDS);
  const be = backendMatch(shuffled, DB_STANDARD_FIELDS);
  check('[1] DB exact-headers shuffled', fe, be, (layout) => {
    if (!layout.every((c) => c.status === 'MATCH')) throw new Error('expected all MATCH');
    if (layout.length !== DB_STANDARD_FIELDS.length) throw new Error('column count changed');
  });
}

// ---------------------------------------------------------------------------
// [2] DB sheet: variants + alias + custom + empty slot + missing standards.
// ---------------------------------------------------------------------------
{
  const defs = DB_STANDARD_FIELDS;
  // defs[5] (PAID_IDR): not one of defs[0..3] used in fixed positions below.
  const aliasDef = defs[5];
  if (!aliasDef || !aliasDef.aliases || !aliasDef.aliases.length) throw new Error('alias fixture broken');
  const headers: string[] = [];
  headers[0] = defs[0].key;                                   // MATCH exact
  headers[1] = defs[1].standardTitle;                         // MATCH via title
  headers[2] = defs[2].key.toLowerCase().replace(/_/g, ' ');  // TITLE_UPDATE (normalized match)
  headers[3] = 'Xyloph 777';                                  // CUSTOM_FIELD (no alias substring collision)
  headers[4] = aliasDef.aliases![0];                          // MATCH via alias
  headers[5] = '';                                            // empty slot
  headers[6] = defs[3].key;                                   // MATCH exact
  const exactUsed = new Set([0, 1, 2, 3, 4, 5, 6]);
  // Positions 7..13: next 7 defs exact
  let p = 7;
  const covered = new Set<number>([0, 1, 2, 3]);
  covered.add(defs.indexOf(aliasDef));
  for (const idx of defs.keys()) {
    if (covered.has(idx)) continue;
    if (p > 13) break;
    headers[p] = defs[idx].key;
    covered.add(idx);
    p++;
  }
  const missingCount = defs.length - covered.size; // these must fill slot 5 first, then append
  const fe = matchAndBuildColumnLayout(headers, DB_STANDARD_FIELDS);
  const be = backendMatch(headers, DB_STANDARD_FIELDS);
  check('[2] DB variants+alias+custom+empty-slot', fe, be, (layout) => {
    const custom = layout.filter((c) => c.status === 'CUSTOM_FIELD');
    if (custom.length !== 1 || custom[0].index !== 3)
      throw new Error('custom column not preserved at index 3');
    if (layout.filter((c) => c.status === 'NEW_COLUMN').length !== missingCount)
      throw new Error('NEW_COLUMN count ' + layout.filter((c) => c.status === 'NEW_COLUMN').length + ' != missing ' + missingCount);
    const filledSlot = layout.some((c) => c.status === 'NEW_COLUMN' && c.index === 5);
    if (!filledSlot) throw new Error('empty slot index 5 was not filled first');
    const titleUpdates = layout.filter((c) => c.status === 'TITLE_UPDATE');
    if (!titleUpdates.some((c) => c.index === 2))
      throw new Error('TITLE_UPDATE expected at index 2');
  });
  void exactUsed;
}

// ---------------------------------------------------------------------------
// [3] Users sheet: alias + custom + missing standards.
// ---------------------------------------------------------------------------
{
  const defs = USERS_STANDARD_FIELDS;
  // defs[5] (Preferred_Language): defs[0] used at fixed position 0.
  const aliasDef = defs[5];
  if (!aliasDef || !aliasDef.aliases || !aliasDef.aliases.length) throw new Error('alias fixture broken');
  const headers: string[] = [];
  headers[0] = defs[0].key;                 // MATCH
  headers[1] = 'Zebra 88 Notes';            // CUSTOM_FIELD (no alias substring collision)
  headers[2] = aliasDef.aliases![0];        // MATCH via alias
  let p = 3;
  const covered = new Set<number>([0]);
  covered.add(defs.indexOf(aliasDef));
  for (const idx of defs.keys()) {
    if (covered.has(idx)) continue;
    if (p > 6) break;
    headers[p] = defs[idx].key;
    covered.add(idx);
    p++;
  }
  const missingCount = defs.length - covered.size;
  const fe = matchAndBuildColumnLayout(headers, USERS_STANDARD_FIELDS);
  const be = backendMatch(headers, USERS_STANDARD_FIELDS);
  check('[3] Users alias+custom+missing', fe, be, (layout) => {
    const custom = layout.filter((c) => c.status === 'CUSTOM_FIELD');
    if (custom.length !== 1 || custom[0].index !== 1)
      throw new Error('custom column not preserved at index 1');
    if (layout.filter((c) => c.status === 'NEW_COLUMN').length !== missingCount)
      throw new Error('NEW_COLUMN count mismatch');
    // no empty slot here → all NEW_COLUMN must append beyond existing max index
    const maxExisting = headers.length - 1;
    if (!layout.filter((c) => c.status === 'NEW_COLUMN').every((c) => c.index > maxExisting))
      throw new Error('append columns must land beyond existing range');
  });
}

console.log('\n=== hf parity: ' + pass + ' passed, ' + fail + ' failed ===');
if (fail > 0) process.exit(1);
