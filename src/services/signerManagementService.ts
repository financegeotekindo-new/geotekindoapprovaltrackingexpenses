/**
 * Signer Management frontend service (v3.19.0).
 *
 * Thin typed client for the new dedicated webhook actions implemented in
 * signerManagement.gs (GAS backend). All calls require a valid session and a
 * Super Admin actor; the backend enforces both again (RBAC + isSuperAdmin +
 * session-token gate), so this layer only assembles the payload.
 *
 * Nothing here ever writes to the Sheet on dry-run calls — the backend's
 * dry-run mode produces a manifest and writes NOTHING (REQ 4).
 */

import { getWebhookEndpoint } from './hashService';
import { postWebhookJson } from './webhookClient';
import { getSessionTokenForWebhook } from './sessionService';

/** One signer row in the Signers List tab. */
export interface SignerRegistryRow {
  name: string;
  /** 'SM' | 'PM' | 'PIC' — role of the signer on the voucher. */
  role: string;
  /** Distinct projects the signer appears on (from APPROVAL columns). */
  projects: string[];
  /** Registry status: 'ACTIVE' | 'RESIGNED' | 'CLEARED'. */
  status: 'ACTIVE' | 'RESIGNED' | 'CLEARED';
  voucherCount: number;
}

/** One audit-trail entry in the Audit Trail tab. */
export interface SignerAuditEntry {
  time: string;
  admin: string;
  /** 'CLEAR' | 'RESIGN' | 'REASSIGN' | 'UNDO' | 'ROLLBACK'. */
  action: string;
  signer: string;
  oldValue: string;
  newValue: string;
  records: number;
}

/** One manifest row produced by a dry run (REQ 4 field list, subset shown in UI). */
export interface SignerManifestRow {
  runId: string;
  source: string;
  sheet: string;
  rowNumber: number;
  txId: string;
  voucherNo: string;
  rowKind: string;
  field: string;
  header: string;
  columnIndex: number;
  rawBefore: string;
  normalizedBefore: string;
  matchClass: string;
  status: string;
  approveTime: string;
  projectCode: string;
  amount: string;
  beforeHash: string;
  eligible: boolean;
  exclusionReason: string;
}

export interface SignerBulkRunResult {
  success: boolean;
  runId: string;
  operation: string;
  dryRun: boolean;
  affectedCount: number;
  conflicts: number;
  manifest: SignerManifestRow[];
  /** True when the backend stopped at its ~4-minute budget and can be resumed. */
  resumable: boolean;
  resumedFrom?: number;
  message?: string;
}

async function callSignerAction(action: string, extra: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { url, authKey } = getWebhookEndpoint();
  if (!url) throw new Error('Webhook belum terhubung.');
  const res = await postWebhookJson(url, {
    action,
    authKey,
    sessionToken: getSessionTokenForWebhook(),
    ...extra
  });
  if (!res.ok) throw new Error(`Webhook HTTP ${res.status}`);
  const body = await res.json();
  if (!body || body.success === false) {
    throw new Error(String((body && body.error) || 'Aksi signer gagal.'));
  }
  return body as Record<string, unknown>;
}

function actorPayload(actorEmail: string): { actorEmail: string } {
  return { actorEmail: String(actorEmail || '').trim().toLowerCase() };
}

/** Reads the full signer registry + voucher counts (Super Admin only). */
export async function fetchSignerRegistry(actorEmail: string): Promise<SignerRegistryRow[]> {
  const body = await callSignerAction('signer_get_registry', actorPayload(actorEmail));
  const registry = (body.signers ?? body.registry) as SignerRegistryRow[] | undefined;
  return Array.isArray(registry) ? registry : [];
}

/** Reads the signer audit trail (Super Admin only). */
export async function fetchSignerAudit(actorEmail: string): Promise<SignerAuditEntry[]> {
  const body = await callSignerAction('signer_get_audit', actorPayload(actorEmail));
  const entries = body.entries as SignerAuditEntry[] | undefined;
  return Array.isArray(entries) ? entries : [];
}

export interface SignerBulkOptions {
  signerName: string;
  /** 'SM' | 'PM' — which approval column the operation targets. */
  role: 'SM' | 'PM';
  /** 'all' | 'pending' | 'project'. */
  scope: 'all' | 'pending' | 'project';
  projectCode?: string;
  successorName?: string;
}

/** Dry run — manifest only, the backend writes NOTHING. */
export async function signerDryRun(actorEmail: string, operation: 'CLEAR' | 'REASSIGN', opts: SignerBulkOptions): Promise<SignerBulkRunResult> {
  const body = await callSignerAction('signer_bulk_run', {
    ...actorPayload(actorEmail),
    operation,
    dryRun: true,
    signerName: opts.signerName,
    role: opts.role,
    scope: opts.scope,
    projectCode: opts.projectCode || '',
    successorName: opts.successorName || ''
  });
  return normalizeRunResult(body, operation, true);
}

/** Execute a bulk run. If a runId is passed the backend resumes that run. */
export async function signerExecute(actorEmail: string, operation: 'CLEAR' | 'REASSIGN', opts: SignerBulkOptions, runId?: string): Promise<SignerBulkRunResult> {
  const body = await callSignerAction('signer_bulk_run', {
    ...actorPayload(actorEmail),
    operation,
    dryRun: false,
    runId: runId || '',
    signerName: opts.signerName,
    role: opts.role,
    scope: opts.scope,
    projectCode: opts.projectCode || '',
    successorName: opts.successorName || ''
  });
  return normalizeRunResult(body, operation, false);
}

/** Marks a signer RESIGNED in the registry (no db cell mutation, audit written). */
export async function signerMarkResigned(actorEmail: string, signerName: string, role: 'SM' | 'PM'): Promise<{ success: boolean; count: number; message?: string }> {
  const body = await callSignerAction('signer_mark_resigned', {
    ...actorPayload(actorEmail),
    signerName,
    role
  });
  return {
    success: true,
    count: Number(body.count || 0),
    message: String(body.message || '')
  };
}

/**
 * Logs an UNDO of a Clear Name as its own audit entry (spec §10 — every undo
 * writes an entry). Called only when the 8-second undo window cancels the
 * deferred bulk dispatch, or after an explicit rollback.
 */
export async function signerLogUndo(actorEmail: string, signerName: string, runId: string, records: number, restored: boolean): Promise<void> {
  try {
    await callSignerAction('signer_log_undo', {
      ...actorPayload(actorEmail),
      signerName,
      runId,
      records,
      restored
    });
  } catch {
    // Best-effort audit log; the undo itself has already succeeded locally.
  }
}

/** Rollback a completed run to its recorded before values (REQ 4 rollback). */
export async function signerRollback(actorEmail: string, runId: string): Promise<SignerBulkRunResult> {
  const body = await callSignerAction('signer_bulk_rollback', {
    ...actorPayload(actorEmail),
    runId
  });
  return normalizeRunResult(body, 'ROLLBACK', false);
}

function normalizeRunResult(body: Record<string, unknown>, operation: string, dryRun: boolean): SignerBulkRunResult {
  return {
    success: true,
    runId: String(body.runId || ''),
    operation: String(body.operation || operation),
    dryRun: Boolean(body.dryRun !== undefined ? body.dryRun : dryRun),
    affectedCount: Number(body.affectedCount || 0),
    conflicts: Number(body.conflicts || 0),
    manifest: Array.isArray(body.manifest) ? (body.manifest as SignerManifestRow[]) : [],
    resumable: Boolean(body.resumable),
    resumedFrom: body.resumedFrom !== undefined ? Number(body.resumedFrom) : undefined,
    message: body.message ? String(body.message) : undefined
  };
}
