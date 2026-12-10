/**
 * Regression suite for local-queue-to-spreadsheet sync across all roles
 * (Admin, Maker, Operator, Site Manager / Approver L1, Project Manager / Approver L2).
 *
 * Run: bun test scripts/verify-local-sync-write.test.ts
 */
import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const store: Record<string, string> = {};
(globalThis as any).localStorage = {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => {
    store[k] = String(v);
  },
  removeItem: (k: string) => {
    delete store[k];
  },
  clear: () => {
    for (const k of Object.keys(store)) delete store[k];
  }
};

if (typeof (globalThis as any).window === 'undefined') {
  (globalThis as any).window = globalThis;
}

import {
  saveTransactions,
  getTransactions,
  getPendingSyncTransactions,
  mergeSheetWithLocalPending,
  processApproval,
  processBulkApproval,
  submitInflowTransaction
} from '../src/services/transactionService';
import { pushPendingTransactionsToSheets } from '../src/services/autoSyncService';
import { storeLocalSession, clearLocalSession } from '../src/services/sessionService';
import type { Transaction, UserProfile } from '../src/types';

const MAKER: UserProfile = {
  email: 'maker@geotekindo.co.id',
  name: 'Maker Field',
  role: 'MAKER',
  department: 'OPERATION',
  assignedProject: '26IN04'
} as any;

const SM: UserProfile = {
  email: 'sm@geotekindo.co.id',
  name: 'Site Manager',
  role: 'SITE_MANAGER',
  department: 'OPERATION',
  assignedProject: '26IN04'
} as any;

const PM: UserProfile = {
  email: 'pm@geotekindo.co.id',
  name: 'Project Manager',
  role: 'PROJECT_MANAGER',
  department: 'OPERATION',
  assignedProject: '26IN04'
} as any;

const ADMIN: UserProfile = {
  email: 'admin@geotekindo.co.id',
  name: 'Super Admin',
  role: 'ADMIN',
  department: 'FINANCE & ACCOUNTING',
  assignedProject: 'ALL'
} as any;

function makeTx(id: string, overrides: Partial<Transaction> = {}): Transaction {
  return {
    txId: id,
    voucherNo: `26IN04/1226/${id.slice(-3)}`,
    txDate: '2026-12-10',
    vendor: 'PT Vendor Test',
    costCode: '610101',
    description: 'Biaya operasional proyek',
    receivedIdr: 0,
    paidIdr: 250000,
    balance: 0,
    invNo: 'INV-001',
    pic: 'Maker Field',
    dept: 'OPERATION',
    type: '',
    noUrut: 1,
    approvalSm: '',
    approvalPm: '',
    status: 'PENDING_SM',
    simplifiedCategory: 'Site Operations',
    createdBy: 'maker@geotekindo.co.id',
    projectCode: '26IN04',
    flow: 'OUT',
    source: 'webapp',
    createdAt: '2026-12-10 10:00',
    syncStatus: 'synced',
    ...overrides
  } as Transaction;
}

const originalFetch = globalThis.fetch;

beforeEach(() => {
  localStorage.clear();
  clearLocalSession();
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('mergeSheetWithLocalPending — preserves unsynced local mutations across all roles', () => {
  it('preserves pending local edit even when txId already exists in sheet with stale values', () => {
    const editedLocal = makeTx('TX_EDIT_001', {
      description: 'Updated description by Maker',
      paidIdr: 500000,
      syncStatus: 'pending_sync'
    });
    saveTransactions([editedLocal]);

    const staleSheet = makeTx('TX_EDIT_001', {
      description: 'Old sheet description',
      paidIdr: 250000,
      syncStatus: 'synced'
    });

    const merged = mergeSheetWithLocalPending([staleSheet]);
    const row = merged.find(t => t.txId === 'TX_EDIT_001')!;
    expect(row.description).toBe('Updated description by Maker');
    expect(row.paidIdr).toBe(500000);
    expect(row.syncStatus).toBe('pending_sync');
  });

  it('preserves pending local approval when sheet still holds PENDING_SM', () => {
    const approvedLocal = makeTx('TX_APP_001', {
      status: 'PENDING_PM',
      approvalSm: 'Site Manager',
      smApproveTime: '10/12/2026 11:00',
      syncStatus: 'pending_sync'
    });
    saveTransactions([approvedLocal]);

    const staleSheet = makeTx('TX_APP_001', {
      status: 'PENDING_SM',
      approvalSm: '',
      syncStatus: 'synced'
    });

    const merged = mergeSheetWithLocalPending([staleSheet]);
    const row = merged.find(t => t.txId === 'TX_APP_001')!;
    expect(row.status).toBe('PENDING_PM');
    expect(row.approvalSm).toBe('Site Manager');
    expect(row.syncStatus).toBe('pending_sync');
  });

  it('preserves pending local deletion when sheet still holds PENDING_SM', () => {
    const deletedLocal = makeTx('TX_DEL_001', {
      status: 'DELETED',
      syncStatus: 'pending_sync'
    });
    saveTransactions([deletedLocal]);

    const staleSheet = makeTx('TX_DEL_001', {
      status: 'PENDING_SM',
      syncStatus: 'synced'
    });

    const merged = mergeSheetWithLocalPending([staleSheet]);
    const row = merged.find(t => t.txId === 'TX_DEL_001')!;
    expect(row.status).toBe('DELETED');
    expect(row.syncStatus).toBe('pending_sync');
  });

  it('does NOT drop a brand-new offline Maker tx when its voucherNo collides with another txId in sheet', () => {
    const offlineMakerTx = makeTx('TX_OFFLINE_NEW', {
      voucherNo: '26IN04/1226/001',
      description: 'Offline expense by Maker B',
      syncStatus: 'pending_sync'
    });
    saveTransactions([offlineMakerTx]);

    const otherMakerSheetTx = makeTx('TX_OTHER_MAKER', {
      voucherNo: '26IN04/1226/001',
      description: 'Online expense by Maker A',
      syncStatus: 'synced'
    });

    const merged = mergeSheetWithLocalPending([otherMakerSheetTx]);
    expect(merged.length).toBe(2);
    const offlineRow = merged.find(t => t.txId === 'TX_OFFLINE_NEW')!;
    expect(offlineRow).toBeDefined();
    expect(offlineRow.syncStatus).toBe('pending_sync');
  });

  it('marks pending local row synced once sheet reflects the exact same state', () => {
    const localApproved = makeTx('TX_SYNCED_001', {
      status: 'APPROVED',
      approvalSm: 'Site Manager',
      approvalPm: 'Project Manager',
      syncStatus: 'pending_sync'
    });
    saveTransactions([localApproved]);

    const matchingSheet = makeTx('TX_SYNCED_001', {
      status: 'APPROVED',
      approvalSm: 'Site Manager',
      approvalPm: 'Project Manager',
      syncStatus: 'synced'
    });

    const merged = mergeSheetWithLocalPending([matchingSheet]);
    expect(merged.length).toBe(1);
    expect(merged[0].syncStatus).toBe('synced');
    expect(getPendingSyncTransactions().length).toBe(0);
  });
});

describe('Local queue status on approvals, bulk approvals, and cash inflows', () => {
  it('processApproval marks parent and child rows pending_sync for SM and PM', () => {
    saveTransactions([
      makeTx('TX_SM_1', { status: 'PENDING_SM', syncStatus: 'synced' }),
      makeTx('TX_SM_1_PPN', { status: 'PENDING_SM', syncStatus: 'synced' })
    ]);
    const smRes = processApproval('TX_SM_1', 'approve', '', SM);
    expect(smRes.success).toBe(true);
    expect(getPendingSyncTransactions().map(t => t.txId).sort()).toEqual(['TX_SM_1', 'TX_SM_1_PPN']);

    // PM approves next -> still marked pending_sync until server confirms
    const pmRes = processApproval('TX_SM_1', 'approve', '', PM);
    expect(pmRes.success).toBe(true);
    expect(pmRes.newStatus).toBe('APPROVED');
    expect(getPendingSyncTransactions().map(t => t.txId).sort()).toEqual(['TX_SM_1', 'TX_SM_1_PPN']);
  });

  it('processBulkApproval marks all processed rows pending_sync', () => {
    saveTransactions([
      makeTx('TX_BLK_1', { status: 'PENDING_SM', syncStatus: 'synced' }),
      makeTx('TX_BLK_2', { status: 'PENDING_SM', syncStatus: 'synced' })
    ]);
    const res = processBulkApproval(['TX_BLK_1', 'TX_BLK_2'], 'reject', 'Kurang nota', PM);
    expect(res.success).toBe(true);
    expect(res.processedCount).toBe(2);
    expect(getPendingSyncTransactions().length).toBe(2);
  });

  it('submitInflowTransaction creates row with pending_sync so failed top-up enters local queue', () => {
    const res = submitInflowTransaction(
      { projectCode: '26IN04', amount: 5000000, description: 'Dropping Kas' },
      ADMIN
    );
    expect(res.success).toBe(true);
    const pending = getPendingSyncTransactions();
    expect(pending.length).toBe(1);
    expect(pending[0].txId).toBe(res.txId);
    expect(pending[0].syncStatus).toBe('pending_sync');
  });
});

describe('pushPendingTransactionsToSheets — routes mutations properly for Maker, Approver, and Admin', () => {
  const VALID_TOKEN = 'a'.repeat(64);
  const setupSession = (u: UserProfile) => {
    localStorage.setItem('gate_active_user_v1', JSON.stringify(u));
    storeLocalSession({
      email: u.email,
      token: VALID_TOKEN,
      sessionId: 'sess-test-1',
      savedAt: new Date().toISOString()
    });
  };

  it('routes Approver approvals/rejections to update_transaction and forwards spreadsheetId', async () => {
    setupSession(SM);

    saveTransactions([
      makeTx('TX_APP_Q1', {
        status: 'PENDING_PM',
        approvalSm: 'Site Manager',
        smApproveTime: '10/12/2026 11:00',
        syncStatus: 'pending_sync'
      }),
      makeTx('TX_APP_Q1_PPN', {
        status: 'PENDING_PM',
        approvalSm: 'Site Manager',
        smApproveTime: '10/12/2026 11:00',
        syncStatus: 'pending_sync'
      })
    ]);

    const calls: any[] = [];
    globalThis.fetch = (async (_url: any, init: any) => {
      const body = JSON.parse(String(init?.body || '{}'));
      calls.push(body);
      return new Response(JSON.stringify({ success: true, updatedCount: 2 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }) as any;

    const res = await pushPendingTransactionsToSheets(null, 'SHEET_ID_123');
    expect(res.success).toBe(true);
    expect(res.pushedCount).toBe(2);
    expect(calls.length).toBe(1);
    expect(calls[0].action).toBe('update_transaction');
    expect(calls[0].txId).toBe('TX_APP_Q1');
    expect(calls[0].spreadsheetId).toBe('SHEET_ID_123');
    expect(calls[0].updates.status).toBe('PENDING_PM');
    expect(getPendingSyncTransactions().length).toBe(0);
  });

  it('routes pending DELETED rows to delete_transaction instead of resurrecting them in batch_append', async () => {
    setupSession(MAKER);

    saveTransactions([
      makeTx('TX_DEL_Q1', { status: 'DELETED', syncStatus: 'pending_sync' }),
      makeTx('TX_DEL_Q1_WHT', { status: 'DELETED', syncStatus: 'pending_sync' })
    ]);

    const calls: any[] = [];
    globalThis.fetch = (async (_url: any, init: any) => {
      const body = JSON.parse(String(init?.body || '{}'));
      calls.push(body);
      return new Response(JSON.stringify({ success: true, deletedCount: 2 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }) as any;

    const res = await pushPendingTransactionsToSheets(null, 'SHEET_ID_DEL');
    expect(res.success).toBe(true);
    expect(res.pushedCount).toBe(2);
    expect(calls.length).toBe(1);
    expect(calls[0].action).toBe('delete_transaction');
    expect(calls[0].txId).toBe('TX_DEL_Q1');
    expect(calls[0].spreadsheetId).toBe('SHEET_ID_DEL');
    expect(getPendingSyncTransactions().length).toBe(0);
  });

  it('splits multi-group batch_append on any non-session error so valid Maker rows still write to Sheet', async () => {
    setupSession(MAKER);

    saveTransactions([
      makeTx('TX_BAD_1', { status: 'PENDING_SM', syncStatus: 'pending_sync' }),
      makeTx('TX_GOOD_2', { status: 'PENDING_SM', syncStatus: 'pending_sync' })
    ]);

    const batchIdsSent: string[][] = [];
    globalThis.fetch = (async (_url: any, init: any) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (body.action === 'read_sheet') {
        return new Response(JSON.stringify({ success: true, headers: ['DATE', 'FROM_TO', 'TX_ID'] }), { status: 200 });
      }
      if (body.action === 'batch_append') {
        const ids = (body.transactions || []).map((t: any) => t.txId);
        batchIdsSent.push(ids);
        if (ids.includes('TX_BAD_1')) {
          return new Response(JSON.stringify({ success: false, error: 'Custom row validation error' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
        return new Response(JSON.stringify({ success: true, rowsAdded: ids.length }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }) as any;

    const res = await pushPendingTransactionsToSheets(null, 'SHEET_ID_SPLIT');
    expect(res.success).toBe(true);
    expect(res.pushedCount).toBe(1);
    expect(res.failedCount).toBe(1);
    expect(batchIdsSent).toEqual([['TX_BAD_1', 'TX_GOOD_2'], ['TX_BAD_1'], ['TX_GOOD_2']]);
    // TX_GOOD_2 synced, TX_BAD_1 preserved as pending_sync
    const remaining = getPendingSyncTransactions();
    expect(remaining.map(t => t.txId)).toEqual(['TX_BAD_1']);
  });

  it('routes Admin TOPUP inflow to batch_append (not update_transaction)', async () => {
    setupSession(ADMIN);

    const inflow = submitInflowTransaction(
      { projectCode: '26IN04', amount: 10000000, description: 'Topup Kas' },
      ADMIN
    );
    expect(inflow.success).toBe(true);

    const actions: string[] = [];
    globalThis.fetch = (async (_url: any, init: any) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (body.action === 'read_sheet') {
        return new Response(JSON.stringify({ success: true, headers: ['DATE', 'FROM_TO', 'TX_ID'] }), { status: 200 });
      }
      if (body.action) actions.push(body.action);
      return new Response(JSON.stringify({ success: true, rowsAdded: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }) as any;

    const res = await pushPendingTransactionsToSheets(null, 'SHEET_ID_ADMIN');
    expect(res.success).toBe(true);
    expect(res.pushedCount).toBe(1);
    expect(actions).toContain('batch_append');
    expect(actions).not.toContain('update_transaction');
  });
});

describe('webhook.gs RBAC & write rules (real source VM extraction)', () => {
  const gsSource = readFileSync('./webhook.gs', 'utf8');
  const start = gsSource.indexOf('/* ==RBAC-PURE-BEGIN== */');
  const end = gsSource.indexOf('/* ==RBAC-PURE-END== */');
  const cleanKeyMatch = gsSource.match(/function cleanKey\([\s\S]*?\n\}/);

  const ctx: any = {};
  vm.createContext(ctx);
  vm.runInContext(
    `${cleanKeyMatch ? cleanKeyMatch[0] : 'function cleanKey(s){return String(s||"").toUpperCase().replace(/[^A-Z0-9]/g,"");}'}\n` +
      gsSource.slice(start, end),
    ctx
  );

  it('allows PROJECT_MANAGER and SITE_MANAGER to reject PENDING_SM (REJECT_SM), blocks MAKER', () => {
    expect(ctx.checkUpdateRbac('SITE_MANAGER', { updates: { status: 'REJECT_SM' } }).allowed).toBe(true);
    expect(ctx.checkUpdateRbac('PROJECT_MANAGER', { updates: { status: 'REJECT_SM' } }).allowed).toBe(true);
    expect(ctx.checkUpdateRbac('MAKER', { updates: { status: 'REJECT_SM' } }).allowed).toBe(false);
  });

  it('allows non-VIEWER internal roles through delete_transaction RBAC gate (handler enforces creator + PENDING_SM)', () => {
    expect(ctx.checkRbac('delete_transaction', 'ADMIN').allowed).toBe(true);
    expect(ctx.checkRbac('delete_transaction', 'MAKER').allowed).toBe(true);
    expect(ctx.checkRbac('delete_transaction', 'SITE_MANAGER').allowed).toBe(true);
    expect(ctx.checkRbac('delete_transaction', 'PROJECT_MANAGER').allowed).toBe(true);
    expect(ctx.checkRbac('delete_transaction', 'VIEWER').allowed).toBe(false);
  });

  it('enforces creator ownership and PENDING_SM status check inside delete_transaction handler', () => {
    expect(gsSource).toContain("delRowCreator !== delActorEmail");
    expect(gsSource).toContain("isMakerLockedAtPmOrBeyond_(delRowStatus, delRowPm)");
  });
});
