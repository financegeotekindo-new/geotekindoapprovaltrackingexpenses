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
 * v3.15.7 Fix A (App.tsx main-dashboard scopedCashOnHandTransfers ownership path).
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

console.log(`\n=== RESULT: ${pass} passed, ${fail} failed ===`);
process.exit(fail > 0 ? 1 : 0);
