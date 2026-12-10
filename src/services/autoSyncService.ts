import { ROOT_ATTACHMENT_FOLDER_ID } from './driveService';
import { saveSharedWebhookUrl } from './auth';
import { Transaction } from '../types';
import { CONTAINER_SPREADSHEET_ID, fetchSheetWithRetry, fetchSheetViaGviz } from './sheetInspector';
import { fetchSheetViaWebhook } from './webhookReadService';
import { markTransactionsSynced, getPendingSyncTransactions, updateTransactionAttachment } from './transactionService';
import { getStoredAttachment } from './attachmentStorage';
import { formatToDmy } from '../utils/formatters';
// v3.14.4 (MUST-3): every WRITE request must carry the user's session token;
// the server rejects money actions without a valid one.
import { getSessionTokenForWebhook } from './sessionService';
// v3.17.13 (Batch C DL-02): all webhook POST sites funnel through this shared
// helper (previously 7 raw fetch sites in this file).
import { postWebhookJson } from './webhookClient';

import { CANONICAL_WEBHOOK_URL, getResolvedWebhookEndpoint, assertCanonicalWebhookUrl } from '../config/webhookConfig';

const SYNC_META_KEY = 'gate_auto_sync_metadata_v1';
const WEBHOOK_URL_KEY = 'gate_shared_drive_webhook_v1';
const WEBHOOK_AUTH_KEY = 'gate_shared_drive_authkey_v1';

export function getWebhookAuthKey(): string {
  try {
    const raw = localStorage.getItem(WEBHOOK_AUTH_KEY);
    if (raw && raw.trim().length > 0) return raw.trim();
  } catch {}
  return getResolvedWebhookEndpoint().authKey;
}

export function saveWebhookAuthKey(key: string) {
  try {
    const clean = (key || '').trim();
    if (clean) {
      localStorage.setItem(WEBHOOK_AUTH_KEY, clean);
    } else {
      localStorage.removeItem(WEBHOOK_AUTH_KEY);
    }
  } catch {}
}

// Email user yang sedang login (dari gate_active_user_v1). Dikirim sebagai
// `actorEmail` ke webhook; webhook-lah yang memvalidasi role secara server-side
// dari sheet Users (bukan mempercayai role yang dikirim client).
export function getActorEmail(): string {
  try {
    const raw = localStorage.getItem('gate_active_user_v1');
    if (!raw) return '';
    const u = JSON.parse(raw);
    return u && u.email ? String(u.email).trim() : '';
  } catch {
    return '';
  }
}

export function getWebhookUrl(): string {
  // v3.15.10 hardening (item 3): every consumer funnels through here, so the
  // canonical-prefix assertion at this single choke point guards ALL webhook
  // fetches app-wide against any stale / foreign URL regression.
  return assertCanonicalWebhookUrl(CANONICAL_WEBHOOK_URL);
}

export function saveWebhookUrl(_url?: string) {
  try {
    localStorage.removeItem(WEBHOOK_URL_KEY);
    saveSharedWebhookUrl('');
  } catch {}
}

export function getAutoSyncMetadata(): { lastSyncTime: string | null; syncedCount: number } {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { lastSyncTime: null, syncedCount: 0 };
}

export function saveAutoSyncMetadata(meta: { lastSyncTime: string | null; syncedCount: number }) {
  try {
    localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
  } catch {}
}

// v3.18.1: the full webhook.gs backend source is NO LONGER imported raw
// into the frontend (`webhook.gs?raw` shipped the whole server code inside
// the dist bundle — anyone opening the deployed app could read it). The
// Super Admin deploy flow now points at the repo file instead: copy
// webhook.gs from this site's code repository. The version the frontend
// displays already comes from src/config/version.ts.

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = reader.result as string;
      const base64 = res.split(',')[1] || res;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

let cachedDbHeaders: string[] | null = null;
let lastHeaderFetchTime = 0;

export async function getDbHeaders(token: string | null, ssId: string): Promise<string[]> {
  const now = Date.now();
  if (cachedDbHeaders && now - lastHeaderFetchTime < 60000) {
    return cachedDbHeaders;
  }
  if (token) {
    try {
      const res = await fetchSheetWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/db!1:1`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const data = await res.json();
        const headers = (data.values?.[0] || []).map((h: any) => String(h || '').trim());
        if (headers.length > 0) {
          cachedDbHeaders = headers;
          lastHeaderFetchTime = now;
          return headers;
        }
      }
    } catch (e) {
      console.warn('Failed to fetch db headers via v4 API, trying Gviz:', e);
    }
  }

  // v3.11.1: Try webhook read_sheet first (authenticated, RBAC-checked)
  try {
    const webhookData = await fetchSheetViaWebhook('db');
    if (webhookData && webhookData.headers.length > 0) {
      cachedDbHeaders = webhookData.headers;
      lastHeaderFetchTime = now;
      return cachedDbHeaders;
    }
  } catch (e) {
    console.warn('Failed to fetch db headers via webhook, trying Gviz:', e);
  }

  // Zero-token Gviz fallback for exact live headers from db tab
  try {
    const gviz = await fetchSheetViaGviz(ssId, 'db');
    if (gviz.rawRows.length > 0 && gviz.rawRows[0].length > 0) {
      cachedDbHeaders = gviz.rawRows[0];
      lastHeaderFetchTime = now;
      return cachedDbHeaders;
    }
  } catch (e) {
    console.warn('Failed to fetch db headers via Gviz:', e);
  }

  return cachedDbHeaders || [];
}

export function buildRowValuesFromHeaders(
  tx: Transaction,
  headerRow: string[],
  driveUrlStr?: string
): any[] {
  if (!headerRow || headerRow.length === 0) {
    return [
      formatToDmy(tx.txDate) || tx.txDate,
      tx.vendor,
      tx.costCode || 'Auto',
      tx.description,
      tx.receivedIdr || 0,
      tx.paidIdr || 0,
      tx.balance || 0,
      tx.voucherNo,
      tx.invNo || '',
      tx.attachmentIds || '',
      driveUrlStr || tx.attachmentUrls || '',
      tx.pic || '',
      tx.dept || '',
      tx.type || '',
      tx.noUrut || '',
      tx.approvalSm || '',
      tx.smApproveTime || '',
      tx.approvalPm || '',
      tx.pmApproveTime || '',
      tx.status,
      tx.createdBy || '',
      tx.projectCode || '26IN04',
      tx.txId,
      tx.flow,
      tx.simplifiedCategory || '',
      tx.wht || (tx.txId.endsWith('_WHT') ? tx.receivedIdr : 0),
      tx.ppn || (tx.txId.endsWith('_PPN') ? tx.paidIdr : 0)
    ];
  }

  const row = new Array(headerRow.length).fill('');
  const normalize = (s: string) => String(s || '').trim().toUpperCase().replace(/[\s\-_/.]+/g, '_');

  headerRow.forEach((h, idx) => {
    const norm = normalize(h);
    if (!norm) return;

    if (norm === 'DATE' || norm === 'TX_DATE' || norm === 'TANGGAL' || norm === 'TGL') {
      row[idx] = formatToDmy(tx.txDate) || tx.txDate;
    } else if (norm === 'FROM_TO' || norm === 'VENDOR' || norm === 'TO' || norm === 'DIBAYAR_KEPADA' || norm === 'PENERIMA' || norm === 'TOKO' || norm === 'REKANAN') {
      row[idx] = tx.vendor;
    } else if (norm === 'COST_CODE' || norm === 'KODE_AKUN' || norm === 'COA' || norm === 'AKUN' || norm === 'KODE_COA') {
      row[idx] = tx.costCode || 'Auto';
    } else if (norm === 'DESCRIPTION' || norm === 'URAIAN' || norm === 'KETERANGAN' || norm === 'DESC' || norm === 'KEPERLUAN') {
      row[idx] = tx.description;
    } else if (norm === 'RECEIVED_IDR' || norm === 'RECEIVED' || norm === 'MASUK' || norm === 'KAS_MASUK' || norm === 'PENERIMAAN' || norm === 'DEBET' || norm === 'DEBIT' || norm === 'TOPUP') {
      row[idx] = tx.receivedIdr || 0;
    } else if (norm === 'PAID_IDR' || norm === 'PAID' || norm === 'KELUAR' || norm === 'KAS_KELUAR' || norm === 'PENGELUARAN' || norm === 'KREDIT' || norm === 'NOMINAL' || norm === 'JUMLAH' || norm === 'AMOUNT' || norm === 'BIAYA') {
      row[idx] = tx.paidIdr || 0;
    } else if (norm === 'BALANCE' || norm === 'SALDO' || norm === 'SISA_SALDO' || norm === 'SISA') {
      row[idx] = tx.balance || 0;
    } else if (norm === 'VOUCHER_NO' || norm === 'VOUCHER' || norm === 'NO_VOUCHER' || norm === 'NOMOR_VOUCHER') {
      row[idx] = tx.voucherNo;
    } else if (norm === 'INV_NO' || norm === 'INVOICE' || norm === 'NO_NOTA' || norm === 'NOTA' || norm === 'NO_INVOICE') {
      row[idx] = tx.invNo || '';
    } else if (norm === 'ATTACHMENT_IDS' || norm === 'NAMA_FILE_NOTA' || norm === 'FILE_NOTA' || norm === 'BUKTI_NOTA' || norm === 'NOTA_FILE' || norm === 'FILE_NAME') {
      row[idx] = tx.attachmentIds || '';
    } else if (norm.includes('ATTACHMENT_URL') || norm.includes('PDF_LINK') || norm.includes('PDFLINK') || norm.includes('LINK_PDF') || norm.includes('LINK_NOTA') || norm.includes('DRIVE') || norm.includes('LAMPIRAN') || norm === 'KOLOM_AE' || norm === 'AE' || norm === 'BUKTI') {
      row[idx] = driveUrlStr || tx.attachmentUrls || '';
    } else if (norm === 'PIC' || norm === 'PENANGGUNG_JAWAB' || norm === 'PELAKSANA' || norm === 'NAMA') {
      row[idx] = tx.pic || '';
    } else if (norm === 'DEPT' || norm === 'DEPARTEMEN' || norm === 'DEPARTMENT' || norm === 'DIVISI' || norm === 'BAGIAN') {
      row[idx] = tx.dept || '';
    } else if (norm === 'TYPE' || norm === 'TIPE' || norm === 'JENIS') {
      row[idx] = tx.type || '';
    } else if (norm === 'NO_URUT' || norm === 'NO' || norm === 'URUT' || norm === 'URUTAN') {
      row[idx] = tx.noUrut || '';
    } else if (norm === 'APPROVAL_SM' || norm === 'SETUJU_SM' || norm === 'SM_APPROVAL' || norm === 'SITE_MANAGER') {
      row[idx] = tx.approvalSm || '';
    } else if (norm === 'SM_APPROVE_TIME' || norm === 'SM_APPROVED_AT' || norm === 'WAKTU_SM' || norm === 'SM_TIME' || norm === 'TGL_APPROVE_SM') {
      row[idx] = tx.smApproveTime || '';
    } else if (norm === 'APPROVAL_PM' || norm === 'SETUJU_PM' || norm === 'PM_APPROVAL' || norm === 'PROJECT_MANAGER') {
      row[idx] = tx.approvalPm || '';
    } else if (norm === 'PM_APPROVE_TIME' || norm === 'PM_APPROVED_AT' || norm === 'WAKTU_PM' || norm === 'PM_TIME' || norm === 'TGL_APPROVE_PM') {
      row[idx] = tx.pmApproveTime || '';
    } else if (norm === 'STATUS' || norm === 'STATUS_PERSETUJUAN' || norm === 'APPROVAL_STATUS') {
      row[idx] = tx.status;
    } else if (norm === 'CREATED_BY' || norm === 'PEMBUAT' || norm === 'INPUT_BY') {
      row[idx] = tx.createdBy || '';
    } else if (norm === 'PROJECT_SITE_ID' || norm === 'PROJECT_CODE' || norm === 'KODE_PROYEK' || norm === 'PROYEK' || norm === 'SITE') {
      row[idx] = tx.projectCode || '26IN04';
    } else if (norm === 'TX_ID' || norm === 'ID_TRANSAKSI' || norm === 'TRANSACTION_ID' || norm === 'TXID') {
      row[idx] = tx.txId;
    } else if (norm === 'FLOW' || norm === 'ARUS_KAS' || norm === 'ARUS' || norm === 'IN_OUT') {
      row[idx] = tx.flow;
    } else if (norm === 'WHT_NUMBER' || norm === 'WHT' || norm === 'POTONGAN_WHT' || norm === 'WHT_NO' || norm === 'NOMINAL_WHT' || norm === 'PPH' || norm === 'WHT_AMOUNT') {
      row[idx] = tx.wht || (tx.txId.endsWith('_WHT') ? tx.receivedIdr : 0);
    } else if (norm === 'PPN_NUMBER' || norm === 'PPN' || norm === 'VAT' || norm === 'PPN_NO' || norm === 'NOMINAL_PPN' || norm === 'PPN_AMOUNT' || norm === 'VAT_NUMBER') {
      row[idx] = tx.ppn || (tx.txId.endsWith('_PPN') ? tx.paidIdr : 0);
    } else if (norm === 'WHT_BASE' || norm === 'PPH_BASE' || norm === 'DPP_PPH' || norm === 'WHT_DPP' || norm === 'TAX_BASE_PPH') {
      // v3.17.16: optional PPh base; absent -> empty cell -> full-DPP behaviour
      row[idx] = (tx.whtBase && tx.whtBase > 0) ? tx.whtBase : '';
    } else if (norm === 'WHT_TAX_NAME' || norm === 'WHTTAXNAME' || norm === 'WHT_ARTICLE' || norm === 'PPH_NAME' || norm === 'TAX_NAME_PPH') {
      // v3.17.18: persisted WHT article name; empty cell -> print falls back
      // to detectWhtArticleName inference (legacy rows unchanged).
      row[idx] = tx.whtTaxName || '';
    } else if (norm.includes('CATEGORY') || norm.includes('KATEGORI') || norm.includes('KLASIFIKASI')) {
      row[idx] = tx.simplifiedCategory || '';
    }
  });

  return row;
}

/**
 * Tests Google Apps Script Webhook connection with a ping request.
 */
export async function testWebhookConnection(webhookUrl: string): Promise<{ success: boolean; message: string }> {
  const url = (webhookUrl || '').trim();
  if (!url) return { success: false, message: 'URL Webhook belum diisi.' };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ping' })
    });
    if (!res.ok) {
      return { success: false, message: `Server merespon dengan status HTTP ${res.status}` };
    }
    const data = await res.json();
    if (data.success) {
      return {
        success: true,
        message: `Terhubung! Spreadsheet: "${data.spreadsheetTitle}", Baris Data: ${data.lastRow}`
      };
    }
    return { success: false, message: data.error || 'Respon Webhook gagal.' };
  } catch (err: any) {
    // Fallback GET ping in case browser restricts POST redirection
    try {
      const getRes = await fetch(url + (url.includes('?') ? '&' : '?') + 'action=ping');
      if (getRes.ok) {
        const getData = await getRes.json();
        if (getData.success) {
          return {
            success: true,
            message: `Terhubung! Spreadsheet: "${getData.spreadsheetTitle}", Baris Data: ${getData.lastRow}`
          };
        }
      }
    } catch {}
    return { success: false, message: `Gagal menghubungi Webhook: ${err.message || 'CORS / Jaringan'}` };
  }
}

/**
 * Fetches all live transactions directly from Google Sheets via the Apps Script Webhook.
 * Allows zero-auth clients, freshly opened devices, and mobile field staff to read
 * transactions directly from Google Sheet as the single source of truth.
 */
export async function fetchTransactionsViaWebhook(
  customWebhookUrl?: string,
  // v3.17.2 Phase 2 (item 4): optional project scope forwarded to
  // `get_transactions`. Only a SPECIFIC code is sent — 'ALL'/empty adds no
  // parameter at all, keeping the request byte-identical to v3.17.1.
  projectScope?: string
): Promise<{ success: boolean; transactions: Transaction[]; count: number; message: string }> {
  const url = (customWebhookUrl || getWebhookUrl() || '').trim();
  if (!url) {
    return { success: false, transactions: [], count: 0, message: 'URL Webhook belum dikonfigurasi.' };
  }
  // v3.15.10 hardening (item 3): assert immediately before fetch — this is the
  // only call site that may receive a URL from outside getWebhookUrl().
  assertCanonicalWebhookUrl(url);

  const scope = String(projectScope || '').trim().toUpperCase();
  const scoped = !!scope && scope !== 'ALL';

  // 1. Try GET request first
  try {
    const fetchUrl = `${url}${url.includes('?') ? '&' : '?'}action=get_transactions&authKey=${encodeURIComponent(getWebhookAuthKey())}${scoped ? `&projectScope=${encodeURIComponent(scope)}` : ''}`;
    const res = await fetch(fetchUrl);
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.transactions)) {
        return {
          success: true,
          transactions: data.transactions,
          count: data.transactions.length,
          message: `${data.transactions.length} transaksi dimuat langsung dari Google Sheet via Webhook.`
        };
      }
    }
  } catch (getErr) {
    console.warn('GET read via webhook notice, attempting POST fallback:', getErr);
  }

  // 2. Fallback POST request
  try {
    const postRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'get_transactions',
        authKey: getWebhookAuthKey(),
        // v3.17.2 Phase 2 (item 4): scope param only when a specific project
        // is selected — server-side W9 actor filtering applies regardless.
        ...(scoped ? { projectScope: scope } : {})
      })
    });
    if (postRes.ok) {
      const data = await postRes.json();
      if (data.success && Array.isArray(data.transactions)) {
        return {
          success: true,
          transactions: data.transactions,
          count: data.transactions.length,
          message: `${data.transactions.length} transaksi dimuat langsung dari Google Sheet via Webhook.`
        };
      }
    }
  } catch (postErr: any) {
    return {
      success: false,
      transactions: [],
      count: 0,
      message: postErr?.message || 'Gagal mengambil data dari Webhook.'
    };
  }

  return { success: false, transactions: [], count: 0, message: 'Gagal memuat transaksi dari Webhook.' };
}

/**
 * Automatically syncs transactions to Google Drive & Sheets:
 * PRIORITY 1: Google Apps Script Webhook (Zero Auth for all users, permanent, never expires)
 * FALLBACK: Safely queued in Cloud Firestore without showing errors to Maker.
 */
export async function autoSyncTransactionToWorkspace(
  txOrTxs: Transaction | Transaction[],
  attachments?: { name: string; blob?: Blob }[],
  customFolderId?: string
): Promise<{
  success: boolean;
  uploadedUrls: string[];
  sheetAppended: boolean;
  message: string;
}> {
  const txList = Array.isArray(txOrTxs) ? txOrTxs : [txOrTxs];
  if (txList.length === 0) {
    return { success: true, uploadedUrls: [], sheetAppended: true, message: 'Tidak ada transaksi untuk disinkronkan.' };
  }

  const primaryTx = txList[0];
  const uploadedUrls: string[] = [];
  const parentFolder = customFolderId || ROOT_ATTACHMENT_FOLDER_ID;
  const webhookUrl = getWebhookUrl();

  // ==========================================
  // PATH A: GOOGLE APPS SCRIPT WEBHOOK (ZERO AUTH)
  // ==========================================
  if (webhookUrl) {
    const actorEmail = getActorEmail();
    const sessionToken = getSessionTokenForWebhook();
    if (!actorEmail || !sessionToken) {
      return {
        success: false,
        uploadedUrls,
        sheetAppended: false,
        message: 'Sesi login server belum aktif. Silakan keluar lalu login kembali saat online, kemudian klik Kirim Ulang ke Sheet.'
      };
    }
    try {
      // 1. Upload Attachments via Webhook in parallel (v3.17.9 speedup)
      if (attachments && attachments.length > 0) {
        const uploadResults = await Promise.all(
          attachments.map(async (item) => {
            if (!item.blob) return null;
            try {
              const base64Data = await blobToBase64(item.blob);
              const upRes = await postWebhookJson(webhookUrl, {
                action: 'upload_attachment',
                authKey: getWebhookAuthKey(),
                actorEmail: getActorEmail(),
                sessionToken: getSessionTokenForWebhook(), // v3.14.4 (MUST-3)
                folderId: parentFolder,
                projectCode: primaryTx.projectCode || '26IN04',
                fileName: item.name,
                mimeType: item.name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
                base64Data
              });
              if (upRes.ok) {
                const upData = await upRes.json();
                if (upData.success && upData.fileUrl) {
                  return String(upData.fileUrl);
                }
              }
            } catch (upErr) {
              console.warn('Webhook attachment upload notice:', upErr);
            }
            return null;
          })
        );
        for (const url of uploadResults) {
          if (url) uploadedUrls.push(url);
        }
      }

      // 2. Append rows to Google Sheet via Webhook (with Idempotency Key)
      const dbHeaders = await getDbHeaders(null, CONTAINER_SPREADSHEET_ID);
      const driveUrlStr = uploadedUrls.join(', ');
      const rowsValues = txList.map(t => buildRowValuesFromHeaders(t, dbHeaders, driveUrlStr));

      const appendRes = await postWebhookJson(webhookUrl, {
        action: 'batch_append',
        authKey: getWebhookAuthKey(),
        actorEmail: getActorEmail(),
        sessionToken: getSessionTokenForWebhook(), // v3.14.4 (MUST-3)
        ...(CONTAINER_SPREADSHEET_ID ? { spreadsheetId: CONTAINER_SPREADSHEET_ID } : {}),
        idempotencyKey: primaryTx.txId,
        rows: rowsValues,
        transactions: txList.map(t => ({
          ...t,
          attachmentUrls: driveUrlStr || t.attachmentUrls || ''
        }))
      });

      if (appendRes.ok) {
        const appData = await appendRes.json();
        if (appData.success) {
          markTransactionsSynced(txList.map(t => t.txId));
          const currentMeta = getAutoSyncMetadata();
          saveAutoSyncMetadata({
            lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            syncedCount: currentMeta.syncedCount + txList.length
          });
          return {
            success: true,
            uploadedUrls,
            sheetAppended: true,
            message: `${txList.length} transaksi otomatis tersinkronisasi via Google Workspace Webhook!`
          };
        }
        // v3.14.4 (MUST-3): the server was REACHED and explicitly REJECTED the
        // write (e.g. session expired or no permission). Do NOT pretend the
        // transaction was saved — show the real error so the user can fix it
        // (usually by logging in again). The Firestore fallback below remains
        // only for pure NETWORK failures.
        if (appData && appData.error) {
          return {
            success: false,
            uploadedUrls,
            sheetAppended: false,
            message: String(appData.error)
          };
        }
        return {
          success: false,
          uploadedUrls,
          sheetAppended: false,
          message: 'Server webhook menolak penyimpanan tanpa rincian error.'
        };
      }
      return {
        success: false,
        uploadedUrls,
        sheetAppended: false,
        message: `Server webhook mengembalikan HTTP ${appendRes.status}.`
      };
    } catch (whErr: any) {
      console.warn('Webhook auto-sync error, falling back to REST/Cloud:', whErr);
      return {
        success: false,
        uploadedUrls,
        sheetAppended: false,
        message: whErr?.message ? `Gagal terhubung ke webhook: ${whErr.message}` : 'Gagal terhubung ke server webhook (periksa koneksi internet).'
      };
    }
  }

  // ==========================================
  // PATH C: SEAMLESS CLOUD FIRESTORE FALLBACK
  // ==========================================
  // Never fail or demand OAuth from Maker! The transaction is safely in Cloud Firestore.
  return {
    success: true,
    uploadedUrls,
    sheetAppended: false,
    message: 'Transaksi tersimpan aman di Cloud Database dan diteruskan ke akun Approver.'
  };
}

/**
 * Pushes pending local transactions to Google Sheets via Webhook.
 */
export async function pushPendingTransactionsToSheets(
  token?: string | null,
  customSpreadsheetId?: string
): Promise<{
  success: boolean;
  pushedCount: number;
  failedCount?: number;
  message: string;
  sessionMissing?: boolean;
}> {
  const pending = getPendingSyncTransactions();
  if (pending.length === 0) {
    return { success: true, pushedCount: 0, failedCount: 0, message: 'Tidak ada transaksi offline yang menunggu sinkronisasi.' };
  }

  const actorEmail = getActorEmail();
  const sessionToken = getSessionTokenForWebhook();
  if (!actorEmail || !sessionToken) {
    return {
      success: false,
      pushedCount: 0,
      failedCount: pending.length,
      sessionMissing: true,
      message: 'Sesi login server belum aktif. Silakan klik Keluar lalu login kembali saat online, kemudian klik Kirim Ulang ke Sheet.'
    };
  }

  const webhookUrl = getWebhookUrl();
  const ssId = (customSpreadsheetId || CONTAINER_SPREADSHEET_ID || '').trim();

  // 1. Try Webhook first
  if (webhookUrl) {
    try {
      // Best-effort upload lampiran offline dari IndexedDB bila transaksi induk belum punya URL Drive
      const preparedPending: Transaction[] = await Promise.all(
        pending.map(async (tx) => {
          const isChild = /_(PPN|WHT|BC)$/.test(tx.txId);
          const isDeleted = String(tx.status || '').trim().toUpperCase() === 'DELETED';
          if (isChild || isDeleted || (tx.attachmentUrls && tx.attachmentUrls.trim().length > 0)) {
            return tx;
          }
          try {
            const stored = await getStoredAttachment(tx.txId);
            const blobToUpload = stored?.blob;
            if (blobToUpload && blobToUpload.size > 0) {
              const base64Data = await blobToBase64(blobToUpload);
              const upRes = await postWebhookJson(webhookUrl, {
                action: 'upload_attachment',
                authKey: getWebhookAuthKey(),
                actorEmail,
                sessionToken,
                ...(ssId ? { spreadsheetId: ssId } : {}),
                folderId: ROOT_ATTACHMENT_FOLDER_ID,
                projectCode: tx.projectCode || '26IN04',
                fileName: stored.fileName || tx.attachmentIds || `${tx.voucherNo || tx.txId}_NOTA.pdf`,
                mimeType: stored.mimeType || 'application/pdf',
                base64Data
              });
              if (upRes.ok) {
                const upData = await upRes.json();
                if (upData && upData.success && upData.fileUrl) {
                  const uploadedUrl = String(upData.fileUrl);
                  updateTransactionAttachment(tx.txId, uploadedUrl, tx.attachmentIds || stored.fileName);
                  return { ...tx, attachmentUrls: uploadedUrl };
                }
              }
            }
          } catch (attErr) {
            console.warn('Pending attachment recovery notice:', attErr);
          }
          return tx;
        })
      );

      // Group pending rows by parent transaction ID so parent + child (_PPN, _WHT, _BC) stay atomic
      const groupsMap = new Map<string, Transaction[]>();
      for (const tx of preparedPending) {
        const baseId = tx.txId.replace(/_(PPN|WHT|BC)$/, '');
        const list = groupsMap.get(baseId) || [];
        list.push(tx);
        groupsMap.set(baseId, list);
      }

      const deleteGroups: { baseId: string; rows: Transaction[] }[] = [];
      const approvalUpdateGroups: { baseId: string; parent: Transaction; rows: Transaction[] }[] = [];
      const appendGroups: Transaction[][] = [];

      let actorRole = '';
      try {
        const rawUser = localStorage.getItem('gate_active_user_v1');
        if (rawUser) {
          const parsedUser = JSON.parse(rawUser);
          actorRole = String(parsedUser?.role || '').trim().toUpperCase();
        }
      } catch {}
      const isApproverOrAdmin =
        actorRole === 'ADMIN' ||
        actorRole === 'SITE_MANAGER' ||
        actorRole === 'APPROVER_L1' ||
        actorRole === 'PROJECT_MANAGER' ||
        actorRole === 'APPROVER_L2';

      const APPROVAL_UPDATE_STATUSES = new Set([
        'PENDING_PM',
        'APPROVED',
        'REJECT_SM',
        'REJECT_PM',
        'REIMBURSED',
        'PAID'
      ]);

      for (const [baseId, rows] of groupsMap.entries()) {
        const parent = rows.find(r => r.txId === baseId) || rows[0];
        const normStatus = String(parent.status || '').trim().toUpperCase();
        const isInflowTopup =
          parent.flow === 'IN' ||
          String(parent.type || '').trim().toUpperCase() === 'TOPUP' ||
          baseId.startsWith('TOPUP_');

        if (normStatus === 'DELETED') {
          deleteGroups.push({ baseId, rows });
        } else if (isApproverOrAdmin && !isInflowTopup && APPROVAL_UPDATE_STATUSES.has(normStatus)) {
          approvalUpdateGroups.push({ baseId, parent, rows });
        } else {
          appendGroups.push(rows);
        }
      }

      let totalPushed = 0;
      let failedGroups = 0;
      let lastErr = '';
      let sessionDenied = false;

      // 1a. Push pending soft-deletions via delete_transaction (never via batch_append!)
      for (const dg of deleteGroups) {
        try {
          const delRes = await postWebhookJson(webhookUrl, {
            action: 'delete_transaction',
            authKey: getWebhookAuthKey(),
            actorEmail,
            sessionToken,
            ...(ssId ? { spreadsheetId: ssId } : {}),
            txId: dg.baseId
          });
          if (delRes.ok) {
            const delData = await delRes.json();
            if (delData && delData.success) {
              markTransactionsSynced(dg.rows.map(t => t.txId));
              totalPushed += dg.rows.length;
              continue;
            }
            if (delData?.sessionDenied) {
              sessionDenied = true;
              lastErr = String(delData.error || 'Sesi login tidak valid.');
              failedGroups++;
              break;
            }
            lastErr = String(delData?.error || 'Gagal menghapus transaksi di Spreadsheet.');
          } else {
            lastErr = `Server webhook mengembalikan HTTP ${delRes.status}.`;
          }
        } catch (delErr: any) {
          lastErr = delErr?.message || 'Gagal menghubungi server webhook saat menghapus transaksi.';
        }
        failedGroups++;
      }

      // 1b. Push pending approvals/rejections via update_transaction (preserves state machine + Feishu notify)
      if (!sessionDenied) {
        for (const ag of approvalUpdateGroups) {
          const p = ag.parent;
          const updatesPayload: Record<string, any> = {
            status: p.status,
            ...(p.approvalSm !== undefined ? { approvalSm: p.approvalSm } : {}),
            ...(p.smApproveTime !== undefined ? { smApproveTime: p.smApproveTime } : {}),
            ...(p.approvalPm !== undefined ? { approvalPm: p.approvalPm } : {}),
            ...(p.pmApproveTime !== undefined ? { pmApproveTime: p.pmApproveTime } : {}),
            ...(p.voucherNo ? { voucherNo: p.voucherNo, VOUCHER_NO: p.voucherNo } : {}),
            ...(p.rejectReason !== undefined ? { rejectReason: p.rejectReason } : {}),
            ...(p.attachmentUrls ? { attachmentUrls: p.attachmentUrls, ATTACHMENT_URLS: p.attachmentUrls } : {}),
            ...(p.attachmentIds ? { attachmentIds: p.attachmentIds, ATTACHMENT_IDS: p.attachmentIds } : {})
          };
          try {
            const updRes = await postWebhookJson(webhookUrl, {
              action: 'update_transaction',
              authKey: getWebhookAuthKey(),
              actorEmail,
              sessionToken,
              ...(ssId ? { spreadsheetId: ssId } : {}),
              txId: ag.baseId,
              updates: updatesPayload
            });
            if (updRes.ok) {
              const updData = await updRes.json();
              if (updData && updData.success) {
                markTransactionsSynced(ag.rows.map(t => t.txId));
                totalPushed += ag.rows.length;
                continue;
              }
              if (updData?.sessionDenied) {
                sessionDenied = true;
                lastErr = String(updData.error || 'Sesi login tidak valid.');
                failedGroups++;
                break;
              }
              const errMsg = String(updData?.error || updData?.message || '');
              // If the transaction was never appended to the sheet yet, fall back to batch_append
              if (/not found|tidak ditemukan/i.test(errMsg)) {
                appendGroups.push(ag.rows);
                continue;
              }
              lastErr = errMsg || 'Server webhook menolak pembaruan status transaksi.';
            } else {
              lastErr = `Server webhook mengembalikan HTTP ${updRes.status}.`;
            }
          } catch (updErr: any) {
            lastErr = updErr?.message || 'Gagal menghubungi server webhook saat memperbarui status.';
          }
          failedGroups++;
        }
      }

      // 1c. Push new transactions / pending edits / inflows via batch_append
      if (!sessionDenied && appendGroups.length > 0) {
        const dbHeaders = await getDbHeaders(null, ssId);
        const sendBatch = async (txsToSend: Transaction[], keySuffix: string) => {
          const rowsValues = txsToSend.map(tx => buildRowValuesFromHeaders(tx, dbHeaders));
          return postWebhookJson(webhookUrl, {
            action: 'batch_append',
            authKey: getWebhookAuthKey(),
            actorEmail,
            sessionToken,
            ...(ssId ? { spreadsheetId: ssId } : {}),
            idempotencyKey: 'BATCH_' + Date.now() + '_' + txsToSend.length + '_' + keySuffix,
            rows: rowsValues,
            transactions: txsToSend
          });
        };

        const flatAppendTxs = appendGroups.flat();
        const appendRes = await sendBatch(flatAppendTxs, 'ALL');

        if (appendRes.ok) {
          const data = await appendRes.json();
          if (data && data.success) {
            markTransactionsSynced(flatAppendTxs.map(t => t.txId));
            totalPushed += flatAppendTxs.length;
          } else if (data?.sessionDenied) {
            sessionDenied = true;
            lastErr = String(data.error || 'Sesi login tidak valid.');
            failedGroups += appendGroups.length;
          } else if (appendGroups.length > 1 && !data?.rateLimited) {
            // Split per transaction group (parent + child tax rows) so a single locked/out-of-scope/invalid
            // row never blocks the rest of the local queue from being written to Google Sheets.
            let lastGroupErr = String(data?.error || 'Sebagian baris ditolak server.');
            for (let g = 0; g < appendGroups.length; g++) {
              const grp = appendGroups[g];
              try {
                const gRes = await sendBatch(grp, `G${g}`);
                if (gRes.ok) {
                  const gData = await gRes.json();
                  if (gData && gData.success) {
                    markTransactionsSynced(grp.map(t => t.txId));
                    totalPushed += grp.length;
                    continue;
                  }
                  if (gData?.sessionDenied) {
                    sessionDenied = true;
                    lastGroupErr = String(gData.error || lastGroupErr);
                    failedGroups += appendGroups.length - g;
                    break;
                  }
                  if (gData && gData.error) lastGroupErr = String(gData.error);
                } else {
                  lastGroupErr = `Server webhook mengembalikan HTTP ${gRes.status}.`;
                }
              } catch (gErr: any) {
                if (gErr?.message) lastGroupErr = String(gErr.message);
              }
              failedGroups++;
            }
            lastErr = lastGroupErr;
          } else {
            lastErr = String(data?.error || 'Server webhook menolak sinkronisasi antrean.');
            failedGroups += appendGroups.length;
          }
        } else {
          lastErr = `Server webhook mengembalikan HTTP ${appendRes.status}.`;
          failedGroups += appendGroups.length;
        }
      }

      if (totalPushed > 0) {
        const currentMeta = getAutoSyncMetadata();
        saveAutoSyncMetadata({
          lastSyncTime: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          syncedCount: currentMeta.syncedCount + totalPushed
        });
        return {
          success: true,
          pushedCount: totalPushed,
          failedCount: failedGroups,
          sessionMissing: sessionDenied || undefined,
          message:
            failedGroups > 0
              ? `${totalPushed} baris berhasil disinkronkan ke Sheet (${failedGroups} transaksi dilewati: ${lastErr}).`
              : `${totalPushed} transaksi berhasil disinkronkan ke Google Sheet melalui Webhook!`
        };
      }

      return {
        success: false,
        pushedCount: 0,
        failedCount: failedGroups || pending.length,
        sessionMissing: sessionDenied || undefined,
        message: lastErr || 'Server webhook menolak sinkronisasi antrean.'
      };
    } catch (e: any) {
      console.warn('Pending sync via webhook notice:', e);
      return {
        success: false,
        pushedCount: 0,
        failedCount: pending.length,
        message: e?.message || 'Gagal terhubung ke server webhook.'
      };
    }
  }

  return {
    success: false,
    pushedCount: 0,
    failedCount: pending.length,
    message: 'Data tersimpan di Cloud Database. Hubungkan Google Workspace di akun Super Admin untuk sinkronisasi instan ke Spreadsheet.'
  };
}

/**
 * Uploads attachment files for an existing transaction via Google Apps Script Webhook.
 */
export async function uploadAttachmentsForTransaction(
  tx: Transaction,
  attachments: { name: string; blob?: Blob }[],
  customFolderId?: string
): Promise<{
  success: boolean;
  uploadedUrls: string[];
  message: string;
}> {
  const uploadedUrls: string[] = [];
  if (!attachments || attachments.length === 0) {
    return { success: true, uploadedUrls: [], message: 'Tidak ada file baru untuk diunggah.' };
  }

  const webhookUrl = getWebhookUrl();
  if (!webhookUrl) {
    return { success: false, uploadedUrls: [], message: 'URL Webhook belum dikonfigurasi.' };
  }

  const parentFolder = customFolderId || ROOT_ATTACHMENT_FOLDER_ID;
  for (const item of attachments) {
    if (item.blob) {
      try {
        const base64Data = await blobToBase64(item.blob);
        const upRes = await postWebhookJson(webhookUrl, {
          action: 'upload_attachment',
          authKey: getWebhookAuthKey(),
          actorEmail: getActorEmail(),
          sessionToken: getSessionTokenForWebhook(),
          folderId: parentFolder,
          projectCode: tx.projectCode || '26IN04',
          fileName: item.name,
          mimeType: item.blob.type || (item.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
          base64Data
        });
        if (upRes.ok) {
          const upData = await upRes.json();
          if (upData.success && upData.fileUrl) {
            uploadedUrls.push(upData.fileUrl);
          }
        }
      } catch (upErr) {
        console.warn('Webhook attachment upload notice:', upErr);
      }
    }
  }

  return {
    success: uploadedUrls.length > 0,
    uploadedUrls,
    message: uploadedUrls.length > 0
      ? `${uploadedUrls.length} file nota berhasil diunggah ke Google Drive.`
      : 'File nota tersimpan di perangkat lokal.'
  };
}

/**
 * Syncs transaction updates (approval status, edits, attachments, etc.) back to Google Sheets.
 */
export async function syncApprovalStatusToWorkspace(
  txId: string,
  updates: Record<string, any>,
  token?: string | null,
  customSpreadsheetId?: string
): Promise<{ success: boolean; message: string; sessionMissing?: boolean }> {
  const webhookUrl = getWebhookUrl();
  if (webhookUrl) {
    const actorEmail = getActorEmail();
    const sessionToken = getSessionTokenForWebhook();
    if (!actorEmail || !sessionToken) {
      return {
        success: false,
        sessionMissing: true,
        message: 'Sesi login server belum aktif. Silakan Login Ulang saat online lalu klik Sync.'
      };
    }
    const ssId = (customSpreadsheetId || CONTAINER_SPREADSHEET_ID || '').trim();
    try {
      const normalizedUpdates: Record<string, any> = { ...updates };
      if (updates.attachmentUrls !== undefined) normalizedUpdates.ATTACHMENT_URLS = updates.attachmentUrls;
      if (updates.attachmentIds !== undefined) normalizedUpdates.ATTACHMENT_IDS = updates.attachmentIds;
      if (updates.txDate !== undefined) normalizedUpdates.DATE = formatToDmy(updates.txDate) || updates.txDate;
      if (updates.vendor !== undefined) normalizedUpdates.VENDOR = updates.vendor;
      if (updates.description !== undefined) normalizedUpdates.DESCRIPTION = updates.description;
      if (updates.invNo !== undefined) normalizedUpdates.INV_NO = updates.invNo;
      if (updates.simplifiedCategory !== undefined) normalizedUpdates.SIMPLIFIED_CATEGORY = updates.simplifiedCategory;
      if (updates.pic !== undefined) normalizedUpdates.PIC = updates.pic;
      if (updates.dept !== undefined) normalizedUpdates.DEPT = updates.dept;
      if (updates.paidIdr !== undefined) normalizedUpdates.PAID_IDR = updates.paidIdr;
      if (updates.receivedIdr !== undefined) normalizedUpdates.RECEIVED_IDR = updates.receivedIdr;
      if (updates.ppn !== undefined) normalizedUpdates.PPN = updates.ppn;
      if (updates.wht !== undefined) normalizedUpdates.WHT = updates.wht;
      // v3.17.18: persisted WHT article name travels as WHT_TAX_NAME (matches
      // the sheet column). Empty string clears the column back to inference.
      if (updates.whtTaxName !== undefined) normalizedUpdates.WHT_TAX_NAME = String(updates.whtTaxName || '');
      // v3.17.16: PPh base travels as WHT_BASE (matches the sheet column);
      // cleared base travels as '' so the server recalc falls back to full DPP.
      if (updates.whtBase !== undefined) normalizedUpdates.WHT_BASE = (Number(updates.whtBase) > 0 ? Number(updates.whtBase) : '');
      if (updates.costCode !== undefined) normalizedUpdates.COST_CODE = updates.costCode;
      if (updates.voucherNo !== undefined) normalizedUpdates.VOUCHER_NO = updates.voucherNo;
      if (updates.projectCode !== undefined) {
        normalizedUpdates.PROJECT_CODE = updates.projectCode;
        normalizedUpdates.PROJECT_SITE_ID = updates.projectCode;
      }
      if (updates.flow !== undefined) normalizedUpdates.FLOW = updates.flow;

      const res = await postWebhookJson(webhookUrl, {
        action: 'update_transaction',
        authKey: getWebhookAuthKey(),
        actorEmail,
        sessionToken, // v3.14.4 (MUST-3)
        ...(ssId ? { spreadsheetId: ssId } : {}),
        txId,
        updates: normalizedUpdates
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          return { success: true, message: 'Perubahan transaksi disinkronkan ke Spreadsheet.' };
        }
        // v3.14.4 (MUST-3): explicit server rejection (e.g. session expired,
        // not your turn to approve) — show the real error, don't pretend saved.
        if (data && (data.error || data.message)) {
          return {
            success: false,
            sessionMissing: Boolean(data.sessionDenied),
            message: String(data.error || data.message)
          };
        }
      }
      return { success: false, message: `Server webhook mengembalikan HTTP ${res.status}.` };
    } catch (e: any) {
      console.warn('Webhook update error:', e);
      return { success: false, message: e?.message || 'Gagal menghubungi server Webhook.' };
    }
  }
  return { success: false, message: 'URL Webhook belum dikonfigurasi.' };
}

/**
 * Batch updates unnumbered voucher rows in Google Sheets tab 'db' via Webhook.
 */
export async function batchFixVoucherNumbersViaWebhook(
  items: { txId: string; voucherNo: string }[]
): Promise<{ success: boolean; updatedRows: number; message: string; error?: string }> {
  const webhookUrl = getWebhookUrl();
  if (!webhookUrl) {
    return { success: false, updatedRows: 0, message: 'URL Webhook belum dikonfigurasi.' };
  }
  try {
    const res = await postWebhookJson(webhookUrl, {
      action: 'fix_voucher_numbers',
      authKey: getWebhookAuthKey(),
      actorEmail: getActorEmail(),
      sessionToken: getSessionTokenForWebhook(),
      items
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.success) {
        return {
          success: true,
          updatedRows: Number(data.updatedRows) || items.length,
          message: data.message || `${items.length} nomor voucher berhasil ditulis ke Google Sheets.`
        };
      }
      if (data && (data.error || data.message)) {
        return {
          success: false,
          updatedRows: 0,
          message: String(data.error || data.message),
          error: String(data.error || data.message)
        };
      }
    }
  } catch (e: any) {
    return { success: false, updatedRows: 0, message: e?.message || 'Gagal menghubungi Webhook.' };
  }
  return { success: false, updatedRows: 0, message: 'Gagal memperbarui nomor voucher via Webhook.' };
}

/**
 * Deletes transaction row from Google Sheets via Webhook.
 */
export async function deleteTransactionFromWorkspace(
  txId: string,
  customSpreadsheetId?: string
): Promise<{ success: boolean; message: string; sessionMissing?: boolean }> {
  const webhookUrl = getWebhookUrl();
  if (webhookUrl) {
    const actorEmail = getActorEmail();
    const sessionToken = getSessionTokenForWebhook();
    if (!actorEmail || !sessionToken) {
      return {
        success: false,
        sessionMissing: true,
        message: 'Sesi login server belum aktif. Silakan Login Ulang saat online lalu klik Sync.'
      };
    }
    const ssId = (customSpreadsheetId || CONTAINER_SPREADSHEET_ID || '').trim();
    try {
      const res = await postWebhookJson(webhookUrl, {
        action: 'delete_transaction',
        authKey: getWebhookAuthKey(),
        actorEmail,
        sessionToken, // v3.14.4 (MUST-3)
        ...(ssId ? { spreadsheetId: ssId } : {}),
        txId
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          return { success: true, message: 'Transaksi berhasil dihapus dari Google Sheet.' };
        }
        // v3.14.4 (MUST-3): explicit server rejection — show the real error.
        if (data && data.error) {
          return {
            success: false,
            sessionMissing: Boolean(data.sessionDenied),
            message: String(data.error)
          };
        }
      }
      return { success: false, message: `Server webhook mengembalikan HTTP ${res.status}.` };
    } catch (e: any) {
      console.warn('Webhook delete error:', e);
      return { success: false, message: e?.message || 'Gagal menghubungi server Webhook.' };
    }
  }
  return { success: false, message: 'URL Webhook belum dikonfigurasi.' };
}
