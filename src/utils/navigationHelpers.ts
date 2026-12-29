export type AppTab =
  | 'dashboard'
  | 'transaksi'
  | 'tambah'
  | 'approval'
  | 'cash_on_hand'
  | 'cetak'
  | 'laporan'
  | 'pengaturan'
  | 'sheet_inspect'
  | 'tanya_summary'
  | 'kelola_user'
  | 'setup_header'
  | 'projects'
  | 'signer_mgmt';

export type TxPageSizeOption = 25 | 50 | 100 | 'ALL';

const TAB_TO_SLUG: Record<AppTab, string> = {
  dashboard: 'dashboard',
  transaksi: 'transaksi',
  tambah: 'tambah',
  approval: 'approval',
  cash_on_hand: 'cash-on-hand',
  cetak: 'cetak',
  laporan: 'laporan',
  pengaturan: 'pengaturan',
  sheet_inspect: 'sheet-inspect',
  tanya_summary: 'tanya-summary',
  kelola_user: 'kelola-user',
  setup_header: 'setup-header',
  projects: 'projects',
  signer_mgmt: 'signer-mgmt',
};

const SLUG_TO_TAB: Record<string, AppTab> = {
  dashboard: 'dashboard',
  transaksi: 'transaksi',
  tambah: 'tambah',
  approval: 'approval',
  'cash-on-hand': 'cash_on_hand',
  cash_on_hand: 'cash_on_hand',
  cetak: 'cetak',
  laporan: 'laporan',
  pengaturan: 'pengaturan',
  'sheet-inspect': 'sheet_inspect',
  sheet_inspect: 'sheet_inspect',
  'tanya-summary': 'tanya_summary',
  tanya_summary: 'tanya_summary',
  'kelola-user': 'kelola_user',
  kelola_user: 'kelola_user',
  'setup-header': 'setup_header',
  setup_header: 'setup_header',
  projects: 'projects',
  'signer-mgmt': 'signer_mgmt',
  signer_mgmt: 'signer_mgmt',
};

export const TX_PAGE_SIZE_STORAGE_KEY = 'gate_tx_page_size_v1';

/**
 * Parses a URL hash such as "#/transaksi", "#transaksi", or "#/cash-on-hand?foo=1"
 * into a validated AppTab. Returns null for empty or unknown hashes.
 */
export function parseTabFromHash(rawHash: string): AppTab | null {
  if (!rawHash) return null;
  const cleaned = rawHash
    .trim()
    .replace(/^#/, '')
    .split('?')[0]
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .toLowerCase();
  if (!cleaned) return null;
  return SLUG_TO_TAB[cleaned] ?? null;
}

/**
 * Builds the canonical hash route for a given tab, e.g. "#/cash-on-hand".
 */
export function buildHashForTab(tab: AppTab): string {
  const slug = TAB_TO_SLUG[tab] || 'dashboard';
  return `#/${slug}`;
}

/**
 * Synchronizes browser hash URL with the active tab while strictly preserving
 * pathname and query parameters (?feishu_action=..., ?approval_log=..., etc.).
 */
export function syncHashForTab(tab: AppTab, options?: { replace?: boolean }): void {
  if (typeof window === 'undefined') return;
  const targetHash = buildHashForTab(tab);
  if (window.location.hash === targetHash) return;
  try {
    if (options?.replace && window.history && typeof window.history.replaceState === 'function') {
      const nextUrl = `${window.location.pathname}${window.location.search}${targetHash}`;
      window.history.replaceState(null, '', nextUrl);
    } else {
      window.location.hash = targetHash;
    }
  } catch {
    // Ignore history API restrictions in locked-down sandboxes
  }
}

/**
 * Clamps a 1-indexed page number within valid bounds for a given list length & page size.
 */
export function clampPage(page: number, totalItems: number, pageSize: TxPageSizeOption): number {
  if (pageSize === 'ALL' || totalItems <= 0) return 1;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (!Number.isFinite(page) || page < 1) return 1;
  if (page > totalPages) return totalPages;
  return Math.floor(page);
}

export interface PaginatedSlice<T> {
  items: T[];
  currentPage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  totalItems: number;
}

/**
 * Slices a list for client-side pagination with deterministic clamping and 1-based range indices.
 */
export function paginateItems<T>(
  allItems: T[],
  requestedPage: number,
  pageSize: TxPageSizeOption
): PaginatedSlice<T> {
  const totalItems = allItems.length;
  if (totalItems === 0) {
    return {
      items: [],
      currentPage: 1,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
      totalItems: 0,
    };
  }
  if (pageSize === 'ALL') {
    return {
      items: allItems,
      currentPage: 1,
      totalPages: 1,
      startIndex: 1,
      endIndex: totalItems,
      totalItems,
    };
  }
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = clampPage(requestedPage, totalItems, pageSize);
  const offset = (currentPage - 1) * pageSize;
  const items = allItems.slice(offset, offset + pageSize);
  return {
    items,
    currentPage,
    totalPages,
    startIndex: offset + 1,
    endIndex: Math.min(offset + items.length, totalItems),
    totalItems,
  };
}

export function loadSavedPageSize(storageKey = TX_PAGE_SIZE_STORAGE_KEY): TxPageSizeOption {
  if (typeof window === 'undefined') return 50;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw === 'ALL') return 'ALL';
    const num = Number(raw);
    if (num === 25 || num === 50 || num === 100) return num;
  } catch {
    // Ignore storage read restrictions
  }
  return 50;
}

export function savePageSize(size: TxPageSizeOption, storageKey = TX_PAGE_SIZE_STORAGE_KEY): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, String(size));
  } catch {
    // Ignore storage write restrictions
  }
}
