// =========================================================================
// v3.19.0 — SIGNER MANAGEMENT (Super Admin) — dedicated backend module.
// =========================================================================
// Purpose: manage historical signer names (Site Manager / Project Manager)
// on the db tab WITHOUT touching the approval flow itself.
//
// Three admin operations:
//   1. CLEAR      — blank out the signer's name from matching db cells
//                   (historical vouchers stop showing a resigned person).
//   2. RESIGN     — registry-only status flip; the real name is KEPT in db
//                   for audit; display layers append " (Resign)".
//   3. REASSIGN  — write the successor's name into matching db cells.
//
// Design constraints honored (REQ 4):
//   - Dedicated migration-style engine. Never reuses update_transaction,
//     syncApprovedTransactionsBackToSheet, or any generic row writer.
//   - Column resolution ONLY via matchHeaderIndex + HEADER_ALIASES. Fixed
//     column indexes are forbidden (no smIdx=15 / pmIdx=16 anywhere).
//   - Batch I/O only: reads via getValues(), writes via setValues() over
//     N x 1 column blocks. No per-cell setValue inside any loop.
//   - LockService script lock held for the whole bulk run (30 s acquire wait).
//   - Dry-run mode: manifest of every affected record, writes NOTHING.
//   - Idempotency: before writing a chunk, the current cell value is
//     re-read and compared against the recorded before value (hash + raw);
//     a mismatch is a CONFLICT and is recorded + skipped, never overwritten.
//   - Resumability: Signer_Checkpoints tab persists one row per processed
//     record keyed by runId + sheet + row + field + beforeHash; a crashed
//     run resumes by skipping records already DONE.
//   - Time budget: the run saves progress and exits cleanly after ~4 min;
//     a later invocation with the same runId resumes.
//   - Rollback: restores before values only where the current cell still
//     equals the value this run wrote; anything else is a conflict for
//     manual handling.
//   - No structural change to any existing tab: new data goes to NEW tabs
//     (Signer_Registry / Signer_Audit / Signer_Checkpoints). The db tab's
//     header/column layout is never modified by this module.
//
// Signer status vocabulary (frontend and backend MUST agree — REQ 4):
//   Transaction.smSignerStatus / Transaction.pmSignerStatus: 'RESIGNED' | 'CLEARED'
//   Signer_Registry.STATUS: 'ACTIVE' | 'RESIGNED' | 'CLEARED'
//   The status is a SEPARATE field, never baked into the name string (the
//   QR payload truncates names to 18 chars, so a suffix would be cut).
// =========================================================================

var SIGNER_REGISTRY_TAB = 'Signer_Registry';
var SIGNER_REGISTRY_HEADER = ['NAME', 'ROLE', 'STATUS', 'UPDATED_AT', 'UPDATED_BY'];
var SIGNER_AUDIT_TAB = 'Signer_Audit';
var SIGNER_AUDIT_HEADER = ['TIME', 'ADMIN', 'ACTION', 'SIGNER', 'OLD_VALUE', 'NEW_VALUE', 'RECORDS', 'RUN_ID'];
var SIGNER_CHECKPOINT_TAB = 'Signer_Checkpoints';
var SIGNER_CHECKPOINT_HEADER = ['RUN_ID', 'SHEET', 'ROW', 'FIELD', 'BEFORE_HASH', 'BEFORE_VALUE', 'WRITTEN_VALUE', 'STATUS', 'UPDATED_AT'];

// Internal time budget: stop planning new chunks after ~235 s (4 min minus
// safety) so the whole invocation finishes well inside the 6-min GAS quota;
// the run returns resumable:true and a later invocation continues.
var SIGNER_BULK_TIME_BUDGET_MS = 235000;
// Chunk size for column-block writes and checkpoint appends.
var SIGNER_BULK_CHUNK = 200;
// LockService acquire wait for bulk writes (REQ 4).
var SIGNER_BULK_LOCK_WAIT_MS = 30000;
// Cap on manifest rows returned in a single response (JSON size guard);
// the checkpoint tab still persists every record, only the response is capped.
var SIGNER_MANIFEST_RESPONSE_CAP = 1000;

// Signer action values written into Signer_Audit.ACTION.
var SIGNER_AUDIT_ACTIONS = ['CLEAR', 'REASSIGN', 'RESIGN', 'UNDO', 'ROLLBACK', 'SETTINGS'];

// v3.19.0 (REQ 6) — GLOBAL "hide retired signer names on vouchers" switch.
// Persisted exactly like the system operational mode: ScriptProperties (durable,
// server-side, applies to every webhook call from any device) + ScriptCache (fast
// read) + Firestore mirror `/system_config/signer_settings` (instant cross-device
// propagation via the client onSnapshot subscription). DEFAULT: OFF — names
// print normally until a Super Admin flips the switch.
var SIGNER_DISPLAY_PROP_KEY = 'GATE_SIGNER_DISPLAY_V1';

// -------------------------------------------------------------------------
// Small helpers
// -------------------------------------------------------------------------

/** Exact-match normalization: trim + collapse inner whitespace + case fold. */
function signerNorm_(raw) {
  return String(raw === null || raw === undefined ? '' : raw).replace(/\s+/g, ' ').trim().toLowerCase();
}

/** SHA-256 hex digest of a raw cell value (used for before-hash checks). */
function signerHashRaw_(raw) {
  var s = String(raw === null || raw === undefined ? '' : raw);
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  var out = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = (bytes[i] + 256) % 256;
    out.push((b < 16 ? '0' : '') + b.toString(16));
  }
  return out.join('');
}

/** Row kind from the tx id suffix: main row vs _PPN/_WHT/_BC child rows. */
function signerRowKind_(txId) {
  var id = String(txId || '').trim().toUpperCase();
  if (id.indexOf('_PPN') !== -1) return '_PPN';
  if (id.indexOf('_WHT') !== -1) return '_WHT';
  if (id.indexOf('_BC') !== -1) return '_BC';
  return 'MAIN';
}

/** Pending-ish raw STATUS (scope 'pending' only reassigns non-final rows). */
function signerStatusIsPending_(statusRaw) {
  var s = String(statusRaw || '').trim().toUpperCase();
  if (!s) return false;
  return s.indexOf('PENDING') !== -1 || s.indexOf('DRAFT') !== -1 || s.indexOf('L1') !== -1 || s.indexOf('L2') !== -1;
}

/** Raw cell value -> printable string ("" for null/undefined). */
function signerCellStr_(val) {
  if (val === null || val === undefined) return '';
  return String(val);
}

// -------------------------------------------------------------------------
// Sheet tab bootstrap (new tabs only — existing tabs are never altered)
// -------------------------------------------------------------------------

function signerGetOrCreateTab_(ss, tabName, headerRowArr) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
    sheet.getRange(1, 1, 1, headerRowArr.length).setValues([headerRowArr]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** Creates the three Signer_* tabs on first use. Idempotent + cheap. */
function ensureSignerSheets_(ss) {
  return {
    registry: signerGetOrCreateTab_(ss, SIGNER_REGISTRY_TAB, SIGNER_REGISTRY_HEADER),
    audit: signerGetOrCreateTab_(ss, SIGNER_AUDIT_TAB, SIGNER_AUDIT_HEADER),
    checkpoints: signerGetOrCreateTab_(ss, SIGNER_CHECKPOINT_TAB, SIGNER_CHECKPOINT_HEADER)
  };
}

/** Full registry scan -> { normName: {name, role, status} }. */
function signerRegistryMap_(registrySheet) {
  var map = {};
  if (!registrySheet) return map;
  var lastRow = registrySheet.getLastRow();
  if (lastRow < 2) return map;
  var vals = registrySheet.getRange(2, 1, lastRow - 1, SIGNER_REGISTRY_HEADER.length).getValues();
  for (var i = 0; i < vals.length; i++) {
    var name = String(vals[i][0] || '').trim();
    if (!name) continue;
    var key = signerNorm_(name);
    if (map[key]) continue; // first row wins (registry is single-row-per-signer)
    var status = String(vals[i][2] || '').trim().toUpperCase();
    if (['ACTIVE', 'RESIGNED', 'CLEARED'].indexOf(status) === -1) status = 'ACTIVE';
    map[key] = {
      name: name,
      role: String(vals[i][1] || '').trim().toUpperCase(),
      status: status
    };
  }
  return map;
}

/**
 * Upserts one signer into Signer_Registry (NAME is the key). Batch-style
 * single-row setValues — never per-cell setValue.
 */
function signerUpsertRegistry_(registrySheet, name, role, status, adminEmail) {
  if (!registrySheet) return;
  var key = signerNorm_(name);
  var lastRow = registrySheet.getLastRow();
  var targetRow = -1;
  if (lastRow >= 2) {
    var names = registrySheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < names.length; i++) {
      if (signerNorm_(names[i][0]) === key) { targetRow = i + 2; break; }
    }
  }
  var stamp = signerNowIso_();
  var rowVals = [String(name || '').trim(), String(role || '').trim().toUpperCase(), String(status || '').trim().toUpperCase(), stamp, String(adminEmail || '')];
  if (targetRow === -1) {
    registrySheet.getRange(lastRow + 1, 1, 1, SIGNER_REGISTRY_HEADER.length).setValues([rowVals]);
  } else {
    registrySheet.getRange(targetRow, 1, 1, SIGNER_REGISTRY_HEADER.length).setValues([rowVals]);
  }
}

/** Appends one audit entry (single batched append). */
function signerAppendAudit_(auditSheet, adminEmail, action, signer, oldValue, newValue, records, runId) {
  if (!auditSheet) return;
  var lastRow = auditSheet.getLastRow();
  var rowVals = [signerNowIso_(), String(adminEmail || ''), String(action || ''), String(signer || ''),
    String(oldValue === null || oldValue === undefined ? '' : oldValue),
    String(newValue === null || newValue === undefined ? '' : newValue),
    Number(records || 0), String(runId || '')];
  auditSheet.getRange(lastRow + 1, 1, 1, SIGNER_AUDIT_HEADER.length).setValues([rowVals]);
}

function signerNowIso_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ssXXX");
}

// -------------------------------------------------------------------------
// Public registry read (logged-out QR scan page — authKey-gated, no session)
// -------------------------------------------------------------------------

/**
 * Returns the registry as [{name, role, status}] — deliberately a minimal
 * whitelist: no voucher counts, no emails, no audit data. Used by the
 * public scan page via the `public_signer_registry` action.
 */
function handlePublicSignerRegistry_(ss) {
  try {
    var sheets = ensureSignerSheets_(ss);
    var map = signerRegistryMap_(sheets.registry);
    var out = [];
    for (var key in map) {
      out.push({ name: map[key].name, role: map[key].role, status: map[key].status });
    }
    return { success: true, registry: out };
  } catch (e) {
    // Fail-open to an empty registry: the frontend then falls back to its
    // bundled default snapshot (documented trade-off in change-report.md).
    return { success: true, registry: [] };
  }
}

// -------------------------------------------------------------------------
// signer_get_registry (Super Admin)
// -------------------------------------------------------------------------

/**
 * Aggregates, per signer name found in the db APPROVAL_SM / APPROVAL_PM
 * columns, the voucher count, projects and registry status. Signers that
 * exist only in Signer_Registry (e.g. cleared, 0 vouchers left) are included
 * so the admin screen still shows them.
 */
function handleSignerGetRegistry_(ss, data) {
  var sheets = ensureSignerSheets_(ss);
  var sheet = getDbSheet(ss, data && data.sheetName);
  var registryMap = signerRegistryMap_(sheets.registry);

  // Column resolution via matchHeaderIndex ONLY (REQ 4 — no fixed indexes).
  var maxCol = Math.max(1, sheet.getLastColumn());
  var headerRow = sheet.getRange(1, 1, 1, maxCol).getValues()[0];
  var smIdx = matchHeaderIndex(headerRow, 'APPROVAL_SM');
  var pmIdx = matchHeaderIndex(headerRow, 'APPROVAL_PM');
  var voucherIdx = matchHeaderIndex(headerRow, 'VOUCHER_NO');
  var txIdIdx = matchHeaderIndex(headerRow, 'TX_ID');
  var statusIdx = matchHeaderIndex(headerRow, 'STATUS');
  var projIdx = matchHeaderIndex(headerRow, 'PROJECT_CODE');

  var found = {};
  var lastRow = findLastDataRow(sheet);
  if (lastRow >= 2 && (smIdx >= 0 || pmIdx >= 0)) {
    var dataRows = sheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
    for (var r = 0; r < dataRows.length; r++) {
      var row = dataRows[r];
      var rowStatusRaw = statusIdx >= 0 ? signerCellStr_(row[statusIdx]) : '';
      if (String(rowStatusRaw).trim().toUpperCase() === 'DELETED') continue;
      var candidates = [];
      if (smIdx >= 0) candidates.push({ raw: signerCellStr_(row[smIdx]), role: 'SM' });
      if (pmIdx >= 0) candidates.push({ raw: signerCellStr_(row[pmIdx]), role: 'PM' });
      for (var ci = 0; ci < candidates.length; ci++) {
        var rawName = String(candidates[ci].raw || '').trim();
        if (!rawName) continue;
        var key = signerNorm_(rawName);
        if (!found[key]) found[key] = { name: rawName, roles: {}, projects: {}, voucherCount: 0 };
        found[key].roles[candidates[ci].role] = true;
        found[key].voucherCount++;
        var proj = projIdx >= 0 ? String(row[projIdx] || '').trim().toUpperCase() : '';
        if (!proj && voucherIdx >= 0) {
          var m = String(row[voucherIdx] || '').trim().toUpperCase().match(/^([A-Z0-9]{4,8})/);
          if (m) proj = m[1];
        }
        if (proj) found[key].projects[proj] = true;
      }
    }
  }

  // Merge registry-only signers (cleared signers with 0 remaining vouchers).
  var seen = {};
  var signers = [];
  for (var fk in found) {
    var e = found[fk];
    seen[fk] = true;
    var reg = registryMap[fk];
    var status = reg ? reg.status : 'ACTIVE';
    signers.push({
      name: e.name,
      role: (e.roles.SM && e.roles.PM) ? 'SM+PM' : (e.roles.PM ? 'PM' : 'SM'),
      status: status,
      voucherCount: e.voucherCount,
      projects: Object.keys(e.projects).sort()
    });
  }
  for (var rk in registryMap) {
    if (seen[rk]) continue;
    var reg2 = registryMap[rk];
    signers.push({
      name: reg2.name,
      role: reg2.role || 'SM',
      status: reg2.status,
      voucherCount: 0,
      projects: []
    });
  }
  signers.sort(function (a, b) { return b.voucherCount - a.voucherCount; });
  return { success: true, count: signers.length, signers: signers };
}

// -------------------------------------------------------------------------
// signer_get_audit (Super Admin)
// -------------------------------------------------------------------------

function handleSignerGetAudit_(ss, data) {
  var sheets = ensureSignerSheets_(ss);
  var auditSheet = sheets.audit;
  var filter = String((data && data.actionFilter) || '').trim().toUpperCase();
  var lastRow = auditSheet.getLastRow();
  var entries = [];
  if (lastRow >= 2) {
    var vals = auditSheet.getRange(2, 1, lastRow - 1, SIGNER_AUDIT_HEADER.length).getValues();
    for (var i = vals.length - 1; i >= 0; i--) {
      var action = String(vals[i][2] || '').trim().toUpperCase();
      if (filter && filter !== 'ALL' && action !== filter) continue;
      entries.push({
        time: String(vals[i][0] || ''),
        admin: String(vals[i][1] || ''),
        action: action,
        signer: String(vals[i][3] || ''),
        oldValue: String(vals[i][4] || ''),
        newValue: String(vals[i][5] || ''),
        records: Number(vals[i][6]) || 0,
        runId: String(vals[i][7] || '')
      });
    }
  }
  return { success: true, count: entries.length, entries: entries };
}

// -------------------------------------------------------------------------
// signer_mark_resigned (Super Admin, irreversible)
// -------------------------------------------------------------------------

/**
 * Registry-only status flip to RESIGNED. The real name is KEPT in db cells
 * (audit-visible); display layers resolve the status through the registry
 * and render "<name> (Resign)". Never touches db or approval timestamps.
 */
function handleSignerMarkResigned_(ss, data) {
  var sheets = ensureSignerSheets_(ss);
  var name = String((data && data.signerName) || '').trim();
  var role = String((data && data.role) || 'SM').trim().toUpperCase();
  if (!name) return { success: false, error: 'signerName is required.' };

  var registryMap = signerRegistryMap_(sheets.registry);
  var oldStatus = registryMap[signerNorm_(name)] ? registryMap[signerNorm_(name)].status : 'ACTIVE';
  signerUpsertRegistry_(sheets.registry, name, role, 'RESIGNED', (data && data.actorEmail) || '');
  signerAppendAudit_(sheets.audit, (data && data.actorEmail) || '', 'RESIGN', name, oldStatus, 'RESIGNED', 0, '');
  return { success: true, count: 1, message: 'Signer marked as resigned (registry only; historical names kept for audit).' };
}

// -------------------------------------------------------------------------
// signer_log_undo (Super Admin)
// -------------------------------------------------------------------------

/**
 * Writes an UNDO audit entry. The frontend calls this when the 8-second
 * undo toast cancels a Clear Name BEFORE the bulk dispatch happens (so
 * nothing was written and nothing needs restoring), or after an explicit
 * rollback. The undo is its own audit entry per the spec.
 */
function handleSignerLogUndo_(ss, data) {
  var sheets = ensureSignerSheets_(ss);
  signerAppendAudit_(sheets.audit, (data && data.actorEmail) || '', 'UNDO',
    String((data && data.signerName) || ''),
    String((data && data.restored) === 'true' || data.restored === true ? 'CLEARED' : 'PENDING_RUN'),
    'RESTORED', Number((data && data.records) || 0), String((data && data.runId) || ''));
  return { success: true };
}

// -------------------------------------------------------------------------
// signer_bulk_run (Super Admin) — dry-run manifest + guarded execute
// -------------------------------------------------------------------------

/**
 * Builds the manifest of every db row whose target approval column matches
 * the signer EXACTLY (trim + whitespace collapse + case fold). Matching rows
 * that fall outside the requested scope stay in the manifest with
 * eligible:false + exclusionReason (full transparency, REQ 4).
 *
 * Writes NOTHING. The same builder is used by dry-run and execute so the
 * two can never disagree.
 */
function signerBuildManifest_(ss, sheet, runId, params) {
  var maxCol = Math.max(1, sheet.getLastColumn());
  var headerRow = sheet.getRange(1, 1, 1, maxCol).getValues()[0];
  var fieldKey = params.role === 'PM' ? 'APPROVAL_PM' : 'APPROVAL_SM';
  var timeKey = params.role === 'PM' ? 'PM_APPROVE_TIME' : 'SM_APPROVE_TIME';
  var colIdx = matchHeaderIndex(headerRow, fieldKey);
  if (colIdx < 0) {
    return { error: "Column resolution failed: no header in the db tab matches " + fieldKey + " (matchHeaderIndex). Refusing to use a fixed column index." };
  }
  var timeIdx = matchHeaderIndex(headerRow, timeKey);
  var voucherIdx = matchHeaderIndex(headerRow, 'VOUCHER_NO');
  var txIdIdx = matchHeaderIndex(headerRow, 'TX_ID');
  var statusIdx = matchHeaderIndex(headerRow, 'STATUS');
  var projIdx = matchHeaderIndex(headerRow, 'PROJECT_CODE');
  var recIdx = matchHeaderIndex(headerRow, 'RECEIVED_IDR');
  var paidIdx = matchHeaderIndex(headerRow, 'PAID_IDR');

  var signerKey = signerNorm_(params.signerName);
  if (!signerKey) return { error: 'signerName is required.' };
  if (params.operation === 'REASSIGN' && !String(params.successorName || '').trim()) {
    return { error: 'successorName is required for REASSIGN.' };
  }
  if (params.scope === 'project' && !String(params.projectCode || '').trim()) {
    return { error: 'projectCode is required for scope=project.' };
  }

  var manifest = [];
  var lastRow = findLastDataRow(sheet);
  if (lastRow >= 2) {
    var dataRows = sheet.getRange(2, 1, lastRow - 1, maxCol).getValues();
    for (var r = 0; r < dataRows.length; r++) {
      var row = dataRows[r];
      var rawBefore = signerCellStr_(row[colIdx]).trim();
      if (!rawBefore) continue; // already empty — not an affected record
      if (signerNorm_(rawBefore) !== signerKey) continue; // EXACT match only, no fuzzy
      var txId = txIdIdx >= 0 ? signerCellStr_(row[txIdIdx]).trim() : '';
      var voucherNo = voucherIdx >= 0 ? signerCellStr_(row[voucherIdx]).trim() : '';
      var rowStatus = statusIdx >= 0 ? signerCellStr_(row[statusIdx]).trim().toUpperCase() : '';
      var proj = projIdx >= 0 ? String(row[projIdx] || '').trim().toUpperCase() : '';
      if (!proj && voucherNo) {
        var m = voucherNo.toUpperCase().match(/^([A-Z0-9]{4,8})/);
        if (m) proj = m[1];
      }
      var amount = '';
      if (recIdx >= 0 && parseIdrNumber(row[recIdx]) > 0) amount = parseIdrNumber(row[recIdx]);
      else if (paidIdx >= 0 && parseIdrNumber(row[paidIdx]) > 0) amount = parseIdrNumber(row[paidIdx]);

      var eligible = true;
      var exclusionReason = '';
      if (params.scope === 'pending') {
        if (!signerStatusIsPending_(rowStatus)) { eligible = false; exclusionReason = 'SCOPE_PENDING_ONLY'; }
      } else if (params.scope === 'project') {
        if (proj !== String(params.projectCode || '').trim().toUpperCase()) { eligible = false; exclusionReason = 'SCOPE_PROJECT_MISMATCH'; }
      }

      manifest.push({
        runId: runId,
        source: 'signer_bulk',
        sheet: sheet.getName(),
        rowNumber: r + 2,
        txId: txId,
        voucherNo: voucherNo,
        rowKind: signerRowKind_(txId),
        field: fieldKey,
        header: String(headerRow[colIdx] || ''),
        columnIndex: colIdx,
        rawBefore: rawBefore,
        normalizedBefore: signerNorm_(rawBefore),
        matchClass: 'EXACT',
        status: rowStatus,
        approveTime: timeIdx >= 0 ? signerCellStr_(row[timeIdx]).trim() : '',
        projectCode: proj,
        amount: amount,
        beforeHash: signerHashRaw_(rawBefore),
        eligible: eligible,
        exclusionReason: exclusionReason
      });
    }
  }
  return {
    manifest: manifest,
    colIdx: colIdx,
    headerRow: headerRow
  };
}

/**
 * Bulk entry point. dryRun=true -> manifest only, NOTHING is written.
 * dryRun=false -> guarded, chunked, checkpointed, resumable column writes.
 */
function handleSignerBulkRun_(ss, data) {
  var params = {
    operation: String((data && data.operation) || '').trim().toUpperCase(), // 'CLEAR' | 'REASSIGN'
    signerName: String((data && data.signerName) || '').trim(),
    role: String((data && data.role) || 'SM').trim().toUpperCase(),        // 'SM' | 'PM'
    scope: String((data && data.scope) || 'all').trim().toLowerCase(),     // 'all' | 'pending' | 'project'
    projectCode: String((data && data.projectCode) || '').trim(),
    successorName: String((data && data.successorName) || '').trim(),
    dryRun: data && data.dryRun === true,
    runId: String((data && data.runId) || '').trim()
  };
  if (['CLEAR', 'REASSIGN'].indexOf(params.operation) === -1) {
    return { success: false, error: "operation must be 'CLEAR' or 'REASSIGN'." };
  }
  if (['SM', 'PM'].indexOf(params.role) === -1) {
    return { success: false, error: "role must be 'SM' or 'PM'." };
  }
  if (['all', 'pending', 'project'].indexOf(params.scope) === -1) {
    return { success: false, error: "scope must be 'all', 'pending' or 'project'." };
  }
  // Audit guardrail: REASSIGN must never touch vouchers the original signer
  // already approved — a voucher's approver name must reflect who actually
  // approved it. Only pending (not-yet-approved) rows may be reassigned.
  if (params.operation === 'REASSIGN' && params.scope !== 'pending') {
    return { success: false, error: "REASSIGN only supports the pending scope. Reassigning already-approved vouchers would misrepresent who actually approved them." };
  }

  var sheet = getDbSheet(ss, data && data.sheetName);
  var sheets = ensureSignerSheets_(ss);
  var runId = params.runId || ('SR-' + new Date().getTime() + '-' + Math.floor(Math.random() * 100000));

  var built = signerBuildManifest_(ss, sheet, runId, params);
  if (built.error) return { success: false, error: built.error };

  var manifest = built.manifest;
  var eligible = manifest.filter(function (m) { return m.eligible; });

  // ---- DRY RUN: return the manifest, write absolutely nothing. ----
  if (params.dryRun) {
    return {
      success: true,
      runId: runId,
      operation: params.operation,
      dryRun: true,
      affectedCount: eligible.length,
      manifestTotal: manifest.length,
      conflicts: 0,
      manifest: manifest.slice(0, SIGNER_MANIFEST_RESPONSE_CAP),
      manifestTruncated: manifest.length > SIGNER_MANIFEST_RESPONSE_CAP,
      resumable: false,
      message: 'Dry run complete: manifest built, nothing written.'
    };
  }

  // ---- EXECUTE: whole bulk run inside a script lock (30 s acquire wait). ----
  var startedAt = Date.now();
  var lockRes = tryAcquireLock_(SIGNER_BULK_LOCK_WAIT_MS);
  if (!lockRes.acquired) {
    return { success: false, error: 'Could not acquire the bulk-run lock within 30 s: ' + String(lockRes.error || 'busy'), lockBusy: true };
  }
  try {
    // Resume support: records already DONE for this runId are skipped.
    var doneMap = signerLoadDoneCheckpoints_(sheets.checkpoints, runId);
    var target = params.operation === 'CLEAR' ? '' : params.successorName;
    var planned = [];
    var skippedDone = 0;
    for (var i = 0; i < eligible.length; i++) {
      var m = eligible[i];
      var ckKey = m.sheet + '#' + m.rowNumber + '#' + m.field + '#' + m.beforeHash;
      if (doneMap[ckKey]) { skippedDone++; continue; }
      planned.push(m);
    }

    var conflicts = 0;
    var written = 0;
    var verifyFailed = 0;
    var resumable = false;
    var elapsed = 0;

    // Process in chunks; re-read the live column strip before each chunk,
    // write contiguous runs as N x 1 setValues blocks, then verify by read-back.
    for (var c = 0; c < planned.length; c += SIGNER_BULK_CHUNK) {
      elapsed = Date.now() - startedAt;
      if (elapsed > SIGNER_BULK_TIME_BUDGET_MS) { resumable = true; break; }
      var chunk = planned.slice(c, c + SIGNER_BULK_CHUNK);

      // --- Pre-write conflict check (idempotency guard, REQ 4) ---
      // Re-read the live column strip and compare the CURRENT value of each
      // row against the recorded before hash; only unchanged (or already
      // target) rows proceed to the write.
      var recheck = signerRecheckRows_(sheet, chunk, built.colIdx, target);
      var toWrite = [];
      for (var k = 0; k < recheck.length; k++) {
        var rc = recheck[k];
        var manifestRow = chunk[k];
        if (rc.conflict) {
          conflicts++;
          manifestRow.status = 'CONFLICT';
          manifestRow.exclusionReason = 'BEFORE_VALUE_CHANGED';
          continue;
        }
        if (rc.alreadyTarget) {
          manifestRow.status = 'ALREADY_TARGET';
          continue;
        }
        toWrite.push({ rowNumber: rc.rowNumber, manifestRow: manifestRow });
      }

      // --- Column-block writes over contiguous runs (no per-cell setValue) ---
      var writtenRows = signerWriteRuns_(sheet, built.colIdx + 1, toWrite, target);
      written += writtenRows;

      // --- Batch read-back verification ---
      var verifyBad = signerVerifyRuns_(sheet, built.colIdx + 1, toWrite, target);
      verifyFailed += verifyBad;

      // --- Persist checkpoints (batched append) so a crash can resume ---
      signerAppendCheckpoints_(sheets.checkpoints, runId, toWrite, target);
    }

    elapsed = Date.now() - startedAt;
    var complete = !resumable;
    if (complete && written > 0) {
      // Audit entry + registry flip only when the whole run finished.
      var oldValue = params.operation === 'CLEAR' ? params.signerName : params.signerName;
      var newValue = params.operation === 'CLEAR' ? '' : params.successorName;
      signerAppendAudit_(sheets.audit, (data && data.actorEmail) || '', params.operation,
        params.signerName, oldValue, newValue, written, runId);
      if (params.operation === 'CLEAR') {
        signerUpsertRegistry_(sheets.registry, params.signerName, params.role, 'CLEARED', (data && data.actorEmail) || '');
      }
    }

    return {
      success: true,
      runId: runId,
      operation: params.operation,
      dryRun: false,
      affectedCount: complete ? written + skippedDone : (written + skippedDone),
      completed: complete,
      resumable: resumable,
      resumedFrom: skippedDone,
      conflicts: conflicts,
      verifyFailed: verifyFailed,
      written: written,
      skippedDone: skippedDone,
      manifestTotal: manifest.length,
      manifest: manifest.slice(0, SIGNER_MANIFEST_RESPONSE_CAP),
      manifestTruncated: manifest.length > SIGNER_MANIFEST_RESPONSE_CAP,
      message: resumable
        ? 'Time budget reached — progress checkpointed; re-invoke with the same runId to resume.'
        : 'Bulk run complete.'
    };
  } finally {
    releaseLock_(lockRes.lock);
  }
}

/**
 * Re-reads the live value of each chunk row's target column and compares it
 * with the recorded before value. Returns per-row {rowNumber, conflict,
 * alreadyTarget}:
 *   - current hash === recorded before hash  -> writable
 *   - current already equals the target value -> alreadyTarget (idempotent skip)
 *   - anything else                          -> conflict (recorded + skipped,
 *                                               never silently overwritten)
 */
function signerRecheckRows_(sheet, chunk, colIdx, target) {
  var lastRow = findLastDataRow(sheet);
  var out = [];
  if (!chunk.length) return out;
  var minRow = chunk[0].rowNumber;
  var maxRow = chunk[0].rowNumber;
  for (var i = 0; i < chunk.length; i++) {
    if (chunk[i].rowNumber < minRow) minRow = chunk[i].rowNumber;
    if (chunk[i].rowNumber > maxRow) maxRow = chunk[i].rowNumber;
  }
  var strip = sheet.getRange(minRow, colIdx + 1, Math.min(maxRow, lastRow) - minRow + 1, 1).getValues();
  var targetStr = String(target === null || target === undefined ? '' : target).trim();
  for (var m = 0; m < chunk.length; m++) {
    var idx = chunk[m].rowNumber - minRow;
    if (idx < 0 || idx >= strip.length) {
      out.push({ rowNumber: chunk[m].rowNumber, conflict: true, alreadyTarget: false });
      continue;
    }
    var current = signerCellStr_(strip[idx][0]);
    if (signerHashRaw_(current) === chunk[m].beforeHash) {
      out.push({ rowNumber: chunk[m].rowNumber, conflict: false, alreadyTarget: false });
    } else if (String(current).trim() === targetStr) {
      out.push({ rowNumber: chunk[m].rowNumber, conflict: false, alreadyTarget: true });
    } else {
      out.push({ rowNumber: chunk[m].rowNumber, conflict: true, alreadyTarget: false });
    }
  }
  return out;
}

/**
 * Writes the target value into the given rows as contiguous-run N x 1
 * setValues blocks. No per-cell setValue anywhere. Returns rows written.
 */
function signerWriteRuns_(sheet, colNumber, toWrite, target) {
  if (!toWrite.length) return 0;
  var sorted = toWrite.slice().sort(function (a, b) { return a.rowNumber - b.rowNumber; });
  var written = 0;
  var i = 0;
  while (i < sorted.length) {
    var start = i;
    while (i + 1 < sorted.length && sorted[i + 1].rowNumber === sorted[i].rowNumber + 1) i++;
    var len = i - start + 1;
    var vals = [];
    for (var j = 0; j < len; j++) vals.push(target);
    sheet.getRange(sorted[start].rowNumber, colNumber, len, 1).setValues([vals]);
    written += len;
    i++;
  }
  return written;
}

/** Batch read-back verify: returns the number of rows NOT equal to target. */
function signerVerifyRuns_(sheet, colNumber, toWrite, target) {
  if (!toWrite.length) return 0;
  var sorted = toWrite.slice().sort(function (a, b) { return a.rowNumber - b.rowNumber; });
  var minRow = sorted[0].rowNumber;
  var maxRow = sorted[sorted.length - 1].rowNumber;
  var strip = sheet.getRange(minRow, colNumber, maxRow - minRow + 1, 1).getValues();
  var bad = 0;
  for (var i = 0; i < sorted.length; i++) {
    var val = signerCellStr_(strip[sorted[i].rowNumber - minRow][0]).trim();
    if (val !== String(target).trim()) bad++;
  }
  return bad;
}

/** Appends one checkpoint row per written record (batched single setValues). */
function signerAppendCheckpoints_(checkpointSheet, runId, toWrite, target) {
  if (!toWrite.length || !checkpointSheet) return;
  var now = signerNowIso_();
  var rows = [];
  for (var i = 0; i < toWrite.length; i++) {
    var m = toWrite[i].manifestRow;
    rows.push([runId, m.sheet, m.rowNumber, m.field, m.beforeHash, m.rawBefore,
      String(target === null || target === undefined ? '' : target), 'DONE', now]);
  }
  var lastRow = checkpointSheet.getLastRow();
  checkpointSheet.getRange(lastRow + 1, 1, rows.length, SIGNER_CHECKPOINT_HEADER.length).setValues(rows);
}

/** Loads DONE checkpoints for a runId -> map keyed sheet#row#field#beforeHash. */
function signerLoadDoneCheckpoints_(checkpointSheet, runId) {
  var map = {};
  if (!checkpointSheet) return map;
  var lastRow = checkpointSheet.getLastRow();
  if (lastRow < 2) return map;
  var vals = checkpointSheet.getRange(2, 1, lastRow - 1, SIGNER_CHECKPOINT_HEADER.length).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0] || '') !== runId) continue;
    if (String(vals[i][7] || '') !== 'DONE') continue;
    var key = String(vals[i][1] || '') + '#' + Number(vals[i][2]) + '#' + String(vals[i][3] || '') + '#' + String(vals[i][4] || '');
    map[key] = true;
  }
  return map;
}

// -------------------------------------------------------------------------
// signer_bulk_rollback (Super Admin)
// -------------------------------------------------------------------------

/**
 * Restores before values for a completed run, ONLY where the current cell
 * still equals the value this run wrote. Anything else is a conflict for
 * manual handling. Uses the same column-block setValues mechanics.
 */
function handleSignerBulkRollback_(ss, data) {
  var runId = String((data && data.runId) || '').trim();
  if (!runId) return { success: false, error: 'runId is required.' };
  var sheets = ensureSignerSheets_(ss);
  var sheet = getDbSheet(ss, data && data.sheetName);

  var checkpointSheet = sheets.checkpoints;
  var lastRow = checkpointSheet.getLastRow();
  var records = [];
  if (lastRow >= 2) {
    var vals = checkpointSheet.getRange(2, 1, lastRow - 1, SIGNER_CHECKPOINT_HEADER.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][0] || '') !== runId) continue;
      if (String(vals[i][7] || '') !== 'DONE') continue;
      records.push({
        sheetName: String(vals[i][1] || ''),
        rowNumber: Number(vals[i][2]),
        field: String(vals[i][3] || ''),
        beforeValue: String(vals[i][5] || ''),
        writtenValue: String(vals[i][6] || '')
      });
    }
  }
  if (!records.length) {
    return { success: false, error: 'No DONE checkpoints found for runId ' + runId + '.' };
  }

  var maxCol = Math.max(1, sheet.getLastColumn());
  var headerRow = sheet.getRange(1, 1, 1, maxCol).getValues()[0];

  var lockRes = tryAcquireLock_(SIGNER_BULK_LOCK_WAIT_MS);
  if (!lockRes.acquired) {
    return { success: false, error: 'Could not acquire the rollback lock within 30 s: ' + String(lockRes.error || 'busy'), lockBusy: true };
  }
  try {
    var restored = 0;
    var conflicts = 0;
    var startedAt = Date.now();
    var resumable = false;

    for (var c = 0; c < records.length; c += SIGNER_BULK_CHUNK) {
      if (Date.now() - startedAt > SIGNER_BULK_TIME_BUDGET_MS) { resumable = true; break; }
      var chunk = records.slice(c, c + SIGNER_BULK_CHUNK);

      // Group by field -> column (rollbacks may span both SM and PM fields).
      var byField = {};
      for (var k = 0; k < chunk.length; k++) {
        if (!byField[chunk[k].field]) byField[chunk[k].field] = [];
        byField[chunk[k].field].push(chunk[k]);
      }
      for (var field in byField) {
        var colIdx = matchHeaderIndex(headerRow, field);
        if (colIdx < 0) { conflicts += byField[field].length; continue; }
        var items = byField[field];
        // Pre-check: restore only where current == writtenValue.
        var minRow = items[0].rowNumber;
        var maxRowR = items[0].rowNumber;
        for (var r = 0; r < items.length; r++) {
          if (items[r].rowNumber < minRow) minRow = items[r].rowNumber;
          if (items[r].rowNumber > maxRowR) maxRowR = items[r].rowNumber;
        }
        var strip = sheet.getRange(minRow, colIdx + 1, maxRowR - minRow + 1, 1).getValues();
        var writable = [];
        for (var r2 = 0; r2 < items.length; r2++) {
          var idx = items[r2].rowNumber - minRow;
          var current = signerCellStr_(strip[idx][0]).trim();
          if (current === String(items[r2].writtenValue).trim()) {
            writable.push({ rowNumber: items[r2].rowNumber, before: items[r2].beforeValue });
          } else {
            conflicts++;
          }
        }
        // Contiguous-run writes of the before values (no per-cell setValue).
        var sorted = writable.slice().sort(function (a, b) { return a.rowNumber - b.rowNumber; });
        var w = 0;
        while (w < sorted.length) {
          var startW = w;
          while (w + 1 < sorted.length && sorted[w + 1].rowNumber === sorted[w].rowNumber + 1) w++;
          var lenW = w - startW + 1;
          var valsW = [];
          for (var v = 0; v < lenW; v++) valsW.push(sorted[startW + v].before);
          sheet.getRange(sorted[startW].rowNumber, colIdx + 1, lenW, 1).setValues([valsW]);
          restored += lenW;
          w++;
        }
      }
    }

    if (restored > 0) {
      signerAppendAudit_(sheets.audit, (data && data.actorEmail) || '', 'ROLLBACK', '', '', '', restored, runId);
    }
    return {
      success: true,
      runId: runId,
      operation: 'ROLLBACK',
      dryRun: false,
      affectedCount: restored,
      conflicts: conflicts,
      resumable: resumable,
      message: resumable
        ? 'Rollback time budget reached — re-invoke with the same runId to continue.'
        : 'Rollback complete. Conflicts were skipped for manual handling.'
    };
  } finally {
    releaseLock_(lockRes.lock);
  }
}

// -------------------------------------------------------------------------
// get_transactions overlay (attach the signer status to each tx — REQ 3/4)
// -------------------------------------------------------------------------

/**
 * Attaches smSignerStatus / pmSignerStatus to each transaction by looking up
 * its approval names in Signer_Registry. Fail-open: any error leaves the
 * transactions untouched (display falls back to exact-name registry lookup
// on the frontend). Cheap: one getSheetByName + one registry read per call.
 */
function signerOverlayTransactionStatus_(ss, txList) {
  try {
    if (!txList || !txList.length) return;
    var registrySheet = ss.getSheetByName(SIGNER_REGISTRY_TAB);
    if (!registrySheet) return;
    var registryMap = signerRegistryMap_(registrySheet);
    var hasAny = false;
    for (var k in registryMap) { hasAny = true; break; }
    if (!hasAny) return;
    for (var i = 0; i < txList.length; i++) {
      var tx = txList[i];
      var smStatus = registryMap[signerNorm_(tx.approvalSm)];
      if (smStatus && smStatus.status !== 'ACTIVE') tx.smSignerStatus = smStatus.status;
      var pmStatus = registryMap[signerNorm_(tx.approvalPm)];
      if (pmStatus && pmStatus.status !== 'ACTIVE') tx.pmSignerStatus = pmStatus.status;
    }
  } catch (e) {
    // Overlay is cosmetic metadata; never fail the transaction read.
  }
}


// -------------------------------------------------------------------------
// Global signer display switch (v3.19.0 REQ 6) — get / set
//
// "Hide retired signer names on vouchers": a GLOBAL Super Admin switch. It is
// a DISPLAY-LAYER control only — it never modifies APPROVAL_SM / APPROVAL_PM
// values, so flipping it back restores the names with zero data change. When
// ON, every registry signer with status RESIGNED or CLEARED is hidden from the
// printed voucher, the on-screen voucher card, the approval-log modal and the
// QR payload (the frontend signerRegistry.resolveSignerDisplay enforces this).
// Read path is authKey-only (session-free) so the logged-out QR scan page
// honours the switch too. Write path is Super Admin + session-gated in
// webhook.gs. Every change writes a Signer_Audit 'SETTINGS' entry.
// -------------------------------------------------------------------------

/** Retired-name list (registry status RESIGNED or CLEARED) carried by the config. */
function signerRetiredNames_(registrySheet) {
  var map = signerRegistryMap_(registrySheet);
  var out = [];
  for (var key in map) {
    if (map[key].status === 'RESIGNED' || map[key].status === 'CLEARED') {
      out.push(map[key].name);
    }
  }
  return out;
}

function signerNormalizeDisplayRecord_(raw) {
  if (!raw || typeof raw !== 'object') return null;
  var hasPerRole = typeof raw.hideRetiredSm === 'boolean' || typeof raw.hideRetiredPm === 'boolean';
  var hasLegacy = typeof raw.hideRetiredNames === 'boolean';
  if (!hasPerRole && !hasLegacy) return null;
  var legacy = raw.hideRetiredNames === true;
  var hideSm = typeof raw.hideRetiredSm === 'boolean' ? raw.hideRetiredSm : legacy;
  var hidePm = typeof raw.hideRetiredPm === 'boolean' ? raw.hideRetiredPm : legacy;
  return {
    hideRetiredSm: hideSm,
    hideRetiredPm: hidePm,
    hideRetiredNames: hideSm || hidePm,
    updatedBy: String(raw.updatedBy || '').slice(0, 254),
    updatedAt: String(raw.updatedAt || '').slice(0, 64)
  };
}

/**
 * Reads the persisted switch record from ScriptCache -> ScriptProperties ->
 * Firestore mirror. Returns null when nothing was ever persisted (default OFF).
 */
function signerReadDisplayRecord_() {
  try {
    var cachedRaw = CacheService.getScriptCache().get(SIGNER_DISPLAY_PROP_KEY);
    if (cachedRaw) {
      var parsedCache = signerNormalizeDisplayRecord_(JSON.parse(cachedRaw));
      if (parsedCache) return parsedCache;
    }
  } catch (eCache) {}
  try {
    var propRaw = PropertiesService.getScriptProperties().getProperty(SIGNER_DISPLAY_PROP_KEY);
    if (propRaw) {
      var parsedProp = signerNormalizeDisplayRecord_(JSON.parse(propRaw));
      if (parsedProp) {
        try { CacheService.getScriptCache().put(SIGNER_DISPLAY_PROP_KEY, JSON.stringify(parsedProp), 300); } catch (ePut) {}
        return parsedProp;
      }
    }
  } catch (eProp) {}
  try {
    var fsRes = _fsFetch_('GET', '/system_config/signer_settings', null);
    if (fsRes && fsRes.code === 200 && fsRes.body) {
      var doc = _fsDecodeDoc_(fsRes.body);
      var normalized = signerNormalizeDisplayRecord_(doc);
      if (normalized) {
        var serialized = JSON.stringify(normalized);
        try { PropertiesService.getScriptProperties().setProperty(SIGNER_DISPLAY_PROP_KEY, serialized); } catch (eSp) {}
        try { CacheService.getScriptCache().put(SIGNER_DISPLAY_PROP_KEY, serialized, 300); } catch (eSc) {}
        return normalized;
      }
    }
  } catch (eFs) {}
  return null;
}

/**
 * `get_signer_display` handler (authKey-gated, session-free in webhook.gs).
 * Returns separate SM/PM hide flags + the retired-name list from the live
 * registry so a COLD client honours the switches immediately.
 */
function handleSignerGetDisplay_(ss) {
  try {
    var record = signerReadDisplayRecord_();
    var sheets = ensureSignerSheets_(ss);
    var retiredNames = signerRetiredNames_(sheets.registry);
    var hideSm = record ? record.hideRetiredSm === true : false;
    var hidePm = record ? record.hideRetiredPm === true : false;
    return {
      success: true,
      hideRetiredSm: hideSm,
      hideRetiredPm: hidePm,
      hideRetiredNames: hideSm || hidePm,
      retiredNames: retiredNames,
      updatedBy: record ? String(record.updatedBy || '').slice(0, 254) : '',
      updatedAt: record ? String(record.updatedAt || '').slice(0, 64) : ''
    };
  } catch (e) {
    // Fail-open to the default OFF: staff keep seeing names (safe default),
    // and the frontend falls back to its cached/bundled state.
    return {
      success: true,
      hideRetiredSm: false,
      hideRetiredPm: false,
      hideRetiredNames: false,
      retiredNames: [],
      error: String((e && e.message) || e)
    };
  }
}

function signerParseBool_(val) {
  if (val === true || val === false) return val;
  if (val === undefined || val === null || String(val).trim() === '') return null;
  var upper = String(val).trim().toUpperCase();
  if (upper === 'TRUE') return true;
  if (upper === 'FALSE') return false;
  return null;
}

/**
 * `set_signer_display` handler (Super Admin + valid session, enforced in
 * webhook.gs before this runs). Supports separate SM and PM hide flags
 * (`hideRetiredSm`, `hideRetiredPm`) plus legacy combined `hideRetiredNames`.
 */
function handleSignerSetDisplay_(ss, data) {
  var parsedSm = signerParseBool_(data && data.hideRetiredSm);
  var parsedPm = signerParseBool_(data && data.hideRetiredPm);
  var parsedLegacy = signerParseBool_(data && data.hideRetiredNames);

  if (parsedSm === null && parsedPm === null && parsedLegacy === null) {
    return { success: false, error: 'hideRetiredSm, hideRetiredPm, or hideRetiredNames is required (boolean).' };
  }

  var previous = signerReadDisplayRecord_();
  var oldSm = previous ? previous.hideRetiredSm === true : false;
  var oldPm = previous ? previous.hideRetiredPm === true : false;

  var nextSm = parsedSm !== null ? parsedSm : (parsedLegacy !== null ? parsedLegacy : oldSm);
  var nextPm = parsedPm !== null ? parsedPm : (parsedLegacy !== null ? parsedLegacy : oldPm);
  var nextCombined = nextSm || nextPm;

  var actorEmail = String((data && data.actorEmail) || '').trim().toLowerCase().slice(0, 254);
  var updatedAt = new Date().toISOString();

  var record = {
    hideRetiredSm: nextSm,
    hideRetiredPm: nextPm,
    hideRetiredNames: nextCombined,
    updatedBy: actorEmail,
    updatedAt: updatedAt
  };
  var serialized = JSON.stringify(record);

  try {
    PropertiesService.getScriptProperties().setProperty(SIGNER_DISPLAY_PROP_KEY, serialized);
  } catch (eProp) {}
  try {
    CacheService.getScriptCache().put(SIGNER_DISPLAY_PROP_KEY, serialized, 300);
  } catch (eCache) {}

  var sheets = ensureSignerSheets_(ss);
  var retiredNames = signerRetiredNames_(sheets.registry);
  var retiredNamesJson = '';
  try { retiredNamesJson = JSON.stringify(retiredNames); } catch (eJson) {}

  var fsMirrored = false;
  try {
    var patchPath = '/system_config/signer_settings'
      + '?updateMask.fieldPaths=hideRetiredNames'
      + '&updateMask.fieldPaths=hideRetiredSm'
      + '&updateMask.fieldPaths=hideRetiredPm'
      + '&updateMask.fieldPaths=retiredNames'
      + '&updateMask.fieldPaths=updatedBy'
      + '&updateMask.fieldPaths=updatedAt';
    var fsRes = _fsFetch_('PATCH', patchPath, {
      fields: {
        hideRetiredNames: _fsEncodeValue_(nextCombined),
        hideRetiredSm: _fsEncodeValue_(nextSm),
        hideRetiredPm: _fsEncodeValue_(nextPm),
        retiredNames: _fsEncodeValue_(retiredNamesJson),
        updatedBy: _fsEncodeValue_(actorEmail),
        updatedAt: _fsEncodeValue_(updatedAt)
      }
    });
    fsMirrored = !!(fsRes && fsRes.code >= 200 && fsRes.code < 300);
  } catch (eFs) {}

  signerAppendAudit_(
    sheets.audit,
    actorEmail,
    'SETTINGS',
    '(global switch)',
    'SM:' + (oldSm ? 'HIDE' : 'SHOW') + ' | PM:' + (oldPm ? 'HIDE' : 'SHOW'),
    'SM:' + (nextSm ? 'HIDE' : 'SHOW') + ' | PM:' + (nextPm ? 'HIDE' : 'SHOW'),
    0,
    ''
  );

  return {
    success: true,
    hideRetiredSm: nextSm,
    hideRetiredPm: nextPm,
    hideRetiredNames: nextCombined,
    retiredNames: retiredNames,
    updatedBy: actorEmail,
    updatedAt: updatedAt,
    firestoreMirrored: fsMirrored
  };
}
