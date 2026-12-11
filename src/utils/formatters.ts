// Currency and number formatting utilities for GATE Petty Cash
// Enforces Indonesian Rupiah thousand separator using dot (.) e.g. Rp 1.500.000
import {
  isDemoViewerMaskActive,
  MASKED_NUMBER,
  MASKED_NUMBER_ASCII,
  MASKED_RUPIAH,
  MASKED_RUPIAH_ASCII
} from './demoViewerMask';

/**
 * Formats an integer number with Indonesian dot (.) thousand separator.
 * Guaranteed to use '.' regardless of browser/OS system locale.
 * Example: 1500000 -> "1.500.000", -50000 -> "-50.000", 0 -> "0"
 */
export function formatThousand(num: number): string {
  if (isNaN(num)) return '0';
  const cleanInt = Math.round(num);
  const isNegative = cleanInt < 0;
  const absStr = Math.abs(cleanInt).toString();
  const withDots = absStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return isNegative ? `-${withDots}` : withDots;
}

/**
 * Parses any currency string or number safely into an integer IDR number.
 * Correctly handles:
 * - "1.500.000" (Indonesian dot thousand separator) -> 1500000
 * - "1,500,000" (US comma thousand separator from Google Sheets) -> 1500000
 * - "1.500.000,00" (Indonesian thousand + decimal) -> 1500000
 * - "1,500,000.00" (US thousand + decimal) -> 1500000
 * - "150000" (raw string) -> 150000
 * - "Rp 150.000" -> 150000
 * - "Rp. 150.000" -> 150000
 * - "IDR 150000" -> 150000
 * - 150000 (number) -> 150000
 */
export function parseCurrency(val: any): number {
  if (typeof val === 'number') {
    if (isNaN(val)) return 0;
    return Math.round(val);
  }
  if (!val) return 0;

  let raw = String(val).trim();
  let isNegative = false;
  if (raw.startsWith('(') && raw.endsWith(')')) {
    isNegative = true;
    raw = raw.slice(1, -1).trim();
  } else if (raw.startsWith('-')) {
    isNegative = true;
    raw = raw.slice(1).trim();
  }

  const str = raw.replace(/^(Rp\.?|IDR)\s*/gi, '').trim();
  if (!str) return 0;

  let parsed = 0;

  // Handle strings with both dot and comma e.g. "1.500.000,00" or "1,500,000.00"
  if (str.includes('.') && str.includes(',')) {
    const lastDot = str.lastIndexOf('.');
    const lastComma = str.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Indonesian/European format: "1.500.000,00" -> dots are thousands, comma is decimal
      const clean = str.replace(/\./g, '').replace(',', '.');
      const num = parseFloat(clean);
      parsed = isNaN(num) ? 0 : Math.round(num);
    } else {
      // US format: "1,500,000.00" -> commas are thousands, dot is decimal
      const clean = str.replace(/,/g, '');
      const num = parseFloat(clean);
      parsed = isNaN(num) ? 0 : Math.round(num);
    }
  } else if (str.includes('.')) {
    // Handle strings with only dots e.g. "1.500.000" or "150.000" or "150000.00"
    const parts = str.split('.');
    if (parts.length > 2) {
      parsed = Number(parts.join('')) || 0;
    } else if (parts[1].length === 3) {
      parsed = Number(parts.join('')) || 0;
    } else if (parts[1].length === 1 || parts[1].length === 2) {
      const num = parseFloat(str);
      parsed = isNaN(num) ? 0 : Math.round(num);
    } else {
      parsed = Number(parts.join('')) || 0;
    }
  } else if (str.includes(',')) {
    // Handle strings with only commas e.g. "1,500,000" or "150,000" or "150000,00"
    const parts = str.split(',');
    if (parts.length > 2) {
      parsed = Number(parts.join('')) || 0;
    } else if (parts[1].length === 3) {
      parsed = Number(parts.join('')) || 0;
    } else if (parts[1].length === 1 || parts[1].length === 2) {
      const clean = parts.join('.');
      const num = parseFloat(clean);
      parsed = isNaN(num) ? 0 : Math.round(num);
    } else {
      parsed = Number(parts.join('')) || 0;
    }
  } else {
    // Pure digits string
    const cleanDigits = str.replace(/[^\d-]/g, '');
    const n = parseInt(cleanDigits, 10);
    parsed = isNaN(n) ? 0 : n;
  }

  return isNegative ? -Math.abs(parsed) : parsed;
}

/**
 * Formats a number to Indonesian Rupiah with thousand separator using dot (.)
 * Example: 1500000 -> "Rp 1.500.000"
 */
export function formatRupiah(
  val: number | string | undefined | null,
  options?: { showPrefix?: boolean; flow?: 'IN' | 'OUT'; asciiMask?: boolean; bypassMask?: boolean }
): string {
  if (!options?.bypassMask && isDemoViewerMaskActive()) {
    const numMask = options?.asciiMask ? MASKED_NUMBER_ASCII : MASKED_NUMBER;
    const rpMask = options?.asciiMask ? MASKED_RUPIAH_ASCII : MASKED_RUPIAH;
    if (options?.showPrefix === false) {
      return numMask;
    }
    if (options?.flow === 'IN') {
      return `+ ${rpMask}`;
    }
    return rpMask;
  }

  const num = parseCurrency(val);
  const prefix = options?.showPrefix === false ? '' : 'Rp ';
  const absFormatted = formatThousand(Math.abs(num));
  
  if (options?.flow === 'IN') {
    return `+ ${prefix}${absFormatted}`;
  } else if (options?.flow === 'OUT') {
    return `${prefix}${absFormatted}`;
  }
  if (num < 0) {
    return `-${prefix}${absFormatted}`;
  }
  return `${prefix}${absFormatted}`;
}

/**
 * Parses any date value safely, with strict support for Indonesian/European DD/MM/YYYY format.
 * Prevents JavaScript from erroneously parsing DD/MM/YYYY as American MM/DD/YYYY.
 * Example: "06/09/2026" or "06/09/26" is correctly parsed as 6 September 2026 (Sunday), NOT 9 June 2026 (Tuesday)!
 */
export function parseSheetDate(val: any): Date | null {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) return val;

  // Numeric serial from Google Sheets / Excel (e.g. 46271)
  if (typeof val === 'number' || (!isNaN(Number(val)) && !String(val).includes('-') && !String(val).includes('/') && !String(val).includes('.'))) {
    const num = Number(val);
    if (num > 30000 && num < 70000) {
      // Days since Dec 30, 1899 (Google Sheets serial)
      // Extract UTC date components to avoid client timezone offset shifts
      const utcDate = new Date((num - 25569) * 86400000);
      if (!isNaN(utcDate.getTime())) {
        return new Date(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate());
      }
    }
  }

  const str = String(val).trim();
  if (!str) return null;

  // 1. Google Visualization API format: Date(yyyy,m,d) or Date(yyyy,m,d,h,m,s)
  const gvizMatch = str.match(/^Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})/i);
  if (gvizMatch) {
    const y = parseInt(gvizMatch[1], 10);
    const m = parseInt(gvizMatch[2], 10);
    const d = parseInt(gvizMatch[3], 10);
    const res = new Date(y, m, d);
    if (!isNaN(res.getTime())) return res;
  }

  // 2. Match YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD with separators [/.- ]
  // e.g. "2026-10-09" -> Year: 2026, Month: 10, Day: 9
  const ymdMatch = str.match(/^(\d{4})[\/\-\.\s](\d{1,2})[\/\-\.\s](\d{1,2})(?:\s.*)?$/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10);
    const day = parseInt(ymdMatch[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day);
      if (!isNaN(d.getTime())) return d;
    }
  }

  // 3. Match DD/MM/YYYY or DD/MM/YY with separators [/.- ]
  // CRITICAL: (\d{4}|\d{2}) must match 4-digit year FIRST so 2026 is never truncated to 20!
  // e.g. "20/10/2026", "09/10/2026", "20/10/26", "20.10.2026", "20-10-2026"
  const dmyMatch = str.match(/^(\d{1,2})[\/\-\.\s](\d{1,2})[\/\-\.\s](\d{4}|\d{2})(?:\s.*)?$/);
  if (dmyMatch) {
    let day = parseInt(dmyMatch[1], 10);
    let month = parseInt(dmyMatch[2], 10);
    let year = parseInt(dmyMatch[3], 10);
    if (year < 100) {
      year = year < 50 ? 2000 + year : 1900 + year;
    }
    // Smart fallback if input was in MM/DD/YYYY format (e.g. 10/20/2026)
    if (month > 12 && day <= 12) {
      const temp = day;
      day = month;
      month = temp;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day);
      if (!isNaN(d.getTime())) return d;
    }
  }

  // 4. Fallback: Check if string has English/Indonesian month names like "06 Sep 2026" or "20-Oct-2026"
  const monthNames: Record<string, number> = {
    jan: 1, januari: 1, january: 1,
    feb: 2, februari: 2, february: 2,
    mar: 3, maret: 3, march: 3,
    apr: 4, april: 4,
    mei: 5, may: 5,
    jun: 6, juni: 6, june: 6,
    jul: 7, juli: 7, july: 7,
    agu: 8, ags: 8, agustus: 8, aug: 8, august: 8,
    sep: 9, september: 9,
    okt: 10, oktober: 10, oct: 10, october: 10,
    nov: 11, november: 11,
    des: 12, desember: 12, dec: 12, december: 12
  };
  const namedMatch = str.match(/^(\d{1,2})[\s\-]+([a-zA-Z]+)[\s\-]+(\d{4}|\d{2})/i);
  if (namedMatch) {
    const day = parseInt(namedMatch[1], 10);
    const mStr = namedMatch[2].toLowerCase();
    let year = parseInt(namedMatch[3], 10);
    if (year < 100) year = year < 50 ? 2000 + year : 1900 + year;
    const mNum = monthNames[mStr];
    if (mNum && day >= 1 && day <= 31) {
      const d = new Date(year, mNum - 1, day);
      if (!isNaN(d.getTime())) return d;
    }
  }

  // Fallback to standard Date parsing only if everything else fails
  const fallback = new Date(str);
  return isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Formats any date into English long date for Petty Cash Voucher
 * Guarantees DD/MM/YYYY is parsed correctly.
 * Example: "06/09/2026" -> "Sunday, September 6, 2026"
 */
export function formatVoucherDateEn(val: any, short = false): string {
  const d = parseSheetDate(val);
  if (!d) return String(val || '-');
  return d.toLocaleDateString('en-US', {
    weekday: short ? 'short' : 'long',
    year: 'numeric',
    month: short ? 'short' : 'long',
    day: 'numeric'
  });
}

/**
 * Formats any date into standard Indonesian format DD/MM/YYYY
 * Example: "2026-09-06" or Date -> "06/09/2026"
 */
export function formatToDmy(val: any): string {
  const d = parseSheetDate(val);
  if (!d) return String(val || '');
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Formats any date into standard HTML ISO format YYYY-MM-DD
 * Example: "06/09/2026" -> "2026-09-06"
 */
export function formatToYmd(val: any): string {
  const d = parseSheetDate(val);
  if (!d) return String(val || '');
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${year}-${month}-${day}`;
}

/**
 * Formats a number to Indonesian thousand separator without currency prefix
 * Example: 1500000 -> "1.500.000"
 */
export function formatNumberID(val: number | string | undefined | null): string {
  const num = parseCurrency(val);
  return formatThousand(num);
}

/**
 * Extracts a clean HTTP/HTTPS URL from raw spreadsheet input,
 * supporting =HYPERLINK("...", "..."), quoted URLs, or plain URLs.
 * Returns empty string if the value is not a valid web URL.
 */
function sanitizeHttpUrl(candidate: string): string {
  const trimmed = String(candidate || '').trim();
  if (!trimmed) return '';
  let toParse = trimmed;
  if (/^drive\.google\.com\//i.test(toParse)) {
    toParse = `https://${toParse}`;
  }
  try {
    const parsed = new URL(toParse);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

export function extractCleanUrl(val: string | null | undefined): string {
  if (!val) return '';
  const str = String(val).trim();
  // 1. Decode =HYPERLINK("URL", "Label") formula
  const formulaMatch = str.match(/=HYPERLINK\(\s*["']([^"']+)["']/i);
  if (formulaMatch) {
    const safe = sanitizeHttpUrl(formulaMatch[1]);
    if (safe) return safe;
  }
  // 2. Extract standard http/https link
  const httpMatch = str.match(/https?:\/\/[^\s"'<>]+/i);
  if (httpMatch) {
    const safe = sanitizeHttpUrl(httpMatch[0]);
    if (safe) return safe;
  }
  // 3. Check for bare drive.google.com/... path (strictly at start or whitespace boundary, never inside javascript: URLs)
  if (!/^\s*(javascript|data|vbscript):/i.test(str)) {
    const driveMatch = str.match(/(?:^|\s)(drive\.google\.com\/[^\s"'<>]+)/i);
    if (driveMatch) {
      const safe = sanitizeHttpUrl(driveMatch[1]);
      if (safe) return safe;
    }
  }
  // If not a valid http/https web URL, return empty string so unsafe schemes or relative paths are never rendered
  return '';
}

/**
 * Extracts the unique Google Drive file ID from any Google Drive URL
 * including /file/d/..., /file/u/0/d/..., /open?id=..., /uc?id=..., etc.
 */
export function extractDriveFileId(url: string | null | undefined): string | null {
  if (!url) return null;
  const clean = extractCleanUrl(url);
  const m1 = clean.match(/\/d\/([a-zA-Z0-9_-]{15,})/i);
  if (m1) return m1[1];
  const m2 = clean.match(/[?&]id=([a-zA-Z0-9_-]{15,})/i);
  if (m2) return m2[1];
  // If the string itself is a valid Google Drive File ID (25-50 alphanumeric characters without spaces)
  const trimmed = clean.trim();
  if (/^[a-zA-Z0-9_-]{25,50}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

/**
 * Converts a Google Drive share link into an embeddable preview URL
 * that can be displayed inside an <iframe> without security blocking.
 * Returns null if the URL is empty or invalid (preventing iframe from loading the host app).
 */
export function getEmbedPreviewUrl(url: string | null | undefined): string | null {
  const clean = extractCleanUrl(url);
  if (!clean || clean === '/' || clean === 'undefined' || clean === 'null') return null;
  const fileId = extractDriveFileId(clean);
  if (fileId) {
    return `https://drive.google.com/file/d/${fileId}/preview`;
  }
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return clean;
  }
  return null;
}

/**
 * Returns alternative Google Docs Viewer embed URL as a fallback.
 * Properly formats Google Drive files with direct download endpoint.
 */
export function getDocsViewerFallbackUrl(url: string | null | undefined): string | null {
  const clean = extractCleanUrl(url);
  if (!clean || clean === '/' || clean === 'undefined' || clean === 'null') return null;
  const fileId = extractDriveFileId(clean);
  if (fileId) {
    return `https://docs.google.com/viewer?embedded=true&url=${encodeURIComponent(`https://drive.google.com/uc?export=download&id=${fileId}`)}`;
  }
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return `https://docs.google.com/viewer?embedded=true&url=${encodeURIComponent(clean)}`;
  }
  return null;
}

