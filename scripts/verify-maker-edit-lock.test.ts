import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  canUserEditTransaction,
  isTransactionLockedForMaker,
} from '../src/services/transactionService';

function extractWebhookLockFn(): (rawStatus: string, rawApprovalPm?: string) => boolean {
  const gsPath = path.resolve(import.meta.dir, '../webhook.gs');
  const gsSource = fs.readFileSync(gsPath, 'utf-8');
  const match = gsSource.match(/function isMakerLockedAtPmOrBeyond_\([\s\S]*?\n\}/);
  if (!match) {
    throw new Error('Could not locate isMakerLockedAtPmOrBeyond_ in webhook.gs');
  }
  const ctx: Record<string, unknown> = {};
  vm.createContext(ctx);
  vm.runInContext(`${match[0]}; this.isMakerLockedAtPmOrBeyond_ = isMakerLockedAtPmOrBeyond_;`, ctx);
  return ctx.isMakerLockedAtPmOrBeyond_ as (rawStatus: string, rawApprovalPm?: string) => boolean;
}

describe('Maker edit lock at PM approval stage (frontend + webhook.gs)', () => {
  const gsLocked = extractWebhookLockFn();

  test('MAKER can edit PENDING_SM, REJECT_SM, and REJECT_PM', () => {
    for (const status of ['PENDING_SM', 'REJECT_SM', 'REJECT_PM'] as const) {
      const tx = { status, approvalPm: status === 'REJECT_PM' ? 'Sun Songkang' : '' };
      expect(isTransactionLockedForMaker(tx)).toBe(false);
      expect(canUserEditTransaction({ role: 'MAKER' }, tx)).toBe(true);
      expect(gsLocked(status, tx.approvalPm)).toBe(false);
    }
  });

  test('MAKER CANNOT edit PENDING_PM, APPROVED, REIMBURSED, PAID, DELETED, CANCELLED', () => {
    for (const status of ['PENDING_PM', 'APPROVED', 'REIMBURSED', 'PAID', 'DELETED', 'CANCELLED'] as const) {
      const tx = { status: status as any, approvalPm: '' };
      expect(isTransactionLockedForMaker(tx)).toBe(true);
      expect(canUserEditTransaction({ role: 'MAKER' }, tx)).toBe(false);
      expect(gsLocked(status, '')).toBe(true);
    }
  });

  test('MAKER CANNOT edit when approvalPm is populated on non-rejected row', () => {
    const tx = { status: 'PENDING_SM' as const, approvalPm: 'Sun Songkang' };
    expect(isTransactionLockedForMaker(tx)).toBe(true);
    expect(canUserEditTransaction({ role: 'MAKER' }, tx)).toBe(false);
    expect(gsLocked('PENDING_SM', 'Sun Songkang')).toBe(true);
  });

  test('Non-MAKER internal roles (ADMIN, SITE_MANAGER, PROJECT_MANAGER, OPERATOR) keep edit access', () => {
    const lockedTx = { status: 'PENDING_PM' as const, approvalPm: '' };
    const approvedTx = { status: 'APPROVED' as const, approvalPm: 'Sun Songkang' };
    for (const role of ['ADMIN', 'SITE_MANAGER', 'PROJECT_MANAGER', 'OPERATOR'] as const) {
      expect(canUserEditTransaction({ role }, lockedTx)).toBe(true);
      expect(canUserEditTransaction({ role }, approvedTx)).toBe(true);
    }
  });

  test('VIEWER cannot edit any transaction regardless of status', () => {
    expect(canUserEditTransaction({ role: 'VIEWER' }, { status: 'PENDING_SM', approvalPm: '' })).toBe(false);
    expect(canUserEditTransaction({ role: 'VIEWER' }, { status: 'PENDING_PM', approvalPm: '' })).toBe(false);
  });
});
