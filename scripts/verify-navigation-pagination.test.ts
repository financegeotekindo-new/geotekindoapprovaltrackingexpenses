import { describe, it, expect } from 'bun:test';
import fs from 'fs';
import path from 'path';
import {
  AppTab,
  parseTabFromHash,
  buildHashForTab,
  clampPage,
  paginateItems,
} from '../src/utils/navigationHelpers';

describe('GATE v3.18.7 — Hash URL Routing & Pagination Engine', () => {
  const ALL_TABS: AppTab[] = [
    'dashboard',
    'transaksi',
    'tambah',
    'approval',
    'cash_on_hand',
    'cetak',
    'laporan',
    'pengaturan',
    'sheet_inspect',
    'tanya_summary',
    'kelola_user',
    'setup_header',
    'projects',
  ];

  it('round-trips every valid AppTab through buildHashForTab -> parseTabFromHash', () => {
    for (const tab of ALL_TABS) {
      const hash = buildHashForTab(tab);
      expect(hash.startsWith('#/')).toBe(true);
      expect(parseTabFromHash(hash)).toBe(tab);
    }
  });

  it('tolerates underscore aliases, leading/trailing slashes, uppercase, and hash query params', () => {
    expect(parseTabFromHash('#/cash_on_hand')).toBe('cash_on_hand');
    expect(parseTabFromHash('#/cash-on-hand/')).toBe('cash_on_hand');
    expect(parseTabFromHash('#TRANSAKSI?status=pending')).toBe('transaksi');
    expect(parseTabFromHash('#/tanya-summary')).toBe('tanya_summary');
    expect(parseTabFromHash('#/kelola_user')).toBe('kelola_user');
    expect(parseTabFromHash('#/setup-header')).toBe('setup_header');
    expect(parseTabFromHash('#/sheet-inspect')).toBe('sheet_inspect');
  });

  it('returns null for empty or unknown hashes without throwing', () => {
    expect(parseTabFromHash('')).toBeNull();
    expect(parseTabFromHash('#')).toBeNull();
    expect(parseTabFromHash('#/')).toBeNull();
    expect(parseTabFromHash('#/unknown-route')).toBeNull();
  });

  it('clamps page numbers safely across boundary and empty inputs', () => {
    expect(clampPage(0, 120, 50)).toBe(1);
    expect(clampPage(-5, 120, 50)).toBe(1);
    expect(clampPage(2, 120, 50)).toBe(2);
    expect(clampPage(99, 120, 50)).toBe(3);
    expect(clampPage(3, 0, 50)).toBe(1);
    expect(clampPage(4, 500, 'ALL')).toBe(1);
  });

  it('paginates large transaction arrays with exact 1-based range indices', () => {
    const items = Array.from({ length: 135 }, (_, i) => ({ id: i + 1 }));

    const p1 = paginateItems(items, 1, 50);
    expect(p1.currentPage).toBe(1);
    expect(p1.totalPages).toBe(3);
    expect(p1.startIndex).toBe(1);
    expect(p1.endIndex).toBe(50);
    expect(p1.items.length).toBe(50);
    expect(p1.items[0].id).toBe(1);
    expect(p1.items[49].id).toBe(50);

    const p3 = paginateItems(items, 3, 50);
    expect(p3.currentPage).toBe(3);
    expect(p3.startIndex).toBe(101);
    expect(p3.endIndex).toBe(135);
    expect(p3.items.length).toBe(35);
    expect(p3.items[0].id).toBe(101);

    // Out-of-bounds page clamps cleanly to last valid page
    const overflow = paginateItems(items, 10, 50);
    expect(overflow.currentPage).toBe(3);
    expect(overflow.items.length).toBe(35);

    // ALL returns entire list in 1 page
    const all = paginateItems(items, 2, 'ALL');
    expect(all.currentPage).toBe(1);
    expect(all.totalPages).toBe(1);
    expect(all.startIndex).toBe(1);
    expect(all.endIndex).toBe(135);
    expect(all.items.length).toBe(135);

    // Empty dataset
    const empty = paginateItems([], 2, 50);
    expect(empty.totalItems).toBe(0);
    expect(empty.startIndex).toBe(0);
    expect(empty.endIndex).toBe(0);
    expect(empty.currentPage).toBe(1);
  });

  it('wires ViewErrorBoundary, hashchange routing, React.lazy heavy modules, and dynamic pdfService in App.tsx', () => {
    const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
    expect(appSource).toContain('<ViewErrorBoundary');
    expect(appSource).toContain("window.addEventListener('hashchange'");
    expect(appSource).toContain("import('./components/DeptCashOnHandDashboard')");
    expect(appSource).toContain("import('./components/UserManagementDashboard')");
    expect(appSource).toContain("import('./components/SummaryInquiryView')");
    expect(appSource).toContain("import('./components/ReceiptScannerModal')");
    expect(appSource).toContain("import('./services/pdfService')");
    expect(appSource).not.toContain("from './services/pdfService'");
  });
});
