/**
 * IndexedDB-backed Persistent Attachment Storage
 * Stores uploaded receipts, invoices, and PDF notes locally on the device
 * so Approvers and Admins can preview attachments immediately without needing
 * external Google Drive permissions or waiting for background uploads.
 */

const DB_NAME = 'GateAttachmentDB_v1';
const STORE_NAME = 'attachments';
const DB_VERSION = 1;

export interface StoredAttachment {
  txId: string;
  voucherNo?: string;
  fileName: string;
  mimeType: string;
  size: number;
  dataUrl?: string; // base64 data URL for fast image/PDF display
  blob?: Blob;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function getDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is not supported in this environment'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = event => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'txId' });
        store.createIndex('voucherNo', 'voucherNo', { unique: false });
        store.createIndex('fileName', 'fileName', { unique: false });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });

  return dbPromise;
}

/**
 * Saves an attachment to IndexedDB
 */
export async function saveStoredAttachment(attachment: StoredAttachment): Promise<void> {
  try {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.put(attachment);
      req.onsuccess = () => {
        // Dispatch window event so listening preview components update reactively
        window.dispatchEvent(
          new CustomEvent('gate_attachment_saved', {
            detail: { txId: attachment.txId, voucherNo: attachment.voucherNo }
          })
        );
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('Failed to save attachment to IndexedDB:', err);
  }
}

/**
 * Gets an attachment by txId or voucherNo
 */
export async function getStoredAttachment(
  txIdOrVoucherNo: string
): Promise<StoredAttachment | null> {
  if (!txIdOrVoucherNo) return null;
  try {
    const db = await getDB();
    return new Promise((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);

      // Try primary key (txId) first
      const req = store.get(txIdOrVoucherNo);
      req.onsuccess = () => {
        if (req.result) {
          resolve(req.result);
          return;
        }

        // Try lookup by voucherNo index
        try {
          const index = store.index('voucherNo');
          const indexReq = index.get(txIdOrVoucherNo);
          indexReq.onsuccess = () => {
            resolve(indexReq.result || null);
          };
          indexReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Convert a File/Blob to a Base64 Data URL
 */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
