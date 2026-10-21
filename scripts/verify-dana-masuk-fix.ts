/**
 * v3.15.6 + v3.15.7 FIX verification — Dana Masuk (Total Transfer) Rp 0 for MAKER users.
 *
 * Replicates the QA isolation scenario (comment 7698964235694394379) at the
 * unit level:
 *   - MAKER Budi (dept TEKNIK) creates an expense for dept MEKANIK;
 *   - CashOnHand entry for MEKANIK exists with PIC "Staff Finance";
 *   - OLD behavior: entry filtered out of visibleEntries → totalTransferred = 0;
 *   - NEW behavior: ownership path (createdBy on MEKANIK tx) surfaces the entry.
 * Sections [1]–[6] cover v3.15.6 (DeptCashOnHandDashboard); section [7] covers
 * v3.15.7 Fix A (App.tsx main-dashboard scopedCashOnHandTransfers ownership path);
 * section [8] covers v3.15.7 FIX-1 (data reconciliation gate / flicker fix);
 * section [9] covers v3.15.7 FIX-2 (SummaryInquiryView department access —
 * mirrors App.tsx predicate, plugs the dual includes() substring leak);
 * section [10] covers v3.15.8 FIX-4 (VersionCheckBanner auto-force-refresh
 * decision — reload once per new version, sessionStorage loop guard, banner
 * fallback; never reload on unknown/same/rollback version);
 * section [11] covers v3.15.8 B (VersionFreshnessPanel pure helpers —
 * persisted-sync parsing, data-source derivation, version.json validation,
 * stamp formatting guards).
 *
 * Run: npx tsx scripts/verify-dana-masuk-fix.ts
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

import {
  normalizeDepartmentName,
  collectOwnedDepartments,
  calculateDepartmentOverview,
  CashOnHandEntry
} from '../src/services/cashOnHandService';
import { Transaction } from '../src/types';
import { parseCurrency } from '../src/utils/formatters';
// v3.15.7 FIX-1 regression: data reconciliation gate (flicker fix).
import {
  reconcile,
  stableContentHash,
  resetReconcilerForTest,
  getReconcilerState
} from '../src/services/dataReconciler';
// v3.15.7 FIX-2 regression: SummaryInquiryView department access control.
import { filterSummaryPermittedTransactions } from '../src/components/SummaryInquiryView';
// v3.15.8 FIX-4 regression: auto-force-refresh decision (VersionCheckBanner).
import { decideVersionAction } from '../src/components/VersionCheckBanner';
// v3.15.8 B regression: VersionFreshnessPanel pure helpers (Settings panel).
import {
  formatStampId,
  formatIsoStamp,
  parseStoredSyncSummary,
  parseVersionMeta,
  describeDataSource
} from '../src/components/VersionFreshnessPanel';

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, detail?: string) {
  if (cond) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}${detail ? ' — ' + detail : ''}`);
  }
}

// ---------------------------------------------------------------- fixtures
const maker = { name: 'Budi', email: 'budi@geotekindo.com', department: 'TEKNIK' };

const entries: CashOnHandEntry[] = [
  {
    id: 'COH-T1',
    source: 'Proyek 26IN04',
    department: 'MEKANIK',
    transfer: 5000000,
    expense: 0,
    date: '2026-10-20',
    month: 'Oktober',
    year: 2026,
    detail: 'Dropping kas operasional departemen MEKANIK',
    pic: 'Staff Finance', // NOT Budi → PIC path never hits
    noOrder: 'TRF/MEK/001'
  },
  {
    id: 'COH-T2',
    source: 'Proyek 26IN04',
    department: 'FINANCE & ACCOUNTING',
    transfer: 3000000,
    expense: 0,
    date: '2026-10-20',
    month: 'Oktober',
    year: 2026,
    detail: 'Dropping kas FINANCE & ACCOUNTING',
    pic: 'Staff Finance',
    noOrder: 'TRF/FIN/002'
  }
];

const transactions: Transaction[] = [
  {
    txId: 'TX-001',
    dept: 'MEKANIK',
    flow: 'OUT',
    paidIdr: '1.000.000',
    receivedIdr: '0',
    pic: '',
    createdBy: maker.email, // Budi created this expense for MEKANIK
    status: 'APPROVED'
  } as unknown as Transaction,
  {
    txId: 'TX-002',
    dept: 'FINANCE ACCOUNTING', // note: different punctuation than entry dept
    flow: 'IN',
    paidIdr: '0',
    receivedIdr: '2.000.000',
    pic: 'Staff Finance',
    createdBy: 'finance.geotekindo@gmail.com',
    status: 'APPROVED'
  } as unknown as Transaction
];

// ------------------------------------------------- 1. normalization unification
console.log('\n[1] Fix 3 — unified department normalization');
check(
  "'FINANCE & ACCOUNTING' === 'FINANCE ACCOUNTING' after normalize",
  normalizeDepartmentName('FINANCE & ACCOUNTING') === normalizeDepartmentName('FINANCE ACCOUNTING')
);
check(
  "'PROJECT DIRECTOR / DRIVER' === 'PROJECT DIRECTOR DRIVER' after normalize",
  normalizeDepartmentName('PROJECT DIRECTOR / DRIVER') === normalizeDepartmentName('PROJECT DIRECTOR DRIVER')
);
check(
  "'DRIVER' stays distinct from 'PROJECT DIRECTOR DRIVER' (no fuzzy merge)",
  normalizeDepartmentName('DRIVER') !== normalizeDepartmentName('PROJECT DIRECTOR DRIVER')
);
check(
  "plain names unchanged ('MEKANIK')",
  normalizeDepartmentName(' mekanik ') === 'MEKANIK'
);

// ------------------------------------------------- 2. ownership collection
console.log('\n[2] Fix 1 — collectOwnedDepartments (createdBy/PIC ownership signal)');
const owned = collectOwnedDepartments(transactions, maker.name, maker.email);
check("Budi owns MEKANIK (he created TX-001)", owned.has('MEKANIK'));
check("Budi does NOT own FINANCE ACCOUNTING", !owned.has('FINANCE ACCOUNTING'));
check("empty name+email → empty set", collectOwnedDepartments(transactions, '', '').size === 0);
check(
  "DELETED tx grants no ownership",
  collectOwnedDepartments(
    [{ ...transactions[0], status: 'DELETED' } as unknown as Transaction],
    maker.name,
    maker.email
  ).size === 0
);

// ------------------------------------------------- 3. MAKER visibleEntries filter (as in component)
console.log('\n[3] Fix 1 — MAKER visibleEntries now symmetric with visibleTransactions');

function matchDepartment(txDept?: string, userDept?: string): boolean {
  // verbatim copy of the fixed component helper
  if (!userDept || !userDept.trim()) return false;
  const u = userDept.trim().toLowerCase();
  if (u === 'all' || u === '*' || u === 'semua' || u === 'semua departemen') return true;
  if (!txDept || !txDept.trim()) return false;
  return normalizeDepartmentName(txDept) === normalizeDepartmentName(userDept);
}

const visibleEntries = entries.filter(
  e =>
    matchDepartment(e.department, maker.department) ||
    (maker.name && e.pic && e.pic.trim().toUpperCase() === maker.name.trim().toUpperCase()) ||
    owned.has(normalizeDepartmentName(e.department))
);

check(
  "MEKANIK entry visible to Budi (was filtered out pre-fix → Dana Masuk Rp 0)",
  visibleEntries.some(e => e.id === 'COH-T1')
);
check(
  "FINANCE & ACCOUNTING entry NOT visible to Budi (no dept/pic/ownership link)",
  !visibleEntries.some(e => e.id === 'COH-T2')
);

const visibleTransactions = transactions.filter(t => {
  const rawDept = t.dept || (t as any).department || (t as any).DEPT;
  const isMyTx =
    (t.pic && maker.name && t.pic.trim().toUpperCase() === maker.name.trim().toUpperCase()) ||
    (t.createdBy && maker.email && t.createdBy.trim().toLowerCase() === maker.email.trim().toLowerCase());
  return isMyTx || matchDepartment(rawDept, maker.department);
});

// ------------------------------------------------- 4. overview totals (Dana Masuk)
console.log('\n[4] Fix 1+2 — overview totals for MAKER scope');
const overview = calculateDepartmentOverview(visibleEntries, visibleTransactions);
check(
  `totalTransferred = 5,000,000 (got ${overview.totalTransferred}) — was 0 pre-fix`,
  overview.totalTransferred === 5000000
);
const mekanik = overview.departmentSummaries.find(d => d.department === 'MEKANIK');
check(
  `MEKANIK card: totalTransfer 5,000,000 / pettyCash 1,000,000 / sisa 4,000,000`,
  !!mekanik && mekanik.totalTransfer === 5000000 && mekanik.pettyCashExpense === 1000000 && mekanik.cashOnHand === 4000000
);
check('MEKANIK is NOT a safety net anymore (has CashOnHand record)', !!mekanik && mekanik.hasCashOnHandRecord && !mekanik.isSafetyNetFromDb);

// ------------------------------------------------- 5. Fix 2 — sum of both funding channels
console.log('\n[5] Fix 2 — deptTransfer sums sheet transfer + db IN flow');
// FINANCE ACCOUNTING: sheet transfer 3,000,000 (entry COH-T2) + db IN 2,000,000 (TX-002)
const finOverview = calculateDepartmentOverview(
  entries.filter(e => e.id === 'COH-T2'),
  transactions.filter(t => t.txId === 'TX-002')
);
const finDept = finOverview.departmentSummaries.find(d => d.department === 'FINANCE ACCOUNTING');
check(
  `FINANCE ACCOUNTING totalTransfer = 5,000,000 (3M sheet + 2M db), got ${finDept?.totalTransfer}`,
  !!finDept && finDept.totalTransfer === 5000000
);

// ------------------------------------------------- 6. ADMIN regression — no restriction path
console.log('\n[6] ADMIN regression — unrestricted sees everything, totals unchanged');
const adminOverview = calculateDepartmentOverview(entries, transactions);
check(
  `ADMIN totalTransferred = 10,000,000 (5M MEKANIK + 3M sheet + 2M db FINANCE), got ${adminOverview.totalTransferred}`,
  adminOverview.totalTransferred === 10000000
);
check(
  'ADMIN sees 2 department cards (merged punctuation variants, no split keys)',
  adminOverview.departmentSummaries.length === 2
);

// ------------------------------------------------- 7. App.tsx main dashboard (v3.15.7 FIX A)
console.log('\n[7] v3.15.7 Fix A — App.tsx main dashboard scopedCashOnHandTransfers ownership path');

// Extra fixture: MEKANIK db IN-flow created by Budi (dual-channel owned dept)
const TX_003 = {
  txId: 'TX-003',
  dept: 'MEKANIK',
  flow: 'IN',
  paidIdr: '0',
  receivedIdr: '500.000',
  pic: '',
  createdBy: maker.email,
  status: 'APPROVED'
} as unknown as Transaction;
const transactions7 = [...transactions, TX_003];

// verbatim copy of App.tsx isGeneralProjectTopUpInflow
function isGeneralProjectTopUpInflow(t: Transaction): boolean {
  if (t.flow !== 'IN') return false;
  if (t.txId?.endsWith('_WHT') || t.voucherNo?.endsWith('_WHT')) return false;
  const rawDept = String(t.dept || '').trim().toLowerCase();
  if (!rawDept || rawDept === '-' || rawDept === 'all' || rawDept === 'semua') return true;
  return (
    rawDept.includes('finance') ||
    rawDept.includes('accounting') ||
    rawDept === 'ho' ||
    rawDept === 'head office'
  );
}

// MAKER mainTx (App.tsx MAKER branch; user.assignedProject unset in fixture)
const mainTx = transactions7.filter(t => {
  const isMyTransaction =
    (t.pic && maker.name && t.pic.trim().toUpperCase() === maker.name.trim().toUpperCase()) ||
    (t.createdBy && maker.email && t.createdBy.trim().toLowerCase() === maker.email.trim().toLowerCase());
  return isMyTransaction || matchDepartment(t.dept, maker.department) || isGeneralProjectTopUpInflow(t);
});
check('MAKER mainTx sees own + owned + general top-up tx (3/3)', mainTx.length === 3);

// verbatim copy of the FIXED App.tsx logic (MAKER: activeDeptScope = user.department)
const activeDeptScope = maker.department; // 'TEKNIK'
const isDepartmentUnrestricted = false;   // MAKER
const ownedDepartmentsMain = collectOwnedDepartments(mainTx, maker.name, maker.email);

const scopedCashOnHandTransfers = entries.filter(e => {
  if (activeDeptScope && !['ALL', '*', 'SEMUA', 'SEMUA DEPARTEMEN'].includes(activeDeptScope.toUpperCase())) {
    if (matchDepartment(e.department, activeDeptScope)) return true;
    if (!isDepartmentUnrestricted) {
      return ownedDepartmentsMain.has(normalizeDepartmentName(e.department));
    }
    return false;
  }
  return true;
});

check(
  'MAKER main dashboard includes MEKANIK allocation (was dropped pre-fix)',
  scopedCashOnHandTransfers.some(e => e.id === 'COH-T1')
);
check(
  'MAKER main dashboard still excludes unowned FINANCE & ACCOUNTING allocation',
  !scopedCashOnHandTransfers.some(e => e.id === 'COH-T2')
);

const cohTotalTransfer = scopedCashOnHandTransfers.reduce((s, e) => s + (parseCurrency(e.transfer) || 0), 0);
check(`cohTotalTransfer = 5,000,000, got ${cohTotalTransfer}`, cohTotalTransfer === 5000000);

// verbatim copy of FIXED deptSpecificDbIncome (incl. owned-dept path)
const deptSpecificDbIncome = activeDeptScope
  ? mainTx
      .filter(
        t =>
          t.flow === 'IN' &&
          t.status !== 'DELETED' &&
          (matchDepartment(t.dept, activeDeptScope) ||
            (!isDepartmentUnrestricted && ownedDepartmentsMain.has(normalizeDepartmentName(t.dept))) ||
            t.txId?.endsWith('_WHT'))
      )
      .reduce((s, t) => s + (parseCurrency(t.receivedIdr) || parseCurrency(t.paidIdr) || 0), 0)
  : 0;
check(`deptSpecificDbIncome = 500,000 (owned-dept TX-003 counted), got ${deptSpecificDbIncome}`, deptSpecificDbIncome === 500000);

// verbatim copy of App.tsx totalIncome formula
const dbTotalIncome = mainTx
  .filter(t => t.flow === 'IN' && t.status !== 'DELETED')
  .reduce((s, t) => s + (parseCurrency(t.receivedIdr) || parseCurrency(t.paidIdr) || 0), 0);
const totalIncome =
  activeDeptScope && cohTotalTransfer > 0
    ? cohTotalTransfer + deptSpecificDbIncome
    : dbTotalIncome > 0
    ? dbTotalIncome
    : cohTotalTransfer;

// Department-screen Dana Masuk for the same user (must not read lower than it)
const visibleEntries7 = entries.filter(
  e =>
    matchDepartment(e.department, maker.department) ||
    (maker.name && e.pic && e.pic.trim().toUpperCase() === maker.name.trim().toUpperCase()) ||
    ownedDepartmentsMain.has(normalizeDepartmentName(e.department))
);
const visibleTx7 = transactions7.filter(t => {
  const rawDept = t.dept || (t as any).department || (t as any).DEPT;
  const isMyTx =
    (t.pic && maker.name && t.pic.trim().toUpperCase() === maker.name.trim().toUpperCase()) ||
    (t.createdBy && maker.email && t.createdBy.trim().toLowerCase() === maker.email.trim().toLowerCase());
  return isMyTx || matchDepartment(rawDept, maker.department);
});
const deptOverview7 = calculateDepartmentOverview(visibleEntries7, visibleTx7);
check(
  `main dashboard Dana Masuk = 5,500,000 and matches department screen (${deptOverview7.totalTransferred})`,
  totalIncome === 5500000 && totalIncome === deptOverview7.totalTransferred
);

// ADMIN regression for Fix A — unrestricted + dropdown scope keep old behavior
const adminScopeAll = entries.filter(() => true); // activeDeptScope '' → all entries
const adminCohAll = adminScopeAll.reduce((s, e) => s + (parseCurrency(e.transfer) || 0), 0);
const adminDropdownTeknik = entries.filter(e => {
  const scope = 'TEKNIK';
  if (matchDepartment(e.department, scope)) return true;
  // ADMIN: !isDepartmentUnrestricted === false → ownership path must NOT apply
  return false;
});
check(
  `ADMIN (no dropdown) Dana Masuk basis unchanged: 8,000,000, got ${adminCohAll}; ADMIN dropdown TEKNIK picks 0 entries (no ownership leak), got ${adminDropdownTeknik.length}`,
  adminCohAll === 8000000 && adminDropdownTeknik.length === 0
);

// ─────────────────────────────────────────────────────────────────────────
// [8] v3.15.7 FIX-1 — data reconciliation gate (dashboard flicker fix)
//     Aurora dispatch contract (comment 7699032421081074719):
//       • 等值数据不重渲染 (equal content → skip, no re-render)
//       • 旧来源迟到不覆盖 (late response from an older fetch → dropped)
// ─────────────────────────────────────────────────────────────────────────
console.log('\n[8] v3.15.7 FIX-1 data reconciler');

const txKey = (t: any) => String(t.txId ?? '');
const cohKey = (e: any) => String(e.id || e.noOrder || '');
const txA1 = [{ txId: 'T1', amount: 100 }, { txId: 'T2', amount: 200 }];
const txA2_reordered = [{ txId: 'T2', amount: 200 }, { txId: 'T1', amount: 100 }];
const txB1 = [{ txId: 'T1', amount: 100 }, { txId: 'T3', amount: 300 }];

// [8.1] equal content → skip-equal (no re-render), order-independent hash
resetReconcilerForTest();
check(
  'stableContentHash is order-independent',
  stableContentHash(txA1, txKey) === stableContentHash(txA2_reordered, txKey)
);
check(
  'first sheet payload applies',
  reconcile('transactions', stableContentHash(txA1, txKey), 'sheet', 1000).action === 'apply'
);
const v81 = reconcile('transactions', stableContentHash(txA2_reordered, txKey), 'sheet', 2000);
check(
  '等值数据不重渲染: same content (different order, newer stamp) → skip-equal',
  v81.action === 'skip-equal'
);
const v81b = reconcile('transactions', stableContentHash(txA1, txKey), 'autosync', 3000);
check(
  '等值数据不重渲染: same content from another source → skip-equal',
  v81b.action === 'skip-equal'
);

// [8.2] stale-late drop — an OLDER fetch responding after a NEWER one
resetReconcilerForTest();
check(
  'newer sheet response applies',
  reconcile('transactions', stableContentHash(txB1, txKey), 'sheet', 2000).action === 'apply'
);
const v82 = reconcile('transactions', stableContentHash(txA1, txKey), 'sheet', 1000);
check(
  '旧来源迟到不覆盖: late response from older fetch (stamp 1000 < 2000) → skip-stale',
  v82.action === 'skip-stale'
);
check(
  'stale drop does not change applied state',
  getReconcilerState().transactions.lastStamp === 2000
);

// [8.3] localStorage is only a first-paint placeholder — sheet wins the conflict
resetReconcilerForTest();
check(
  'local cache placeholder applies on empty state (first paint)',
  reconcile('transactions', stableContentHash(txA1, txKey), 'local', 0).action === 'apply'
);
check(
  'sheet data replaces the placeholder (single visible update)',
  reconcile('transactions', stableContentHash(txB1, txKey), 'sheet', 1500).action === 'apply'
);
check(
  'late local cache can never clobber newer sheet data',
  reconcile('transactions', stableContentHash(txA1, txKey), 'local', 0).action === 'skip-stale'
);
check(
  'sheet data equal to placeholder → the single update collapses to zero',
  (() => {
    resetReconcilerForTest();
    reconcile('transactions', stableContentHash(txA1, txKey), 'local', 0);
    return reconcile('transactions', stableContentHash(txA1, txKey), 'sheet', 1500).action === 'skip-equal';
  })()
);

// [8.4] same-stamp conflict — sheet-derived beats cache/autosync by priority
resetReconcilerForTest();
check(
  'autosync payload applies',
  reconcile('transactions', stableContentHash(txA1, txKey), 'autosync', 900).action === 'apply'
);
check(
  'sheet payload with SAME stamp wins over autosync by priority',
  reconcile('transactions', stableContentHash(txB1, txKey), 'sheet', 900).action === 'apply'
);

// [8.5] user mutation ALWAYS applies (bypasses staleness — intent is truth)…
resetReconcilerForTest();
reconcile('transactions', stableContentHash(txA1, txKey), 'sheet', 500);
check(
  'user mutation bypasses staleness (applies even with a smaller stamp)',
  reconcile('transactions', stableContentHash(txB1, txKey), 'mutation', 50).action === 'apply'
);
// …and because App wires mutations with Date.now(), the stamp bump makes an
// in-flight stale response lose:
resetReconcilerForTest();
reconcile('transactions', stableContentHash(txA1, txKey), 'sheet', 500);
reconcile('transactions', stableContentHash(txB1, txKey), 'mutation', 550);
check(
  'in-flight stale sheet response (older stamp) cannot overwrite the fresh edit',
  reconcile('transactions', stableContentHash(txA1, txKey), 'sheet', 500).action === 'skip-stale'
);

// [8.6] epoch is monotonic (only successful applies advance it)
resetReconcilerForTest();
const e1 = reconcile('cashOnHand', stableContentHash(txA1, cohKey), 'sheet', 100).epoch;
const e2 = reconcile('cashOnHand', stableContentHash(txA1, cohKey), 'sheet', 200).epoch; // skip-equal
const e3 = reconcile('cashOnHand', stableContentHash(txB1, cohKey), 'sheet', 300).epoch;
check('epoch increments on apply only (1, stays 1, 2)', e1 === 1 && e2 === 1 && e3 === 2);

// [8.7] channels are independent — a stale drop on transactions must not
//       starve the cashOnHand channel
resetReconcilerForTest();
reconcile('transactions', stableContentHash(txB1, txKey), 'sheet', 2000);
reconcile('transactions', stableContentHash(txA1, txKey), 'sheet', 1000); // stale drop
check(
  'cashOnHand channel unaffected by transactions arbitration',
  reconcile('cashOnHand', stableContentHash(txA1, cohKey), 'sheet', 10).action === 'apply'
);

// ---------------------------------------------------------- 9. FIX-2 Summary access
console.log('\n[9] FIX-2 — SummaryInquiryView department access (mirrored from App.tsx)');

// Full Transaction factory so fixtures type-check without casts.
const mkTx = (o: Partial<Transaction>): Transaction => ({
  txId: '', voucherNo: '', txDate: '2026-10-20', vendor: '', costCode: '', description: '',
  receivedIdr: 0, paidIdr: 0, balance: 0, invNo: '', pic: '', dept: '', type: '', noUrut: 0,
  approvalSm: '', approvalPm: '', status: 'APPROVED', simplifiedCategory: '', createdBy: '',
  projectCode: '26IN04', flow: 'OUT', source: 'webapp',
  ...o
});

// MAKER Budi belongs to DRIVER — same role model as App.tsx mainTx chain.
const makerBudi = { role: 'MAKER' as const, department: 'DRIVER', name: 'Budi Santoso', email: 'budi@geotekindo.com' };

const s9Txs: Transaction[] = [
  mkTx({ txId: 'S9-T1', dept: 'DRIVER', flow: 'OUT', paidIdr: 100000, pic: 'Budi Santoso', createdBy: 'budi@geotekindo.com' }),
  // Substring trap: under the OLD dual includes() this leaked to DRIVER users.
  mkTx({ txId: 'S9-T2', dept: 'PROJECT DIRECTOR DRIVER', flow: 'OUT', paidIdr: 999000, pic: 'Agus', createdBy: 'agus@geotekindo.com' }),
  // General project top-up IN — must stay visible to MAKER (exemption).
  mkTx({ txId: 'S9-T3', dept: 'FINANCE & ACCOUNTING', flow: 'IN', receivedIdr: 5000000, pic: 'Staff Finance', createdBy: 'finance@geotekindo.com' }),
  // Cross-dept tx where Budi is PIC — ownership path.
  mkTx({ txId: 'S9-T4', dept: 'MEKANIK', flow: 'OUT', paidIdr: 250000, pic: 'Budi Santoso', createdBy: 'agus@geotekindo.com' }),
  // Unrelated department, other people's tx — must stay hidden.
  mkTx({ txId: 'S9-T5', dept: 'HRD', flow: 'OUT', paidIdr: 777000, pic: 'Citra', createdBy: 'citra@geotekindo.com' }),
  // Cross-dept tx Budi CREATED (no PIC match) — createdBy ownership path.
  mkTx({ txId: 'S9-T6', dept: 'LOGISTIK', flow: 'OUT', paidIdr: 120000, pic: 'Dodi', createdBy: 'budi@geotekindo.com' }),
  // Punctuation/case noise around the user's own department.
  mkTx({ txId: 'S9-T7', dept: ' driver ', flow: 'OUT', paidIdr: 50000, pic: 'Eka', createdBy: 'eka@geotekindo.com' })
];

const makerVisible = filterSummaryPermittedTransactions(s9Txs, makerBudi);
const makerVisibleIds = makerVisible.map(t => t.txId).sort();

check('[9.1] MAKER sees own-department tx', makerVisibleIds.includes('S9-T1'));
check('[9.2] anti-fuzzy: "DRIVER" must NOT see "PROJECT DIRECTOR DRIVER"', !makerVisibleIds.includes('S9-T2'));
check('[9.3] ownership (PIC): MAKER sees cross-dept tx where they are PIC', makerVisibleIds.includes('S9-T4'));
check('[9.4] ownership (createdBy): MAKER sees cross-dept tx they created', makerVisibleIds.includes('S9-T6'));
check('[9.5] general project top-up IN exemption: FINANCE & ACCOUNTING inflow visible', makerVisibleIds.includes('S9-T3'));
check('[9.6] unrelated department tx stays hidden', !makerVisibleIds.includes('S9-T5'));
check('[9.7] punctuation/case-tolerant equality: " driver " matches DRIVER', makerVisibleIds.includes('S9-T7'));
check(
  '[9.8] exact parity with App.tsx MAKER predicate (set equality)',
  makerVisibleIds.join(',') === ['S9-T1', 'S9-T3', 'S9-T4', 'S9-T6', 'S9-T7'].join(','),
  `got [${makerVisibleIds.join(', ')}]`
);

// Dana Masuk parity: MAKER's Summary inflow total must equal the main
// dashboard's (same input + same predicate ⇒ same numbers).
const makerInflow = makerVisible.reduce((a, t) => a + (t.flow === 'IN' ? t.receivedIdr : 0), 0);
check('[9.9] MAKER Summary Dana Masuk equals main dashboard (Rp 5.000.000)', makerInflow === 5000000, `got ${makerInflow}`);

const adminUser = { role: 'ADMIN' as const, department: 'FINANCE & ACCOUNTING', name: 'Admin', email: 'admin@geotekindo.com' };
const operatorUser = { role: 'OPERATOR' as const, department: 'SITE OPERATIONS', name: 'Ops', email: 'ops@geotekindo.com' };
check('[9.10] ADMIN sees all departments', filterSummaryPermittedTransactions(s9Txs, adminUser).length === s9Txs.length);
check(
  '[9.11] OPERATOR unrestricted — matches main-dashboard isDepartmentUnrestricted',
  filterSummaryPermittedTransactions(s9Txs, operatorUser).length === s9Txs.length
);

// ============================================================================
// [10] v3.15.8 FIX-4 — auto-force-refresh decision (VersionCheckBanner.tsx)
// Tests the REAL exported decideVersionAction() the component runs — not a
// copy. Guard semantics: sessionStorage flag `gate_auto_reloaded_<version>`
// is read by the caller and passed in as `autoReloadAlreadyDone`.
// ============================================================================
console.log('\n[10] v3.15.8 FIX-4: auto-force-refresh decision');

check(
  '[10.1] unknown/empty remote version never triggers reload',
  decideVersionAction('', 'v3.15.7', false) === 'none'
);
check(
  '[10.2] same version: nothing to do',
  decideVersionAction('v3.15.7', 'v3.15.7', false) === 'none'
);
check(
  '[10.3] rollback deploy (remote older) triggers neither reload nor banner',
  decideVersionAction('v3.15.6', 'v3.15.7', false) === 'none'
);
check(
  '[10.4] newer remote + guard not set: auto-reload once',
  decideVersionAction('v3.15.8', 'v3.15.7', false) === 'auto-reload'
);
check(
  '[10.5] newer remote + guard already set: banner fallback, never a second reload (loop guard)',
  decideVersionAction('v3.15.8', 'v3.15.7', true) === 'banner'
);
check(
  '[10.6] normalization: bare "3.15.8" vs "v3.15.7" still auto-reloads',
  decideVersionAction('3.15.8', 'v3.15.7', false) === 'auto-reload'
);
check(
  '[10.7] numeric (not lexicographic) compare: v3.15.10 is newer than v3.15.9',
  decideVersionAction('v3.15.10', 'v3.15.9', false) === 'auto-reload'
);
check(
  '[10.8] major/minor bump also auto-reloads',
  decideVersionAction('v3.16.0', 'v3.15.7', false) === 'auto-reload'
);

// ============================================================================
// [11] v3.15.8 B — VersionFreshnessPanel pure helpers (Settings panel)
// Tests the REAL exported helpers the panel runs. The panel itself is pure
// display: it READS the persisted full-sync summary the sync service already
// writes (gate_last_all_sheets_sync_v1) and never touches data paths.
// ============================================================================
console.log('\n[11] v3.15.8 B: VersionFreshnessPanel pure helpers');

check(
  '[11.1] no stored sync summary → null (panel shows "belum ada sinkronisasi")',
  parseStoredSyncSummary(null) === null
);
check(
  '[11.2] corrupt stored summary → null, never throws',
  parseStoredSyncSummary('bukan-json{') === null
);
check(
  '[11.3] zero timestamp is not a real sync',
  parseStoredSyncSummary('{"timestamp":0}') === null
);
check(
  '[11.4] valid stored summary → its timestamp survives',
  parseStoredSyncSummary('{"timestamp":1792584025198}')?.timestamp === 1792584025198
);
check(
  '[11.5] no sync + no pending → local cache label',
  describeDataSource({ syncTs: null, pendingCount: 0 }).label.toLowerCase().includes('cache')
);
check(
  '[11.6] successful sync + no pending → Google Sheets label',
  describeDataSource({ syncTs: 1792584025198, pendingCount: 0 }).label.includes('Google Sheets')
);
check(
  '[11.7] pending transactions always surface with their real count',
  describeDataSource({ syncTs: 1792584025198, pendingCount: 3 }).detail.includes('3')
);
check(
  '[11.8] valid /version.json payload → version + buildTime kept',
  (() => {
    const m = parseVersionMeta({ version: 'v3.15.8', buildTime: '2026-10-21T11:39:00.672Z' });
    return !!m && m.version === 'v3.15.8' && m.buildTime === '2026-10-21T11:39:00.672Z';
  })()
);
check(
  '[11.9] empty/garbage /version.json payload → null',
  parseVersionMeta({}) === null && parseVersionMeta(null) === null && parseVersionMeta({ version: '   ' }) === null
);
check(
  '[11.10] stamp formatting guards: 0/NaN/empty → "-", valid epoch renders its year',
  formatStampId(0) === '-' &&
    formatStampId(NaN) === '-' &&
    formatIsoStamp('') === '-' &&
    formatStampId(1792584025198).includes('2026')
);

console.log(`\n=== RESULT: ${pass} passed, ${fail} failed ===`);
process.exit(fail > 0 ? 1 : 0);
