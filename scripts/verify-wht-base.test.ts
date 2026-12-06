/**
 * v3.17.16 — PPh Tax Base (DPP): dummy scenario tests.
 * Exercises the REAL frontend logic (computeVoucherTaxes, resolveTaxPercentage,
 * detectWhtArticleName, buildRowValuesFromHeaders) and the REAL backend
 * recalculateTaxes_ extracted verbatim from webhook.gs (vm sandbox), plus the
 * UI guard replicas verbatim from App.tsx / EditTransactionModal.tsx.
 *
 * Run: bun test scripts/verify-wht-base.test.ts
 */
import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { computeVoucherTaxes } from '../src/utils/computeVoucherTaxes';
import { resolveTaxPercentage, detectWhtArticleName } from '../src/services/transactionService';
import { buildRowValuesFromHeaders } from '../src/services/autoSyncService';
import type { Transaction } from '../src/types';

// --- localStorage shim so services can run under bun ---
const store: Record<string, string> = {};
(globalThis as any).localStorage = {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => { store[k] = String(v); },
  removeItem: (k: string) => { delete store[k]; },
  clear: () => { for (const k in store) delete store[k]; },
};

// --- extract real functions from webhook.gs (balanced-brace, like verify-hf-parity) ---
const gsSource = readFileSync('./webhook.gs', 'utf8');
function extractFunction(name: string): string {
  const start = gsSource.indexOf(`function ${name}(`);
  if (start === -1) throw new Error(`function ${name} not found in webhook.gs`);
  let depth = 0, i = gsSource.indexOf('{', start);
  for (let j = i; j < gsSource.length; j++) {
    if (gsSource[j] === '{') depth++;
    else if (gsSource[j] === '}') {
      depth--;
      if (depth === 0) return gsSource.slice(start, j + 1);
    }
  }
  throw new Error(`unbalanced braces for ${name}`);
}
function extractVarDecl(name: string): string {
  const start = gsSource.indexOf(`var ${name} = {`);
  if (start === -1) throw new Error(`var ${name} not found in webhook.gs`);
  let depth = 0, i = gsSource.indexOf('{', start);
  for (let j = i; j < gsSource.length; j++) {
    if (gsSource[j] === '{') depth++;
    else if (gsSource[j] === '}') {
      depth--;
      if (depth === 0) return gsSource.slice(start, j + 2); // include trailing '};'
    }
  }
  throw new Error(`unbalanced braces for var ${name}`);
}
const ctx: any = {};
vm.createContext(ctx);
vm.runInContext(
  extractVarDecl('HEADER_ALIASES') + '\n'
  + extractFunction('cleanKey') + '\n'
  + extractFunction('matchHeaderIndex') + '\n'
  + extractFunction('parseIdrNumber') + '\n'
  + extractFunction('recalculateTaxes_') + '\n'
  + extractFunction('ensureWhtBaseColumn_'),
  ctx
);
const recalc = (tx: any) => ctx.recalculateTaxes_({ getSheetByName: () => null }, tx);
const ensure = (sheet: any, headerRow: any[]) => ctx.ensureWhtBaseColumn_(sheet, headerRow);

// Minimal GAS Sheet mock: header row 1 + number-format recorder only. The
// helper never touches data rows 2+, so the mock must fail loudly if it tries.
function mockSheet(headers: string[], opts?: { failHeaderWrite?: boolean }) {
  const state = {
    headers: [...headers],
    headerWrites: 0,
    numberFormats: [] as { col: number; rows: number; fmt: string }[]
  };
  const sheet: any = {
    getLastColumn: () => state.headers.length,
    getMaxRows: () => 1000,
    getRange: (row: number, col: number, nrows?: number, ncols?: number) => ({
      setValue: (v: any) => {
        if (opts?.failHeaderWrite) throw new Error('mock: header write failed');
        if (row === 1 && (nrows ?? 1) === 1 && (ncols ?? 1) === 1) {
          if (col - 1 !== state.headers.length) throw new Error('mock: setValue must target the far-right new column');
          state.headers.push(String(v));
          state.headerWrites++;
          return;
        }
        throw new Error('mock: setValue outside header cell (data rows must never be touched)');
      },
      setNumberFormat: (fmt: string) => {
        if (row !== 2) throw new Error('mock: number format must start at row 2');
        state.numberFormats.push({ col, rows: nrows ?? 1, fmt });
      },
      getValues: () => {
        if (row === 1 && (nrows ?? 1) === 1) {
          const want = (ncols ?? 1) as number;
          const out = state.headers.slice(0, want);
          while (out.length < want) out.push('');
          return [out];
        }
        throw new Error('mock: unexpected getValues ' + row);
      }
    })
  };
  return { sheet, state };
}

// Base inputs mirror the pinned unit-test file (v3.17.12 captured values).
const base = {
  amountText: '10.000.000',
  hasPpn: false, ppnPct: 11,
  hasPph23: false, pph23Pct: 2,
  hasPph21: false, pph21Pct: 2.5,
  hasPph42: false, pph42Pct: 10,
  tanpaNpwp: false,
  bankChargeText: ''
};

// The user's worked example (Aurora-verified numbers):
// DPP 6,224,419 · PPN 11% = 684,686 · ongkos kerja 788,000
// → correct PPh 23 = 788,000 × 2% = 15,760
//   legacy full-DPP     = 6,224,419 × 2% = 124,488 (over-withheld 108,728)
const USER = { ...base, amountText: '6.224.419', hasPpn: true, hasPph23: true };

describe('S1 空框 = 旧值 byte-identical（回归面）', () => {
  it('no whtBaseText — pinned v3.17.12 values, no extra keys', () => {
    expect(computeVoucherTaxes({ ...base, hasPph23: true })).toEqual({
      dpp: 10000000, ppnAmt: 0, rawBc: 0, whtAmt: 200000,
      whtArticle: 'PPh 23', effWhtPct: 2, netVoucher: 9800000
    });
  });
  it("whtBaseText '' / '0' / garbage — identical to no-base output", () => {
    const noBase = computeVoucherTaxes({ ...base, hasPph23: true });
    for (const t of ['', '0', 'abc']) {
      expect(computeVoucherTaxes({ ...base, hasPph23: true, whtBaseText: t })).toEqual(noBase);
    }
  });
});

describe('S2 用户算例：填 788.000 → 15.760（旧=124.488）', () => {
  it('with base 788.000 → wht 15,760 / whtBase 788,000 / net 6,893,345', () => {
    expect(computeVoucherTaxes({ ...USER, whtBaseText: '788.000' })).toEqual({
      dpp: 6224419, ppnAmt: 684686, rawBc: 0, whtAmt: 15760,
      whtArticle: 'PPh 23', effWhtPct: 2, netVoucher: 6893345, whtBase: 788000
    });
  });
  it('without base → legacy over-withhold 124,488 / net 6,784,617', () => {
    expect(computeVoucherTaxes({ ...USER })).toEqual({
      dpp: 6224419, ppnAmt: 684686, rawBc: 0, whtAmt: 124488,
      whtArticle: 'PPh 23', effWhtPct: 2, netVoucher: 6784617
    });
  });
});

describe('S3 PPN 永远按全额，不受 base 影响', () => {
  it('ppnAmt identical with/without base (684,686 both)', () => {
    const a = computeVoucherTaxes({ ...USER });
    const b = computeVoucherTaxes({ ...USER, whtBaseText: '788.000' });
    expect(a.ppnAmt).toBe(684686);
    expect(b.ppnAmt).toBe(684686);
    expect(a.dpp).toBe(b.dpp);
  });
});

describe('S4 NPWP tanpa — 双倍率作用在 base 上', () => {
  it('tanpaNpwp + base 788.000 → 4% × 788,000 = 31,520', () => {
    const r = computeVoucherTaxes({ ...USER, tanpaNpwp: true, whtBaseText: '788.000' });
    expect(r.effWhtPct).toBe(4);
    expect(r.whtAmt).toBe(31520);
    // without base: 4% × full DPP = 248,976 (legacy doubling preserved)
    expect(computeVoucherTaxes({ ...USER, tanpaNpwp: true }).whtAmt).toBe(248977); // 6,224,419×4%=248,976.76→round
  });
});

describe('S5 PPh 21 / PPh 4(2) 分支同样只算 base', () => {
  it('PPh 21 2.5% on base 1.000.000 → 25,000 (not 250,000)', () => {
    expect(computeVoucherTaxes({ ...base, hasPph21: true, whtBaseText: '1.000.000' }).whtAmt).toBe(25000);
  });
  it('PPh 4(2) 10% on base 1.000.000 → 100,000 (not 1,000,000)', () => {
    expect(computeVoucherTaxes({ ...base, hasPph42: true, whtBaseText: '1.000.000' }).whtAmt).toBe(100000);
  });
});

describe('S6 base 超全额 → 拒绝（UI guard 副本，逐字来自 App.tsx / EditTransactionModal.tsx）', () => {
  const exceeds = (hasWhtFlag: boolean, whtBaseVal: number, currentDpp: number) =>
    hasWhtFlag && whtBaseVal > 0 && currentDpp > 0 && whtBaseVal > currentDpp;
  it('7,000,000 > 6,224,419 → guard fires', () => {
    expect(exceeds(true, 7000000, 6224419)).toBe(true);
    expect(exceeds(true, 788000, 6224419)).toBe(false);
    expect(exceeds(false, 7000000, 6224419)).toBe(false); // PPh 未勾选不拦
  });
  it('guard 真实存在于两个入口源码（静态断言）', () => {
    const app = readFileSync('./src/App.tsx', 'utf8');
    const modal = readFileSync('./src/components/EditTransactionModal.tsx', 'utf8');
    expect(app).toContain("showToast(t.whtBaseExceeds, 'err')");
    expect(modal).toContain('validationErrors.whtBase');
  });
});

describe('S7 服务端 recalculateTaxes_ 不回退全额（真源码 vm 提取）', () => {
  // NOTE: whtType 探测（v3.12.0 既有逻辑，本版本未改）在 toUpperCase() 后用
  // 区分大小写的 indexOf('PPh23') 匹配 — 标题式 'PPh 23' 因大小写永远不命中
  // （既有怪癖，与 v3.17.16 无关，如实记录）；裸 '23' / 'PPH23' 简写里
  // whtType === '23' 命中。此处用命中形态验证 whtBase 语义。
  it('whtBase 788.000 + client 值一致 → server WHT 15,760, PPN 684,686, 零 adjustment', () => {
    const r = recalc({ paidIdr: 6224419, hasPpn: true, ppn: 684686, pphType: '23', wht: 15760, whtBase: 788000 });
    expect(r.wht).toBe(15760);
    expect(r.ppn).toBe(684686);
    expect(r.whtBase).toBe(788000);
    expect(r.adjustments).toEqual([]); // client value now agrees with server
  });
  it('legacy tx（无 whtBase）→ server 仍 124,488（旧行为不变，不回退）', () => {
    const r = recalc({ paidIdr: 6224419, hasPpn: true, ppn: 684686, pphType: '23', wht: 124488 });
    expect(r.wht).toBe(124488);
    expect(r.whtBase).toBe(6224419); // fallback = full dpp
  });
  it("whtBase 文本 '788.000' 经 parseIdrNumber 同样生效", () => {
    const r = recalc({ paidIdr: 6224419, hasPpn: true, ppn: 684686, pphType: '23', wht: 15760, whtBase: '788.000' });
    expect(r.wht).toBe(15760);
  });
  it('服务端不读 tanpaNpwp（既有设计）：NPWP 双倍是客户端 2× pct，服务端按自身 rate 作用于 base', () => {
    const r = recalc({ paidIdr: 6224419, pphType: '23', whtBase: 788000, tanpaNpwp: true });
    expect(r.wht).toBe(15760); // 2% × 788,000（服务端 rate 表不含双倍；v3.12.0 起既有语义）
  });
  it('既有怪癖记录：标题式 pphType "PPh 23" 大小写不命中（whtRate=0，v3.12.0 起既有，与本次无关）', () => {
    const r = recalc({ paidIdr: 6224419, hasPpn: true, pphType: 'PPh 23', wht: 15760 });
    expect(r.whtRate).toBe(0);
    expect(r.wht).toBe(0);
  });
});

describe('S8 voucher 打印 2% 而非 0.3%（resolveTaxPercentage 分母）', () => {
  it('base 分母 → 15,760/788,000 = 2%', () => {
    expect(resolveTaxPercentage(15760, 788000, null, [2, 2.5, 4, 5, 10, 20], '2')).toBe('2');
  });
  it('旧全额分母 → 15,760/6,224,419 = 0.3%（记录旧 bug 现场）', () => {
    expect(resolveTaxPercentage(15760, 6224419, null, [2, 2.5, 4, 5, 10, 20], '2')).toBe('0.3');
  });
  it('detectWhtArticleName 用 base 分母 → rate 2% 判为 PPh 23（不误判非标准率）', () => {
    expect(detectWhtArticleName({ whtAmount: 15760, dppAmount: 788000 })).toBe('PPh 23');
  });
});

describe('S9 编辑/回填链路：sheet 列 WHT_BASE 读写', () => {
  const headers = ['TX_DATE', 'VENDOR', 'AMOUNT', 'PAID_IDR', 'WHT_BASE'];
  it('buildRowValuesFromHeaders 写入 whtBase 值到 WHT_BASE 列', () => {
    const tx = { txDate: '2026-11-25', vendor: 'V', paidIdr: 6224419, whtBase: 788000 } as any as Transaction;
    const row = buildRowValuesFromHeaders(tx, headers);
    expect(row[headers.indexOf('WHT_BASE')]).toBe(788000);
  });
  it('无 whtBase → WHT_BASE 单元格为空串（全额行为）', () => {
    const tx = { txDate: '2026-11-25', vendor: 'V', paidIdr: 6224419 } as any as Transaction;
    const row = buildRowValuesFromHeaders(tx, headers);
    expect(row[headers.indexOf('WHT_BASE')]).toBe('');
  });
  it('编辑弹窗预填 + updates 提交（静态断言真实源码）', () => {
    const modal = readFileSync('./src/components/EditTransactionModal.tsx', 'utf8');
    expect(modal).toContain('(tx.whtBase && tx.whtBase > 0)');
    expect(modal).toContain('? String(tx.whtBase)');
    expect(modal).toContain('updates.whtBase = hasWhtFlag && whtBaseVal > 0 ? whtBaseVal : 0');
    const svc = readFileSync('./src/services/autoSyncService.ts', 'utf8');
    expect(svc).toContain('normalizedUpdates.WHT_BASE');
    const gs = readFileSync('./webhook.gs', 'utf8');
    expect(gs).toContain('updates.WHT_BASE !== undefined'); // syntheticTx 双 casing
  });
});

describe('S10 pre-check fix: ensureWhtBaseColumn_ 自动建列（QA blocker 验收）', () => {
  const PIC_HEADERS = ['TX_DATE', 'VENDOR', 'PAID_IDR', 'PIC', 'CUSTOM_X'];
  it('验收1: 缺列首次调用 → 表头 WHT_BASE 追加最右 + 该行值 788000 可写入', () => {
    const { sheet, state } = mockSheet(PIC_HEADERS);
    const out = ensure(sheet, [...PIC_HEADERS]);
    expect(state.headerWrites).toBe(1);
    expect(state.headers[state.headers.length - 1]).toBe('WHT_BASE');
    expect(out[out.length - 1]).toBe('WHT_BASE');
    expect(out.length).toBe(PIC_HEADERS.length + 1);
    // 值写入链路：返回的 header 让 matchHeaderIndex / buildRowValuesFromHeaders 能落 788000
    expect(ctx.matchHeaderIndex(out, 'WHT_BASE')).toBe(PIC_HEADERS.length);
    const tx = { txDate: '2026-11-25', vendor: 'V', paidIdr: 6224419, whtBase: 788000 } as any as Transaction;
    const row = buildRowValuesFromHeaders(tx, out as unknown as string[]);
    expect(row[ctx.matchHeaderIndex(out, 'WHT_BASE')]).toBe(788000);
  });
  it('验收1b: number format #,##0 施加在行2起的新列（与 HF_DB_STANDARD_FIELDS 一致）', () => {
    const { sheet, state } = mockSheet(PIC_HEADERS);
    ensure(sheet, [...PIC_HEADERS]);
    expect(state.numberFormats.length).toBe(1);
    expect(state.numberFormats[0].col).toBe(PIC_HEADERS.length + 1);
    expect(state.numberFormats[0].fmt).toBe('#,##0');
  });
  it('验收2: 第二次调用（幂等）→ 不再写表头，无重复列', () => {
    const { sheet, state } = mockSheet(PIC_HEADERS);
    const out1 = ensure(sheet, [...PIC_HEADERS]);
    const out2 = ensure(sheet, out1);
    const out3 = ensure(sheet, out2);
    expect(state.headerWrites).toBe(1);
    const wbCols = out3.filter((h: any) => ctx.matchHeaderIndex(out3, 'WHT_BASE') !== -1 && String(h).toUpperCase().replace(/[^A-Z0-9]/g, '') === 'WHTBASE');
    expect(wbCols.length).toBe(1);
    expect(out3.length).toBe(PIC_HEADERS.length + 1);
  });
  it('验收3: 列已存在（含别名变体 WHTBASE）→ 完全不写表头', () => {
    for (const variant of ['WHT_BASE', 'WHTBASE', 'PPH_BASE']) {
      const headers = [...PIC_HEADERS, variant];
      const { sheet, state } = mockSheet(headers);
      const out = ensure(sheet, [...headers]);
      expect(state.headerWrites).toBe(0);
      expect(out.length).toBe(headers.length);
      expect(ctx.matchHeaderIndex(out, 'WHT_BASE')).toBe(PIC_HEADERS.length);
    }
  });
  it('验收4: PIC 位置不变 + 自定义列不动 + 数据行永不触碰', () => {
    const { sheet, state } = mockSheet(PIC_HEADERS);
    const out = ensure(sheet, [...PIC_HEADERS]);
    expect(out.indexOf('PIC')).toBe(3);
    expect(out.indexOf('CUSTOM_X')).toBe(4);
    expect(out[out.length - 1]).toBe('WHT_BASE');
    expect(state.headers.slice(0, PIC_HEADERS.length)).toEqual(PIC_HEADERS);
  });
  it('写表头失败 → 返回原 header 不 throw（legacy 路径保持活着）', () => {
    const { sheet } = mockSheet(PIC_HEADERS, { failHeaderWrite: true });
    const out = ensure(sheet, [...PIC_HEADERS]);
    expect(out).toEqual(PIC_HEADERS);
  });
  it('静态断言：batch_append 与 update_transaction 都在 handler 头部调用（真源码）', () => {
    expect(gsSource).toContain("headerRow = ensureWhtBaseColumn_(sheet, headerRow);");
    const callSites = gsSource.split("headerRow = ensureWhtBaseColumn_(sheet, headerRow);").length - 1;
    expect(callSites).toBe(2);
    expect(gsSource.match(/if \(action === 'append_transaction' \|\| action === 'batch_append'\)/)).toBeTruthy();
  });
});
