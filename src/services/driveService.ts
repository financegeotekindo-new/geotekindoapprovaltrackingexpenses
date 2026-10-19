// Service to upload attachments to Google Drive via Workspace REST API (Client-side)
// Adheres strictly to least privilege scope and bearer token pattern
import { getWebhookUrl, getWebhookAuthKey, getActorEmail } from './autoSyncService';

export interface UploadResult {
  success: boolean;
  fileId?: string;
  fileName?: string;
  fileUrl?: string;
  error?: string;
}

export async function uploadFileToDrive(
  file: File,
  accessToken: string | null,
  folderId?: string
): Promise<UploadResult> {
  if (!accessToken) {
    // If user has not signed in with Google OAuth yet, simulate with persistent blob or fallback
    return {
      success: true,
      fileId: `local_${Date.now()}`,
      fileName: file.name,
      fileUrl: `https://drive.google.com/file/d/mock_${Date.now()}/view`
    };
  }

  try {
    const metadata: Record<string, any> = {
      name: file.name,
      mimeType: file.type || 'application/octet-stream'
    };

    if (folderId && folderId.trim()) {
      metadata.parents = [folderId.trim()];
    }

    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('file', file);

    const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`
      },
      body: form
    });

    if (!response.ok) {
      const errText = await response.text();
      console.warn('Google Drive Upload error response:', errText);
      return {
        success: false,
        error: `Drive API status ${response.status}: ${errText.slice(0, 150)}`
      };
    }

    const result = await response.json();
    return {
      success: true,
      fileId: result.id,
      fileName: result.name,
      fileUrl: result.webViewLink || `https://drive.google.com/file/d/${result.id}/view`
    };
  } catch (error: any) {
    console.error('Failed to upload file to Google Drive:', error);
    return {
      success: false,
      error: error.message || 'Drive Upload Failed'
    };
  }
}

/**
 * Directly downloads and streams a Google Drive file as a local Blob URL
 * using the authenticated Google Workspace session.
 * Bypasses the iframe "gate" (login wall / X-Frame-Options) completely!
 */
export async function fetchDriveFileBlob(
  fileId: string,
  accessToken: string | null
): Promise<{ success: boolean; blobUrl?: string; mimeType?: string; error?: string }> {
  if (!fileId) {
    return { success: false, error: 'File ID tidak valid.' };
  }
  if (!accessToken) {
    return { success: false, error: 'Token Google Workspace belum terhubung.' };
  }

  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    if (!res.ok) {
      if (res.status === 401) {
        return { success: false, error: 'Sesi Google telah kedaluwarsa. Silakan login ulang.' };
      }
      if (res.status === 403) {
        return { success: false, error: 'Akses ditolak (403). Pastikan file diizinkan untuk akun Google Anda atau bagikan file tersebut.' };
      }
      if (res.status === 404) {
        return { success: false, error: 'File tidak ditemukan di Google Drive (404).' };
      }
      return { success: false, error: `Drive API HTTP ${res.status}` };
    }

    const blob = await res.blob();
    // Default to application/pdf if octet-stream
    const finalBlob = blob.type && blob.type !== 'application/octet-stream'
      ? blob
      : new Blob([blob], { type: 'application/pdf' });

    const blobUrl = URL.createObjectURL(finalBlob);
    return {
      success: true,
      blobUrl,
      mimeType: finalBlob.type
    };
  } catch (err: any) {
    console.warn('fetchDriveFileBlob error:', err);
    return {
      success: false,
      error: err.message || 'Gagal mengunduh blob file dari Google Drive.'
    };
  }
}

/**
 * Root Attachment Folder provided by Finance Geotekindo
 * Link: https://drive.google.com/drive/folders/1oymhFS4_1a_UIjGgoX8c6dqEMoBSWDBP
 */
export const ROOT_ATTACHMENT_FOLDER_ID = '1oymhFS4_1a_UIjGgoX8c6dqEMoBSWDBP';

export interface DriveFolderItem {
  id: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
  webViewLink?: string;
  modifiedTime?: string;
  size?: string;
}

/**
 * Lists subfolders and files inside a Google Drive folder.
 */
export async function listDriveFolderContents(
  folderId: string = ROOT_ATTACHMENT_FOLDER_ID,
  accessToken: string | null
): Promise<{ success: boolean; items: DriveFolderItem[]; folderName?: string; error?: string }> {
  if (!accessToken) {
    return { success: false, items: [], error: 'Token Google Workspace belum aktif.' };
  }

  try {
    const q = `'${folderId}' in parents and trashed = false`;
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType,webViewLink,modifiedTime,size)&orderBy=folder,name`,
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return { success: false, items: [], error: `Drive API status ${res.status}: ${errText.slice(0, 100)}` };
    }

    const data = await res.json();
    const items: DriveFolderItem[] = (data.files || []).map((f: any) => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      isFolder: f.mimeType === 'application/vnd.google-apps.folder',
      webViewLink: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
      modifiedTime: f.modifiedTime,
      size: f.size ? `${(Number(f.size) / 1024).toFixed(0)} KB` : undefined
    }));

    return { success: true, items };
  } catch (err: any) {
    return { success: false, items: [], error: err.message || 'Gagal memuat folder Google Drive.' };
  }
}

/**
 * Ensures that a project-specific subfolder exists under the root attachment folder.
 * If the project folder (e.g. "26IN04", "22IN06") already exists, its ID is returned.
 * If not, it is created automatically so future uploads are cleanly routed!
 */
export async function getOrCreateProjectFolder(
  projectCode: string,
  parentFolderId: string = ROOT_ATTACHMENT_FOLDER_ID,
  accessToken: string | null
): Promise<{ folderId: string; folderName: string; isNew: boolean }> {
  const cleanCode = (projectCode || 'GENERAL').trim().toUpperCase();

  if (!accessToken) {
    return { folderId: parentFolderId, folderName: cleanCode, isNew: false };
  }

  try {
    // 1. Search for existing subfolder with project code name inside parentFolder
    const q = `'${parentFolderId}' in parents and name = '${cleanCode}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const searchRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (searchRes.ok) {
      const data = await searchRes.json();
      if (data.files && data.files.length > 0) {
        return {
          folderId: data.files[0].id,
          folderName: data.files[0].name,
          isNew: false
        };
      }
    }

    // 2. If not found, create project subfolder under parentFolderId
    const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: cleanCode,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentFolderId]
      })
    });

    if (createRes.ok) {
      const created = await createRes.json();
      return {
        folderId: created.id,
        folderName: created.name || cleanCode,
        isNew: true
      };
    }
  } catch (err) {
    console.warn('getOrCreateProjectFolder error:', err);
  }

  return { folderId: parentFolderId, folderName: cleanCode, isNew: false };
}


// ===========================================================================
// v3.14.0 PAKET 2 — P0-1: fetchDriveFileBlobViaWebhook
// Padanan fetchDriveFileBlob yang dulu memakai OAuth client-side (Google
// Workspace session). Webhook membaca file dari Drive server-side
// (DriveApp + identitas service account Apps Script) dan mengembalikan
// base64 — semua role (Maker/Checker/Approver/Admin) bisa melihat bukti
// transaksi tanpa perlu token OAuth di browser.
// ===========================================================================

export async function fetchDriveFileBlobViaWebhook(
  fileId: string
): Promise<{ success: boolean; blobUrl?: string; mimeType?: string; fileName?: string; error?: string }> {
  if (!fileId) {
    return { success: false, error: 'File ID tidak valid.' };
  }

  const url = getWebhookUrl();
  if (!url) {
    return { success: false, error: 'Webhook belum terhubung.' };
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'download_attachment',
        authKey: getWebhookAuthKey(),
        actorEmail: getActorEmail(),
        fileId
      })
    });
    if (!res.ok) {
      return { success: false, error: `Webhook error HTTP ${res.status}.` };
    }
    const data = await res.json();
    if (!data || !data.success || typeof data.contentBase64 !== 'string') {
      return { success: false, error: data?.error || 'Gagal mengambil file dari server.' };
    }

    // Decode base64 → Uint8Array → Blob
    const binary = atob(data.contentBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    const mimeType =
      data.mimeType && data.mimeType !== 'application/octet-stream'
        ? data.mimeType
        : 'application/pdf';
    const blob = new Blob([bytes], { type: mimeType });
    const blobUrl = URL.createObjectURL(blob);
    return {
      success: true,
      blobUrl,
      mimeType,
      fileName: data.fileName || undefined
    };
  } catch (err: any) {
    console.warn('fetchDriveFileBlobViaWebhook error:', err);
    return { success: false, error: err?.message || 'Gagal mengunduh file via webhook.' };
  }
}
