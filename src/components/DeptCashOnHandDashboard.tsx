import React, { useState, useEffect, useMemo } from 'react';
import {
  Wallet,
  ArrowRightLeft,
  Building2,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  RefreshCw,
  Search,
  Filter,
  Calendar,
  Layers,
  ArrowDownRight,
  ArrowUpRight,
  User,
  FileSpreadsheet,
  FileText,
  ChevronRight,
  ExternalLink,
  Shield,
  Wrench,
  Package,
  Compass,
  HardHat,
  Landmark,
  X,
  Info,
  Copy,
  Check,
  Sparkles,
  Briefcase,
  Car
} from 'lucide-react';
import { Transaction, UserProfile } from '../types';
import {
  CashOnHandEntry,
  CashOnHandOverview,
  DepartmentBalanceSummary,
  CASH_ON_HAND_SHEET_NAME,
  CASH_ON_HAND_HEADERS,
  getSavedCashOnHandEntries,
  calculateDepartmentOverview,
  fetchCashOnHandFromSheet,
  addCashOnHandEntry,
  initializeCashOnHandSheet,
  normalizeDepartmentName,
  collectOwnedDepartments
} from '../services/cashOnHandService';
import { formatRupiah, formatToDmy, parseCurrency } from '../utils/formatters';
import { CONTAINER_SPREADSHEET_ID } from '../services/sheetInspector';
import { APPS_SCRIPT_WEBHOOK_CODE } from '../services/autoSyncService';
// v3.15.7 FIX-1: share the app-wide reconciliation gate so this view's CoH
// numbers obey the same equal-content / stale-late rules as App.tsx.
import { reconcile, stableContentHash, ReconcileSource } from '../services/dataReconciler';

interface DeptCashOnHandDashboardProps {
  transactions: Transaction[];
  currentUser: UserProfile;
  sheetId?: string;
  webhookUrl?: string | null;
  showToast: (msg: string, type?: 'ok' | 'err' | 'info') => void;
  onNavigateToTx?: (deptFilter?: string) => void;
}

// Keys must use the normalized department spelling (normalizeDepartmentName):
// '&' '/' '\' '_' '-' are stripped, e.g. 'FINANCE & ACCOUNTING' → 'FINANCE ACCOUNTING'.
const DEPT_ICONS: Record<string, any> = {
  'MEKANIK': Wrench,
  'HSE': Shield,
  'SHE': Shield,
  'LOGISTIK': Package,
  'LOGISTIC': Package,
  'SURVEY': Compass,
  'OPERASIONAL': HardHat,
  'FINANCE ACCOUNTING': Landmark,
  'PROJECT DIRECTOR': Briefcase,
  'DRIVER': Car,
  'PROJECT DIRECTOR DRIVER': Car
};

// Department access-control matching (v3.11.2): strict equality only.
// Sebelumnya: fuzzy match (PROJECT DIRECTOR ↔ DRIVER ↔ PROJECT DIRECTOR DRIVER)
// menyebabkan safety net muncul untuk departemen lain. Sekarang: cocok persis
// (case-insensitive, trimmed). Untuk wildcard (semua departemen), user.department
// harus berisi 'all' / '*' / 'semua' / 'semua departemen'.
// Contoh: user.department = "DRIVER" → hanya lihat card DRIVER.
// v3.15.6 FIX: comparison now delegates to normalizeDepartmentName (single
// source of truth in cashOnHandService.ts) so the filter layer and the
// aggregation layer can never drift apart again.
function matchDepartment(txDept?: string, userDept?: string): boolean {
  if (!userDept || !userDept.trim()) return false;
  const u = userDept.trim().toLowerCase();
  if (u === 'all' || u === '*' || u === 'semua' || u === 'semua departemen') return true;
  if (!txDept || !txDept.trim()) return false;
  return normalizeDepartmentName(txDept) === normalizeDepartmentName(userDept);
}

export const DeptCashOnHandDashboard: React.FC<DeptCashOnHandDashboardProps> = ({
  transactions,
  currentUser,
  sheetId = CONTAINER_SPREADSHEET_ID,
  webhookUrl,
  showToast,
  onNavigateToTx
}) => {
  const [entries, setEntriesState] = useState<CashOnHandEntry[]>(() => getSavedCashOnHandEntries());
  // v3.15.7 FIX-1: guarded setter — routes every CoH write through the shared
  // 'cashOnHand' reconciler channel (same arbitration as App.tsx). Equal
  // content → no re-render; stale late response → dropped.
  const setEntries = (next: CashOnHandEntry[], meta?: { source: ReconcileSource; stamp?: number }) => {
    const source: ReconcileSource = meta?.source ?? 'mutation';
    const stamp = meta?.stamp ?? Date.now();
    const hash = stableContentHash(next, (e) => String(e.id || e.noOrder || ''));
    const verdict = reconcile('cashOnHand', hash, source, stamp);
    if (verdict.action !== 'apply') return;
    setEntriesState(next);
  };
  const [isLoading, setIsLoading] = useState(false);
  const [isInitializingSheet, setIsInitializingSheet] = useState(false);
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'cards' | 'history' | 'sources'>('cards');
  const [cardsFilter, setCardsFilter] = useState<'ALL' | 'CASH_ON_HAND' | 'SAFETY_NET'>('ALL');
  const [selectedDeptDetail, setSelectedDeptDetail] = useState<DepartmentBalanceSummary | null>(null);

  // Role-based department filter (sama dengan transaksi/voucher/laporan):
  const isSuperAdmin = currentUser?.role === 'ADMIN' || currentUser?.email?.trim().toLowerCase() === 'finance.geotekindo@gmail.com';
  const isMaker = currentUser.role === 'MAKER';
  const isDeptUnrestricted = !isMaker;

  // Departments the user "owns" through their transactions (as PIC or creator).
  // Derived once and shared by the two visibility filters below so they stay
  // symmetric. v3.15.6 FIX (Dana Masuk Rp 0): visibleEntries previously
  // lacked this path — CashOnHandEntry has no createdBy field, so the
  // equivalent ownership signal is "a department the user created / was PIC
  // on transactions for". Without it, a MAKER saw the expenses of such
  // departments (via visibleTransactions) but not their funding entries, so
  // the Total Transfer (Dana Masuk) KPI rendered Rp 0.
  const ownedDepartments = useMemo(
    () => collectOwnedDepartments(transactions, currentUser.name, currentUser.email),
    [transactions, currentUser.name, currentUser.email]
  );

  const visibleEntries = useMemo(() => {
    if (isDeptUnrestricted) return entries;
    return entries.filter(e =>
      matchDepartment(e.department, currentUser.department) ||
      (currentUser.name && e.pic && e.pic.trim().toUpperCase() === currentUser.name.trim().toUpperCase()) ||
      ownedDepartments.has(normalizeDepartmentName(e.department))
    );
  }, [entries, isDeptUnrestricted, currentUser.department, currentUser.name, ownedDepartments]);

  const visibleTransactions = useMemo(() => {
    if (isDeptUnrestricted) return transactions;
    return transactions.filter(t => {
      const rawDept = t.dept || (t as any).department || (t as any).DEPT;
      const isMyTx =
        (t.pic && currentUser.name && t.pic.trim().toUpperCase() === currentUser.name.trim().toUpperCase()) ||
        (t.createdBy && currentUser.email && t.createdBy.trim().toLowerCase() === currentUser.email.trim().toLowerCase());
      return isMyTx || matchDepartment(rawDept, currentUser.department);
    });
  }, [transactions, isDeptUnrestricted, currentUser.department, currentUser.name, currentUser.email]);

  // Real departments extracted strictly from sheet CashOnHand and sheet db transactions (no grouping)
  const existingDepartments = useMemo(() => {
    const set = new Set<string>();
    visibleEntries.forEach(e => {
      const d = normalizeDepartmentName(e.department);
      if (d) set.add(d);
    });
    visibleTransactions.forEach(t => {
      if (t.status !== 'DELETED') {
        const raw = t.dept || (t as any).department || (t as any).DEPT;
        if (raw && String(raw).trim()) {
          const d = normalizeDepartmentName(String(raw));
          if (d) set.add(d);
        }
      }
    });
    return Array.from(set).sort();
  }, [visibleEntries, visibleTransactions]);

  // Setup / Init Sheet Modal State
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [setupDiagnostic, setSetupDiagnostic] = useState<{
    message: string;
    needScriptUpdate?: boolean;
  } | null>(null);
  const [copiedHeaders, setCopiedHeaders] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    source: 'Proyek 26IN04',
    department: 'MEKANIK',
    transferAmount: '',
    date: new Date().toISOString().slice(0, 10),
    detail: '',
    pic: currentUser.name || 'Staff Finance',
    noOrder: ''
  });

  // Calculate real-time summaries based on entries and transactions in sheet 'db'
  const overview = useMemo<CashOnHandOverview>(() => {
    return calculateDepartmentOverview(visibleEntries, visibleTransactions);
  }, [visibleEntries, visibleTransactions]);

  const safetyNetDeptsCount = useMemo(() => {
    return overview.departmentSummaries.filter(d => d.isSafetyNetFromDb).length;
  }, [overview.departmentSummaries]);

  const cohDeptsCount = useMemo(() => {
    return overview.departmentSummaries.filter(d => d.hasCashOnHandRecord).length;
  }, [overview.departmentSummaries]);

  const filteredDeptSummaries = useMemo(() => {
    return overview.departmentSummaries.filter(dept => {
      if (cardsFilter === 'CASH_ON_HAND') return dept.hasCashOnHandRecord;
      if (cardsFilter === 'SAFETY_NET') return dept.isSafetyNetFromDb;
      return true;
    });
  }, [overview.departmentSummaries, cardsFilter]);

  // Auto-sync Cash on Hand from sheet/webhook on component mount and connection update
  useEffect(() => {
    let isMounted = true;
    const autoFetch = async () => {
      if (entries.length === 0) {
        setIsLoading(true);
      }
      try {
        const res = await fetchCashOnHandFromSheet(sheetId);
        if (isMounted && res.success && Array.isArray(res.entries)) {
          // v3.15.7 FIX-1: carry the fetch's start stamp (res.stamp). The
          // service already broadcast the same payload with this stamp, so
          // when the two arrive back-to-back the second is an equal-content
          // no-op instead of a double render.
          setEntries(res.entries, { source: 'sheet', stamp: res.stamp });
        }
      } catch (err) {
        console.warn('Auto-sync CashOnHand notice:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    autoFetch();

    // Listen for storage changes or custom broadcast events to keep multi-tab sessions in sync
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'gate_dept_cash_on_hand_v1') {
        // Cross-tab commit = fresh user intent (mirrors a sheet push).
        setEntries(getSavedCashOnHandEntries(), { source: 'sheet', stamp: Date.now() });
      }
    };
    const handleCustomUpdate = (e: any) => {
      // v3.15.7 FIX-1: accept { items, stamp } (v3.15.7 services) and legacy
      // array payloads; both arbitrated through the reconciler.
      const detail = e?.detail;
      if (detail && Array.isArray(detail)) {
        setEntries(detail, { source: 'sheet', stamp: Date.now() });
      } else if (detail && Array.isArray(detail.items)) {
        setEntries(detail.items, {
          source: 'sheet',
          stamp: typeof detail.stamp === 'number' ? detail.stamp : Date.now()
        });
      } else {
        setEntries(getSavedCashOnHandEntries(), { source: 'sheet', stamp: Date.now() });
      }
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('gate_cash_on_hand_updated', handleCustomUpdate);

    return () => {
      isMounted = false;
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('gate_cash_on_hand_updated', handleCustomUpdate);
    };
  }, [sheetId, webhookUrl, currentUser?.email, currentUser?.department]);

  const handleRefreshFromSheet = async () => {
    setIsLoading(true);
    try {
      const res = await fetchCashOnHandFromSheet(sheetId);
      if (res.success) {
        // v3.15.7 FIX-1: user-triggered refresh carries the fetch's own
        // start stamp; equal content still renders nothing.
        setEntries(res.entries, { source: 'sheet', stamp: res.stamp });
        showToast(res.message, 'ok');
      } else {
        showToast(res.message, 'info');
      }
    } catch (err: any) {
      showToast('Gagal memuat data dari spreadsheet: ' + (err.message || ''), 'err');
    } finally {
      setIsLoading(false);
    }
  };

  const handleInitSheet = async () => {
    // v3.14.2: webhook-only creation path (OAuth 1-Klik path removed).
    setIsInitializingSheet(true);
    try {
      const res = await initializeCashOnHandSheet(sheetId);
      if (res.success) {
        showToast(res.message, 'ok');
        setShowSetupModal(false);
        handleRefreshFromSheet();
      } else {
        setSetupDiagnostic({
          message: res.message,
          needScriptUpdate: res.needScriptUpdate
        });
        setShowSetupModal(true);
        showToast(res.message, 'info');
      }
    } catch (err: any) {
      setSetupDiagnostic({
        message: err.message || 'Tidak dapat terhubung ke server, coba lagi.'
      });
      setShowSetupModal(true);
      showToast('Gagal membuat sheet: ' + (err.message || ''), 'err');
    } finally {
      setIsInitializingSheet(false);
    }
  };

  const handleCopyHeaders = () => {
    const headerTsv = CASH_ON_HAND_HEADERS.join('\t');
    navigator.clipboard.writeText(headerTsv);
    setCopiedHeaders(true);
    showToast('10 Header berhasil disalin! Silakan tempel (Paste) di sel A1 sheet CashOnHand.', 'ok');
    setTimeout(() => setCopiedHeaders(false), 3000);
  };

  const handleCopyWebhookCode = () => {
    navigator.clipboard.writeText(APPS_SCRIPT_WEBHOOK_CODE);
    setCopiedCode(true);
    showToast('Kode Webhook.gs terbaru berhasil disalin ke clipboard!', 'ok');
    setTimeout(() => setCopiedCode(false), 3000);
  };

  const handleOpenAddModal = (defaultDept?: string) => {
    const today = new Date().toISOString().slice(0, 10);
    const targetDept = defaultDept || (existingDepartments[0] || '');
    const deptPrefix = (targetDept ? targetDept.slice(0, 3) : 'TRF').toUpperCase();
    const randNum = Math.floor(100 + Math.random() * 900);
    setFormData({
      source: 'Proyek 26IN04',
      department: targetDept,
      transferAmount: '',
      date: today,
      detail: targetDept ? `Dropping kas operasional departemen ${targetDept}` : 'Dropping kas operasional departemen',
      pic: currentUser.name || 'PIC Departemen',
      noOrder: `TRF/${deptPrefix}/${randNum}`
    });
    setShowAddModal(true);
  };

  const handleSaveTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    // [v3.12.4 FIX] Use parseCurrency (locale-aware) instead of broken
    // /[^0-9.-]+/g regex. With Indonesian dot-as-thousand-separator input
    // like "1.288.000", the old regex would have parseFloat() return 1.288
    // instead of 1288000.
    const amount = parseCurrency(formData.transferAmount);
    if (amount <= 0) {
      showToast('Harap masukkan nominal transfer yang valid.', 'err');
      return;
    }
    if (!formData.department.trim()) {
      showToast('Harap pilih atau isi departemen tujuan.', 'err');
      return;
    }

    setIsSubmitting(true);
    try {
      const dateObj = new Date(formData.date);
      const monthNames = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
      ];
      const monthStr = monthNames[dateObj.getMonth()] || String(dateObj.getMonth() + 1);
      const yearNum = dateObj.getFullYear() || 2026;

      const res = await addCashOnHandEntry({
        source: formData.source.trim() || 'HO',
        department: formData.department.trim().toUpperCase(),
        transfer: amount,
        expense: 0,
        date: formData.date,
        month: monthStr,
        year: yearNum,
        detail: formData.detail.trim() || `Dropping kas ${formData.department}`,
        pic: formData.pic.trim(),
        noOrder: formData.noOrder.trim() || `TRF-${Date.now().toString().slice(-4)}`
      }, sheetId);

      // v3.15.7 FIX-1: addCashOnHandEntry already persisted the merged list
      // (idempotent by noOrder) to localStorage; reload it through the gate.
      // Mutation source → always applied and bumps the stamp so a stale
      // in-flight sync can't drop the new row. (Previously this prepended
      // unconditionally, which could duplicate the entry the service had just
      // merged by noOrder.)
      setEntries(getSavedCashOnHandEntries(), { source: 'mutation' });
      setShowAddModal(false);
      showToast(res.message, 'ok');
    } catch (err: any) {
      showToast('Gagal mencatat distribusi: ' + (err.message || ''), 'err');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered entries for history table
  const filteredEntries = useMemo(() => {
    return visibleEntries.filter(e => {
      if (selectedDeptFilter !== 'ALL' && normalizeDepartmentName(e.department) !== selectedDeptFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesDetail = (e.detail || '').toLowerCase().includes(q);
        const matchesPic = (e.pic || '').toLowerCase().includes(q);
        const matchesSource = (e.source || '').toLowerCase().includes(q);
        const matchesOrder = (e.noOrder || '').toLowerCase().includes(q);
        const matchesDept = (e.department || '').toLowerCase().includes(q);
        if (!matchesDetail && !matchesPic && !matchesSource && !matchesOrder && !matchesDept) {
          return false;
        }
      }
      return true;
    });
  }, [visibleEntries, selectedDeptFilter, searchQuery]);

  return (
    <div className="space-y-5 animate-fadeIn w-full">
      {/* 1. Header Toolbar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="w-8 h-8 rounded-xl bg-[#00204A] text-teal-300 flex items-center justify-center shadow-xs">
              <Wallet className="w-4 h-4" />
            </span>
            <h2 className="text-base sm:text-lg font-bold text-[#00204A]">
              Kas Departemen
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
              {CASH_ON_HAND_SHEET_NAME}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Distribusi kas proyek per departemen &amp; potongan pengeluaran.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <>
              <button
                type="button"
                onClick={handleRefreshFromSheet}
                disabled={isLoading}
                className="h-8.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                title="Tarik Sheet"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-teal-600' : ''}`} />
                <span>{isLoading ? 'Sinkron...' : 'Tarik Sheet'}</span>
              </button>

              <button
                type="button"
                onClick={handleInitSheet}
                disabled={isInitializingSheet}
                className="h-8.5 px-3 rounded-xl bg-slate-50 hover:bg-teal-50 text-teal-800 border border-teal-200 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                title="Buat tab CashOnHand"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                <span>{isInitializingSheet ? 'Membuat...' : '+ Tab CashOnHand'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => handleOpenAddModal()}
            className="h-8.5 px-3.5 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ Distribusi</span>
          </button>
        </div>
      </div>

      {/* 2. Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* KPI 1: Total Transfer Masuk */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Transfer</span>
            <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
              <ArrowDownRight className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold font-mono text-[#00204A]">
              {formatRupiah(overview.totalTransferred)}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {cohDeptsCount} departemen {safetyNetDeptsCount > 0 ? `· +${safetyNetDeptsCount} dari db` : ''}
            </p>
          </div>
        </div>

        {/* KPI 2: Total Realisasi Pengeluaran Kas (Sheet db) */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Pengeluaran (db)</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold font-mono text-amber-700">
              {formatRupiah(overview.totalPettyCashDb)}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Voucher disetujui
            </p>
          </div>
        </div>

        {/* KPI 3: Sisa Cash on Hand Konsolidasi */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Sisa Kas</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className={`text-lg sm:text-xl font-bold font-mono ${overview.totalCashOnHand < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
              {formatRupiah(overview.totalCashOnHand)}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className={`w-1.5 h-1.5 rounded-full ${overview.totalCashOnHand < 0 ? 'bg-rose-500' : 'bg-emerald-500'}`} />
              <p className="text-[11px] text-slate-500 font-medium">
                {overview.totalCashOnHand < 0 ? 'Defisit' : 'Tersedia'}
              </p>
            </div>
          </div>
        </div>

        {/* KPI 4: Rasio Penyerapan Anggaran */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Serapan</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold font-mono text-[#00204A]">
              {overview.totalTransferred > 0
                ? `${Math.min(100, Math.round((overview.totalUsedAllDepts / overview.totalTransferred) * 100))}%`
                : '0%'}
            </div>
            <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
              <div
                className="bg-[#0F9E8E] h-1.5 rounded-full transition-all duration-300"
                style={{
                  width: `${overview.totalTransferred > 0 ? Math.min(100, Math.round((overview.totalUsedAllDepts / overview.totalTransferred) * 100)) : 0}%`
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 3. Submenu View Tabs */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab('cards')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'cards'
                ? 'bg-[#00204A] text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-teal-300" />
            <span>Departemen ({overview.departmentSummaries.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'history'
                ? 'bg-[#00204A] text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-teal-300" />
            <span>Riwayat ({visibleEntries.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sources')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'sources'
                ? 'bg-[#00204A] text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-teal-300" />
            <span>Sumber ({overview.sourceSummaries.length})</span>
          </button>
        </div>

        <a
          href={`https://docs.google.com/spreadsheets/d/${sheetId}/edit`}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-teal-700 transition"
        >
          <span>Sheet</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* VIEW A: CARDS MONITORING PER DEPARTEMEN */}
      {activeTab === 'cards' && (
        <div className="space-y-4">
          {/* Safety Net Alert Banner if departments exist in db without CashOnHand */}
          {safetyNetDeptsCount > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center flex-shrink-0">
                  <Shield className="w-3.5 h-3.5" />
                </div>
                <p className="text-xs text-amber-900">
                  <strong>{safetyNetDeptsCount} departemen</strong> aktif di sheet <strong>db</strong> belum memiliki drop saldo di <strong>{CASH_ON_HAND_SHEET_NAME}</strong>.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setCardsFilter(cardsFilter === 'SAFETY_NET' ? 'ALL' : 'SAFETY_NET')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 border flex-shrink-0 ${
                  cardsFilter === 'SAFETY_NET'
                    ? 'bg-amber-600 text-white border-amber-700'
                    : 'bg-white hover:bg-amber-100 text-amber-900 border-amber-300'
                }`}
              >
                <Shield className="w-3 h-3" />
                <span>{cardsFilter === 'SAFETY_NET' ? 'Semua' : 'Filter Safety Net'}</span>
              </button>
            </div>
          )}

          {/* Filter Chips Bar */}
          {overview.departmentSummaries.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => setCardsFilter('ALL')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                    cardsFilter === 'ALL'
                      ? 'bg-[#00204A] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Semua ({overview.departmentSummaries.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCardsFilter('CASH_ON_HAND')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                    cardsFilter === 'CASH_ON_HAND'
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  CashOnHand ({cohDeptsCount})
                </button>
                {safetyNetDeptsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setCardsFilter('SAFETY_NET')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                      cardsFilter === 'SAFETY_NET'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Safety Net ({safetyNetDeptsCount})</span>
                  </button>
                )}
              </div>
              <span className="text-[11px] text-slate-400">
                {filteredDeptSummaries.length} / {overview.departmentSummaries.length} departemen
              </span>
            </div>
          )}

          {overview.departmentSummaries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center space-y-3 shadow-2xs">
              <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 mx-auto flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="max-w-sm mx-auto space-y-1">
                <h4 className="font-bold text-slate-800 text-sm">Belum Ada Data Departemen</h4>
                <p className="text-xs text-slate-500">
                  Data departemen diambil otomatis dari sheet <strong>{CASH_ON_HAND_SHEET_NAME}</strong> dan <strong>db</strong>.
                </p>
              </div>
              <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenAddModal()}
                  className="px-3.5 py-1.5 rounded-xl bg-[#00204A] hover:bg-[#00285a] text-white text-xs font-bold transition inline-flex items-center gap-1.5 shadow-xs"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>+ Distribusi Kas</span>
                </button>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={handleRefreshFromSheet}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Tarik Sheet</span>
                  </button>
                )}
              </div>
            </div>
          ) : filteredDeptSummaries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
              <p className="text-xs text-slate-500">Tidak ada departemen pada filter ini.</p>
              <button
                type="button"
                onClick={() => setCardsFilter('ALL')}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDeptSummaries.map(dept => {
              const IconComponent = DEPT_ICONS[dept.department] || Building2;
              const isDeficit = dept.cashOnHand < 0;
              const isLow = dept.status === 'LOW';

              return (
                <div
                  key={dept.department}
                  className={`bg-white rounded-2xl border p-4.5 shadow-2xs space-y-3.5 transition hover:shadow-md ${
                    dept.isSafetyNetFromDb
                      ? 'border-amber-300 bg-amber-50/15 ring-1 ring-amber-200/50'
                      : isDeficit
                      ? 'border-rose-300 bg-rose-50/20'
                      : isLow
                      ? 'border-amber-300 bg-amber-50/10'
                      : 'border-slate-200'
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-9 h-9 rounded-xl border flex items-center justify-center flex-shrink-0 ${
                        dept.isSafetyNetFromDb
                          ? 'bg-amber-100 border-amber-300 text-amber-800'
                          : 'bg-teal-50 border-teal-200 text-[#0F9E8E]'
                      }`}>
                        <IconComponent className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-xs sm:text-sm text-[#00204A] truncate">
                          {dept.department}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          {dept.transferCount}x Transfer · {dept.txCount} Nota
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      {dept.isSafetyNetFromDb ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold border bg-amber-100 text-amber-800 border-amber-300 flex items-center gap-1 shadow-2xs">
                          <Shield className="w-3 h-3 text-amber-600" />
                          <span>Safety Net</span>
                        </span>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            isDeficit
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : isLow
                              ? 'bg-amber-100 text-amber-800 border-amber-300'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          }`}
                        >
                          {isDeficit ? 'Defisit' : isLow ? 'Menipis' : 'Aman'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Saldo Highlight */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                      Sisa Kas
                    </span>
                    <div className={`text-base sm:text-lg font-bold font-mono mt-0.5 ${isDeficit ? 'text-rose-600' : 'text-emerald-700'}`}>
                      {formatRupiah(dept.cashOnHand)}
                    </div>
                  </div>

                  {/* Breakdown Numbers */}
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Transfer:</span>
                      <span className="font-mono font-bold text-slate-800">
                        {dept.totalTransfer > 0 ? formatRupiah(dept.totalTransfer) : <span className="text-slate-400">Rp 0</span>}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Nota (db):</span>
                      <span className="font-mono font-bold text-amber-700">- {formatRupiah(dept.pettyCashExpense)}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Pengeluaran Langsung:</span>
                      <span className={`font-mono ${dept.directExpense > 0 ? 'font-bold text-rose-700' : 'text-slate-400 font-medium'}`}>
                        {dept.directExpense > 0 ? `- ${formatRupiah(dept.directExpense)}` : 'Rp 0'}
                      </span>
                    </div>
                  </div>

                  {/* Progress Bar Penyerapan */}
                  <div className="space-y-1 pt-1 border-t border-slate-100">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Serapan</span>
                      <span className="font-bold text-slate-700 font-mono">{dept.utilization}%</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-1.5 rounded-full transition-all duration-300 ${
                          isDeficit ? 'bg-rose-500' : isLow ? 'bg-amber-500' : 'bg-teal-600'
                        }`}
                        style={{ width: `${Math.min(100, dept.utilization)}%` }}
                      />
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleOpenAddModal(dept.department)}
                      className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 transition ${
                        dept.isSafetyNetFromDb
                          ? 'bg-[#00204A] hover:bg-[#00285a] text-white shadow-xs'
                          : 'bg-teal-50 hover:bg-teal-100 text-teal-800'
                      }`}
                    >
                      <PlusCircle className="w-3 h-3" />
                      <span>Top Up</span>
                    </button>
                    {onNavigateToTx && (
                      <button
                        type="button"
                        onClick={() => onNavigateToTx(dept.department)}
                        className="py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition"
                        title="Buka rincian transaksi departemen di daftar transaksi"
                      >
                        <span>Transaction ({dept.txCount})</span>
                        <ChevronRight className="w-3 h-3 text-slate-400" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* VIEW B: RIWAYAT DISTRIBUSI KAS (TABEL DARI SHEET CASHONHAND) */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari uraian, PIC, nomor order..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedDeptFilter}
                onChange={e => setSelectedDeptFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#00204A] outline-none"
              >
                <option value="ALL">Semua Departemen</option>
                {existingDepartments.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">No. Order</th>
                  <th className="py-2.5 px-3">Tanggal</th>
                  <th className="py-2.5 px-3">Sumber Dana (SOURCE)</th>
                  <th className="py-2.5 px-3">Departemen (DEPARTMENT)</th>
                  <th className="py-2.5 px-3 text-right">Transfer Masuk</th>
                  <th className="py-2.5 px-3">Uraian Keperluan (DETAIL)</th>
                  <th className="py-2.5 px-3">PIC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                      Belum ada data distribusi kas yang cocok.
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map(e => (
                    <tr key={e.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-2.5 px-3 font-mono font-bold text-[#00204A] whitespace-nowrap">
                        {e.noOrder || e.id}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-600">
                        {formatToDmy(e.date) || e.date}
                        {e.month && <span className="text-[10px] text-slate-400 block">{e.month} {e.year}</span>}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200 whitespace-nowrap">
                          {e.source || 'HO'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-slate-800 whitespace-nowrap">
                          {e.department}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                        + {formatRupiah(e.transfer)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 max-w-xs break-words">
                        {e.detail || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {e.pic || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW C: SUMBER DOMPET PROYEK */}
      {activeTab === 'sources' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {overview.sourceSummaries.map(s => (
            <div key={s.source} className="bg-white rounded-2xl border border-slate-200 p-4.5 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[#00204A]">{s.source}</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                  {s.count}x Transfer
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                  Total Dana Ditransfer ke Finance
                </span>
                <div className="text-base sm:text-lg font-bold font-mono text-[#00204A] mt-0.5">
                  {formatRupiah(s.totalTransferred)}
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Sumber dana yang ditarik dari dompet {s.source} untuk distribusi kas operasional departemen.
              </p>
            </div>
          ))}
        </div>
      )}

      {/* MODAL INPUT DISTRIBUSI DANA BARU */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl border border-slate-200 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
                  <PlusCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#00204A]">
                    Catat Distribusi Dana Departemen
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Sheet: {CASH_ON_HAND_SHEET_NAME}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTransfer} className="space-y-3.5 text-xs">
              {/* Row 1: Source & Department */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Sumber Dana (SOURCE) <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.source}
                    onChange={e => setFormData({ ...formData, source: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-600 font-semibold"
                  >
                    <option value="Proyek 26IN04">Proyek 26IN04</option>
                    <option value="Proyek 22IN06">Proyek 22IN06</option>
                    <option value="HO (Head Office)">HO (Head Office)</option>
                    <option value="Dompet Proyek">Dompet Proyek</option>
                    <option value="Bank Central Geotekindo">Bank Central Geotekindo</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Departemen Tujuan (DEPARTMENT) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    list="dept-target-options"
                    value={formData.department}
                    onChange={e => setFormData({ ...formData, department: e.target.value.toUpperCase() })}
                    placeholder="Pilih atau ketik departemen..."
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-600 font-semibold uppercase"
                  />
                  <datalist id="dept-target-options">
                    {existingDepartments.map(d => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Sesuai nama di sheet CashOnHand & db (bebas ketik nama departemen baru).
                  </p>
                </div>
              </div>

              {/* Row 2: Nominal Transfer & Tanggal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Nominal Transfer (TRANSFER) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">Rp</span>
                    <input
                      type="text"
                      value={formData.transferAmount}
                      onChange={e => {
                        const val = e.target.value.replace(/[^0-9]/g, '');
                        const num = parseInt(val, 10);
                        setFormData({
                          ...formData,
                          transferAmount: isNaN(num) ? '' : num.toLocaleString('id-ID')
                        });
                      }}
                      placeholder="Contoh: 5.000.000"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-slate-800 outline-none focus:border-teal-600 font-mono font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Tanggal (Date) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.date}
                    onChange={e => setFormData({ ...formData, date: e.target.value })}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-600 font-medium"
                  />
                </div>
              </div>

              {/* Row 3: PIC & Nomor Order */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Penanggung Jawab (PIC)
                  </label>
                  <input
                    type="text"
                    value={formData.pic}
                    onChange={e => setFormData({ ...formData, pic: e.target.value })}
                    placeholder="Nama PIC penerima kas"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Nomor Order (NO_ORDER)
                  </label>
                  <input
                    type="text"
                    value={formData.noOrder}
                    onChange={e => setFormData({ ...formData, noOrder: e.target.value })}
                    placeholder="Nomor referensi / order transfer"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-600 font-mono"
                  />
                </div>
              </div>

              {/* Row 4: Uraian / Keterangan Keperluan */}
              <div>
                <label className="font-semibold text-slate-700 block mb-1">
                  Uraian / Keperluan (DETAIL)
                </label>
                <textarea
                  value={formData.detail}
                  onChange={e => setFormData({ ...formData, detail: e.target.value })}
                  placeholder="Keterangan alokasi belanja atau keperluan kas operasional..."
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 outline-none focus:border-teal-600 resize-none"
                />
              </div>

              {/* Actions */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Simpan &amp; Sinkronkan</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL SETUP TAB CASHONHAND SPREADSHEET */}
      {showSetupModal && isSuperAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 sm:p-6 space-y-4 shadow-2xl border border-slate-200 my-auto">
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center flex-shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-[#00204A]">
                    Buat Tab Sheet 'CashOnHand'
                  </h3>
                  <p className="text-xs text-slate-500">
                    Pilih metode termudah untuk menambahkan tab baru ke Google Spreadsheet
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSetupModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Diagnostic Alert Box */}
            {setupDiagnostic && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-800">
                  <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>Petunjuk Tindakan:</span>
                </div>
                <p className="leading-relaxed">
                  {setupDiagnostic.needScriptUpdate
                    ? 'Google Apps Script Webhook di Google Drive Anda belum memiliki kode terbaru untuk fungsi membuat sheet otomatis. Salin kode Webhook.gs terbaru (Opsi 3) lalu terapkan versi baru, atau gunakan Opsi 2 (Salin Header) untuk membuat tab secara manual.'
                    : setupDiagnostic.message}
                </p>
              </div>
            )}

            {/* Option Cards */}
            <div className="space-y-3">
              {/* OPSI 1: 1-KLIK VIA WEBHOOK (v3.14.2: pengganti jalur OAuth) */}
              <div className="bg-teal-50/60 border border-teal-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-teal-600 text-white text-xs font-bold flex items-center justify-center">
                      1
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-[#00204A]">
                      Opsi 1: Buat Otomatis via Webhook (1-Klik)
                    </h4>
                  </div>
                  <span className="text-[10px] font-bold text-teal-800 bg-teal-100 px-2 py-0.5 rounded-full">
                    Paling Mudah
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Sistem langsung membuat tab <code className="bg-white px-1 py-0.2 rounded border font-bold text-teal-800">CashOnHand</code> lengkap dengan 10 header dan warna resmi ke spreadsheet Anda — tanpa login Google, langsung lewat koneksi Webhook.
                </p>
                <button
                  type="button"
                  onClick={handleInitSheet}
                  disabled={isInitializingSheet}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-xs disabled:opacity-50"
                >
                  {isInitializingSheet ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Sedang Membuat Sheet via Webhook...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      <span>Buat Tab CashOnHand Sekarang (1-Klik)</span>
                    </>
                  )}
                </button>
              </div>

              {/* OPSI 2: SALIN HEADER & BUAT MANUAL 5 DETIK */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-slate-700 text-white text-xs font-bold flex items-center justify-center">
                      2
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-[#00204A]">
                      Opsi 2: Salin Header Baris 1 (Manual 5 Detik)
                    </h4>
                  </div>
                  <span className="text-[10px] font-bold text-slate-600 bg-slate-200 px-2 py-0.5 rounded-full">
                    Bebas Akses
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Buka Google Spreadsheet Anda, klik tanda <strong>+</strong> di pojok kiri bawah untuk tambah sheet, beri nama <code className="bg-white px-1 py-0.2 rounded border font-bold text-slate-800">CashOnHand</code>, lalu tempel di sel <strong>A1</strong>.
                </p>

                {/* Header Preview Chips */}
                <div className="bg-white p-2 rounded-lg border border-slate-200 flex flex-wrap gap-1 font-mono text-[10px] text-slate-700">
                  {CASH_ON_HAND_HEADERS.map(h => (
                    <span key={h} className="bg-slate-100 px-1.5 py-0.5 rounded font-bold">
                      {h}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyHeaders}
                    className="py-2 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                  >
                    {copiedHeaders ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span className="text-emerald-700">Berhasil Disalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-slate-500" />
                        <span>Salin 10 Header Kolom</span>
                      </>
                    )}
                  </button>

                  <a
                    href={`https://docs.google.com/spreadsheets/d/${sheetId}/edit#gid=0`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-3 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold flex items-center justify-center gap-1.5 transition text-center"
                  >
                    <ExternalLink className="w-4 h-4 text-teal-600" />
                    <span>Buka Spreadsheet Google</span>
                  </a>
                </div>
              </div>

              {/* OPSI 3: PERBARUI KODE WEBHOOK.GS */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center justify-center">
                      3
                    </span>
                    <h4 className="font-bold text-xs text-[#00204A]">
                      Opsi 3: Update Kode Webhook.gs di Google Apps Script
                    </h4>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">
                  Jika Anda menggunakan koneksi Webhook permanen, salin kode terbaru ini ke Google Apps Script editor lalu terapkan versi baru agar webhook dapat membuat sheet secara otomatis.
                </p>
                <button
                  type="button"
                  onClick={handleCopyWebhookCode}
                  className="py-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Kode Webhook.gs Disalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                      <span>Salin Kode Webhook.gs Terbaru</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Footer */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={handleRefreshFromSheet}
                className="text-xs text-teal-700 font-bold hover:underline flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Cek Ulang Spreadsheet</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSetupModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
