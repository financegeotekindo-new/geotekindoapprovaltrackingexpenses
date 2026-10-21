import { getAccessToken } from './auth';
import { CONTAINER_SPREADSHEET_ID, fetchSheetWithRetry, fetchSheetRowsViaGviz } from './sheetInspector';
import { fetchSheetViaWebhook } from './webhookReadService';
import { parseCurrency } from '../utils/formatters';

export interface ProjectInfo {
  code: string;
  name: string;
  site: string;
  color: string;
  badge: string;
  border: string;
  initialBalance?: number;
  status?: 'ACTIVE' | 'INACTIVE';
}

const PROJECTS_STORAGE_KEY = 'gate_projects_metadata_v1';

// Default clean project list (minimal without fictional dummy traces)
export const DEFAULT_PROJECTS: ProjectInfo[] = [
  {
    code: '26IN04',
    name: 'Proyek 26IN04',
    site: 'Site Operasional 26IN04',
    color: '#00204A',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    border: 'border-blue-200',
    status: 'ACTIVE'
  },
  {
    code: '22IN06',
    name: 'Proyek 22IN06',
    site: 'Site Operasional 22IN06',
    color: '#0F9E8E',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    border: 'border-emerald-200',
    status: 'ACTIVE'
  }
];

export function getSavedProjects(): ProjectInfo[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return DEFAULT_PROJECTS;
}

export function saveProjectsLocally(projects: ProjectInfo[]) {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    window.dispatchEvent(new CustomEvent('gate_projects_updated', { detail: projects }));
  } catch (e) {
    console.error('Failed to save projects locally:', e);
  }
}

/**
 * Fetches real project definitions from Google Sheets tab 'Projects' or 'Project'.
 * Tab structure:
 * Column A: Project_Code (e.g. 26IN04)
 * Column B: Project_Name (e.g. KCIC Jakarta Bandung)
 * Column C: Site_Location (e.g. Halim - Karawang)
 * Column D: Initial_Balance (optional)
 * Column E: Status (ACTIVE / INACTIVE)
 */
/**
 * Helper to parse project rows (from Webhook, Sheets REST API, or Gviz)
 */
export function parseProjectRows(rows: string[][]): ProjectInfo[] {
  if (!rows || rows.length <= 1) return [];

  let headerIdx = 0;
  while (
    headerIdx < rows.length - 1 &&
    (rows[headerIdx] || []).filter(c => String(c || '').trim().length > 0).length < 2
  ) {
    headerIdx++;
  }

  const headerRow = (rows[headerIdx] || []).map(h => String(h || '').trim().toUpperCase());
  
  // Dynamically resolve column indices by header titles
  const findCol = (keywords: string[], fallback: number): number => {
    for (const kw of keywords) {
      const idx = headerRow.findIndex(h => h.includes(kw));
      if (idx !== -1) return idx;
    }
    return fallback;
  };

  const codeCol = findCol(['KODE', 'CODE', 'PROYEK_ID', 'PROJECT_ID', 'ID'], 0);
  const nameCol = findCol(['NAMA', 'NAME', 'DESKRIPSI', 'TITLE'], 1);
  const siteCol = findCol(['SITE', 'LOKASI', 'LOCATION', 'ALAMAT'], 2);
  const balanceCol = findCol(['SALDO', 'BALANCE', 'AWAL', 'INITIAL', 'AMOUNT'], 3);
  const statusCol = findCol(['STATUS', 'AKTIF', 'ACTIVE', 'KONDISI'], 4);

  const parsedProjects: ProjectInfo[] = [];
  const colors = ['#00204A', '#0F9E8E', '#2563EB', '#D97706', '#7C3AED', '#059669'];

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || !row[codeCol]) continue;

    const code = String(row[codeCol]).trim().toUpperCase();
    if (!code || code === 'CODE' || code === 'KODE') continue;

    const name = nameCol >= 0 && row[nameCol] ? String(row[nameCol]).trim() : `Proyek ${code}`;
    const site = siteCol >= 0 && row[siteCol] ? String(row[siteCol]).trim() : `Site ${code}`;
    const initialBalance = balanceCol >= 0 && row[balanceCol] ? parseCurrency(row[balanceCol]) : 0;
    const status = statusCol >= 0 && row[statusCol] && String(row[statusCol]).trim().toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    const color = colors[(i - 1) % colors.length];

    parsedProjects.push({
      code,
      name,
      site,
      color,
      badge: 'bg-slate-100 text-slate-700 border-slate-200',
      border: 'border-slate-200',
      initialBalance,
      status
    });
  }

  return parsedProjects;
}

/**
 * Fetches real project definitions from Google Sheets tab 'Projects' or 'Project'.
 * Resilient multi-tier strategy: Webhook -> Google Sheets REST v4 -> Gviz -> localStorage.
 */
export async function fetchProjectsFromGoogleSheet(customSpreadsheetId?: string): Promise<{
  success: boolean;
  projects: ProjectInfo[];
  message: string;
}> {
  const ssId = customSpreadsheetId || CONTAINER_SPREADSHEET_ID;

  // 1. Authenticated read via Webhook (preferred — fast, works on all devices without Google login prompt)
  try {
    const webhookRes = await fetchSheetViaWebhook('Projects');
    if (webhookRes && (webhookRes.headers?.length > 0 || webhookRes.rows?.length > 0)) {
      const allRows = [webhookRes.headers || [], ...(webhookRes.rows || [])];
      const parsed = parseProjectRows(allRows);
      if (parsed.length > 0) {
        saveProjectsLocally(parsed);
        return {
          success: true,
          projects: parsed,
          message: `Berhasil auto-sync ${parsed.length} proyek dari tab 'Projects' via Webhook.`
        };
      }
    }
  } catch (wErr) {
    console.warn('Webhook projects auto-sync notice:', wErr);
  }

  // 2. Authenticated read via Google Sheets v4 REST API (if token available)
  const token = await getAccessToken();
  if (token) {
    try {
      const metaRes = await fetchSheetWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${ssId}?fields=sheets.properties.title`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (metaRes.ok) {
        const metaData = await metaRes.json();
        const sheetTitles: string[] = (metaData.sheets || []).map(
          (s: any) => s.properties?.title || ''
        );

        const targetSheetTitle = sheetTitles.find(
          t => t.toLowerCase() === 'projects' || t.toLowerCase() === 'project'
        );

        if (targetSheetTitle) {
          const rangeRes = await fetchSheetWithRetry(
            `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/${targetSheetTitle}!A1:E100`,
            { headers: { Authorization: `Bearer ${token}` } }
          );

          if (rangeRes.ok) {
            const rangeData = await rangeRes.json();
            const rows: string[][] = rangeData.values || [];
            const parsed = parseProjectRows(rows);
            if (parsed.length > 0) {
              saveProjectsLocally(parsed);
              return {
                success: true,
                projects: parsed,
                message: `Berhasil memuat ${parsed.length} proyek dari tab '${targetSheetTitle}'.`
              };
            }
          }
        }
      }
    } catch (apiErr) {
      console.warn('Google Sheets v4 projects fetch notice:', apiErr);
    }
  }

  // 3. Fallback: Google Visualization API (Gviz zero-token mode for public/shared spreadsheet)
  try {
    const gvizRows = await fetchSheetRowsViaGviz(ssId, 'Projects');
    if (gvizRows && gvizRows.length > 1) {
      const parsed = parseProjectRows(gvizRows);
      if (parsed.length > 0) {
        saveProjectsLocally(parsed);
        return {
          success: true,
          projects: parsed,
          message: `Berhasil auto-sync ${parsed.length} proyek dari tab 'Projects' via Gviz.`
        };
      }
    }
  } catch (gvizErr) {
    console.warn('Gviz projects auto-sync notice:', gvizErr);
  }

  // 4. Fallback to saved local projects
  const saved = getSavedProjects();
  return {
    success: false,
    projects: saved,
    message: 'Menggunakan daftar proyek lokal tersimpan.'
  };
}

/**
 * Creates the 'Projects' tab in the Google Spreadsheet if it doesn't exist yet,
 * and seeds it with headers and default projects.
 */
export async function initializeProjectsSheet(customSpreadsheetId?: string): Promise<{
  success: boolean;
  message: string;
}> {
  const token = await getAccessToken();
  if (!token) {
    return { success: false, message: 'Google Sheets belum terhubung.' };
  }

  const ssId = customSpreadsheetId || CONTAINER_SPREADSHEET_ID;

  try {
    // Create sheet tab
    const addSheetRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${ssId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: {
                  title: 'Projects',
                  tabColor: { red: 0, green: 0.13, blue: 0.29 }
                }
              }
            }
          ]
        })
      }
    );

    // Write header & initial rows
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${ssId}/values/Projects!A1:E3?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          values: [
            ['Project_Code', 'Project_Name', 'Site_Location', 'Plafond_IDR', 'Status'],
            ['26IN04', 'Proyek 26IN04', 'Site Operasional 26IN04', '25000000', 'ACTIVE'],
            ['22IN06', 'Proyek 22IN06', 'Site Operasional 22IN06', '15000000', 'ACTIVE']
          ]
        })
      }
    );

    return { success: true, message: "Tab 'Projects' berhasil dibuat di Google Sheet Anda." };
  } catch (error: any) {
    return { success: false, message: error.message || 'Gagal membuat tab Projects di Google Sheet.' };
  }
}
