import { CONTAINER_SPREADSHEET_ID, inspectLiveGoogleSheet, clearSheetInspectionCache } from './sheetInspector';
import { fetchCashOnHandFromSheet } from './cashOnHandService';
import { fetchProjectsFromGoogleSheet } from './projectService';
import { fetchUsersFromGoogleSheet } from './passwordService';
import { pushPendingTransactionsToSheets, getActorEmail } from './autoSyncService';
import { getSessionTokenForWebhook } from './sessionService';
import {
  getTransactions,
  saveTransactions,
  normalizeProjectMonthlyVouchers,
  getPendingSyncTransactions,
  mergeSheetWithLocalPending
} from './transactionService';
import { saveTransactionsToCloud, fetchTransactionsFromCloud } from './firestoreService';

export interface SheetSyncSummary {
  timestamp: number;
  dateStr: string;
  cashOnHand: { success: boolean; count?: number; message?: string };
  projects: { success: boolean; count?: number; message?: string };
  users: { success: boolean; count?: number; message?: string };
  transactions: {
    success: boolean;
    count?: number;
    pushedPending?: number;
    failedPending?: number;
    pushError?: string;
    sessionMissing?: boolean;
    message?: string;
  };
}

let isSyncingInProgress = false;
// v3.18.4 (A2): toast config-kosong hanya disiarkan sekali per sesi.
let configMissingNotified = false;
let inFlightSyncPromise: Promise<SheetSyncSummary> | null = null;
let inFlightStartTimestamp = 0;
let lastSyncTimestamp = 0;
const MIN_SYNC_INTERVAL_MS = 4000; // Prevent spamming within 4 seconds

/**
 * Synchronizes ALL connected Google Sheet data across all domains:
 * 1. Cash on Hand (Saldomutasi & Direct Expense departemen)
 * 2. Projects (Daftar Proyek di tab Projects)
 * 3. Users (Daftar Pengguna, Role & Kredensial di tab Users)
 * 4. Transactions (Petty Cash live database & pending sync queue)
 */
export async function autoSyncAllConnectedSheetData(options: {
  token?: string | null;
  sheetId?: string;
  silent?: boolean;
  force?: boolean;
} = {}): Promise<SheetSyncSummary> {
  // v3.18.4 (A2): fail-loud saat spreadsheetId kosong. Konfigurasi kosong harus
  // MENGATAKAN bahwa ia kosong — jangan pernah menjalankan request jaringan
  // dengan id kosong, dan jangan menelannya diam-diam di bawah silent:true.
  const configuredSheetId = (options.sheetId || CONTAINER_SPREADSHEET_ID).trim();
  if (!configuredSheetId) {
    const configMsg = 'spreadsheetId belum dikonfigurasi — isi spreadsheetId di gate.config.local.json (atau GitHub variable GATE_SPREADSHEET_ID), lalu rebuild aplikasi.';
    if (import.meta.env.DEV) {
      console.warn('autoSyncAllConnectedSheetData: ' + configMsg);
    } else {
      console.error('autoSyncAllConnectedSheetData: ' + configMsg);
    }
    // Pemanggil silent:true membuang summary yang dikembalikan — siarkan event
    // satu kali per sesi agar App.tsx bisa menampilkan toast error yang terlihat.
    if (!configMissingNotified) {
      configMissingNotified = true;
      window.dispatchEvent(new CustomEvent('gate_sync_config_missing', { detail: { message: configMsg } }));
    }
    return {
      timestamp: Date.now(),
      dateStr: new Date().toLocaleTimeString(),
      cashOnHand: { success: false, message: configMsg },
      projects: { success: false, message: configMsg },
      users: { success: false, message: configMsg },
      transactions: { success: false, message: configMsg }
    };
  }
  const now = Date.now();

  // Single-flight coalescing: if a non-forced sync is already in-flight right now
  // (e.g. triggered within the last 8 seconds during startup/login), reuse the active
  // promise so we never fire duplicate parallel webhook requests. When `options.force`
  // is true (explicit user Sync click), wait for any active round to finish first and
  // then run a fresh push+pull so newly queued local items are never skipped.
  if (isSyncingInProgress && inFlightSyncPromise && now - inFlightStartTimestamp < 8000) {
    if (!options.force) {
      return inFlightSyncPromise;
    }
    try {
      await inFlightSyncPromise;
    } catch {}
  }

  if (!options.force && now - lastSyncTimestamp < MIN_SYNC_INTERVAL_MS) {
    return {
      timestamp: lastSyncTimestamp,
      dateStr: new Date(lastSyncTimestamp || now).toLocaleTimeString(),
      cashOnHand: { success: true, message: 'Sync baru saja dilakukan (throttled).' },
      projects: { success: true, message: 'Sync baru saja dilakukan (throttled).' },
      users: { success: true, message: 'Sync baru saja dilakukan (throttled).' },
      transactions: { success: true, message: 'Sync baru saja dilakukan (throttled).' }
    };
  }

  if (options.force) {
    clearSheetInspectionCache();
    lastSyncTimestamp = 0;
  }

  isSyncingInProgress = true;
  inFlightStartTimestamp = now;
  const targetSheetId = options.sheetId || CONTAINER_SPREADSHEET_ID;

  const summary: SheetSyncSummary = {
    timestamp: now,
    dateStr: new Date(now).toLocaleTimeString(),
    cashOnHand: { success: false },
    projects: { success: false },
    users: { success: false },
    transactions: { success: false }
  };

  const runSync = async (): Promise<SheetSyncSummary> => {
    try {
      // Run all 4 domain synchronizations in parallel with resilient error isolation
      const [cohResult, projResult, userResult, txResult] = await Promise.allSettled([
        // 1. Cash on Hand
        fetchCashOnHandFromSheet(targetSheetId).then(res => {
          if (res.success) {
            // v3.15.7 FIX-1: { items, stamp } shape — reconciler drops stale duplicates.
            window.dispatchEvent(new CustomEvent('gate_cash_on_hand_updated', { detail: { items: res.entries, stamp: res.stamp } }));
          }
          return res;
        }),

        // 2. Projects
        fetchProjectsFromGoogleSheet(targetSheetId).then(res => {
          if (res.success && res.projects?.length > 0) {
            window.dispatchEvent(new CustomEvent('gate_projects_updated', { detail: res.projects }));
          }
          return res;
        }),

        // 3. Users
        fetchUsersFromGoogleSheet().then(res => {
          if (res.success && res.users?.length > 0) {
            window.dispatchEvent(new CustomEvent('gate_users_updated', { detail: res.users }));
          }
          return res;
        }),

        // 4. Transactions & pending push
        (async () => {
          let pulledCount = 0;
          let pushedCount = 0;
          let failedPending = 0;
          let pushError = '';
          let sessionMissing = false;

          // Push pending local changes to sheet first if any
          try {
            const pending = getPendingSyncTransactions();
            if (pending.length > 0) {
              if (getActorEmail() && getSessionTokenForWebhook()) {
                const pRes = await pushPendingTransactionsToSheets(options.token, targetSheetId);
                pushedCount = pRes.pushedCount || 0;
                failedPending = pRes.failedCount || 0;
                if (pRes.sessionMissing) sessionMissing = true;
                if (!pRes.success) {
                  pushError = pRes.message || 'Gagal mengirim antrean lokal ke Spreadsheet.';
                } else if (failedPending > 0 && pRes.message) {
                  pushError = pRes.message;
                }
              } else {
                sessionMissing = true;
                failedPending = pending.length;
                pushError = 'Sesi login server belum aktif. Silakan Login Ulang saat online untuk mengirim antrean lokal.';
              }
            }
          } catch (pushErr: any) {
            console.warn('Auto-sync push pending error:', pushErr);
            pushError = pushErr?.message || 'Gagal mengirim antrean lokal ke Spreadsheet.';
          }

          // Pull live sheet transactions (always bypass cache so spreadsheet is single source of truth)
          try {
            // v3.15.7 FIX-1: stamp captured when this pull STARTS — the reconciler
            // uses it to discard late responses from older fetch rounds.
            const pullStamp = Date.now();
            clearSheetInspectionCache();
            const report = await inspectLiveGoogleSheet(options.token || null, targetSheetId, true);
            if (report.sampleTransactions && report.sampleTransactions.length > 0) {
              const merged = mergeSheetWithLocalPending(report.sampleTransactions);
              const normalized = normalizeProjectMonthlyVouchers(merged);
              saveTransactions(normalized);
              pulledCount = normalized.length;
              window.dispatchEvent(new CustomEvent('gate_transactions_updated', { detail: { items: normalized, stamp: pullStamp } }));
              saveTransactionsToCloud(normalized, false).catch(() => {});
            } else {
              // Fallback to cloud if sheet returned empty (still preserve pending local rows)
              const cloudTxs = await fetchTransactionsFromCloud();
              if (cloudTxs && cloudTxs.length > 0) {
                const merged = mergeSheetWithLocalPending(cloudTxs);
                const normalized = normalizeProjectMonthlyVouchers(merged);
                saveTransactions(normalized);
                pulledCount = normalized.length;
                window.dispatchEvent(new CustomEvent('gate_transactions_updated', { detail: { items: normalized, stamp: pullStamp } }));
              }
            }
          } catch (pullErr) {
            console.warn('Auto-sync pull live sheet error:', pullErr);
          }

          return {
            success: true,
            pulledCount,
            pushedCount,
            failedPending,
            pushError,
            sessionMissing
          };
        })()
      ]);

      // Format results
      if (cohResult.status === 'fulfilled') {
        summary.cashOnHand = {
          success: cohResult.value.success,
          count: cohResult.value.entries?.length || 0,
          message: cohResult.value.message
        };
      } else {
        summary.cashOnHand = { success: false, message: cohResult.reason?.message || 'Error CashOnHand' };
      }

      if (projResult.status === 'fulfilled') {
        summary.projects = {
          success: projResult.value.success,
          count: projResult.value.projects?.length || 0,
          message: projResult.value.message
        };
      } else {
        summary.projects = { success: false, message: projResult.reason?.message || 'Error Projects' };
      }

      if (userResult.status === 'fulfilled') {
        summary.users = {
          success: userResult.value.success,
          count: userResult.value.users?.length || 0,
          message: userResult.value.message
        };
      } else {
        summary.users = { success: false, message: userResult.reason?.message || 'Error Users' };
      }

      if (txResult.status === 'fulfilled') {
        summary.transactions = {
          success: txResult.value.success,
          count: txResult.value.pulledCount,
          pushedPending: txResult.value.pushedCount,
          failedPending: txResult.value.failedPending,
          pushError: txResult.value.pushError || undefined,
          sessionMissing: txResult.value.sessionMissing || undefined,
          message: txResult.value.pushError
            ? `Tarik ${txResult.value.pulledCount} tx, push ${txResult.value.pushedCount} pending (${txResult.value.pushError}).`
            : `Tarik ${txResult.value.pulledCount} tx, push ${txResult.value.pushedCount} pending.`
        };
      } else {
        summary.transactions = { success: false, message: txResult.reason?.message || 'Error Transactions' };
      }

      lastSyncTimestamp = Date.now();
      try {
        localStorage.setItem('gate_last_all_sheets_sync_v1', JSON.stringify(summary));
      } catch {}

      window.dispatchEvent(new CustomEvent('gate_all_sheets_synced', { detail: summary }));
      return summary;
    } finally {
      isSyncingInProgress = false;
      inFlightSyncPromise = null;
    }
  };

  inFlightSyncPromise = runSync();
  return inFlightSyncPromise;
}

/**
 * Individual sync functions for targeted component refreshes
 */
export async function syncCashOnHandOnly(sheetId?: string) {
  try {
    const res = await fetchCashOnHandFromSheet(sheetId || CONTAINER_SPREADSHEET_ID);
    if (res.success) {
      // v3.15.7 FIX-1: reuse the fetch's own start stamp so the reconciler
      // treats this re-dispatch as the same fetch round (equal content + equal
      // stamp = no double render).
      window.dispatchEvent(new CustomEvent('gate_cash_on_hand_updated', { detail: { items: res.entries, stamp: res.stamp } }));
    }
    return res;
  } catch (err: any) {
    console.warn('syncCashOnHandOnly error:', err);
    return { success: false, message: err.message };
  }
}

export async function syncProjectsOnly(sheetId?: string) {
  try {
    const res = await fetchProjectsFromGoogleSheet(sheetId || CONTAINER_SPREADSHEET_ID);
    if (res.success && res.projects?.length > 0) {
      window.dispatchEvent(new CustomEvent('gate_projects_updated', { detail: res.projects }));
    }
    return res;
  } catch (err: any) {
    console.warn('syncProjectsOnly error:', err);
    return { success: false, message: err.message, projects: [] };
  }
}

export async function syncUsersOnly() {
  try {
    const res = await fetchUsersFromGoogleSheet();
    if (res.success && res.users?.length > 0) {
      window.dispatchEvent(new CustomEvent('gate_users_updated', { detail: res.users }));
    }
    return res;
  } catch (err: any) {
    console.warn('syncUsersOnly error:', err);
    return { success: false, message: err.message, users: [] };
  }
}

export async function syncTransactionsOnly(token?: string | null, sheetId?: string, force = true) {
  // v3.15.7 FIX-1: stamp captured when the sync STARTS. The reconciler in
  // App.tsx compares this stamp against the stamp of whatever it already
  // applied; a late response from an older fetch (smaller stamp) is dropped
  // instead of clobbering fresher data.
  const syncStamp = Date.now();
  try {
    if (force) {
      clearSheetInspectionCache();
    }
    const targetSheetId = sheetId || CONTAINER_SPREADSHEET_ID;
    const report = await inspectLiveGoogleSheet(token || null, targetSheetId, force);
    if (report.sampleTransactions && report.sampleTransactions.length > 0) {
      const merged = mergeSheetWithLocalPending(report.sampleTransactions);
      const normalized = normalizeProjectMonthlyVouchers(merged);
      saveTransactions(normalized);
      window.dispatchEvent(new CustomEvent('gate_transactions_updated', { detail: { items: normalized, stamp: syncStamp } }));
      return { success: true, count: normalized.length, transactions: normalized };
    }
    return { success: false, message: 'Tidak ada data transaksi baru.' };
  } catch (err: any) {
    console.warn('syncTransactionsOnly error:', err);
    return { success: false, message: err.message };
  }
}
