import React, { useState, useEffect, useMemo, useRef, Suspense, lazy } from 'react';
import {
  ArrowUpCircle,
  ArrowDownCircle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Clock,
  CheckCircle,
  XCircle,
  PlusSquare,
  List,
  CheckSquare,
  Square,
  BarChart2,
  Printer,
  Settings,
  LogOut,
  Menu,
  X,
  Bell,
  Search,
  Paperclip,
  Eye,
  FileText,
  Download,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  FolderOpen,
  Camera,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  TrendingUp,
  CreditCard,
  Building,
  Check,
  Calendar,
  Layers,
  HelpCircle,
  Hash,
  Coins,
  MessageSquare,
  Key,
  Lock,
  Trash2,
  Database,
  ExternalLink,
  LayoutGrid,
  Maximize2,
  Sparkles,
  Users,
  QrCode,
  BookOpen,
  Unlink,
  Table,
  Edit3,
  Save,
  Wallet,
  Send,
  Image as ImageIcon,
  PanelLeftClose,
  PanelLeftOpen,
  UserCheck2
} from 'lucide-react';
import { ViewErrorBoundary } from './components/ViewErrorBoundary';
import { ViewSkeleton } from './components/ViewSkeleton';
import {
  AppTab,
  TxPageSizeOption,
  parseTabFromHash,
  syncHashForTab,
  paginateItems,
  loadSavedPageSize,
  savePageSize
} from './utils/navigationHelpers';

const SummaryInquiryView = lazy(() =>
  import('./components/SummaryInquiryView').then(m => ({ default: m.SummaryInquiryView }))
);
const UserManagementDashboard = lazy(() =>
  import('./components/UserManagementDashboard').then(m => ({ default: m.UserManagementDashboard }))
);
// v3.19.0 — Super Admin Signer Management screen.
const SignerManagementDashboard = lazy(() =>
  import('./components/SignerManagementDashboard').then(m => ({ default: m.SignerManagementDashboard }))
);
const HeaderFormatSetupDashboard = lazy(() =>
  import('./components/HeaderFormatSetupDashboard').then(m => ({ default: m.HeaderFormatSetupDashboard }))
);
const DeptCashOnHandDashboard = lazy(() =>
  import('./components/DeptCashOnHandDashboard').then(m => ({ default: m.DeptCashOnHandDashboard }))
);
// v3.16.4 Phase 1 MVP — project scoping surfaces (all flag-gated; OFF = zero DOM)
import { ProjectSwitcher } from './components/ProjectSwitcher';
import { ProjectCashOnHandCard } from './components/ProjectCashOnHandCard';
import { ProjectsList } from './components/ProjectsList';
import {
  fetchProjectScopingFlag,
  getSavedCurrentProject,
  saveCurrentProject,
  isSuperAdminEmail,
  fetchScopingProjects,
  fetchProjectCashAggregation,
  ProjectCashAggregation
} from './services/projectScopingService';
import type { ScopingProject } from './services/projectScopingService';
// v3.17.2 Phase 2 — Super-Admin create-project form behind ProjectsList's button.
import { CreateProjectModal } from './components/CreateProjectModal';
import { ApprovalLogModal } from './components/ApprovalLogModal';
import { GateSplashScreen } from './components/GateSplashScreen';
import { InstructionModal } from './components/InstructionModal';
import { UserProfileModal } from './components/UserProfileModal';
import { PettyCashVoucherCard } from './components/PettyCashVoucherCard';
import { buildApprovalLogQrUrl, generateQrDataUrl, parseApprovalLogFromUrl } from './utils/approvalLogHelper';
import { loadSignerRegistryRemote } from './utils/signerRegistry';
import { Transaction, UserProfile, NewTransactionPayload } from './types';
import {
  getTransactions,
  saveTransactions,
  submitTransaction,
  submitInflowTransaction,
  getNextGlobalNoUrut,
  extractYmFromTxDate,
  generateProjectVoucherNo,
  assignUnnumberedVouchers,
  isUnnumberedVoucherPlaceholder,
  normalizeProjectMonthlyVouchers,
  processApproval,
  processBulkApproval,
  recordPrintVoucher,
  getSettings,
  saveSettings,
  clearAllTransactions,
  updateTransactionAttachment,
  mergeSheetWithLocalPending,
  getPendingSyncTransactions,
  markTransactionsSynced
} from './services/transactionService';
import {
  getSavedProjects,
  fetchProjectsFromGoogleSheet,
  initializeProjectsSheet,
  ProjectInfo
} from './services/projectService';
import { CATEGORIES, normalizeToStandardCategory } from './services/coaEngine';
import {
  logoutGoogle,
  initAuth,
  getSharedDriveSession,
  clearSharedDriveSession,
  saveSharedDriveSession,
  getAccessToken,
  getSharedWebhookUrl,
  saveSharedWebhookUrl,
  clearSharedWebhookUrl,
  signInWithGooglePopup
} from './services/auth';
// v3.16.0 Phase 2 — ADMIN verification for the Google Drive OAuth popup.
import { verifyGoogleEmailIsAdmin } from './services/webhookReadService';
import {
  subscribeToSharedWorkspace,
  fetchSharedWorkspaceFromCloud,
  saveTransactionsToCloud,
  saveWebhookToCloud,
  clearSharedWorkspaceFromCloud,
  testFirestoreConnection
} from './services/firestoreService';
import {
  uploadFileToDrive,
  fetchDriveFileBlob,
  fetchDriveFileBlobViaWebhook,
  listDriveFolderContents,
  ROOT_ATTACHMENT_FOLDER_ID,
  DriveFolderItem
} from './services/driveService';
import SettingsPanel from './components/SettingsPanel';
import VersionFreshnessPanel from './components/VersionFreshnessPanel';
const FeishuEmailAdminPanel = lazy(() => import('./components/FeishuEmailAdminPanel'));
import { sendApprovalReminder } from './services/feishuService';
import {
  restoreSessionFromFirestore,
  clearLocalSession,
  storeLocalSession,
  getSessionTokenForWebhook
} from './services/sessionService';
import {
  inspectLiveGoogleSheet,
  clearSheetInspectionCache,
  syncApprovedTransactionsBackToSheet,
  fixUnnumberedVoucherNumbers,
  SheetAuditReport,
  CONTAINER_SPREADSHEET_ID
} from './services/sheetInspector';
import {
  autoSyncTransactionToWorkspace,
  uploadAttachmentsForTransaction,
  pushPendingTransactionsToSheets,
  getWebhookUrl,
  saveWebhookUrl,
  getWebhookAuthKey,
  saveWebhookAuthKey,
  testWebhookConnection,
  syncApprovalStatusToWorkspace,
  deleteTransactionFromWorkspace
} from './services/autoSyncService';
import { getResolvedWebhookEndpoint, getSiteWebhookDiagnostics } from './config/webhookConfig';
import {
  updateTransactionData,
  deleteTransactionData,
  canUserEditTransaction,
  isTransactionLockedForMaker
} from './services/transactionService';
import {
  autoSyncAllConnectedSheetData,
  syncCashOnHandOnly,
  syncProjectsOnly,
  syncUsersOnly,
  syncTransactionsOnly
} from './services/unifiedSheetSyncService';
import {
  saveStoredAttachment,
  getStoredAttachment,
  blobToDataUrl,
  StoredAttachment
} from './services/attachmentStorage';
import type { EditAttachedFile } from './components/EditTransactionModal';
const EditTransactionModal = lazy(() =>
  import('./components/EditTransactionModal').then(m => ({ default: m.EditTransactionModal }))
);
import { DeleteConfirmationModal } from './components/DeleteConfirmationModal';
import { LoginPage } from './components/LoginPage';
const ReceiptScannerModal = lazy(() =>
  import('./components/ReceiptScannerModal').then(m => ({ default: m.ReceiptScannerModal }))
);
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { AnimatePresence } from 'framer-motion';
import {
  AnimatedModalBackdrop,
  AnimatedModalCard,
  StaggerCard,
  SpringToggleSwitch
} from './components/MotionPrimitives';
// v3.14.3 P1-5: PWAInstallButton import removed — PWA install path is dead code.
import { OfflineIndicator } from './components/OfflineIndicator';
import { VersionCheckBanner } from './components/VersionCheckBanner';
// v3.18.0 P2 — installable PWA hint (Android install banner / iOS Add-to-Home-Screen guidance).
import { PwaInstallHint } from './components/PwaInstallHint';
import { SystemModeControlCard } from './components/SystemModeControlCard';
import { MaintenanceOverlay } from './components/MaintenanceOverlay';
import {
  AppSystemMode,
  SystemModeState,
  getCachedSystemMode,
  fetchSystemMode,
  watchSystemMode,
  updateSystemMode
} from './services/systemModeService';
// v3.19.0 (REQ 6): GLOBAL hide/show retired signer names switch (server-side
// authoritative — deliberately NOT a per-browser getSettings() flag).
import {
  SignerDisplayState,
  getCachedSignerDisplay,
  fetchSignerDisplay,
  watchSignerDisplay,
  updateSignerDisplay
} from './services/signerDisplayService';
import { getSavedCashOnHandEntries, CashOnHandEntry, collectOwnedDepartments, normalizeDepartmentName } from './services/cashOnHandService';
// v3.15.7 FIX-1: single-source-of-truth arbitration for transactions & CoH state.
import { reconcile, stableContentHash, ReconcileSource } from './services/dataReconciler';
import { useLanguage, LanguageSwitcher, formatRoleDisplayName, googleAuthErrorText, adminVerifyErrorText } from './utils/i18n';
import {
  formatRupiah,
  formatNumberID,
  parseCurrency,
  getEmbedPreviewUrl,
  extractCleanUrl,
  extractDriveFileId,
  getDocsViewerFallbackUrl,
  formatVoucherDateEn,
  formatToDmy,
  formatToYmd,
  parseSheetDate
} from './utils/formatters';
// v3.17.13 (Batch C DL-01): voucher tax math extracted from the two duplicated
// inline blocks (expense-form preview panel + submit-warning voucher table).
import { computeVoucherTaxes } from './utils/computeVoucherTaxes';
import {
  isDemoViewerUser,
  setDemoViewerMaskActive,
  MASKED_RUPIAH
} from './utils/demoViewerMask';
import { GateLogoIcon } from './components/BrandLogos';
import { GATE_LOGO_BASE64 } from './constants/logoData';

const FALLBACK_EMPTY_USER: UserProfile = {
  email: '',
  name: 'Tamu',
  role: 'VIEWER',
  department: 'GUEST',
  assignedProject: 'ALL',
  initials: 'GS'
};

export default function App() {
  const { t, language } = useLanguage();
  // Restore active user from localStorage if logged in, otherwise null (requires login on initial load)
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('gate_active_user_v1');
      if (saved) {
        const u = JSON.parse(saved);
        return u;
      }
    } catch {}
    return null;
  });
  const lastLoginAtRef = useRef<number>(0);

  const user = currentUser || FALLBACK_EMPTY_USER;
  const isDemoViewer = isDemoViewerUser(currentUser);
  // Keep centralized display mask synchronized during render so Demo Viewer never sees raw figures flash.
  setDemoViewerMaskActive(isDemoViewer);
  // v3.16.4: 'projects' tab added — only reachable when the project-scoping
  // flag is ON and the user is Admin-or-above (guarded below + in navGroups).
  // v3.18.7: Synchronized with browser hash routing (#/dashboard, #/transaksi, etc.)
  // while preserving ?feishu_action=... and ?approval_log=... query parameters.
  const [activeTab, setActiveTabState] = useState<AppTab>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    return parseTabFromHash(window.location.hash) || 'dashboard';
  });
  const setActiveTab = (nextTab: AppTab, options?: { replace?: boolean }) => {
    setActiveTabState(nextTab);
    syncHashForTab(nextTab, options);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Normalize initial empty/unknown hash via replaceState so Back button does not trap
    const parsedInitial = parseTabFromHash(window.location.hash);
    if (!parsedInitial) {
      syncHashForTab(activeTab, { replace: true });
    }
    const handleHashChange = () => {
      const target = parseTabFromHash(window.location.hash);
      if (target) {
        setActiveTabState(target);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // v3.16.4 Phase 1 MVP — PROJECT_SCOPING_ENABLED flag gate. Fail-closed:
  // defaults OFF; the async reader (System_Config tab via read_sheet) can only
  // ever switch it ON when the literal 'ON' is present. When OFF, every
  // flag-gated surface below renders nothing → UI identical to v3.16.3.
  const [projectScopingEnabled, setProjectScopingEnabled] = useState(false);
  const [currentProjectScope, setCurrentProjectScopeState] = useState<string>(() => getSavedCurrentProject());
  const setCurrentProjectScope = (code: string) => {
    setCurrentProjectScopeState(code);
    saveCurrentProject(code);
  };

  useEffect(() => {
    let alive = true;
    fetchProjectScopingFlag()
      .then(on => { if (alive) setProjectScopingEnabled(on); })
      .catch(() => { /* fail-closed: stays false */ });
    return () => { alive = false; };
  }, []);

  // v3.17.2 Phase 2 — real scoping data (replaces the Phase 1 MOCK_*
  // constants). Everything below is flag-gated: when the flag is OFF no fetch
  // fires and the state stays empty, so OFF rendering stays identical to
  // v3.17.1.
  const [scopingProjectsList, setScopingProjectsList] = useState<ScopingProject[]>([]);
  const [scopingCash, setScopingCash] = useState<ProjectCashAggregation>({ cashByProject: [], unassignedAmount: 0, totalCash: 0 });
  const [showCreateProjectModal, setShowCreateProjectModal] = useState(false);

  const refreshScopingProjects = () => {
    fetchScopingProjects()
      .then(res => setScopingProjectsList(res.projects))
      .catch(() => setScopingProjectsList([]));
  };

  // Project registry: fetched only while the flag is ON; cleared when OFF.
  useEffect(() => {
    if (!projectScopingEnabled) {
      setScopingProjectsList([]);
      setScopingCash({ cashByProject: [], unassignedAmount: 0, totalCash: 0 });
      return;
    }
    let alive = true;
    fetchScopingProjects()
      .then(res => { if (alive) setScopingProjectsList(res.projects); })
      .catch(() => { if (alive) setScopingProjectsList([]); });
    return () => { alive = false; };
  }, [projectScopingEnabled]);

  // Per-project cash aggregation: dashboard card is only rendered in the
  // consolidated 'ALL' scope, so fetch there (re-runs when the registry
  // loads or the scope returns to 'ALL').
  useEffect(() => {
    if (!projectScopingEnabled || currentProjectScope !== 'ALL') return;
    let alive = true;
    fetchProjectCashAggregation(scopingProjectsList)
      .then(agg => { if (alive) setScopingCash(agg); })
      .catch(() => { if (alive) setScopingCash({ cashByProject: [], unassignedAmount: 0, totalCash: 0 }); });
    return () => { alive = false; };
  }, [projectScopingEnabled, currentProjectScope, scopingProjectsList]);

  const [transactions, setTransactionsState] = useState<Transaction[]>(() => getTransactions());
  const [cashOnHandEntries, setCashOnHandEntriesState] = useState<CashOnHandEntry[]>(() => getSavedCashOnHandEntries());

  // v3.15.7 FIX-1 — single data-reconciliation gate (fixes flickering numbers).
  // Every write to `transactions` / `cashOnHandEntries` funnels through the
  // guarded setters below. The arbitrator (src/services/dataReconciler.ts):
  //   1. drops a payload identical to what is already applied → NO re-render
  //      (N sources carrying the same sheet state = exactly one render);
  //   2. drops a late response from an OLDER fetch (start-stamp comparison),
  //      so out-of-order webhook responses can no longer clobber fresh data;
  //   3. lets a local user mutation always win and bumps the stamp, so an
  //      in-flight stale response can no longer overwrite what the user
  //      just saved.
  // Google Spreadsheet (webhook) stays the single source of truth; the
  // localStorage copy is only a first-paint placeholder (source 'local',
  // stamp 0) and loses any conflict against sheet-derived data.
  // Local-mutation call sites keep calling setTransactions(next) unchanged —
  // meta defaults to { source: 'mutation' }. Async sources (sheet fetch /
  // autosync / cache restore / cross-tab events) MUST pass explicit meta
  // with the stamp captured when their fetch STARTED.
  type ApplyDataMeta = { source: ReconcileSource; stamp?: number };
  const setTransactions = (next: Transaction[], meta?: ApplyDataMeta) => {
    const source: ReconcileSource = meta?.source ?? 'mutation';
    const stamp = meta?.stamp ?? Date.now();
    const hash = stableContentHash(next, (t) => String(t.txId ?? ''));
    const verdict = reconcile('transactions', hash, source, stamp);
    if (verdict.action !== 'apply') return; // skip-equal / skip-stale: no render
    setTransactionsState(next);
  };
  const setCashOnHandEntries = (next: CashOnHandEntry[], meta?: ApplyDataMeta) => {
    const source: ReconcileSource = meta?.source ?? 'mutation';
    const stamp = meta?.stamp ?? Date.now();
    const hash = stableContentHash(next, (e) => String(e.id || e.noOrder || ''));
    const verdict = reconcile('cashOnHand', hash, source, stamp);
    if (verdict.action !== 'apply') return; // skip-equal / skip-stale: no render
    setCashOnHandEntriesState(next);
  };
  const [googleUser, setGoogleUser] = useState<any>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'ok' | 'err' | 'info' } | null>(null);

  // v3.12.14: Super Admin toggle for the approval-log QR on voucher modal & print.
  // Initialised from getSettings() so the UI reflects the persisted state.
  const [showQrOnVoucher, setShowQrOnVoucher] = useState<boolean>(
    () => getSettings().SHOW_QR_ON_VOUCHER !== 'FALSE'
  );

  // Live / Maintenance operational mode (Super Admin controlled)
  const [systemMode, setSystemMode] = useState<SystemModeState>(() => getCachedSystemMode());
  const [isUpdatingSystemMode, setIsUpdatingSystemMode] = useState(false);
  const [isCheckingSystemMode, setIsCheckingSystemMode] = useState(false);
  const [showAdminLoginDuringMaintenance, setShowAdminLoginDuringMaintenance] = useState(false);

  // v3.19.0 (REQ 6): GLOBAL "hide retired signer names on vouchers" switch.
  // Cached value seeds the UI; fetch + Firestore onSnapshot keep every device
  // in sync. The display layer (signerRegistry) already read the same cache at
  // module init, so the print path is correct even before this resolves.
  const [signerDisplay, setSignerDisplay] = useState<SignerDisplayState>(() => getCachedSignerDisplay());
  const [isUpdatingSignerDisplay, setIsUpdatingSignerDisplay] = useState(false);

  // Google Workspace Connection Modal State (v3.14.2: webhook-only — OAuth &
  // manual-token connection methods removed)
  const [showGoogleConnectModal, setShowGoogleConnectModal] = useState(false);
  const [webhookUrl, setWebhookUrlState] = useState<string | null>(() => getWebhookUrl());
  const [webhookInput, setWebhookInput] = useState(() => getWebhookUrl() || '');
  const [webhookSecretInput, setWebhookSecretInput] = useState(() => getWebhookAuthKey() || '');
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);

  // Transaction Edit & Delete State
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);

  // Mobile & Desktop Sidebar Drawer State (Default when login: always open)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [isAppOnline, setIsAppOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [isGateOpening, setIsGateOpening] = useState(true);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showInstructionModal, setShowInstructionModal] = useState(false);

  // Parent-level failsafe so GateSplashScreen never hangs even if browser throttles child timers
  useEffect(() => {
    if (!isGateOpening) return;
    const splashFailsafe = setTimeout(() => {
      setIsGateOpening(false);
    }, 2300);
    return () => clearTimeout(splashFailsafe);
  }, [isGateOpening]);

  useEffect(() => {
    const handleOnline = () => setIsAppOnline(true);
    const handleOffline = () => setIsAppOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);
  const [syncedProjects, setSyncedProjects] = useState<ProjectInfo[]>(() => getSavedProjects());
  const [isSyncingProjects, setIsSyncingProjects] = useState(false);

  // Live Sheet Inspection State
  const [inspecting, setInspecting] = useState(false);
  const [isWritingBack, setIsWritingBack] = useState(false);
  const [isFixingVouchers, setIsFixingVouchers] = useState(false);
  const [sheetReport, setSheetReport] = useState<SheetAuditReport | null>(null);
  const [sheetIdInput, setSheetIdInput] = useState(CONTAINER_SPREADSHEET_ID);
  const [inspectError, setInspectError] = useState<string | null>(null);

  // Search, Debounce, Pagination & Filters
  const [txSearch, setTxSearch] = useState('');
  const [debouncedTxSearch, setDebouncedTxSearch] = useState('');
  const [txPage, setTxPage] = useState(1);
  const [txPageSize, setTxPageSize] = useState<TxPageSizeOption>(() => loadSavedPageSize());
  const txSearchInputRef = useRef<HTMLInputElement | null>(null);
  const txListTopRef = useRef<HTMLDivElement | null>(null);
  const [txFilter, setTxFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [dashboardProjectFilter, setDashboardProjectFilter] = useState<string>('ALL');
  const [selectedTableProjectFilter, setSelectedTableProjectFilter] = useState<string>('ALL');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('ALL');

  // Sorting state for Daftar Mutasi Kas Table
  const [txSortField, setTxSortField] = useState<'txDate' | 'voucherNo' | 'description' | 'simplifiedCategory' | 'amount' | 'status' | 'noUrut'>('txDate');
  const [txSortDirection, setTxSortDirection] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedTxSearch(txSearch);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [txSearch]);

  useEffect(() => {
    setTxPage(1);
  }, [debouncedTxSearch, txFilter, selectedTableProjectFilter, selectedDeptFilter, txSortField, txSortDirection, txPageSize]);

  const handleChangeTxPageSize = (nextSize: TxPageSizeOption) => {
    setTxPageSize(nextSize);
    savePageSize(nextSize);
  };

  const handleToggleSort = (field: 'txDate' | 'voucherNo' | 'description' | 'simplifiedCategory' | 'amount' | 'status' | 'noUrut') => {
    if (txSortField === field) {
      setTxSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setTxSortField(field);
      setTxSortDirection(field === 'txDate' || field === 'amount' || field === 'noUrut' ? 'desc' : 'asc');
    }
  };
  const [reportProjectFilter, setReportProjectFilter] = useState<string>('ALL');
  const [reportStartDate, setReportStartDate] = useState<string>('');
  const [reportEndDate, setReportEndDate] = useState<string>('');

  const [reportDatePreset, setReportDatePresetState] = useState<'all' | 'today' | 'this_month' | 'last_month' | 'last_30_days'>('all');

  const setReportDatePreset = (preset: 'all' | 'today' | 'this_month' | 'last_month' | 'last_30_days') => {
    setReportDatePresetState(preset);
    const now = new Date();
    const formatYmd = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    if (preset === 'all') {
      setReportStartDate('');
      setReportEndDate('');
    } else if (preset === 'today') {
      const todayStr = formatYmd(now);
      setReportStartDate(todayStr);
      setReportEndDate(todayStr);
    } else if (preset === 'this_month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setReportStartDate(formatYmd(start));
      setReportEndDate(formatYmd(end));
    } else if (preset === 'last_month') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      setReportStartDate(formatYmd(start));
      setReportEndDate(formatYmd(end));
    } else if (preset === 'last_30_days') {
      const start = new Date();
      start.setDate(now.getDate() - 30);
      setReportStartDate(formatYmd(start));
      setReportEndDate(formatYmd(now));
    }
  };
  const [showTopUpModal, setShowTopUpModal] = useState(false);
  const [topUpProject, setTopUpProject] = useState('26IN04');
  const [topUpAmount, setTopUpAmount] = useState('');
  const [topUpDate, setTopUpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [topUpSource, setTopUpSource] = useState('PT. GEOTEKINDO - HO FINANCE JAKARTA');
  const [topUpDesc, setTopUpDesc] = useState('');

  // Input Form State
  const [formProject, setFormProject] = useState('26IN04');
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [formVendor, setFormVendor] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formDept, setFormDept] = useState(user.department);
  const [formPic, setFormPic] = useState(user.name);
  const [formInv, setFormInv] = useState('');
  const [formAmount, setFormAmount] = useState<string>('');
  const [formHasPpn, setFormHasPpn] = useState(false);
  const [formPpnPct, setFormPpnPct] = useState(11);
  const [formHasPph23, setFormHasPph23] = useState(false);
  const [formPph23Pct, setFormPph23Pct] = useState(2);
  // v3.12.6: PPh 21 added to form (default 2.5% per Pak Djolly).
  // Was previously hardcoded to false; now toggleable like PPN and PPh 23.
  const [formHasPph21, setFormHasPph21] = useState(false);
  const [formPph21Pct, setFormPph21Pct] = useState(2.5);
  // v3.12.7: Tanpa NPWP (no NPWP / no taxpayer ID) — when checked, the
  // withholding tax rate is doubled (Indonesian tax law: PP 23 / 21 / 4(2)
  // is 100% higher when the payee cannot present an NPWP). PPN (VAT) is
  // NOT affected since it's a consumption tax, not a withholding.
  const [formTanpaNpwp, setFormTanpaNpwp] = useState(false);
  // v3.12.8: PPh 4(2) state — was missing in the v3.12.8 commit because
  // the form-state declaration never landed (only the Settings panel field
  // and the disabled-flag on Tanpa NPWP did). Now wired through end-to-end.
  const [formHasPph42, setFormHasPph42] = useState(false);
  const [formPph42Pct, setFormPph42Pct] = useState(10);
  // v3.12.9: NPWP (Nomor Pokok Wajib Pajak) of the payee. Optional, but
  // when present and a tax transaction is in scope, it is shown on the
  // voucher (modal + printed PDF). Disabled when Tanpa NPWP is checked.
  // Accepts either 15 raw digits or formatted (XX.XXX.XXX.X-XXX.XXX).
  const [formVendorNpwp, setFormVendorNpwp] = useState('');
  // v3.12.15: Bank charge / transfer fee state (nominal rupiah).
  // Not subject to PPh withholding. Creates a _BC child row.
  const [formBankCharge, setFormBankCharge] = useState<string>('');
  // v3.17.16: optional PPh taxable base (raw text). Empty -> full-DPP legacy path.
  const [formWhtBase, setFormWhtBase] = useState<string>('');
  const [showFormTaxSection, setShowFormTaxSection] = useState(false);
  const [formFiles, setFormFiles] = useState<{
    name: string;
    size: string;
    blob?: Blob;
    previewUrl?: string;
  }[]>([]);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scannerInitialFile, setScannerInitialFile] = useState<File | null>(null);
  const [scannerTargetTx, setScannerTargetTx] = useState<Transaction | null>(null);
  const [previewPdfModalUrl, setPreviewPdfModalUrl] = useState<string | null>(null);
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);

  // Approval State
  const [rejectingTxId, setRejectingTxId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [approvalStageFilter, setApprovalStageFilter] = useState<'ALL' | 'PENDING_SM' | 'PENDING_PM'>('ALL');
  const [selectedApprovalProjectFilter, setSelectedApprovalProjectFilter] = useState<string>('ALL');
  const [approvalAgingOnly, setApprovalAgingOnly] = useState<boolean>(false);
  const [remindingTxId, setRemindingTxId] = useState<string | null>(null);

  // Selected for Bulk Operations
  const [selectedVoucherIds, setSelectedVoucherIds] = useState<string[]>([]);
  const [printTabFilter, setPrintTabFilter] = useState<'ALL' | 'PENDING' | 'APPROVED'>('ALL');
  const [printProjectFilter, setPrintProjectFilter] = useState<string>('ALL');
  const [printStartDate, setPrintStartDate] = useState<string>('');
  const [printEndDate, setPrintEndDate] = useState<string>('');
  const [selectedApprovalIds, setSelectedApprovalIds] = useState<string[]>([]);
  const [selectedTxTableIds, setSelectedTxTableIds] = useState<string[]>([]);
  const [showBulkRejectModal, setShowBulkRejectModal] = useState(false);
  const [bulkRejectNote, setBulkRejectNote] = useState('');
  const [bulkRejectSource, setBulkRejectSource] = useState<'approval' | 'table'>('approval');

  // Detail Modal & 2-in-1 Dual Preview
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [detailModalTab, setDetailModalTab] = useState<'split' | 'voucher' | 'attachment' | 'info'>('split');
  const [isRefreshingCurrentTx, setIsRefreshingCurrentTx] = useState(false);
  const [customDriveInput, setCustomDriveInput] = useState('');
  const [isEditingAttachmentUrl, setIsEditingAttachmentUrl] = useState(false);
  const [previewMode, setPreviewMode] = useState<'blob' | 'drive' | 'docs'>('blob');
  const [blobPreviewUrl, setBlobPreviewUrl] = useState<string | null>(null);
  const [isFetchingBlob, setIsFetchingBlob] = useState(false);
  const [blobError, setBlobError] = useState<string | null>(null);
  const [voucherPreviewTx, setVoucherPreviewTx] = useState<Transaction | null>(null);
  const [localAttachment, setLocalAttachment] = useState<StoredAttachment | null>(null);
  const [showSubmitWarningModal, setShowSubmitWarningModal] = useState(false);

  // Load persistent uploaded attachment from IndexedDB for selected transaction
  useEffect(() => {
    let isMounted = true;
    if (selectedTx) {
      getStoredAttachment(selectedTx.txId).then(att => {
        if (!isMounted) return;
        if (att) {
          setLocalAttachment(att);
        } else if (selectedTx.voucherNo) {
          getStoredAttachment(selectedTx.voucherNo).then(vAtt => {
            if (isMounted) setLocalAttachment(vAtt);
          });
        } else {
          setLocalAttachment(null);
        }
      });
    } else {
      setLocalAttachment(null);
    }
    return () => {
      isMounted = false;
    };
  }, [selectedTx]);

  // Listen to attachment saved events to update preview reactively
  useEffect(() => {
    const handleAttachmentSaved = (e: any) => {
      if (selectedTx && (e.detail?.txId === selectedTx.txId || e.detail?.voucherNo === selectedTx.voucherNo)) {
        getStoredAttachment(selectedTx.txId).then(att => {
          if (att) setLocalAttachment(att);
        });
      }
    };
    window.addEventListener('gate_attachment_saved', handleAttachmentSaved);
    return () => window.removeEventListener('gate_attachment_saved', handleAttachmentSaved);
  }, [selectedTx]);

  // Digital Approval Log Verification Modal State (from QR Code scan or UI click)
  const [activeApprovalLogTx, setActiveApprovalLogTx] = useState<Transaction | null>(null);
  const [scannedApprovalLog, setScannedApprovalLog] = useState<ReturnType<typeof parseApprovalLogFromUrl>>(null);

  // Feishu / Internal Email Interactive Card Deep-Link Quick Action State
  const [feishuQuickAction, setFeishuQuickAction] = useState<{
    action: 'approve' | 'reject' | 'view';
    txId: string;
    voucherNo: string;
  } | null>(null);
  const [feishuQuickRejectReason, setFeishuQuickRejectReason] = useState('');

  useEffect(() => {
    const parsed = parseApprovalLogFromUrl();
    if (parsed) {
      setScannedApprovalLog(parsed);
    }
    // Best-effort live signer-registry refresh (works logged-out; feeds the
    // public QR scan page so cleared/resigned names never show as live approvers).
    loadSignerRegistryRemote().catch(() => undefined);
    try {
      const params = new URLSearchParams(window.location.search);
      const fAction = (params.get('feishu_action') || '').trim().toLowerCase();
      const fTxId = (params.get('txId') || '').trim();
      const fVoucher = (params.get('voucher') || '').trim();
      if ((fAction === 'approve' || fAction === 'reject' || fAction === 'view') && (fTxId || fVoucher)) {
        setFeishuQuickAction({
          action: fAction as 'approve' | 'reject' | 'view',
          txId: fTxId,
          voucherNo: fVoucher
        });
      }
    } catch {}
  }, []);

  const feishuQuickTargetTx = useMemo(() => {
    if (!feishuQuickAction) return null;
    const { txId, voucherNo } = feishuQuickAction;
    return (
      transactions.find(
        t =>
          (txId && t.txId === txId) ||
          (voucherNo && t.voucherNo && t.voucherNo.toUpperCase() === voucherNo.toUpperCase())
      ) || null
    );
  }, [feishuQuickAction, transactions]);

  const clearFeishuQuickActionFromUrl = () => {
    setFeishuQuickAction(null);
    setFeishuQuickRejectReason('');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('feishu_action');
      url.searchParams.delete('txId');
      url.searchParams.delete('voucher');
      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
    } catch {}
  };

  // Sync Maker / Logged-in User into form fields (strictly locked from sheet users)
  useEffect(() => {
    if (user) {
      const normalizedName = user.name || '';
      const normalizedDept = user.department || '';
      setFormPic(normalizedName);
      setFormDept(normalizedDept);
      if (user.assignedProject && user.assignedProject !== 'ALL') {
        setFormProject(user.assignedProject);
      }
    }
  }, [user.name, user.department, user.assignedProject, user.email]);

  // Count pending offline sync transactions
  const pendingSyncCount = transactions.filter(t => t.syncStatus === 'pending_sync').length;

  // Background auto-sync listener when browser reconnects to internet
  useEffect(() => {
    const handleOnline = async () => {
      if ((webhookUrl || getWebhookUrl() || googleToken) && pendingSyncCount > 0) {
        try {
          const res = await pushPendingTransactionsToSheets(googleToken, sheetIdInput.trim());
          if (res.pushedCount > 0) {
            showToast(`Koneksi pulih: ${res.pushedCount} transaksi offline otomatis disinkronkan ke Google Sheet!`, 'ok');
            setTransactions(getTransactions());
          }
        } catch (e) {
          console.warn('Auto-sync on reconnect error:', e);
        }
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [webhookUrl, googleToken, sheetIdInput, pendingSyncCount]);

  // Google Drive Root Attachment Folder — v3.18.1: per-site constant from
  // gate.config.json (attachmentFolderId). Formerly a useState with a dead
  // setter; the value never changes at runtime, so the dead state is gone.
  const [driveFolderItems, setDriveFolderItems] = useState<DriveFolderItem[] | null>(null);
  const [isLoadingDriveFolder, setIsLoadingDriveFolder] = useState(false);
  const [driveFolderError, setDriveFolderError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedTx) {
      if (blobPreviewUrl) {
        URL.revokeObjectURL(blobPreviewUrl);
        setBlobPreviewUrl(null);
      }
      setBlobError(null);
      setIsFetchingBlob(false);
      return;
    }

    const effectiveAtt = selectedTx.attachmentUrls || (selectedTx.attachmentIds && (selectedTx.attachmentIds.includes('http') || selectedTx.attachmentIds.includes('drive.google.com') || extractDriveFileId(selectedTx.attachmentIds)) ? selectedTx.attachmentIds : '');
    setCustomDriveInput(selectedTx.attachmentUrls || '');
    setIsEditingAttachmentUrl(false);

    const fileId = extractDriveFileId(effectiveAtt);
    if (fileId) {
      let isCancelled = false;
      setIsFetchingBlob(true);
      setBlobError(null);
      // v3.14.0 P0-1: WEBHOOK-FIRST — semua role (Maker/Checker/Approver/Admin)
      // bisa lihat bukti transaksi tanpa token OAuth di browser. Fallback ke
      // path OAuth lama bila webhook tidak tersedia / gagal.
      fetchDriveFileBlobViaWebhook(fileId).then(async res => {
        if (isCancelled) return;
        if (res.success && res.blobUrl) {
          setIsFetchingBlob(false);
          setBlobPreviewUrl(res.blobUrl);
          setPreviewMode('blob');
          return;
        }
        if (googleToken) {
          const legacy = await fetchDriveFileBlob(fileId, googleToken);
          if (isCancelled) return;
          setIsFetchingBlob(false);
          if (legacy.success && legacy.blobUrl) {
            setBlobPreviewUrl(legacy.blobUrl);
            setPreviewMode('blob');
          } else {
            setBlobError(legacy.error || res.error || null);
            setPreviewMode('drive');
          }
          return;
        }
        setIsFetchingBlob(false);
        setBlobError(res.error || null);
        setPreviewMode('drive');
      });
      return () => {
        isCancelled = true;
      };
    } else {
      setBlobPreviewUrl(null);
      setIsFetchingBlob(false);
      setPreviewMode('drive');
    }
  }, [selectedTx?.txId, selectedTx?.attachmentUrls, selectedTx?.attachmentIds, googleToken]);

  useEffect(() => {
    // v3.18.5: listener toast config-kosong didaftarkan DI SINI — di effect yang
    // memasang sync pertama, SEBELUM panggilan sync manapun. Effect mount React
    // berjalan berurutan sesuai urutan sumber, jadi mendaftarkan di effect
    // belakangan (v3.18.4) membuat sync pertama berjalan tanpa listener: flag
    // configMissingNotified sudah true dan toast tidak pernah tampil.
    const handleSyncConfigMissing = (e: Event) => {
      const msg = (e as CustomEvent).detail?.message;
      if (msg) showToast(msg, 'err');
    };
    window.addEventListener('gate_sync_config_missing', handleSyncConfigMissing);

    // 1. Load local transactions immediately (first-paint placeholder only —
    // v3.15.7 FIX-1: source 'local' with stamp 0 loses any conflict against
    // sheet data and renders nothing when the sheet returns equal content).
    const localTxs = getTransactions();
    setTransactions(localTxs, { source: 'local', stamp: 0 });

    // 2. Check local shared drive session & Webhook
    const siteDiag = getSiteWebhookDiagnostics();
    if (siteDiag.ok) {
      try {
        const localWebhook = getWebhookUrl();
        if (localWebhook) {
          setWebhookUrlState(localWebhook);
        }
      } catch {}
    }
    const sharedSession = getSharedDriveSession();
    if (sharedSession.isConnected && sharedSession.token) {
      setGoogleToken(sharedSession.token);
      setGoogleUser(sharedSession.meta || {
        email: 'finance.geotekindo@gmail.com',
        displayName: 'Google Workspace Geotekindo'
      });
    }

    // Direct cloud fetch for shared workspace (handles freshly opened devices/incognito tabs immediately)
    fetchSharedWorkspaceFromCloud().then(cloudSession => {
      if (cloudSession?.webhookUrl) {
        setWebhookUrlState(cloudSession.webhookUrl);
        saveWebhookUrl(cloudSession.webhookUrl);
      }
      if (cloudSession?.authKey) {
        saveWebhookAuthKey(cloudSession.authKey);
        setWebhookSecretInput(cloudSession.authKey);
      }
      // Self-healing: If Cloud Firestore has no webhook yet, but this browser (e.g. Super Admin's testing browser)
      // already has a valid webhook connected locally, automatically propagate it to Cloud Firestore so all devices sync!
      if (!cloudSession?.webhookUrl && siteDiag.ok) {
        try {
          const localUrl = getWebhookUrl();
          const localKey = getWebhookAuthKey();
          if (localUrl && localUrl.trim().length > 0) {
            saveWebhookToCloud(localUrl, localKey).catch(() => {});
          }
        } catch {}
      }

      if (cloudSession && cloudSession.token) {
        setGoogleToken(cloudSession.token);
        setGoogleUser(cloudSession.userMeta || {
          email: 'finance.geotekindo@gmail.com',
          displayName: 'Google Workspace Geotekindo'
        });
        saveSharedDriveSession(cloudSession.token, cloudSession.userMeta || {
          email: 'finance.geotekindo@gmail.com',
          displayName: 'Google Workspace Geotekindo'
        });
      }
      // Auto-sync connected Google Sheet data only if user is already logged in (bypass cache)
      if (localStorage.getItem('gate_active_user_v1')) {
        clearSheetInspectionCache();
        autoSyncAllConnectedSheetData({
          token: cloudSession?.token,
          sheetId: CONTAINER_SPREADSHEET_ID,
          silent: true,
          force: true
        }).catch(e => console.warn('Background all sheets auto-sync notice:', e));
      }
    }).catch(e => console.warn('Cloud workspace fetch notice:', e));

    // 3. Test & Connect to Cloud Firestore
    testFirestoreConnection().catch(e => console.warn('Firestore test notice:', e));

    // 4. Real-time Cloud Firestore Workspace Listener (Works across different devices & incognito tabs!)
    let isFirstWorkspaceSnapshot = true;
    const unsubWorkspace = subscribeToSharedWorkspace((cloudSession) => {
      if (cloudSession.isConnected) {
        if (cloudSession.webhookUrl) {
          setWebhookUrlState(cloudSession.webhookUrl);
          saveWebhookUrl(cloudSession.webhookUrl);
        }
        if (cloudSession.authKey) {
          saveWebhookAuthKey(cloudSession.authKey);
          setWebhookSecretInput(cloudSession.authKey);
        }
        if (cloudSession.token) {
          setGoogleToken(cloudSession.token);
          setGoogleUser(cloudSession.meta || {
            email: 'finance.geotekindo@gmail.com',
            displayName: 'Google Workspace Geotekindo'
          });
          saveSharedDriveSession(cloudSession.token, cloudSession.meta || {
            email: 'finance.geotekindo@gmail.com',
            displayName: 'Google Workspace Geotekindo'
          });
        }
        // Only trigger a fresh sync on subsequent workspace connection changes (initial mount is handled by single-flight startup sync)
        if (!isFirstWorkspaceSnapshot && localStorage.getItem('gate_active_user_v1')) {
          clearSheetInspectionCache();
          autoSyncAllConnectedSheetData({
            token: cloudSession.token,
            sheetId: CONTAINER_SPREADSHEET_ID,
            silent: true,
            force: true
          }).catch(e => console.warn('Workspace all sheets sync notice:', e));
        }
        isFirstWorkspaceSnapshot = false;
      } else {
        isFirstWorkspaceSnapshot = false;
        // Keep canonical gate.config.json webhook endpoint active if configured
        const canonicalWebhook = getWebhookUrl();
        setWebhookUrlState(canonicalWebhook || null);
        if (!canonicalWebhook) {
          saveWebhookUrl('');
        }
        setGoogleToken(null);
        setGoogleUser(null);
      }
    });

    initAuth(
      (gUser, token) => {
        if (token) {
          setGoogleUser(gUser);
          setGoogleToken(token);
        }
      },
      () => {
        const shared = getSharedDriveSession();
        if (shared.isConnected && shared.token) {
          setGoogleToken(shared.token);
          setGoogleUser(shared.meta);
        }
      }
    );

    // v3.14.0 Paket 1: RESTORE SESI PERSISTEN dari Firestore saat aplikasi
    // dibuka (lintas perangkat / restart browser). Sekaligus tangani kasus user
    // yang sempat terjebak di sesi lokal tanpa token: pulihkan token dari Firestore,
    // atau arahkan ke halaman Login bila online dan tidak ada antrean lokal pending.
    let restoreCancelled = false;
    try {
      const savedActiveRaw = localStorage.getItem('gate_active_user_v1');
      if (!savedActiveRaw) {
        restoreSessionFromFirestore().then(restored => {
          if (restoreCancelled || !restored) return;
          lastLoginAtRef.current = Date.now();
          try {
            localStorage.setItem('gate_active_user_v1', JSON.stringify(restored.userProfile));
          } catch {}
          setCurrentUser(restored.userProfile);
          showToast(`${t.welcomeBack}, ${restored.userProfile.name}!`, 'info');
          clearSheetInspectionCache();
          // v3.15.7 FIX-1: stamp when this sync STARTS; the .then() re-read
          // below carries it so a late response from an older sync can't win.
          const restoreSyncStamp = Date.now();
          autoSyncAllConnectedSheetData({
            token: googleToken,
            sheetId: CONTAINER_SPREADSHEET_ID,
            silent: true,
            force: true
          })
            .then(() => {
              setTransactions(getTransactions(), { source: 'autosync', stamp: restoreSyncStamp });
              setCashOnHandEntries(getSavedCashOnHandEntries(), { source: 'autosync', stamp: restoreSyncStamp });
              setSyncedProjects(getSavedProjects());
            })
            .catch(() => {});
        }).catch(() => {});
      } else if (!getSessionTokenForWebhook()) {
        let activeEmail = '';
        try {
          activeEmail = String(JSON.parse(savedActiveRaw)?.email || '').trim().toLowerCase();
        } catch {}
        restoreSessionFromFirestore({ allowUpgradeForEmail: activeEmail || undefined })
          .then(restored => {
            if (restoreCancelled) return;
            if (restored) {
              lastLoginAtRef.current = Date.now();
              try {
                localStorage.setItem('gate_active_user_v1', JSON.stringify(restored.userProfile));
              } catch {}
              setCurrentUser(restored.userProfile);
              showToast(`${t.welcomeBack}, ${restored.userProfile.name}!`, 'info');
              clearSheetInspectionCache();
              const restoreSyncStamp = Date.now();
              autoSyncAllConnectedSheetData({
                token: googleToken,
                sheetId: CONTAINER_SPREADSHEET_ID,
                silent: true,
                force: true
              })
                .then(() => {
                  setTransactions(getTransactions(), { source: 'autosync', stamp: restoreSyncStamp });
                  setCashOnHandEntries(getSavedCashOnHandEntries(), { source: 'autosync', stamp: restoreSyncStamp });
                  setSyncedProjects(getSavedProjects());
                })
                .catch(() => {});
              return;
            }
            const isOnlineNow = typeof navigator === 'undefined' || navigator.onLine !== false;
            if (isOnlineNow && getPendingSyncTransactions().length === 0) {
              try {
                localStorage.removeItem('gate_active_user_v1');
              } catch {}
              clearLocalSession();
              setCurrentUser(null);
              showToast(
                'Sesi login server belum aktif. Silakan masuk kembali agar transaksi langsung tersimpan ke Google Sheet.',
                'info'
              );
            }
          })
          .catch(() => {});
      }
    } catch {}

    return () => {
      restoreCancelled = true;
      if (unsubWorkspace) unsubWorkspace();
      window.removeEventListener('gate_sync_config_missing', handleSyncConfigMissing);
    };
  }, []);

  // v3.18.6 (fix 1): sesi kedaluwarsa (TTL 12 jam) -> bersihkan sesi lokal,
  // paksa kembali ke halaman login, dan tampilkan toast i18n khusus
  // ("Sesi berakhir (12 jam), silakan login kembali"). Dipicu oleh event
  // 'gate_session_expired' yang disiarkan sessionExpiredNotifier saat
  // respons webhook membawa sessionReason SESSION_EXPIRED.
  useEffect(() => {
    const handleSessionExpired = (ev?: Event) => {
      let hasActiveSaved = false;
      try { hasActiveSaved = Boolean(localStorage.getItem('gate_active_user_v1')); } catch {}
      if (!hasActiveSaved && !currentUser) return;
      // Anti-loop guard: jangan paksa logout jika user baru saja berhasil login (< 5 detik)
      if (Date.now() - lastLoginAtRef.current < 5000) return;
      const detail = (ev as CustomEvent<{ reason?: string; message?: string }> | undefined)?.detail;
      setCurrentUser(null);
      try { localStorage.removeItem('gate_active_user_v1'); } catch {}
      clearLocalSession();
      showToast(detail?.message || t.sessionExpired, 'err');
    };
    window.addEventListener('gate_session_expired', handleSessionExpired);
    return () => window.removeEventListener('gate_session_expired', handleSessionExpired);
  }, [t, currentUser]);

  // Guaranteed Auto-Sync for ALL connected Google Sheet data once authenticated (always bypass cache per user login)
  const lastSyncedUserEmailRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentUser) {
      lastSyncedUserEmailRef.current = null;
      return;
    }
    const emailKey = currentUser.email.trim().toLowerCase();
    if (lastSyncedUserEmailRef.current !== emailKey) {
      lastSyncedUserEmailRef.current = emailKey;
      clearSheetInspectionCache();
      // v3.15.7 FIX-1: stamp when this per-login sync STARTS.
      const loginSyncStamp = Date.now();
      autoSyncAllConnectedSheetData({
        token: googleToken,
        sheetId: sheetIdInput.trim(),
        silent: true,
        force: true
      })
        .then(() => {
          setTransactions(getTransactions(), { source: 'autosync', stamp: loginSyncStamp });
          setCashOnHandEntries(getSavedCashOnHandEntries(), { source: 'autosync', stamp: loginSyncStamp });
          setSyncedProjects(getSavedProjects());
        })
        .catch(err => {
          console.warn('Initial background all-sheet auto-sync notice:', err);
        });
    }
  }, [currentUser, googleToken, sheetIdInput]);

  // Synchronize state when custom broadcast events are received:
  useEffect(() => {
    const handleProjectsUpdated = (e: any) => {
      if (e.detail && Array.isArray(e.detail) && e.detail.length > 0) {
        setSyncedProjects(e.detail);
      }
    };
    const handleTransactionsUpdated = (e: any) => {
      // v3.15.7 FIX-1: v3.15.7 services dispatch { items, stamp }; legacy
      // array payloads are still accepted (stamped "now"). Both route through
      // the reconciliation gate as sheet-derived data.
      const detail = e?.detail;
      if (detail && Array.isArray(detail)) {
        setTransactions(detail, { source: 'sheet', stamp: Date.now() });
      } else if (detail && Array.isArray(detail.items)) {
        setTransactions(detail.items, {
          source: 'sheet',
          stamp: typeof detail.stamp === 'number' ? detail.stamp : Date.now()
        });
      }
    };
    const handleCashOnHandUpdated = (e: any) => {
      const detail = e?.detail;
      if (detail && Array.isArray(detail)) {
        setCashOnHandEntries(detail, { source: 'sheet', stamp: Date.now() });
      } else if (detail && Array.isArray(detail.items)) {
        setCashOnHandEntries(detail.items, {
          source: 'sheet',
          stamp: typeof detail.stamp === 'number' ? detail.stamp : Date.now()
        });
      } else {
        // Legacy no-payload signal: reload persisted CoH entries. Treat as
        // committed sheet state so it can never lose to an older in-flight
        // fetch, and equal content still renders nothing.
        setCashOnHandEntries(getSavedCashOnHandEntries(), { source: 'sheet', stamp: Date.now() });
      }
    };
    const handleStorageUpdated = (e: StorageEvent) => {
      if (e.key === 'gate_dept_cash_on_hand_v1') {
        // Cross-tab write = another tab committed CoH data (mirrors the sheet
        // push). Fresh user intent: stamp now, sheet-priority.
        setCashOnHandEntries(getSavedCashOnHandEntries(), { source: 'sheet', stamp: Date.now() });
      }
    };
    window.addEventListener('gate_projects_updated', handleProjectsUpdated);
    window.addEventListener('gate_transactions_updated', handleTransactionsUpdated);
    window.addEventListener('gate_cash_on_hand_updated', handleCashOnHandUpdated);
    window.addEventListener('storage', handleStorageUpdated);
    return () => {
      window.removeEventListener('gate_projects_updated', handleProjectsUpdated);
      window.removeEventListener('gate_transactions_updated', handleTransactionsUpdated);
      window.removeEventListener('gate_cash_on_hand_updated', handleCashOnHandUpdated);
      window.removeEventListener('storage', handleStorageUpdated);
    };
  }, []);

  // Single-Source-of-Truth Sync: Google Sheets via Webhook is the primary source.
  // 1. Initial load renders instantly from localStorage cache (zero delay, zero flicker).
  // 2. Single-flight background sync pulls live Sheet data, overwrites local cache, updates state, and STOPS.
  // 3. Auto-sync only re-runs on tab switch (Tab Navigation below) or when the user returns
  //    to the browser tab after at least 30 seconds of inactivity.
  // 4. Zero recurring setInterval timer — eliminating all dashboard number flickering!
  const lastFocusSyncRef = useRef<number>(Date.now());
  useEffect(() => {
    // 1. Check & inherit shared Google Workspace session if not active yet
    if (!googleToken) {
      fetchSharedWorkspaceFromCloud().then(cloudSession => {
        if (cloudSession && cloudSession.token && cloudSession.isConnected) {
          setGoogleToken(cloudSession.token);
          const meta = cloudSession.userMeta || {
            email: 'finance.geotekindo@gmail.com',
            displayName: 'Google Workspace Geotekindo'
          };
          setGoogleUser(meta);
          saveSharedDriveSession(cloudSession.token, meta);
        }
      }).catch(() => {});
    }

    // 2. Silently flush any local pending sync queue ONLY when logged in with active session token
    const pending = getPendingSyncTransactions();
    const hasLoggedUser = (() => {
      try { return Boolean(localStorage.getItem('gate_active_user_v1')); } catch { return false; }
    })();
    if (pending.length > 0 && hasLoggedUser && getSessionTokenForWebhook()) {
      pushPendingTransactionsToSheets(googleToken).then(pRes => {
        if (pRes.success && pRes.pushedCount > 0) {
          const fresh = getTransactions();
          setTransactions(fresh);
          saveTransactionsToCloud(fresh, true).catch(() => {});
        }
      }).catch(() => {});
    }

    // 3. Re-sync ONLY when logged in and returning to the browser window after >= 30 seconds
    const handleFocusOrVis = () => {
      if (document.visibilityState === 'visible') {
        let isLogged = false;
        try { isLogged = Boolean(localStorage.getItem('gate_active_user_v1')); } catch {}
        if (!isLogged) return;
        const now = Date.now();
        if (now - lastFocusSyncRef.current > 30000) {
          lastFocusSyncRef.current = now;
          autoSyncAllConnectedSheetData({
            token: googleToken,
            sheetId: sheetIdInput.trim(),
            silent: true
          }).catch(() => {});
        }
      }
    };

    window.addEventListener('focus', handleFocusOrVis);
    document.addEventListener('visibilitychange', handleFocusOrVis);

    return () => {
      window.removeEventListener('focus', handleFocusOrVis);
      document.removeEventListener('visibilitychange', handleFocusOrVis);
    };
  }, [googleToken, sheetIdInput]);

  // Tab Navigation Auto-Sync: Auto-pull and sync domain-specific Google Sheet data when switching tabs (bypass cache)!
  const prevTabRef = useRef<string>(activeTab);
  useEffect(() => {
    if (!currentUser) return;
    // Skip redundant initial mount run since startup/login already runs autoSyncAllConnectedSheetData for all sheets
    if (prevTabRef.current === activeTab) return;
    prevTabRef.current = activeTab;

    if (activeTab === 'cash_on_hand') {
      syncCashOnHandOnly(sheetIdInput.trim());
    } else if (activeTab === 'tambah' || activeTab === 'transaksi' || activeTab === 'cetak') {
      syncProjectsOnly(sheetIdInput.trim());
      syncTransactionsOnly(googleToken, sheetIdInput.trim(), true);
    } else if (activeTab === 'kelola_user') {
      syncUsersOnly();
    } else if (activeTab === 'approval' || activeTab === 'dashboard' || activeTab === 'laporan') {
      syncTransactionsOnly(googleToken, sheetIdInput.trim(), true);
      syncCashOnHandOnly(sheetIdInput.trim());
    }
  }, [activeTab, currentUser, googleToken, sheetIdInput]);

  const isSuperAdmin = currentUser ? (
    currentUser.role === 'ADMIN' ||
    currentUser.email.trim().toLowerCase() === 'finance.geotekindo@gmail.com'
  ) : false;

  const showToast = (text: string, type: 'ok' | 'err' | 'info' = 'ok') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Sync global Live / Maintenance mode on boot, Firestore realtime updates, and tab focus
  useEffect(() => {
    let mounted = true;
    fetchSystemMode()
      .then((next) => {
        if (mounted) setSystemMode(next);
      })
      .catch(() => {});

    const unsubscribe = watchSystemMode((next) => {
      if (mounted) {
        setSystemMode(next);
        if (next.mode === 'live') {
          setShowAdminLoginDuringMaintenance(false);
        }
      }
    });

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchSystemMode()
          .then((next) => {
            if (mounted) setSystemMode(next);
          })
          .catch(() => {});
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      mounted = false;
      unsubscribe();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, []);

  // v3.19.0 (REQ 6): sync the GLOBAL hide/show retired-signer-names switch on
  // boot + Firestore realtime updates. Runs for the scan page too (the fetch
  // is authKey-only, session-free), so a logged-out QR scan renders the same
  // hidden state as the printed voucher.
  useEffect(() => {
    let mounted = true;
    fetchSignerDisplay()
      .then((next) => {
        if (mounted) setSignerDisplay(next);
      })
      .catch(() => {});

    const unsubscribe = watchSignerDisplay((next) => {
      if (mounted) setSignerDisplay(next);
    });

    return () => {
      mounted = false;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  /**
   * v3.19.0 (REQ 6): Super Admin flips the GLOBAL switch. Server-side write
   * (webhook `set_signer_display`) + Firestore mirror, so every user on every
   * device picks it up — deliberately unlike the QR toggle, which only writes
   * localStorage in the admin's own browser. Reversible: the switch is a
   * display-layer control only; the underlying approvalSm/approvalPm values
   * are never modified.
   */
  const handleChangeSignerDisplay = async (patch: { hideRetiredSm?: boolean; hideRetiredPm?: boolean }) => {
    setIsUpdatingSignerDisplay(true);
    try {
      const result = await updateSignerDisplay({
        hideRetiredSm: patch.hideRetiredSm ?? signerDisplay.hideRetiredSm,
        hideRetiredPm: patch.hideRetiredPm ?? signerDisplay.hideRetiredPm
      });
      setSignerDisplay(result.state);
      showToast(result.message, result.success ? 'ok' : 'err');
    } finally {
      setIsUpdatingSignerDisplay(false);
    }
  };

  // Gentle auto-recovery poll while in Maintenance mode so blocked users return to Live automatically
  useEffect(() => {
    if (systemMode.mode !== 'maintenance') return;
    let mounted = true;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      fetchSystemMode()
        .then((next) => {
          if (mounted) {
            setSystemMode(next);
            if (next.mode === 'live') {
              setShowAdminLoginDuringMaintenance(false);
            }
          }
        })
        .catch(() => {});
    }, 60000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [systemMode.mode]);

  const handleRefreshSystemMode = async () => {
    setIsCheckingSystemMode(true);
    try {
      const latest = await fetchSystemMode();
      setSystemMode(latest);
      if (latest.mode === 'live') {
        setShowAdminLoginDuringMaintenance(false);
      }
    } finally {
      setIsCheckingSystemMode(false);
    }
  };

  const handleChangeSystemMode = async (
    nextMode: AppSystemMode,
    customMessage: string,
    messageOnly = false
  ) => {
    if (!isSuperAdmin) return;
    setIsUpdatingSystemMode(true);
    try {
      const result = await updateSystemMode({
        mode: nextMode,
        message: customMessage,
        actorName: currentUser?.email || currentUser?.name,
        messageOnly
      });
      setSystemMode(result.state);
      showToast(
        result.message,
        result.success ? (result.needsBackendRedeploy ? 'info' : 'ok') : 'err'
      );
    } finally {
      setIsUpdatingSystemMode(false);
    }
  };

  const handleSaveMaintenanceMessage = async (customMessage: string) => {
    await handleChangeSystemMode(systemMode.mode, customMessage, true);
  };

  // v3.16.0 Phase 2 — the in-app "Login Google / Hubungkan Google" buttons now
  // trigger the GIS token popup directly (ADMIN-only optional Drive layer).
  // The Koneksi Webhook modal stays reachable via the sidebar "Webhook Status"
  // link for webhook URL/secret configuration. Webhook login remains the
  // primary path for ALL users; this OAuth layer only adds Drive access.
  const handleGoogleLogin = async () => {
    if (!isSuperAdmin) {
      showToast(t.loginOnlyAdminCanConnectDrive, 'err');
      return;
    }
    let res: { token: string; email: string; displayName: string; photoURL?: string };
    try {
      res = await signInWithGooglePopup();
    } catch (e: any) {
      // v3.16.0 P0 — auth.ts throws error CODES; display text comes from i18n.
      showToast(googleAuthErrorText(e, t), 'err');
      return;
    }
    // Fail-closed: verify the OAuth email is a registered ADMIN via webhook
    // read_users BEFORE saving any token.
    const admin = await verifyGoogleEmailIsAdmin(res.email).catch(() => ({
      ok: false,
    }));
    if (!admin.ok) {
      // v3.16.0 P0 — code-based detail via i18n; reason stays debug-only.
      showToast(
        t.loginOnlyAdminCanConnectDrive + ' ' + adminVerifyErrorText(admin, t),
        'err'
      );
      return; // token discarded, nothing saved
    }
    const meta = { email: res.email, displayName: res.displayName, photoURL: res.photoURL };
    saveSharedDriveSession(res.token, meta);
    setGoogleToken(res.token);
    setGoogleUser(meta);
    showToast(t('appGoogleDriveConnectedAs', { email: res.email }), 'ok');
  };

  // v3.14.2: handleTriggerGoogleOAuth (Metode 2: OAuth Pop-up) and
  // handleManualTokenSubmit (Metode 3: Token Manual) removed — the Webhook is
  // now the only connection method. Legacy googleToken state is kept solely to
  // restore pre-existing shared OAuth sessions from localStorage/Firestore.

  const handleGoogleDisconnect = async () => {
    // 1. Immediately wipe local storage and state for instant UI update
    clearSharedDriveSession();
    clearSharedWebhookUrl();
    saveWebhookUrl('');
    setWebhookUrlState(null);
    setWebhookInput('');
    setGoogleUser(null);
    setGoogleToken(null);
    try {
      localStorage.removeItem('gate_shared_drive_webhook_v1');
      localStorage.removeItem('gate_shared_drive_connected_v1');
      localStorage.removeItem('gate_shared_drive_token_v1');
      localStorage.removeItem('gate_shared_drive_meta_v1');
      localStorage.removeItem('gate_google_user_meta_v1');
    } catch {}

    // 2. Wipe Cloud Firestore and Google session
    await clearSharedWorkspaceFromCloud().catch(err => console.warn('Cloud clear notice:', err));
    await logoutGoogle().catch(() => {});

    showToast('Koneksi Google Workspace & Webhook berhasil diputuskan.', 'ok');
  };

  const handleDisconnectWebhook = async () => {
    clearSharedWebhookUrl();
    saveWebhookUrl('');
    saveWebhookAuthKey('');
    setWebhookUrlState(null);
    setWebhookInput('');
    setWebhookSecretInput('');
    try {
      localStorage.removeItem('gate_shared_drive_webhook_v1');
    } catch {}
    await saveWebhookToCloud('').catch(() => {});
    showToast('Webhook berhasil diputuskan. Silakan masukkan URL Webhook baru atau perbarui skrip.', 'ok');
  };

  const handleSaveWebhook = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanUrl = webhookInput.trim();
    if (!cleanUrl) {
      showToast('Harap masukkan URL Webhook Google Apps Script.', 'err');
      return;
    }
    setIsTestingWebhook(true);
    const testRes = await testWebhookConnection(cleanUrl);
    setIsTestingWebhook(false);

    saveWebhookUrl(cleanUrl);
    saveSharedWebhookUrl(cleanUrl);
    saveWebhookAuthKey(webhookSecretInput);
    setWebhookUrlState(cleanUrl);
    await saveWebhookToCloud(cleanUrl, webhookSecretInput);

    if (testRes.success) {
      showToast('Koneksi Webhook Berhasil & Tersimpan ke seluruh akun! ' + testRes.message, 'ok');
    } else {
      showToast('Webhook tersimpan. Catatan uji: ' + testRes.message, 'info');
    }
    setShowGoogleConnectModal(false);

    // Push pending local transactions immediately via webhook
    pushPendingTransactionsToSheets(null, sheetIdInput.trim()).then(pushRes => {
      if (pushRes.pushedCount > 0) {
        showToast(`${pushRes.pushedCount} transaksi offline langsung masuk ke Spreadsheet via Webhook!`, 'ok');
        setTransactions(getTransactions());
      }
    }).catch(() => {});
  };

  const handleTestWebhookOnly = async () => {
    const cleanUrl = webhookInput.trim();
    if (!cleanUrl) {
      showToast('Masukkan URL Webhook terlebih dahulu.', 'err');
      return;
    }
    setIsTestingWebhook(true);
    const res = await testWebhookConnection(cleanUrl);
    setIsTestingWebhook(false);
    if (res.success) {
      showToast(res.message, 'ok');
    } else {
      showToast(res.message, 'err');
    }
  };

  const handleSaveEditTransaction = async (updates: Partial<Transaction>, newFiles?: EditAttachedFile[]) => {
    if (!editingTx) return;
    if (!canUserEditTransaction(user, editingTx)) {
      showToast(t.makerEditLockedMsg, 'err');
      setEditingTx(null);
      return;
    }
    const finalUpdates: Partial<Transaction> = { ...updates };

    // Process and upload newly attached files (camera scan or mobile file upload) if any
    if (newFiles && newFiles.length > 0) {
      const rawVoucher = editingTx.voucherNo || editingTx.txId;
      const parts = rawVoucher.split('/').filter(Boolean);
      let cleanVoucher: string;
      if (parts.length >= 3 && /^\d{4}$/.test(parts[parts.length - 2])) {
        const projectCode = parts[0];
        const seqStr = parts[parts.length - 1];
        const ym = parts[parts.length - 2];
        const mmYY = ym.length === 4 ? `${ym.slice(2)}${ym.slice(0, 2)}` : ym;
        const hasIN = parts.length === 4 && parts[1].toUpperCase() === 'IN';
        cleanVoucher = hasIN
          ? `${projectCode}_IN_${mmYY}_${seqStr}`
          : `${projectCode}_${mmYY}_${seqStr}`;
      } else {
        cleanVoucher = rawVoucher.replace(/[/\\:\s]+/g, '_');
      }

      const renamedFiles = newFiles.map((f, idx) => {
        const rawName = f.name || 'nota.pdf';
        const ext = rawName.includes('.') ? rawName.split('.').pop() : ((f.blob?.type === 'application/pdf') ? 'pdf' : 'jpg');
        const finalName = newFiles.length > 1
          ? `${cleanVoucher}_NOTA_${idx + 1}.${ext}`
          : `${cleanVoucher}_NOTA.${ext}`;
        const finalBlob = f.blob || new Blob([], { type: 'application/pdf' });
        return {
          name: finalName,
          blob: finalBlob
        };
      });

      // Save to local IndexedDB for immediate preview on this device
      if (renamedFiles.length > 0 && renamedFiles[0].blob) {
        try {
          const firstFile = renamedFiles[0];
          const dataUrl = await blobToDataUrl(firstFile.blob);
          const stored: StoredAttachment = {
            txId: editingTx.txId,
            voucherNo: editingTx.voucherNo,
            fileName: firstFile.name,
            mimeType: firstFile.blob.type || (firstFile.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
            size: firstFile.blob.size,
            dataUrl,
            blob: firstFile.blob,
            updatedAt: Date.now()
          };
          await saveStoredAttachment(stored);
          if (selectedTx && selectedTx.txId === editingTx.txId) {
            setLocalAttachment(stored);
          }
        } catch (attErr) {
          console.warn('Gagal menyimpan lampiran edit ke IndexedDB:', attErr);
        }
      }

      const finalAttachmentIds = renamedFiles.map(rf => rf.name).join(', ');
      finalUpdates.attachmentIds = finalAttachmentIds;

      try {
        const uploadRes = await uploadAttachmentsForTransaction(editingTx, renamedFiles, ROOT_ATTACHMENT_FOLDER_ID);
        if (uploadRes.uploadedUrls && uploadRes.uploadedUrls.length > 0) {
          finalUpdates.attachmentUrls = uploadRes.uploadedUrls.join(', ');
        }
      } catch (upErr) {
        console.warn('Upload attachment on edit notice:', upErr);
      }
    }

    const prevChildIds = new Set(
      transactions
        .filter(
          t =>
            t.txId.startsWith(`${editingTx.txId}_`) ||
            Boolean(
              editingTx.voucherNo &&
                t.voucherNo &&
                (t.voucherNo === `${editingTx.voucherNo}_VAT` ||
                  t.voucherNo === `${editingTx.voucherNo}_PPN` ||
                  t.voucherNo === `${editingTx.voucherNo}_WHT` ||
                  t.voucherNo === `${editingTx.voucherNo}_BC`)
            )
        )
        .map(t => t.txId)
    );

    const res = updateTransactionData(editingTx.txId, finalUpdates, user);
    if (res.success) {
      const fresh = getTransactions();
      setTransactions(fresh);
      saveTransactionsToCloud(fresh, true).catch(() => {});
      const updatedParent = fresh.find(t => t.txId === editingTx.txId);
      if (updatedParent) {
        if (updatedParent.voucherNo) finalUpdates.voucherNo = updatedParent.voucherNo;
        if (updatedParent.projectCode) finalUpdates.projectCode = updatedParent.projectCode;
      }
      if (selectedTx && selectedTx.txId === editingTx.txId && updatedParent) {
        setSelectedTx(updatedParent);
      }
      if (voucherPreviewTx && voucherPreviewTx.txId === editingTx.txId && updatedParent) {
        setVoucherPreviewTx(updatedParent);
      }
      showToast(
        newFiles && newFiles.length > 0
          ? `${res.message} Lampiran nota (${finalUpdates.attachmentIds}) berhasil disimpan!`
          : res.message,
        'ok'
      );

      // Sync parent update to Webhook / Sheets and update local syncStatus accurately
      const targetSheetId = sheetIdInput.trim();
      const parentSyncUpdates: Record<string, any> = { ...finalUpdates };
      if (updatedParent && updatedParent.status !== editingTx.status) {
        parentSyncUpdates.status = updatedParent.status;
      } else {
        delete parentSyncUpdates.status;
      }

      syncApprovalStatusToWorkspace(editingTx.txId, parentSyncUpdates, googleToken, targetSheetId)
        .then(syncRes => {
          if (syncRes.success) {
            markTransactionsSynced([editingTx.txId]);
            setTransactions(getTransactions());
          } else {
            showToast(
              `Perubahan tersimpan di antrean lokal (belum masuk Spreadsheet): ${syncRes.message}`,
              'err'
            );
          }
        })
        .catch(() => {});

      // Also sync affected child rows (_PPN, _WHT, _BC) so Google Sheets never retains stale WHT/PPN rows
      for (const suffix of ['_PPN', '_WHT', '_BC'] as const) {
        const childId = `${editingTx.txId}${suffix}`;
        const childRow = fresh.find(
          t =>
            t.txId === childId ||
            Boolean(
              updatedParent?.voucherNo &&
                t.voucherNo === `${updatedParent.voucherNo}${suffix === '_PPN' ? '_VAT' : suffix}`
            )
        );
        if (childRow) {
          if (prevChildIds.has(childRow.txId)) {
            const childUpdates: Record<string, any> = {
              txDate: childRow.txDate,
              projectCode: childRow.projectCode,
              vendor: childRow.vendor,
              invNo: childRow.invNo,
              pic: childRow.pic,
              dept: childRow.dept,
              simplifiedCategory: childRow.simplifiedCategory,
              costCode: childRow.costCode,
              description: childRow.description,
              paidIdr: childRow.paidIdr,
              receivedIdr: childRow.receivedIdr,
              ppn: childRow.ppn,
              wht: childRow.wht,
              voucherNo: childRow.voucherNo
            };
            if (updatedParent && updatedParent.status !== editingTx.status) {
              childUpdates.status = childRow.status;
            }
            syncApprovalStatusToWorkspace(childRow.txId, childUpdates, googleToken, targetSheetId)
              .then(cRes => {
                if (cRes.success) {
                  markTransactionsSynced([childRow.txId]);
                  setTransactions(getTransactions());
                }
              })
              .catch(() => {});
          } else {
            autoSyncTransactionToWorkspace([childRow])
              .then(cRes => {
                if (cRes.success && cRes.sheetAppended) {
                  setTransactions(getTransactions());
                }
              })
              .catch(() => {});
          }
        } else if (prevChildIds.has(childId)) {
          deleteTransactionFromWorkspace(childId, targetSheetId).catch(() => {});
        }
      }

      setEditingTx(null);
    } else {
      showToast(res.message, 'err');
    }
  };

  const handleConfirmDeleteTransaction = async () => {
    if (!deletingTx) return;
    const txId = deletingTx.txId;
    const res = deleteTransactionData(txId, user);
    if (res.success) {
      const fresh = getTransactions();
      setTransactions(fresh);
      saveTransactionsToCloud(fresh, true).catch(() => {});
      showToast(res.message, 'ok');
      setDeletingTx(null);

      // Delete from Webhook / Sheets and clear pending_sync only when server confirms
      const deletedIds = fresh
        .filter(t => t.txId === txId || t.txId.startsWith(`${txId}_`))
        .map(t => t.txId);
      const delRes = await deleteTransactionFromWorkspace(txId, sheetIdInput.trim());
      if (delRes.success) {
        markTransactionsSynced(deletedIds.length > 0 ? deletedIds : [txId]);
        setTransactions(getTransactions());
      } else {
        showToast(
          `Penghapusan tersimpan di antrean lokal (belum masuk Spreadsheet): ${delRes.message}`,
          'err'
        );
      }
    } else {
      showToast(res.message, 'err');
    }
  };

  const handleSyncProjects = async () => {
    setIsSyncingProjects(true);
    try {
      const res = await fetchProjectsFromGoogleSheet();
      setIsSyncingProjects(false);
      if (res.success && res.projects.length > 0) {
        setSyncedProjects(res.projects);
        showToast(res.message, 'ok');
      } else {
        showToast(res.message, 'info');
      }
    } catch (e: any) {
      setIsSyncingProjects(false);
      showToast('Gagal sinkron proyek: ' + (e.message || ''), 'err');
    }
  };

  const handleInitProjectsTab = async () => {
    try {
      const res = await initializeProjectsSheet();
      if (res.success) {
        showToast(res.message, 'ok');
        handleSyncProjects();
      } else {
        showToast(res.message, 'err');
      }
    } catch (e: any) {
      showToast('Gagal membuat tab Projects: ' + (e.message || ''), 'err');
    }
  };

  const handleClearTransactions = () => {
    clearAllTransactions();
    setTransactions([]);
    showToast('Seluruh data transaksi lokal telah dibersihkan! Sistem siap untuk data riil.', 'ok');
  };

  const handleForceLiveReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const r of regs) {
          await r.unregister();
        }
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        for (const k of keys) {
          await caches.delete(k);
        }
      }
      showToast('Cache browser berhasil dibersihkan! Memuat ulang halaman live...', 'ok');
      setTimeout(() => {
        window.location.reload();
      }, 500);
    } catch {
      window.location.reload();
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoViewer) {
      showToast(t.demoViewerSubmitBlocked, 'err');
      return;
    }
    if (isSubmittingForm) return;

    if (!formProject) {
      showToast('Pilih Kode Proyek terlebih dahulu', 'err');
      return;
    }
    const rawAmt = Number(formAmount.replace(/\D/g, ''));
    if (!rawAmt || rawAmt <= 0) {
      showToast('Nominal harus lebih besar dari 0', 'err');
      return;
    }
    if (!formDesc.trim()) {
      showToast('Keterangan / Uraian pengeluaran wajib diisi', 'err');
      return;
    }
    // v3.17.16: PPh base must not exceed the gross amount
    if (formHasPph23 || formHasPph21 || formHasPph42) {
      const whtBaseVal = parseCurrency(formWhtBase) || 0;
      if (whtBaseVal > 0 && whtBaseVal > rawAmt) {
        showToast(t.whtBaseExceeds, 'err');
        return;
      }
    }

    // Munculkan warning modal sebelum submit
    setShowSubmitWarningModal(true);
  };

  const executeFormSubmit = async () => {
    if (isDemoViewer) {
      setShowSubmitWarningModal(false);
      showToast(t.demoViewerSubmitBlocked, 'err');
      return;
    }
    if (isSubmittingForm) return;

    const rawAmt = Number(formAmount.replace(/\D/g, ''));
    if (!rawAmt || rawAmt <= 0) {
      showToast('Nominal harus lebih besar dari 0', 'err');
      setShowSubmitWarningModal(false);
      return;
    }
    // v3.17.16: PPh base must not exceed the gross amount (same guard as the form gate)
    if (formHasPph23 || formHasPph21 || formHasPph42) {
      const whtBaseVal = parseCurrency(formWhtBase) || 0;
      if (whtBaseVal > 0 && whtBaseVal > rawAmt) {
        showToast(t.whtBaseExceeds, 'err');
        setShowSubmitWarningModal(false);
        return;
      }
    }

    setIsSubmittingForm(true);
    try {
      // WAJIB IDEMPOTENCY: Kunci unik untuk transaksi input baru
      const formIdempotencyKey = `INPUT_${formProject}_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

      const payload: NewTransactionPayload = {
        PROJECT_CODE: formProject,
        TX_DATE: formDate,
        // v3.17.14: modul input Expense Category dihapus untuk semua user.
        // Transaksi baru disimpan dengan kategori kosong (blank) — tidak ada
        // default category yang dipalsukan. Kolom SIMPLIFIED_CATEGORY di sheet
        // tetap ada; baris lama tidak disentuh.
        SIMPLIFIED_CATEGORY: '',
        VENDOR: formVendor,
        DESCRIPTION: formDesc,
        DEPT: user.department || formDept,
        PIC: user.name || formPic,
        INV_NO: formInv,
        AMOUNT: rawAmt,
        HAS_PPN: formHasPpn,
        PPN_PCT: formPpnPct,
        HAS_PPH23: formHasPph23,
        // v3.12.7: Tanpa NPWP doubles the WHT rate (PP 23/21/4(2) is 100% higher
        // when the payee has no NPWP). PPN is not affected.
        PPH23_PCT: formTanpaNpwp ? formPph23Pct * 2 : formPph23Pct,
        // v3.12.6: PPh 21 wired up — was hardcoded to false, now driven by form.
        HAS_PPH21: formHasPph21,
        PPH21_PCT: formTanpaNpwp ? formPph21Pct * 2 : formPph21Pct,
        // v3.12.8: PPh 4(2) wiring — previously hardcoded to false/20/10 in
        // the commit (the state + form-checkbox + payload block got dropped
        // by the file_edit tool and only the Settings field + disabled-flag
        // landed). Restored in v3.12.9.
        HAS_PPH42: formHasPph42,
        PPH42_PCT: formTanpaNpwp ? formPph42Pct * 2 : formPph42Pct,
        // v3.12.9: Vendor NPWP (15-digit Indonesian taxpayer ID) — only
        // meaningful when at least one tax flag is on. Empty string when
        // the user has not entered one (or when Tanpa NPWP is checked).
        VENDOR_NPWP: formVendorNpwp.trim(),
        // v3.12.7: Track the Tanpa NPWP flag in the payload for the child row
        // description (e.g. "Potongan WHT (PPh 23) 4% - Tanpa NPWP") and any
        // downstream consumers.
        TANPA_NPWP: formTanpaNpwp,
        // v3.12.15: Bank charge / transfer fee nominal (tidak dipotong PPh)
        BANK_CHARGE: parseCurrency(formBankCharge) || 0,
        // v3.17.16: optional PPh base (raw text; empty -> full-DPP legacy path).
        WHT_BASE: formWhtBase.trim(),
        ATTACHMENT_IDS: formFiles.map(f => f.name).join(', '),
        idempotencyKey: formIdempotencyKey
      };

      const res = submitTransaction(payload, user);
      if (res.success) {
        // Build filename prefix from the official voucher number.
        // Voucher formats:
        //   OUT: "26IN04/2610/012" → "26IN04_1026_012"   (projectCode_MMYY_seqStr)
        //   IN : "26IN04/IN/2610/012" → "26IN04_IN_1026_012"
        // So a "26IN04/2610/012" voucher → "26IN04_1026_012_NOTA.pdf"
        // (MMYY = month 10, year 26 — per Pak Djolly's 2026-10-14 directive).
        const rawVoucher = res.voucherNo || res.txId;
        const parts = rawVoucher.split('/').filter(Boolean);
        let cleanVoucher: string;
        if (parts.length >= 3 && /^\d{4}$/.test(parts[parts.length - 2])) {
          const projectCode = parts[0];
          const seqStr = parts[parts.length - 1];
          const ym = parts[parts.length - 2]; // YYMM, e.g. "2610"
          const mmYY = ym.length === 4 ? `${ym.slice(2)}${ym.slice(0, 2)}` : ym; // "1026"
          const hasIN = parts.length === 4 && parts[1].toUpperCase() === 'IN';
          cleanVoucher = hasIN
            ? `${projectCode}_IN_${mmYY}_${seqStr}`
            : `${projectCode}_${mmYY}_${seqStr}`;
        } else {
          // Fallback: replace separator chars with underscore so we never produce
          // illegal filename characters.
          cleanVoucher = rawVoucher.replace(/[/\\:\s]+/g, '_');
        }
        const renamedFiles = formFiles.map((f, idx) => {
          const rawName = f.name || 'nota.pdf';
          const ext = rawName.includes('.') ? rawName.split('.').pop() : ((f.blob?.type === 'application/pdf') ? 'pdf' : 'jpg');
          const finalName = formFiles.length > 1
            ? `${cleanVoucher}_NOTA_${idx + 1}.${ext}`
            : `${cleanVoucher}_NOTA.${ext}`;
          const finalBlob = f.blob || new Blob([], { type: 'application/pdf' });
          return {
            name: finalName,
            file: new File([finalBlob], finalName, { type: finalBlob.type || 'application/pdf' }),
            blob: finalBlob,
            previewUrl: f.previewUrl
          };
        });

        // Simpan lampiran yang diupload ke IndexedDB lokal agar langsung bisa dipreview di menu Persetujuan
        if (renamedFiles.length > 0 && renamedFiles[0].blob) {
          try {
            const firstFile = renamedFiles[0];
            const dataUrl = await blobToDataUrl(firstFile.blob);
            await saveStoredAttachment({
              txId: res.txId,
              voucherNo: res.voucherNo,
              fileName: firstFile.name,
              mimeType: firstFile.blob.type || (firstFile.name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
              size: firstFile.blob.size,
              dataUrl,
              blob: firstFile.blob,
              updatedAt: Date.now()
            });
          } catch (attErr) {
            console.warn('Gagal menyimpan lampiran ke storage lokal IndexedDB:', attErr);
          }
        }

        const finalAttachmentIds = renamedFiles.map(rf => rf.name).join(', ');
        if (finalAttachmentIds) {
          updateTransactionAttachment(res.txId, '', finalAttachmentIds);
        }

        // Cari seluruh baris transaksi yang baru dibuat (termasuk baris anak PPN/PPh)
        const allTx = getTransactions();
        const createdRows = allTx.filter(t => t.txId === res.txId || t.txId.startsWith(res.txId + '_'));
        const baseRowsToSync = createdRows.length > 0 ? createdRows : [allTx[0]];
        const rowsToSync = baseRowsToSync.map(t => ({
          ...t,
          attachmentIds: finalAttachmentIds || t.attachmentIds
        }));

        // Simpan langsung ke Firestore
        saveTransactionsToCloud(allTx, true).catch(() => {});

        // LANGSUNG TERSUBMIT DI SPREADSHEET (Awaited secara direct)
        let syncSuccess = false;
        let syncErrorMessage = '';
        try {
          const syncRes = await autoSyncTransactionToWorkspace(rowsToSync as Transaction[], renamedFiles);
          if (syncRes.success && syncRes.sheetAppended) {
            syncSuccess = true;
            if (syncRes.uploadedUrls && syncRes.uploadedUrls.length > 0) {
              updateTransactionAttachment(res.txId, syncRes.uploadedUrls.join(', '), finalAttachmentIds);
            }
          } else if (!syncRes.success && syncRes.message) {
            syncErrorMessage = syncRes.message;
          }
        } catch (syncErr: any) {
          console.warn('Direct sheet sync notice:', syncErr);
          if (syncErr?.message) syncErrorMessage = String(syncErr.message);
        }

        // LANGSUNG AUTO-SYNC KE SPREADSHEET & LANGSUNG UPDATE DI SEMUANYA
        // v3.17.3 (perf): fire-and-forget, tidak lagi di-await.
        // Baris baru SUDAH tertulis di Spreadsheet oleh autoSyncTransactionToWorkspace
        // di atas (awaited, menentukan teks toast). Re-fetch 4 domain (kas/proyek/user/
        // transaksi) ini hanya penyegaran cache — memblokir modal print & toast di sini
        // yang membuat loading terasa lama. Saat pull selesai, event
        // gate_transactions_updated memperbarui state lewat listener (pola yang sama
        // dengan call site background sync lainnya di file ini).
        autoSyncAllConnectedSheetData({
          force: true,
          sheetId: sheetIdInput.trim(),
          token: googleToken
        }).catch(syncAllErr => {
          console.warn('Auto sync all connected sheet data notice:', syncAllErr);
        });

        const fresh = getTransactions();
        setTransactions(fresh);
        saveTransactionsToCloud(fresh, true).catch(() => {});

        // Bersihkan input formulir beserta pilihan pajak agar tidak terbawa ke transaksi berikutnya
        setFormAmount('');
        setFormDesc('');
        setFormVendor('');
        setFormInv('');
        setFormBankCharge('');
        setFormWhtBase('');
        setFormHasPpn(false);
        setFormHasPph23(false);
        setFormHasPph21(false);
        setFormHasPph42(false);
        setFormTanpaNpwp(false);
        setFormVendorNpwp('');
        setFormFiles([]);

        // Tutup modal warning
        setShowSubmitWarningModal(false);

        // LANGSUNG MUNCUL MODAL SEPERTI BIASA UNTUK PRINT
        const targetPrintTx = (fresh.find(t => t.txId === res.txId) || rowsToSync[0] || null) as Transaction | null;
        setVoucherPreviewTx(targetPrintTx);

        if (syncSuccess) {
          showToast(
            `Expense ${res.voucherNo} (${rowsToSync.length} baris) berhasil tersubmit ke Spreadsheet & siap dicetak!`,
            'ok'
          );
        } else if (syncErrorMessage) {
          showToast(
            `Transaksi ${res.voucherNo} tersimpan di antrean lokal (belum masuk Spreadsheet): ${syncErrorMessage}`,
            'err'
          );
        } else {
          showToast(
            `Expense ${res.voucherNo} berhasil disubmit & masuk ke antrean approval!`,
            'ok'
          );
        }
      } else {
        showToast(res.message, 'err');
      }
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const handleApprove = async (txId: string) => {
    const res = processApproval(txId, 'approve', '', user);
    if (!res.success) {
      showToast(res.message, 'err');
      return;
    }
    showToast(res.message, 'ok');
    const updated = getTransactions();
    setTransactions(updated);
    saveTransactionsToCloud(updated, true).catch(() => {});

    const target = updated.find(t => t.txId === txId);
    const affectedIds = updated
      .filter(t => t.txId === txId || t.txId.startsWith(`${txId}_`))
      .map(t => t.txId);

    if (target) {
      const syncRes = await syncApprovalStatusToWorkspace(
        txId,
        {
          status: target.status,
          approvalSm: target.approvalSm,
          smApproveTime: target.smApproveTime,
          approvalPm: target.approvalPm,
          pmApproveTime: target.pmApproveTime,
          voucherNo: target.voucherNo
        },
        googleToken,
        sheetIdInput.trim()
      );
      if (syncRes.success) {
        markTransactionsSynced(affectedIds.length > 0 ? affectedIds : [txId]);
        const syncedList = getTransactions();
        setTransactions(syncedList);
        saveTransactionsToCloud(syncedList, true).catch(() => {});
      } else {
        showToast(
          `Persetujuan tersimpan di antrean lokal (belum masuk Spreadsheet): ${syncRes.message}`,
          'err'
        );
      }
    }

    if (googleToken) {
      try {
        await syncApprovedTransactionsBackToSheet(googleToken, getTransactions(), sheetIdInput.trim());
      } catch (err) {
        console.warn('Auto write-back error:', err);
      }
    }
  };

  const handleReject = async (txId: string, customReason?: string) => {
    const reason = (customReason || rejectNote).trim();
    if (!reason) {
      showToast('Alasan penolakan wajib diisi', 'err');
      return;
    }
    const res = processApproval(txId, 'reject', reason, user);
    if (!res.success) {
      showToast(res.message, 'err');
      return;
    }
    showToast(res.message, 'ok');
    setRejectingTxId(null);
    setRejectNote('');
    const fresh = getTransactions();
    setTransactions(fresh);
    saveTransactionsToCloud(fresh, true).catch(() => {});

    const target = fresh.find(t => t.txId === txId);
    const affectedIds = fresh
      .filter(t => t.txId === txId || t.txId.startsWith(`${txId}_`))
      .map(t => t.txId);
    if (target) {
      const syncRes = await syncApprovalStatusToWorkspace(
        txId,
        {
          status: target.status,
          approvalSm: target.approvalSm,
          approvalPm: target.approvalPm,
          rejectReason: reason
        },
        googleToken,
        sheetIdInput.trim()
      );
      if (syncRes.success) {
        markTransactionsSynced(affectedIds.length > 0 ? affectedIds : [txId]);
        const syncedList = getTransactions();
        setTransactions(syncedList);
        saveTransactionsToCloud(syncedList, true).catch(() => {});
      } else {
        showToast(
          `Penolakan tersimpan di antrean lokal (belum masuk Spreadsheet): ${syncRes.message}`,
          'err'
        );
      }
    }
  };

  // Helper to determine if a transaction can be approved by the current user
  const canUserApproveTx = (t: Transaction): boolean => {
    // OPERATOR strictly cannot approve transactions
    if (user.role === 'OPERATOR') {
      return false;
    }
    if (isSuperAdmin) {
      return t.status === 'PENDING_SM' || t.status === 'PENDING_PM';
    }
    if (user.role === 'PROJECT_MANAGER' || user.role === 'APPROVER_L2') {
      return t.status === 'PENDING_PM' || t.status === 'PENDING_SM';
    }
    if (user.role === 'SITE_MANAGER' || user.role === 'APPROVER_L1') {
      return t.status === 'PENDING_SM';
    }
    return false;
  };

  // BULK APPROVE HANDLER
  const handleBulkApprove = async (ids: string[]) => {
    if (!ids.length) {
      showToast('Tidak ada transaksi menunggu persetujuan (pending) yang dapat diproses.', 'info');
      return;
    }
    const res = processBulkApproval(ids, 'approve', '', user, transactions);
    showToast(res.message, res.success ? 'ok' : 'info');
    if (!res.success || res.processedCount === 0) return;

    const updated = getTransactions();
    setTransactions(updated);
    saveTransactionsToCloud(updated, true).catch(() => {});
    setSelectedApprovalIds([]);
    setSelectedTxTableIds([]);

    const syncedIds: string[] = [];
    let failedCount = 0;
    let lastFailMsg = '';
    const targetSheetId = sheetIdInput.trim();

    for (const id of ids) {
      const target = updated.find(t => t.txId === id && t.syncStatus === 'pending_sync');
      if (!target) continue;
      const syncRes = await syncApprovalStatusToWorkspace(
        id,
        {
          status: target.status,
          approvalSm: target.approvalSm,
          smApproveTime: target.smApproveTime,
          approvalPm: target.approvalPm,
          pmApproveTime: target.pmApproveTime,
          voucherNo: target.voucherNo
        },
        googleToken,
        targetSheetId
      );
      if (syncRes.success) {
        const groupIds = updated
          .filter(t => t.txId === id || t.txId.startsWith(`${id}_`))
          .map(t => t.txId);
        syncedIds.push(...(groupIds.length > 0 ? groupIds : [id]));
      } else {
        failedCount++;
        lastFailMsg = syncRes.message;
      }
    }

    if (syncedIds.length > 0) {
      markTransactionsSynced(syncedIds);
      const syncedList = getTransactions();
      setTransactions(syncedList);
      saveTransactionsToCloud(syncedList, true).catch(() => {});
    }
    if (failedCount > 0) {
      showToast(
        `${failedCount} persetujuan tersimpan di antrean lokal (belum masuk Spreadsheet): ${lastFailMsg}`,
        'err'
      );
    }

    if (googleToken) {
      try {
        const syncRes = await syncApprovedTransactionsBackToSheet(googleToken, getTransactions(), targetSheetId);
        if (syncRes.updatedRows > 0) {
          showToast(`Sinkronisasi Google Sheet: ${syncRes.updatedRows} baris diperbarui otomatis.`, 'ok');
        }
      } catch (err) {
        console.warn('Auto write-back error:', err);
      }
    }
  };

  // OPEN BULK REJECT MODAL
  const handleOpenBulkReject = (source: 'approval' | 'table') => {
    const ids = source === 'approval' ? selectedApprovalIds : selectedTxTableIds;
    if (!ids.length) {
      showToast('Pilih minimal 1 transaksi untuk ditolak.', 'err');
      return;
    }
    setBulkRejectSource(source);
    setBulkRejectNote('');
    setShowBulkRejectModal(true);
  };

  // CONFIRM BULK REJECT
  const handleBulkRejectConfirm = async () => {
    const ids = bulkRejectSource === 'approval' ? selectedApprovalIds : selectedTxTableIds;
    if (!ids.length) return;
    const note = bulkRejectNote.trim() || 'Ditolak secara massal';
    const res = processBulkApproval(ids, 'reject', note, user);
    showToast(res.message, res.success ? 'ok' : 'err');
    const fresh = getTransactions();
    setTransactions(fresh);
    saveTransactionsToCloud(fresh, true).catch(() => {});
    setSelectedApprovalIds([]);
    setSelectedTxTableIds([]);
    setShowBulkRejectModal(false);
    setBulkRejectNote('');

    if (!res.success || res.processedCount === 0) return;

    const syncedIds: string[] = [];
    let failedCount = 0;
    let lastFailMsg = '';
    const targetSheetId = sheetIdInput.trim();

    for (const id of ids) {
      const target = fresh.find(t => t.txId === id && t.syncStatus === 'pending_sync');
      if (!target) continue;
      const syncRes = await syncApprovalStatusToWorkspace(
        id,
        {
          status: target.status,
          approvalSm: target.approvalSm,
          approvalPm: target.approvalPm,
          rejectReason: note
        },
        googleToken,
        targetSheetId
      );
      if (syncRes.success) {
        const groupIds = fresh
          .filter(t => t.txId === id || t.txId.startsWith(`${id}_`))
          .map(t => t.txId);
        syncedIds.push(...(groupIds.length > 0 ? groupIds : [id]));
      } else {
        failedCount++;
        lastFailMsg = syncRes.message;
      }
    }

    if (syncedIds.length > 0) {
      markTransactionsSynced(syncedIds);
      const syncedList = getTransactions();
      setTransactions(syncedList);
      saveTransactionsToCloud(syncedList, true).catch(() => {});
    }
    if (failedCount > 0) {
      showToast(
        `${failedCount} penolakan tersimpan di antrean lokal (belum masuk Spreadsheet): ${lastFailMsg}`,
        'err'
      );
    }
  };

  // ON-DEMAND PDF ENGINE LOADERS (keeps jsPDF out of initial boot bundle)
  const triggerPrintVoucher = async (tx: Transaction, pmName?: string) => {
    try {
      const { printVoucherNative } = await import('./services/pdfService');
      await printVoucherNative(tx, pmName);
    } catch (err: any) {
      console.error('[GATE PDF] Failed to load pdfService:', err);
      showToast(
        language === 'zh'
          ? '无法加载 PDF 打印模块，请检查网络后重试。'
          : language === 'en'
            ? 'Could not load PDF module. Please check your connection and try again.'
            : 'Gagal memuat modul cetak PDF. Periksa koneksi jaringan lalu coba lagi.',
        'err'
      );
    }
  };

  const triggerPrintBulkVouchers = async (targetTxs: Transaction[], pmName?: string) => {
    try {
      const { printBulkVouchersNative } = await import('./services/pdfService');
      await printBulkVouchersNative(targetTxs, pmName);
      return true;
    } catch (err: any) {
      console.error('[GATE PDF] Failed to load bulk pdfService:', err);
      showToast(
        language === 'zh'
          ? '无法加载批量 PDF 模块，请检查网络后重试。'
          : language === 'en'
            ? 'Could not load batch PDF module. Please check your connection and try again.'
            : 'Gagal memuat modul cetak PDF batch. Periksa koneksi jaringan lalu coba lagi.',
        'err'
      );
      return false;
    }
  };

  // BULK PRINT VOUCHER HANDLER (Consolidated multi-page A5 Landscape PDF)
  const handleBulkPrint = async () => {
    if (selectedVoucherIds.length === 0) {
      showToast('Pilih minimal 1 voucher untuk dicetak.', 'err');
      return;
    }
    const targetTxs = transactions.filter(t => selectedVoucherIds.includes(t.txId));
    if (!targetTxs.length) return;

    recordPrintVoucher(selectedVoucherIds, user.email);
    const ok = await triggerPrintBulkVouchers(targetTxs, 'DJOLLY.P');
    if (ok) {
      showToast(`Berhasil mencetak ${targetTxs.length} voucher ke PDF A5 batch!`, 'ok');
      setSelectedVoucherIds([]);
      setTransactions(getTransactions());
    }
  };

  // BULK PRINT VOUCHER DIRECTLY FROM TABLE
  const handleBulkPrintFromTable = async () => {
    if (selectedTxTableIds.length === 0) {
      showToast('Pilih minimal 1 transaksi untuk dicetak vouchernya.', 'err');
      return;
    }
    const targetTxs = transactions.filter(t => selectedTxTableIds.includes(t.txId));
    if (!targetTxs.length) return;

    recordPrintVoucher(selectedTxTableIds, user.email);
    const ok = await triggerPrintBulkVouchers(targetTxs, 'DJOLLY.P');
    if (ok) {
      showToast(`Berhasil mencetak ${targetTxs.length} voucher ke PDF A5 batch!`, 'ok');
      setSelectedTxTableIds([]);
      setTransactions(getTransactions());
    }
  };

  const handleTopUpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoViewer) {
      showToast(t.demoViewerSubmitBlocked, 'err');
      return;
    }
    const rawAmt = Number(topUpAmount.replace(/\D/g, ''));
    if (!rawAmt || rawAmt <= 0) {
      showToast('Nominal dana masuk harus lebih besar dari 0', 'err');
      return;
    }
    const res = submitInflowTransaction({
      projectCode: topUpProject,
      amount: rawAmt,
      description: topUpDesc.trim() || `Pengisian Kas Kecil Proyek ${topUpProject}`,
      txDate: topUpDate,
      sourceFrom: topUpSource.trim() || 'PT. GEOTEKINDO - HO FINANCE JAKARTA'
    }, user);
    if (res.success) {
      showToast(res.message, 'ok');
      const allTx = getTransactions();
      setTransactions(allTx);
      setShowTopUpModal(false);
      setTopUpAmount('');
      setTopUpDesc('');
      saveTransactionsToCloud(allTx, true).catch(() => {});
      const createdInflow = allTx.find(t => t.txId === res.txId);
      if (createdInflow) {
        autoSyncTransactionToWorkspace(createdInflow).then(syncRes => {
          const refreshed = getTransactions();
          setTransactions(refreshed);
          if (syncRes.success && syncRes.sheetAppended) {
            saveTransactionsToCloud(refreshed, true).catch(() => {});
            showToast(`Kas Masuk ${res.voucherNo} berhasil disinkronkan ke Google Sheet db!`, 'ok');
          } else if (!syncRes.success) {
            showToast(`Kas Masuk ${res.voucherNo} tersimpan di antrean lokal: ${syncRes.message}`, 'err');
          }
        }).catch(() => {});
      }
    } else {
      showToast(res.message, 'err');
    }
  };

  const handleInspectSheet = async () => {
    setInspecting(true);
    setInspectError(null);
    try {
      const report = await inspectLiveGoogleSheet(googleToken, sheetIdInput.trim(), true);
      setSheetReport(report);
      showToast(`Sheet 'db' terbaca: ${report.totalRows} baris ditemukan`, 'ok');
    } catch (e: any) {
      setInspectError(e.message || 'Inspeksi sheet gagal. Coba lagi beberapa saat lagi.');
      showToast(e.message || 'Inspeksi sheet gagal. Coba lagi beberapa saat lagi.', 'err');
    } finally {
      setInspecting(false);
    }
  };

  const handleImportSheetData = () => {
    if (!sheetReport || !sheetReport.sampleTransactions.length) return;
    const merged = mergeSheetWithLocalPending(sheetReport.sampleTransactions);
    saveTransactions(merged);
    // v3.15.7 FIX-1: explicit user import — sheet-derived, stamped now so it
    // wins over any older in-flight sync response.
    setTransactions(merged, { source: 'sheet', stamp: Date.now() });
    showToast(`Berhasil menyinkronkan ${sheetReport.sampleTransactions.length} transaksi dari Google Sheets!`, 'ok');
    setActiveTab('transaksi');
  };

  const handleQuickSyncFromGoogleSheets = async () => {
    setInspecting(true);
    setInspectError(null);
    try {
      const targetSheetId = sheetIdInput.trim();
      // 1. Dapatkan token aktif untuk sinkronisasi jika tersedia
      let activeToken = googleToken;
      if (!activeToken) {
        activeToken = await getAccessToken();
        if (activeToken) {
          setGoogleToken(activeToken);
        }
      }

      // 2. Push antrean lokal ke Google Sheets TERLEBIH DAHULU sebelum pull,
      // agar semua perubahan lokal (create, edit, approve, reject, delete, top-up)
      // milik Admin, Maker, maupun Approver pasti ditulis ke Spreadsheet dan error
      // server tidak pernah tertelan oleh proses pull.
      const initialPending = getPendingSyncTransactions();
      let localPushRes: Awaited<ReturnType<typeof pushPendingTransactionsToSheets>> | null = null;
      if (initialPending.length > 0) {
        localPushRes = await pushPendingTransactionsToSheets(activeToken, targetSheetId);
        const afterPush = getTransactions();
        setTransactions(afterPush);
        if (localPushRes.pushedCount > 0) {
          saveTransactionsToCloud(afterPush, true).catch(() => {});
        }
      }

      // 3. Auto-sync SELURUH data yang terhubung ke Google Sheets:
      // (1) Transaksi & status approval, (2) Cash on Hand & Direct Expense, (3) Proyek, (4) Pengguna
      const summary = await autoSyncAllConnectedSheetData({
        token: activeToken,
        sheetId: targetSheetId,
        force: true
      });

      const pushedTotal = (localPushRes?.pushedCount || 0) + (summary.transactions.pushedPending || 0);
      const remainingPending = getPendingSyncTransactions();

      if (localPushRes?.sessionMissing || summary.transactions.sessionMissing) {
        showToast(
          language === 'zh'
            ? '同步本地队列需要有效服务器登录会话。请点击“立即重新登录”，联网登录后再同步（本地数据已安全保留）。'
            : language === 'en'
              ? 'Active server login session required to push local queue. Click "Re-login Now" while online (local data is preserved).'
              : 'Sesi login server belum aktif. Klik "Login Ulang Sekarang" saat online lalu masuk kembali untuk mengirim antrean lokal (data lokal tetap aman).',
          'err'
        );
        return;
      }

      if (localPushRes && !localPushRes.success) {
        showToast(`Sinkronisasi antrean lokal gagal: ${localPushRes.message}`, 'err');
        return;
      }

      if (remainingPending.length > 0 && (localPushRes?.failedCount || summary.transactions.pushError)) {
        showToast(
          localPushRes?.message || summary.transactions.pushError || `${remainingPending.length} transaksi masih menunggu di antrean lokal.`,
          pushedTotal > 0 ? 'info' : 'err'
        );
        return;
      }

      const txCount = summary.transactions.count || getTransactions().length;
      const cohStatus = summary.cashOnHand.success ? 'Cash on Hand OK' : '';
      const projCount = summary.projects.count ? `${summary.projects.count} Proyek` : '';
      const userCount = summary.users.count ? `${summary.users.count} Pengguna` : '';
      const pushNote = pushedTotal > 0 ? `${pushedTotal} antrean lokal ditulis ke Sheet, ` : '';

      const details = [cohStatus, projCount, userCount].filter(Boolean).join(', ');
      showToast(
        `Berhasil auto-sync Google Sheets (${pushNote}${txCount} Transaksi${details ? `, ${details}` : ''})!`,
        'ok'
      );
    } catch (e: any) {
      setInspectError(e.message || 'Gagal sinkronisasi');
      showToast(e.message || 'Gagal sinkronisasi data dari spreadsheet', 'err');
    } finally {
      setInspecting(false);
    }
  };

  const handleRetryPendingPushOnly = async () => {
    if (!getSessionTokenForWebhook()) {
      showToast(
        'Sesi login server belum aktif. Silakan klik Keluar lalu login kembali saat online, kemudian klik Kirim Ulang ke Sheet.',
        'err'
      );
      return;
    }
    setInspecting(true);
    try {
      const targetSheetId = sheetIdInput.trim();
      const res = await pushPendingTransactionsToSheets(googleToken, targetSheetId);
      const updatedList = getTransactions();
      setTransactions(updatedList);
      if (res.pushedCount > 0) {
        saveTransactionsToCloud(updatedList, true).catch(() => {});
        showToast(res.message, (res.failedCount || 0) > 0 ? 'info' : 'ok');
        await autoSyncAllConnectedSheetData({
          token: googleToken,
          sheetId: targetSheetId,
          force: true
        }).catch(() => {});
      } else {
        showToast(res.message, res.success ? 'info' : 'err');
      }
    } catch (e: any) {
      showToast(e?.message || 'Gagal mengirim antrean lokal ke Spreadsheet', 'err');
    } finally {
      setInspecting(false);
    }
  };

  const handleWriteBackApprovalsToSheet = async () => {
    setIsWritingBack(true);
    try {
      const targetSheetId = sheetIdInput.trim();
      if (googleUser && googleToken) {
        const res = await syncApprovedTransactionsBackToSheet(googleToken, transactions, targetSheetId);
        showToast(res.message, res.success ? 'ok' : 'err');
      } else if (getWebhookUrl()) {
        const res = await pushPendingTransactionsToSheets(null, targetSheetId);
        const updatedList = getTransactions();
        setTransactions(updatedList);
        if (res.pushedCount > 0) {
          saveTransactionsToCloud(updatedList, true).catch(() => {});
        }
        showToast(res.message, res.success ? 'ok' : 'err');
      } else {
        showToast('Hubungkan akun Google Drive / Workspace terlebih dahulu untuk sinkronisasi ke Spreadsheet.', 'info');
        if (isSuperAdmin) setActiveTab('sheet_inspect');
      }
    } catch (e: any) {
      showToast(e.message || 'Gagal menulis persetujuan ke Google Sheets', 'err');
    } finally {
      setIsWritingBack(false);
    }
  };

  const handleFixVoucherNumbering = async () => {
    setIsFixingVouchers(true);
    try {
      // 1. Assign real sequential voucher numbers locally (reuses existing numbering logic)
      const fixed = assignUnnumberedVouchers(transactions);

      // Collect entries that went from placeholder (__, ___, ____, empty) to a real number locally
      const prevVoucherByTxId = new Map(transactions.map(t => [t.txId, t.voucherNo]));
      const changedTxs = fixed.filter(t => {
        const prev = prevVoucherByTxId.get(t.txId);
        return isUnnumberedVoucherPlaceholder(prev) && t.voucherNo && !isUnnumberedVoucherPlaceholder(t.voucherNo);
      });

      // 2. Scan live Google Sheets tab 'db' and write official numbers to any unnumbered sheet rows
      // (even if local cache was already numbered previously while the sheet still held placeholders!)
      const res = await fixUnnumberedVoucherNumbers(googleToken, fixed, sheetIdInput.trim(), changedTxs);

      if (!res.success) {
        showToast(res.message, 'err');
        if (res.needsWebhookUpdate) {
          setShowGoogleConnectModal(true);
        }
        return;
      }

      const totalFixed = Math.max(changedTxs.length, res.updatedRows);
      if (totalFixed === 0) {
        showToast('Semua transaksi di aplikasi & Google Sheets sudah memiliki nomor voucher resmi.', 'info');
        return;
      }

      // 3. Commit locally ONLY after Google Sheets write succeeded
      saveTransactions(fixed);
      setTransactions(fixed);
      saveTransactionsToCloud(fixed, true).catch(() => {});

      showToast(
        `${totalFixed} nomor voucher berhasil diperbaiki — ${res.updatedRows} baris ditulis ke Google Sheets!`,
        'ok'
      );
    } catch (e: any) {
      showToast(e.message || 'Gagal memperbaiki penomoran voucher', 'err');
    } finally {
      setIsFixingVouchers(false);
    }
  };

  const handleRefreshAttachmentFromSheet = async () => {
    if (!googleUser || !googleToken) {
      showToast('Hubungkan akun Google terlebih dahulu untuk menarik data spreadsheet.', 'info');
      if (isSuperAdmin) setActiveTab('sheet_inspect');
      return;
    }
    setIsRefreshingCurrentTx(true);
    // v3.15.7 FIX-1: stamp when this refresh fetch STARTS.
    const refreshStamp = Date.now();
    try {
      const report = await inspectLiveGoogleSheet(googleToken, sheetIdInput.trim(), true);
      if (report.sampleTransactions && report.sampleTransactions.length > 0) {
        saveTransactions(report.sampleTransactions);
        setTransactions(report.sampleTransactions, { source: 'sheet', stamp: refreshStamp });
        if (selectedTx) {
          const fresh = report.sampleTransactions.find(
            t => t.txId === selectedTx.txId || (t.voucherNo && t.voucherNo === selectedTx.voucherNo)
          );
          if (fresh) {
            setSelectedTx(fresh);
            if (fresh.attachmentUrls) {
              setDetailModalTab('attachment');
              showToast('Link nota berhasil diperbarui dan ditampilkan!', 'ok');
            } else {
              showToast('Data diperbarui, namun lampiran nota pada baris ini masih kosong.', 'info');
            }
          } else {
            showToast(`Berhasil menyinkronkan ${report.sampleTransactions.length} transaksi dari Google Sheets!`, 'ok');
          }
        }
      } else {
        showToast('Tidak ada transaksi valid ditemukan di tab db.', 'info');
      }
    } catch (err: any) {
      showToast(err.message || 'Gagal menyinkronkan lampiran dari Google Sheets', 'err');
    } finally {
      setIsRefreshingCurrentTx(false);
    }
  };

  const handleSaveAttachmentUrl = async () => {
    if (!selectedTx) return;
    if (!canUserEditTransaction(user, selectedTx)) {
      showToast(t.makerEditLockedMsg, 'err');
      setIsEditingAttachmentUrl(false);
      return;
    }
    const clean = extractCleanUrl(customDriveInput.trim());
    if (!clean) {
      showToast('Masukkan tautan Google Drive / URL PDF yang valid.', 'err');
      return;
    }
    updateTransactionAttachment(selectedTx.txId, clean);
    const updated = { ...selectedTx, attachmentUrls: clean };
    setSelectedTx(updated);
    setTransactions(getTransactions());
    setIsEditingAttachmentUrl(false);
    showToast('Tautan Google Drive berhasil disimpan!', 'ok');

    // Auto write-back to Google Sheet if token is active
    if (googleToken) {
      try {
        await syncApprovedTransactionsBackToSheet(googleToken, getTransactions(), sheetIdInput.trim());
        showToast('Link nota otomatis tersimpan ke spreadsheet!', 'ok');
      } catch (err) {
        console.warn('Auto sync attachment to sheet error:', err);
      }
    }
  };

  const handleLoadDriveFolder = async () => {
    if (!googleUser || !googleToken) {
      showToast('Hubungkan akun Google Workspace terlebih dahulu untuk melihat isi folder.', 'info');
      if (isSuperAdmin) setActiveTab('sheet_inspect');
      return;
    }
    setIsLoadingDriveFolder(true);
    setDriveFolderError(null);
    try {
      const res = await listDriveFolderContents(ROOT_ATTACHMENT_FOLDER_ID, googleToken);
      if (res.success) {
        setDriveFolderItems(res.items);
        showToast(`Folder Google Drive terbaca: ${res.items.length} item ditemukan.`, 'ok');
      } else {
        setDriveFolderError(res.error || 'Gagal memuat isi folder Google Drive.');
        showToast(res.error || 'Gagal memuat isi folder Google Drive.', 'err');
      }
    } catch (err: any) {
      setDriveFolderError(err.message || 'Gagal memuat isi folder Google Drive.');
      showToast(err.message || 'Gagal memuat folder Google Drive', 'err');
    } finally {
      setIsLoadingDriveFolder(false);
    }
  };

  // Department-based Access Control Matching:
  // Sheet Users: 'Departemen' (maps to user.department)
  // Sheet db: 'DEPT' (maps to t.dept)
  // For transactions to be shown, these values must match.
  // v3.15.7 FIX B (QA residual #1): delegation to the shared normalizeDepartmentName
  // (cashOnHandService.ts, single source of truth) — same punctuation-tolerant EQUALITY
  // as before ("FINANCE & ACCOUNTING" == "FINANCE ACCOUNTING", but "DRIVER" stays
  // distinct from "PROJECT DIRECTOR DRIVER"); eliminates the duplicated inline logic.
  const matchDepartment = (txDept?: string, userDept?: string): boolean => {
    if (!userDept || !userDept.trim()) return false;
    const u = userDept.trim().toLowerCase();
    if (u === 'all' || u === '*' || u === 'semua' || u === 'semua departemen') return true;
    if (!txDept || !txDept.trim()) return false;
    return normalizeDepartmentName(txDept) === normalizeDepartmentName(userDept);
  };

  // Department restriction logic:
  // Strictly applies to role MAKER only.
  // OPERATOR, ADMIN, and other management roles can view all departments without filter.
  const isMaker = user.role === 'MAKER';
  const isDepartmentUnrestricted = !isMaker;

  // Available departments in database or user profiles for filter dropdown
  const availableDepartmentsList = useMemo<string[]>(() => {
    const set = new Set<string>();
    transactions.forEach((t: Transaction) => {
      const d = (t.dept || '').trim();
      if (d) set.add(d);
    });
    if (user.department && !['ALL', 'SEMUA', '*'].includes(user.department.trim().toUpperCase())) {
      set.add(user.department.trim());
    }
    return Array.from(set).sort();
  }, [transactions, user.department]);

  // Helper to check if an IN (Uang Masuk / Top-Up) transaction has a general project/finance department
  const isGeneralProjectTopUpInflow = (t: Transaction): boolean => {
    if (t.flow !== 'IN') return false;
    if (t.txId?.endsWith('_WHT') || t.voucherNo?.endsWith('_WHT')) return false;
    const rawDept = String(t.dept || '').trim().toLowerCase();
    if (!rawDept || rawDept === '-' || rawDept === 'all' || rawDept === 'semua') return true;
    return (
      rawDept.includes('finance') ||
      rawDept.includes('accounting') ||
      rawDept === 'ho' ||
      rawDept === 'head office'
    );
  };

  // Metrics calculation & base transactions strictly filtered by Department
  // Sheet Users: 'Departemen' == Sheet db: 'DEPT'
  const mainTx: Transaction[] = useMemo<Transaction[]>(() => {
    return transactions.filter((t: Transaction) => {
      // 0. v3.17.2 Phase 2 (item 4) — ProjectSwitcher scope. NO-OP when the
      // flag is OFF (byte-identical to v3.17.1). Server-side W9 already
      // hides rows outside the actor's assignment on every webhook read;
      // this client clause narrows to the scope the user selected.
      if (projectScopingEnabled && currentProjectScope !== 'ALL') {
        const txProj = (t.projectCode || '').trim().toUpperCase();
        if (txProj !== currentProjectScope) {
          return false;
        }
      }

      // 1. Project-based access control:
      // Jika staf memiliki proyek khusus (misal 26IN04), hanya tampilkan transaksi untuk proyek tersebut
      if (user.assignedProject && user.assignedProject !== 'ALL') {
        const userProj = user.assignedProject.trim().toUpperCase();
        const txProj = (t.projectCode || '').trim().toUpperCase();
        if (txProj !== userProj) {
          return false;
        }
      }

      // 2. Department-based access control:
      if (isDepartmentUnrestricted) {
        if (selectedDeptFilter !== 'ALL' && !matchDepartment(t.dept, selectedDeptFilter)) {
          // Keep general project top-up inflows if no department-specific inflow exists
          if (!isGeneralProjectTopUpInflow(t)) {
            return false;
          }
        }
      } else {
        // STRICT DEPARTMENT-BASED ACCESS CONTROL UNTUK MAKER:
        // Maker HANYA BOLEH melihat dan mencetak transaksi dari departemennya sendiri atau transaksi buatannya sendiri,
        // ditambah Top-Up Kas Proyek (Uang Masuk IN non-WHT) agar Uang Masuk & Saldo Kas selalu terbaca saat login
        const isMyTransaction =
          (t.pic && user.name && t.pic.trim().toUpperCase() === user.name.trim().toUpperCase()) ||
          (t.createdBy && user.email && t.createdBy.trim().toLowerCase() === user.email.trim().toLowerCase());

        if (!isMyTransaction && !matchDepartment(t.dept, user.department) && !isGeneralProjectTopUpInflow(t)) {
          return false;
        }
      }

      return true;
    });
  }, [transactions, isDepartmentUnrestricted, selectedDeptFilter, user.department, user.assignedProject, user.name, user.email, projectScopingEnabled, currentProjectScope]);

  // Active department filter if Maker or department dropdown selected
  const activeDeptScope = !isDepartmentUnrestricted
    ? (user.department || '').trim()
    : (selectedDeptFilter !== 'ALL' ? selectedDeptFilter.trim() : '');

  // v3.15.7 FIX A: departments the MAKER owns via PIC/createdBy on visible
  // (already project-scoped) transactions — same ownership model as
  // DeptCashOnHandDashboard (v3.15.6). Derived from mainTx, NOT raw
  // transactions, so project-based access control stays authoritative.
  const ownedDepartmentsMain = useMemo(
    () => collectOwnedDepartments(mainTx, user.name, user.email),
    [mainTx, user.name, user.email]
  );

  // CashOnHand sheet transfers matching current user/department scope
  const scopedCashOnHandTransfers = useMemo(() => {
    return cashOnHandEntries.filter(e => {
      if (user.assignedProject && user.assignedProject !== 'ALL') {
        const uProj = user.assignedProject.trim().toUpperCase();
        const srcUpper = String(e.source || '').trim().toUpperCase();
        if (srcUpper && !srcUpper.includes(uProj) && srcUpper !== 'HO' && srcUpper !== 'HEAD OFFICE') {
          return false;
        }
      }
      if (activeDeptScope && !['ALL', '*', 'SEMUA', 'SEMUA DEPARTEMEN'].includes(activeDeptScope.toUpperCase())) {
        if (matchDepartment(e.department, activeDeptScope)) return true;
        // v3.15.7 FIX A: MAKER also sees funding of departments they own via
        // PIC/createdBy transactions (cross-dept vouchers). ADMIN/management
        // with a dropdown scope keeps the exact-match-only behavior.
        if (!isDepartmentUnrestricted) {
          return ownedDepartmentsMain.has(normalizeDepartmentName(e.department));
        }
        return false;
      }
      return true;
    });
  }, [cashOnHandEntries, activeDeptScope, user.assignedProject, isDepartmentUnrestricted, ownedDepartmentsMain]);

  const totalExpense = mainTx
    .filter(t => t.flow === 'OUT' && t.status !== 'DELETED')
    .reduce((s, t) => s + (parseCurrency(t.paidIdr) || 0), 0);

  const dbTotalIncome = mainTx
    .filter(t => t.flow === 'IN' && t.status !== 'DELETED')
    .reduce((s, t) => s + (parseCurrency(t.receivedIdr) || parseCurrency(t.paidIdr) || 0), 0);

  const cohTotalTransfer = scopedCashOnHandTransfers.reduce(
    (s, e) => s + (parseCurrency(e.transfer) || 0),
    0
  );

  // If a department-scoped user (Maker) has specific CashOnHand transfer allocations, or if db has 0 inflows,
  // ensure Uang Masuk (totalIncome) reflects the live CashOnHand transfer so it never reads Rp 0 on login.
  const deptSpecificDbIncome = activeDeptScope
    ? mainTx
        .filter(
          t =>
            t.flow === 'IN' &&
            t.status !== 'DELETED' &&
            (matchDepartment(t.dept, activeDeptScope) ||
              // v3.15.7 FIX A: MAKER-owned departments' inflows count too, so
              // the main-dashboard total never reads lower than the department
              // screen for the same user. ADMIN dropdown scope unchanged.
              (!isDepartmentUnrestricted && ownedDepartmentsMain.has(normalizeDepartmentName(t.dept))) ||
              t.txId?.endsWith('_WHT'))
        )
        .reduce((s, t) => s + (parseCurrency(t.receivedIdr) || parseCurrency(t.paidIdr) || 0), 0)
    : dbTotalIncome;

  const totalIncome =
    activeDeptScope && cohTotalTransfer > 0
      ? cohTotalTransfer + deptSpecificDbIncome
      : dbTotalIncome > 0
      ? dbTotalIncome
      : cohTotalTransfer;

  const totalBalance = totalIncome - totalExpense;
  const pendingCount = mainTx.filter(t => t.status === 'PENDING_SM' || t.status === 'PENDING_PM').length;
  const pendingSmCount = mainTx.filter(t => t.status === 'PENDING_SM').length;
  const pendingPmCount = mainTx.filter(t => t.status === 'PENDING_PM').length;
  const approvedCount = mainTx.filter(t => t.status === 'APPROVED' || t.status === 'REIMBURSED').length;
  const rejectedCount = mainTx.filter(t => t.status === 'REJECT_SM' || t.status === 'REJECT_PM').length;

  // Project-separated cash balance metrics
  const settings = getSettings();
  const activeProjectCodesList = Array.from(
    new Set([
      ...syncedProjects.map(p => (p.code || '').trim().toUpperCase()).filter(Boolean),
      ...settings.ACTIVE_PROJECTS.split(',').map(p => p.trim().toUpperCase()).filter(Boolean),
      ...mainTx.map(t => (t.projectCode || '').trim().toUpperCase()).filter(Boolean)
    ])
  );

  const KNOWN_PROJECT_META: Record<string, { name: string; site: string; color: string; badge: string; border: string }> = {};
  syncedProjects.forEach(p => {
    const codeKey = (p.code || '').trim().toUpperCase();
    KNOWN_PROJECT_META[codeKey] = {
      name: p.name,
      site: p.site,
      color: p.color || '#00204A',
      badge: p.badge || 'bg-slate-100 text-slate-700 border-slate-200',
      border: p.border || 'border-slate-200'
    };
  });

  const projectBalanceSummaries = activeProjectCodesList.map(code => {
    const pTxs = mainTx.filter(t => (t.projectCode || '').trim().toUpperCase() === code);
    const pDbInflows = pTxs
      .filter(t => t.flow === 'IN' && t.status !== 'DELETED')
      .reduce((s, t) => s + (parseCurrency(t.receivedIdr) || parseCurrency(t.paidIdr) || 0), 0);
    const pDeptSpecificDbInflows = activeDeptScope
      ? pTxs
          .filter(
            t =>
              t.flow === 'IN' &&
              t.status !== 'DELETED' &&
              (matchDepartment(t.dept, activeDeptScope) ||
                // v3.15.7 FIX A: same MAKER ownership path as deptSpecificDbIncome,
                // kept in lockstep so per-project and global totals agree.
                (!isDepartmentUnrestricted && ownedDepartmentsMain.has(normalizeDepartmentName(t.dept))) ||
                t.txId?.endsWith('_WHT'))
          )
          .reduce((s, t) => s + (parseCurrency(t.receivedIdr) || parseCurrency(t.paidIdr) || 0), 0)
      : pDbInflows;

    const pCohTransfers = scopedCashOnHandTransfers
      .filter(e => {
        const src = String(e.source || '').trim().toUpperCase();
        return src.includes(code) || (activeProjectCodesList.length === 1 && (!src || src === 'HO' || src === 'HEAD OFFICE'));
      })
      .reduce((s, e) => s + (parseCurrency(e.transfer) || 0), 0);

    const pInflows =
      activeDeptScope && pCohTransfers > 0
        ? pCohTransfers + pDeptSpecificDbInflows
        : pDbInflows > 0
        ? pDbInflows
        : pCohTransfers;

    const pExpenses = pTxs
      .filter(t => t.flow === 'OUT' && t.status !== 'DELETED')
      .reduce((s, t) => s + (parseCurrency(t.paidIdr) || 0), 0);
    const pBalance = pInflows - pExpenses;
    const pPending = pTxs.filter(t => t.status === 'PENDING_SM' || t.status === 'PENDING_PM').length;
    const pPendingSm = pTxs.filter(t => t.status === 'PENDING_SM').length;
    const pPendingPm = pTxs.filter(t => t.status === 'PENDING_PM').length;
    const pApproved = pTxs.filter(t => t.status === 'APPROVED' || t.status === 'REIMBURSED').length;
    const pRejected = pTxs.filter(t => t.status === 'REJECT_SM' || t.status === 'REJECT_PM').length;
    const pUtilization = pInflows > 0 ? Math.min(100, Math.round((pExpenses / pInflows) * 100)) : (pExpenses > 0 ? 100 : 0);
    const meta = KNOWN_PROJECT_META[code] || {
      name: `Proyek ${code}`,
      site: 'Site Operasional Lapangan',
      color: '#00204A',
      badge: 'bg-slate-50 text-slate-700 border-slate-200',
      border: 'border-slate-200'
    };

    return {
      code,
      ...meta,
      inflows: pInflows,
      expenses: pExpenses,
      balance: pBalance,
      pendingCount: pPending,
      pendingSmCount: pPendingSm,
      pendingPmCount: pPendingPm,
      approvedCount: pApproved,
      rejectedCount: pRejected,
      txCount: pTxs.length,
      utilization: pUtilization,
      isCritical: pBalance < 0,
      isLow: pBalance >= 0 && pBalance < 2000000
    };
  });

  const activeScopedProject = dashboardProjectFilter !== 'ALL'
    ? projectBalanceSummaries.find(p => p.code === dashboardProjectFilter)
    : null;

  const scopedTx = dashboardProjectFilter === 'ALL'
    ? mainTx
    : mainTx.filter(t => t.projectCode === dashboardProjectFilter);

  // 10 transaksi paling terkini (diurutkan dari transaksi terbaru/terakhir)
  const recentTransactions = useMemo(() => {
    const validTx = scopedTx.filter(t => t.status !== 'DELETED');
    const indexed = validTx.map((t, idx) => ({ t, idx }));
    indexed.sort((a, b) => {
      const dateA = parseSheetDate(a.t.txDate)?.getTime() || 0;
      const dateB = parseSheetDate(b.t.txDate)?.getTime() || 0;
      if (dateA !== dateB) {
        return dateB - dateA; // Tanggal transaksi terbaru terlebih dahulu
      }
      const noA = Number(a.t.noUrut) || 0;
      const noB = Number(b.t.noUrut) || 0;
      if (noA !== noB) {
        return noB - noA; // No Urut terbesar/terbaru terlebih dahulu
      }
      return b.idx - a.idx; // Baris sheet paling bawah/baru terlebih dahulu
    });
    return indexed.slice(0, 10).map(item => item.t);
  }, [scopedTx]);

  const displayBalance = activeScopedProject ? activeScopedProject.balance : totalBalance;
  const displayIncome = activeScopedProject ? activeScopedProject.inflows : totalIncome;
  const displayExpense = activeScopedProject ? activeScopedProject.expenses : totalExpense;
  const displayPending = activeScopedProject ? activeScopedProject.pendingCount : pendingCount;
  const displayPendingSm = activeScopedProject ? activeScopedProject.pendingSmCount : pendingSmCount;
  const displayPendingPm = activeScopedProject ? activeScopedProject.pendingPmCount : pendingPmCount;
  const displayApproved = activeScopedProject ? activeScopedProject.approvedCount : approvedCount;
  const displayRejected = activeScopedProject ? activeScopedProject.rejectedCount : rejectedCount;

  const filteredTransactions = useMemo(() => {
    const q = debouncedTxSearch.trim().toLowerCase();
    return mainTx.filter(t => {
      if (selectedTableProjectFilter !== 'ALL' && t.projectCode !== selectedTableProjectFilter) {
        return false;
      }
      if (txFilter === 'PENDING') {
        if (t.status !== 'PENDING_SM' && t.status !== 'PENDING_PM') return false;
      } else if (txFilter === 'APPROVED') {
        if (t.status !== 'APPROVED' && t.status !== 'REIMBURSED') return false;
      } else if (txFilter === 'REJECTED') {
        if (t.status !== 'REJECT_SM' && t.status !== 'REJECT_PM') return false;
      }
      if (q) {
        return (
          t.description.toLowerCase().includes(q) ||
          t.vendor.toLowerCase().includes(q) ||
          t.voucherNo.toLowerCase().includes(q) ||
          t.dept.toLowerCase().includes(q) ||
          t.pic.toLowerCase().includes(q) ||
          (t.projectCode && t.projectCode.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [mainTx, selectedTableProjectFilter, txFilter, debouncedTxSearch]);

  const sortedTransactions = useMemo(() => {
    const list = [...filteredTransactions];
    list.sort((a, b) => {
      let comparison = 0;
      switch (txSortField) {
        case 'txDate': {
          const dateA = parseSheetDate(a.txDate)?.getTime() || 0;
          const dateB = parseSheetDate(b.txDate)?.getTime() || 0;
          comparison = dateA - dateB;
          if (comparison === 0) {
            comparison = (a.noUrut || 0) - (b.noUrut || 0);
          }
          break;
        }
        case 'voucherNo': {
          comparison = (a.voucherNo || '').localeCompare(b.voucherNo || '', undefined, { numeric: true });
          break;
        }
        case 'description': {
          comparison = (a.description || '').localeCompare(b.description || '');
          break;
        }
        case 'simplifiedCategory': {
          comparison = (a.simplifiedCategory || '').localeCompare(b.simplifiedCategory || '');
          break;
        }
        case 'amount': {
          const amtA = (a.paidIdr || 0) + (a.receivedIdr || 0);
          const amtB = (b.paidIdr || 0) + (b.receivedIdr || 0);
          comparison = amtA - amtB;
          break;
        }
        case 'status': {
          comparison = (a.status || '').localeCompare(b.status || '');
          break;
        }
        case 'noUrut': {
          comparison = (a.noUrut || 0) - (b.noUrut || 0);
          break;
        }
        default:
          comparison = 0;
      }
      return txSortDirection === 'asc' ? comparison : -comparison;
    });
    return list;
  }, [filteredTransactions, txSortField, txSortDirection]);

  const paginatedTx = useMemo(
    () => paginateItems(sortedTransactions, txPage, txPageSize),
    [sortedTransactions, txPage, txPageSize]
  );

  useEffect(() => {
    if (paginatedTx.currentPage !== txPage) {
      setTxPage(paginatedTx.currentPage);
    }
  }, [paginatedTx.currentPage, txPage]);

  const getVoucherAgeDays = (txItem: Transaction): number | null => {
    const rawDate = String(txItem.txDate || '').trim();
    if (!rawDate) return null;
    let parsedTime = NaN;
    const dmyMatch = rawDate.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})/);
    const ymdMatch = rawDate.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})/);
    if (dmyMatch) {
      parsedTime = new Date(Number(dmyMatch[3]), Number(dmyMatch[2]) - 1, Number(dmyMatch[1])).getTime();
    } else if (ymdMatch) {
      parsedTime = new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3])).getTime();
    } else {
      parsedTime = new Date(rawDate).getTime();
    }
    if (!isFinite(parsedTime)) return null;
    const nowMidnight = new Date();
    nowMidnight.setHours(0, 0, 0, 0);
    const diffDays = Math.floor((nowMidnight.getTime() - parsedTime) / 86400000);
    return Math.max(0, diffDays);
  };

  const agingPendingCount = mainTx.filter(t => {
    if (t.status !== 'PENDING_SM' && t.status !== 'PENDING_PM') return false;
    if (selectedApprovalProjectFilter !== 'ALL' && (t.projectCode || '').trim().toUpperCase() !== selectedApprovalProjectFilter) return false;
    const age = getVoucherAgeDays(t);
    return age !== null && age >= 3;
  }).length;

  const pendingApprovals = mainTx.filter(t => {
    if (approvalStageFilter === 'PENDING_SM' && t.status !== 'PENDING_SM') return false;
    if (approvalStageFilter === 'PENDING_PM' && t.status !== 'PENDING_PM') return false;
    if (approvalStageFilter === 'ALL' && t.status !== 'PENDING_SM' && t.status !== 'PENDING_PM') return false;
    if (selectedApprovalProjectFilter !== 'ALL' && (t.projectCode || '').trim().toUpperCase() !== selectedApprovalProjectFilter) return false;
    if (approvalAgingOnly) {
      const age = getVoucherAgeDays(t);
      if (age === null || age < 3) return false;
    }
    return true;
  });

  const handleSendApprovalReminder = async (txItem: Transaction) => {
    if (remindingTxId) return;
    setRemindingTxId(txItem.txId);
    try {
      const res = await sendApprovalReminder({
        txId: txItem.txId,
        voucherNo: txItem.voucherNo
      });
      if (res.success) {
        showToast(
          res.message || `Pengingat approval untuk ${txItem.voucherNo || txItem.txId} berhasil dikirim.`,
          res.alreadyRemindedRecently ? 'info' : 'ok'
        );
      } else {
        showToast(res.error || 'Gagal mengirim pengingat approval.', 'err');
      }
    } catch (err: any) {
      showToast(err?.message || 'Gagal menghubungi server saat mengirim pengingat.', 'err');
    } finally {
      setRemindingTxId(null);
    }
  };

  const canAccessUserManagement = [
    'ADMIN',
    'SITE_MANAGER',
    'PROJECT_MANAGER',
    'MAKER',
    'APPROVER_L1',
    'APPROVER_L2',
    'OPERATOR'
  ].includes(user.role);

  // v3.16.4 Phase 1 MVP — role predicates for project scoping (locked role
  // model: SA by email, Admin = role ADMIN, Project Admin = role ADMIN with a
  // specific project). Used ONLY inside flag-gated surfaces.
  const scopingIsSuperAdmin = isSuperAdminEmail(user.email);
  const scopingIsAdminOrAbove = user.role === 'ADMIN';
  const scopingPaCode = String(user.assignedProject || '').trim().toUpperCase();
  const scopingIsProjectAdmin =
    scopingIsAdminOrAbove && !scopingIsSuperAdmin && scopingPaCode !== '' && scopingPaCode !== 'ALL';
  const canAccessProjectsTab = projectScopingEnabled && scopingIsAdminOrAbove;
  // v3.17.2 Phase 2 — real registry lookup for the Settings "Project"
  // section (PA variant); empty registry (flag OFF) simply finds nothing.
  const scopingPaProject = scopingProjectsList.find(p => p.code === scopingPaCode);

  useEffect(() => {
    if (activeTab === 'kelola_user' && !canAccessUserManagement) {
      setActiveTab('dashboard', { replace: true });
    }
    if (activeTab === 'setup_header' && !isSuperAdmin) {
      setActiveTab('dashboard', { replace: true });
    }
    if (activeTab === 'sheet_inspect' && !isSuperAdmin) {
      setActiveTab('dashboard', { replace: true });
    }
    // v3.16.4: projects tab is flag-gated + Admin-or-above.
    if (activeTab === 'projects' && !canAccessProjectsTab) {
      setActiveTab('dashboard', { replace: true });
    }
  }, [activeTab, canAccessUserManagement, isSuperAdmin, canAccessProjectsTab]);

  // Global keyboard shortcuts: Escape closes topmost open modal; "/" focuses search on transaksi tab
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deletingTx) {
          setDeletingTx(null);
        } else if (showScannerModal) {
          setShowScannerModal(false);
          setScannerInitialFile(null);
          setScannerTargetTx(null);
        } else if (editingTx) {
          setEditingTx(null);
        } else if (showBulkRejectModal) {
          setShowBulkRejectModal(false);
        } else if (showTopUpModal) {
          setShowTopUpModal(false);
        } else if (showCreateProjectModal) {
          setShowCreateProjectModal(false);
        } else if (previewPdfModalUrl) {
          setPreviewPdfModalUrl(null);
        } else if (activeApprovalLogTx) {
          setActiveApprovalLogTx(null);
        } else if (voucherPreviewTx) {
          setVoucherPreviewTx(null);
        } else if (selectedTx) {
          setSelectedTx(null);
        } else if (feishuQuickAction) {
          clearFeishuQuickActionFromUrl();
        } else if (showGoogleConnectModal && !isTestingWebhook) {
          setShowGoogleConnectModal(false);
        } else if (showChangePasswordModal) {
          setShowChangePasswordModal(false);
        } else if (showProfileModal) {
          setShowProfileModal(false);
        } else if (showInstructionModal) {
          setShowInstructionModal(false);
        } else if (isMobileMenuOpen) {
          setIsMobileMenuOpen(false);
        }
        return;
      }

      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
          return;
        }
        if (activeTab === 'transaksi' && txSearchInputRef.current) {
          e.preventDefault();
          txSearchInputRef.current.focus();
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    deletingTx,
    showScannerModal,
    editingTx,
    showBulkRejectModal,
    showTopUpModal,
    showCreateProjectModal,
    previewPdfModalUrl,
    activeApprovalLogTx,
    voucherPreviewTx,
    selectedTx,
    feishuQuickAction,
    showGoogleConnectModal,
    isTestingWebhook,
    showChangePasswordModal,
    showProfileModal,
    showInstructionModal,
    isMobileMenuOpen,
    activeTab
  ]);

  const navGroups: { groupLabel: string; items: { id: string; label: string; icon: any; count?: number }[] }[] = [
    {
      groupLabel: t.navMainGroup,
      items: [
        { id: 'dashboard', label: t.navDashboard, icon: Layers },
        { id: 'tambah', label: t.navNewTx, icon: PlusSquare },
        { id: 'transaksi', label: t.navTxList, icon: List }
      ]
    },
    {
      groupLabel: t.navFinanceGroup,
      items: [
        { id: 'cash_on_hand', label: t.navCashOnHand, icon: Wallet },
        { id: 'approval', label: t.navApproval, icon: CheckSquare, count: pendingCount },
        { id: 'cetak', label: t.navPrint, icon: Printer },
        { id: 'laporan', label: t.navReports, icon: BarChart2 },
        { id: 'tanya_summary', label: t.navSummaryInquiry, icon: MessageSquare }
      ]
    },
    {
      groupLabel: t.navSystemGroup,
      items: [
        ...(isSuperAdmin ? [{ id: 'sheet_inspect', label: t.navSheetInspect, icon: Search }] : []),
        ...(canAccessUserManagement ? [{ id: 'kelola_user', label: t.navManageUsers, icon: Users }] : []),
        // v3.19.0 — Signer Management (Super Admin only), directly below User Management.
        ...(isSuperAdmin ? [{ id: 'signer_mgmt', label: t.navSignerManagement, icon: UserCheck2 }] : []),
        ...(isSuperAdmin ? [{ id: 'setup_header', label: t.navSetupHeader, icon: Table }] : []),
        // v3.16.4 Phase 1 MVP — surface 2: Projects nav item (flag ON + Admin-or-above).
        ...(canAccessProjectsTab ? [{ id: 'projects', label: t.projects, icon: Building }] : []),
        { id: 'pengaturan', label: t.navSettings, icon: Settings }
      ]
    }
  ];

  const handleLogout = () => {
    setDemoViewerMaskActive(false);
    setCurrentUser(null);
    try {
      localStorage.removeItem('gate_active_user_v1');
    } catch {}
    // v3.14.0 Paket 1: buang kredensial sesi persisten lokal (token 64-hex).
    // Sesi di Firestore dicabut lewat "Logout Semua Device" / ganti kata sandi.
    clearLocalSession();
    // CATATAN PENTING KEAMANAN & INTEGRASI:
    // Sesi Google Drive & Workspace sengaja TIDAK diputus saat Super Admin logout.
    // Koneksi ini bersifat PERMANEN & SHARED untuk instansi PT. Geotekindo (disimpan di Cloud Firestore & localStorage),
    // sehingga Maker & staf lapangan tetap dapat mengirim data nota, auto-sync kas kecil,
    // dan melihat saldo proyek tanpa kehilangan data.
    showToast(t.logout, 'info');
  };

  const handleLoginSuccess = (profile: UserProfile, session?: { token: string; sessionId: string }) => {
    // 1. Write active user to localStorage FIRST so getActorEmail() immediately uses the new user's email
    try {
      localStorage.setItem('gate_active_user_v1', JSON.stringify(profile));
    } catch {}
    if (session?.token && session?.sessionId) {
      storeLocalSession({
        email: profile.email.trim().toLowerCase(),
        token: session.token,
        sessionId: session.sessionId,
        savedAt: new Date().toISOString()
      });
    } else {
      clearLocalSession();
    }
    lastLoginAtRef.current = Date.now();
    setShowAdminLoginDuringMaintenance(false);
    setCurrentUser(profile);
    setIsDesktopSidebarOpen(true);
    showToast(`${t.welcomeBack}, ${profile.name}!`, 'ok');

    // 2. Pastikan koneksi Google Workspace terinisialisasi
    const effectiveToken = googleToken || getSharedDriveSession().token;
    if (effectiveToken && !googleToken) {
      setGoogleToken(effectiveToken);
      const shared = getSharedDriveSession();
      if (shared.meta) setGoogleUser(shared.meta);
    } else if (!effectiveToken) {
      fetchSharedWorkspaceFromCloud().then(cloudSession => {
        if (cloudSession && cloudSession.token) {
          setGoogleToken(cloudSession.token);
          setGoogleUser(cloudSession.userMeta || {
            email: 'finance.geotekindo@gmail.com',
            displayName: 'Google Workspace Geotekindo'
          });
          saveSharedDriveSession(cloudSession.token, cloudSession.userMeta || {
            email: 'finance.geotekindo@gmail.com',
            displayName: 'Google Workspace Geotekindo'
          });
        }
      }).catch(() => {});
    }

    // 3. Bypass cache for ALL data pulled from Google Spreadsheet (Transactions/db, CashOnHand, Projects, Users):
    clearSheetInspectionCache();
    // v3.15.7 FIX-1: stamp when this post-login sync STARTS.
    const postLoginSyncStamp = Date.now();
    autoSyncAllConnectedSheetData({
      token: effectiveToken,
      sheetId: sheetIdInput.trim(),
      silent: true,
      force: true
    })
      .then(() => {
        setTransactions(getTransactions(), { source: 'autosync', stamp: postLoginSyncStamp });
        setCashOnHandEntries(getSavedCashOnHandEntries(), { source: 'autosync', stamp: postLoginSyncStamp });
        setSyncedProjects(getSavedProjects());
      })
      .catch(err => console.warn('Post-login all sheets auto-sync notice:', err));
  };

  const getPageTitle = () => {
    switch (activeTab) {
      case 'dashboard': return t.navDashboard;
      case 'cash_on_hand': return t.navCashOnHand;
      case 'tambah': return t.navNewTx;
      case 'transaksi': return t.navTxList;
      case 'approval': return t.navApproval;
      case 'cetak': return t.navPrint;
      case 'laporan': return t.navReports;
      case 'tanya_summary': return t.navSummaryInquiry;
      case 'sheet_inspect': return t.navSheetInspect;
      case 'kelola_user': return t.navManageUsers;
      case 'signer_mgmt': return t.navSignerManagement;
      case 'setup_header': return t.navSetupHeader;
      case 'projects': return t.projects;
      case 'pengaturan': return t.navSettings;
      default: return t.brandTitle;
    }
  };

  const VoucherQrSeal: React.FC<{ tx: Transaction; onOpenLog: () => void }> = ({ tx, onOpenLog }) => {
    const [dataUrl, setDataUrl] = useState<string>('');

    useEffect(() => {
      let isCancelled = false;
      const url = buildApprovalLogQrUrl(tx);
      generateQrDataUrl(url).then(u => {
        if (!isCancelled) setDataUrl(u);
      });
      return () => {
        isCancelled = true;
      };
    }, [tx.voucherNo, tx.txId, tx.status]);

    return (
      <div
        onClick={onOpenLog}
        className="flex flex-col items-center justify-center cursor-pointer transition select-none group py-0.5"
        title="QR Code Terverifikasi: Scan dengan HP untuk melihat Metadata Log Approval resmi tanpa login (atau klik untuk lihat detail)"
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt="QR Approval Log"
            className="w-24 h-24 sm:w-28 sm:h-28 object-contain group-hover:scale-105 transition-transform"
          />
        ) : (
          <div className="w-24 h-24 sm:w-28 sm:h-28 bg-slate-100 animate-pulse rounded" />
        )}
        <span className="text-[6px] sm:text-[7px] font-mono font-bold text-slate-500 tracking-wider mt-1">
          SCAN AUDIT LOG
        </span>
      </div>
    );
  };

  const renderVoucherCard = (tx: Transaction, compact = false) => (
    <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 w-full min-w-0">
      <PettyCashVoucherCard
        tx={tx}
        allTransactions={transactions}
        onOpenApprovalLog={() => setActiveApprovalLogTx(tx)}
        onPrint={() => {
          recordPrintVoucher([tx.txId], user.email);
          triggerPrintVoucher(tx, 'DJOLLY.P');
          showToast(`Voucher ${tx.voucherNo} dicetak (PDF A5)!`, 'ok');
          setTransactions(getTransactions());
        }}
        showToolbar={true}
        compact={compact}
      />
    </div>
  );

  const renderAttachmentPreview = (tx: Transaction, isCompact = false) => {
    const rawAtt = tx.attachmentUrls || (tx.attachmentIds && (tx.attachmentIds.includes('http') || tx.attachmentIds.includes('drive.google.com') || extractDriveFileId(tx.attachmentIds)) ? tx.attachmentIds : '');
    const cleanUrl = extractCleanUrl(rawAtt);
    const embedUrl = getEmbedPreviewUrl(cleanUrl);
    const docsUrl = getDocsViewerFallbackUrl(cleanUrl);

    return (
      <div className="space-y-3 bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 w-full min-w-0">
        {/* Clean 2-Row Header Toolbar (never overlaps in split view) */}
        <div className="space-y-2 border-b border-slate-200 pb-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-[#00204A] whitespace-nowrap">
                2. Lampiran Nota &amp; Kwitansi
              </span>
              {tx.attachmentIds && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span
                    className="text-[11px] font-mono text-slate-500 truncate max-w-[160px]"
                    title={tx.attachmentIds}
                  >
                    {tx.attachmentIds}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {cleanUrl && (
                <a
                  href={cleanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 bg-[#00204A] hover:bg-[#002B7F] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                  title="Buka langsung di Google Drive"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-teal-300" />
                  <span>Buka Drive</span>
                </a>
              )}
              {canUserEditTransaction(user, tx) && (
                <>
                  <button
                    type="button"
                    onClick={() => setEditingTx(tx)}
                    className="px-2.5 py-1.5 bg-[#0F9E8E] hover:bg-[#0C8678] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition whitespace-nowrap"
                    title="Upload atau Scan File Nota Baru"
                  >
                    <Paperclip className="w-3 h-3" />
                    <span>Upload Nota</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingAttachmentUrl(!isEditingAttachmentUrl)}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition whitespace-nowrap"
                    title="Ubah tautan nota"
                  >
                    <FolderOpen className="w-3 h-3 text-teal-600" />
                    <span>{isEditingAttachmentUrl ? 'Batal' : 'Link'}</span>
                  </button>
                </>
              )}
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={handleRefreshAttachmentFromSheet}
                  disabled={isRefreshingCurrentTx}
                  className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition whitespace-nowrap disabled:opacity-50"
                  title="Tarik kembali link nota dari Google Sheets"
                >
                  <RefreshCw className={`w-3 h-3 ${isRefreshingCurrentTx ? 'animate-spin' : ''}`} />
                  <span>{isRefreshingCurrentTx ? 'Menarik...' : 'Tarik Sheet'}</span>
                </button>
              )}
            </div>
          </div>

          <p className="text-[11px] font-mono text-slate-400 truncate" title={cleanUrl || tx.attachmentIds || ''}>
            {cleanUrl || tx.attachmentIds || 'Belum ada file lampiran nota'}
          </p>
        </div>

        {/* Edit / Paste Google Drive URL Inline Box */}
        {(isEditingAttachmentUrl || !tx.attachmentUrls) && canUserEditTransaction(user, tx) && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 w-full">
            <span className="text-xs font-bold text-[#00204A] flex items-center gap-1.5">
              <Paperclip className="w-3.5 h-3.5 text-[#0F9E8E]" />
              <span>Perbarui / Tempel Tautan Nota (Google Drive)</span>
            </span>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Tempelkan link file PDF atau foto nota dari Google Drive di bawah ini:
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customDriveInput}
                onChange={e => setCustomDriveInput(e.target.value)}
                placeholder="https://drive.google.com/file/d/1AbC.../view?usp=sharing"
                className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-800 outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0F9E8E] w-full min-w-0"
              />
              <button
                type="button"
                onClick={handleSaveAttachmentUrl}
                className="w-full sm:w-auto px-3.5 py-1.5 bg-[#0F9E8E] hover:bg-[#0C8678] text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition flex-shrink-0 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Simpan Link</span>
              </button>
            </div>
          </div>
        )}

        {/* Viewer Mode Switcher */}
        {cleanUrl && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[11px] text-slate-500 font-medium">
              Mode Penampil{previewMode === 'blob' && blobPreviewUrl ? ' · Streaming Langsung' : ''}
            </span>
            <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
              {blobPreviewUrl && (
                <button
                  type="button"
                  onClick={() => setPreviewMode('blob')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition whitespace-nowrap ${
                    previewMode === 'blob'
                      ? 'bg-white text-[#00204A] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Stream API
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewMode('drive')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition whitespace-nowrap ${
                  previewMode === 'drive'
                    ? 'bg-white text-[#00204A] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Drive Preview
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('docs')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition whitespace-nowrap ${
                  previewMode === 'docs'
                    ? 'bg-white text-[#00204A] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Docs Viewer
              </button>
            </div>
          </div>
        )}

        {/* Main Preview Container */}
        {localAttachment?.dataUrl ? (
          <div className="space-y-2 w-full">
            <div className="bg-slate-50 rounded-xl border border-slate-200 overflow-hidden p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  <span className="font-semibold text-[#00204A] truncate">{localAttachment.fileName}</span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {(localAttachment.size / 1024).toFixed(1)} KB
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={localAttachment.dataUrl}
                    download={localAttachment.fileName}
                    className="px-3 py-1.5 bg-[#0F9E8E] hover:bg-[#0C8678] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition shadow-xs"
                    title="Unduh File Asli"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh Nota</span>
                  </a>
                  {cleanUrl && (
                    <a
                      href={cleanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition"
                      title="Buka di Google Drive"
                    >
                      <ExternalLink className="w-3 h-3 text-slate-500" />
                      <span>Drive</span>
                    </a>
                  )}
                </div>
              </div>

              {localAttachment.mimeType === 'application/pdf' || localAttachment.fileName.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  key={localAttachment.fileName}
                  src={localAttachment.dataUrl}
                  title={`Preview PDF ${localAttachment.fileName}`}
                  className={`w-full max-w-full ${isCompact ? 'h-[360px] sm:h-[420px]' : 'h-[420px] sm:h-[580px]'} border-0 rounded-lg bg-slate-100`}
                />
              ) : (
                <div className="flex flex-col items-center justify-center p-2 bg-slate-900/5 rounded-xl border border-slate-200 overflow-hidden">
                  <img
                    src={localAttachment.dataUrl}
                    alt={localAttachment.fileName}
                    className={`max-w-full object-contain rounded-lg shadow-xs ${isCompact ? 'max-h-[380px]' : 'max-h-[550px]'}`}
                  />
                </div>
              )}
            </div>
          </div>
        ) : isFetchingBlob ? (
          <div className="h-[360px] sm:h-[420px] rounded-xl border border-slate-300 bg-white flex flex-col items-center justify-center space-y-3 p-4 sm:p-6 text-center w-full max-w-full">
            <RefreshCw className="w-8 h-8 text-[#0F9E8E] animate-spin" />
            <div className="space-y-1">
              <h5 className="font-bold text-sm text-[#00204A]">Mengambil Dokumen dari Google Drive...</h5>
              <p className="text-xs text-slate-500 max-w-xs">
                Menghubungkan via API Google Workspace agar dokumen langsung terbuka tanpa hambatan login gate.
              </p>
            </div>
          </div>
        ) : cleanUrl ? (
          <div className="space-y-2 w-full max-w-full">
            <div className="relative rounded-xl overflow-hidden border border-slate-300 bg-slate-100 shadow-inner w-full max-w-full">
              {previewMode === 'blob' && blobPreviewUrl ? (
                <iframe
                  key={`blob-${blobPreviewUrl}`}
                  src={blobPreviewUrl}
                  title="Pratinjau Nota Blob Stream"
                  className={`w-full max-w-full ${isCompact ? 'h-[360px] sm:h-[420px]' : 'h-[380px] sm:h-[550px]'} border-0 bg-white`}
                />
              ) : previewMode === 'drive' && embedUrl ? (
                <iframe
                  key={`drive-${embedUrl}`}
                  src={embedUrl}
                  title="Pratinjau Nota Drive"
                  className={`w-full max-w-full ${isCompact ? 'h-[360px] sm:h-[420px]' : 'h-[380px] sm:h-[550px]'} border-0 bg-white`}
                  allow="autoplay"
                />
              ) : previewMode === 'docs' && docsUrl ? (
                <iframe
                  key={`docs-${docsUrl}`}
                  src={docsUrl}
                  title="Pratinjau Nota Docs Viewer"
                  className={`w-full max-w-full ${isCompact ? 'h-[360px] sm:h-[420px]' : 'h-[380px] sm:h-[550px]'} border-0 bg-white`}
                />
              ) : (
                <div className="h-[340px] sm:h-[400px] bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6 text-center space-y-3 w-full">
                  <AlertTriangle className="w-8 h-8 text-amber-500" />
                  <div className="space-y-1">
                    <h5 className="font-bold text-sm text-slate-800">Tampilan Tersemat Memerlukan Akses</h5>
                    <p className="text-xs text-slate-500 max-w-sm">
                      Google Drive memerlukan akun resmi atau izin berbagi file. Silakan buka langsung di tab baru:
                    </p>
                  </div>
                  <a
                    href={cleanUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto px-4 py-2 bg-[#00204A] hover:bg-[#002B7F] text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition"
                  >
                    <ExternalLink className="w-4 h-4 text-teal-300" />
                    <span>Buka Dokumen di Google Drive (Tab Baru)</span>
                  </a>
                </div>
              )}
            </div>

            {/* Quick Notice */}
            <div className="p-2 bg-amber-50/80 border border-amber-200 rounded-lg text-[11px] text-amber-950 flex items-center gap-2 w-full">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
              <span>
                Jika pratinjau meminta login, klik <strong>Buka di Drive</strong> atau ubah akses file menjadi <em>Anyone with the link</em>.
              </span>
            </div>
          </div>
        ) : (
          <div className="p-6 text-center bg-white rounded-xl border-2 border-dashed border-slate-300 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
              <Paperclip className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <h4 className="font-bold text-sm text-[#00204A]">Nota Belum Terlampir</h4>
              <p className="text-xs text-slate-500">
                {canUserEditTransaction(user, tx)
                  ? 'Tempelkan tautan Drive di atas atau pilih file dari perangkat.'
                  : t.makerEditLockedMsg}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {canUserEditTransaction(user, tx) && (
                <>
              <label className="px-4 py-2 bg-[#00204A] hover:bg-[#002B7F] text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition cursor-pointer">
                <Camera className="w-4 h-4 text-teal-300" />
                <span>{t.scanCamera}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setScannerTargetTx(tx);
                      setScannerInitialFile(file);
                      setShowScannerModal(true);
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              <label className="px-4 py-2 bg-[#0F9E8E] hover:bg-[#0C8678] text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition cursor-pointer">
                <ImageIcon className="w-4 h-4 text-white" />
                <span>{t.uploadGalleryReceipt}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setScannerTargetTx(tx);
                      setScannerInitialFile(file);
                      setShowScannerModal(true);
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              <label className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition cursor-pointer">
                <Paperclip className="w-4 h-4 text-slate-500" />
                <span>{t.chooseFile}</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv"
                  className="hidden"
                  onChange={async e => {
                    const file = e.target.files?.[0];
                    if (file) {
                      try {
                        const dataUrl = await blobToDataUrl(file);
                        await saveStoredAttachment({
                          txId: tx.txId,
                          voucherNo: tx.voucherNo,
                          fileName: file.name,
                          mimeType: file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream'),
                          size: file.size,
                          dataUrl,
                          blob: file,
                          updatedAt: Date.now()
                        });
                        updateTransactionAttachment(tx.txId, '', file.name);
                        showToast(`Nota ${file.name} berhasil dilampirkan!`, 'ok');
                      } catch (uploadErr) {
                        showToast('Gagal memproses file nota', 'err');
                      }
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              </>
              )}
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={handleRefreshAttachmentFromSheet}
                  disabled={isRefreshingCurrentTx}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs transition"
                >
                  <RefreshCw className={`w-4 h-4 ${isRefreshingCurrentTx ? 'animate-spin' : ''}`} />
                  <span>{isRefreshingCurrentTx ? 'Menyinkronkan...' : 'Tarik dari Sheets'}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  if (isGateOpening) {
    return <GateSplashScreen onFinish={() => setIsGateOpening(false)} />;
  }

  if (!currentUser) {
    if (scannedApprovalLog) {
      return (
        <ApprovalLogModal
          transaction={scannedApprovalLog}
          isStandalonePage={true}
          onClose={() => {
            setScannedApprovalLog(null);
            window.history.replaceState({}, '', window.location.pathname);
          }}
        />
      );
    }
    if (systemMode.mode === 'maintenance' && !showAdminLoginDuringMaintenance) {
      return (
        <>
          <MaintenanceOverlay
            systemMode={systemMode}
            isLoggedIn={false}
            checking={isCheckingSystemMode}
            onRefreshStatus={handleRefreshSystemMode}
            onLogoutOrAdminLogin={() => setShowAdminLoginDuringMaintenance(true)}
          />
          <VersionCheckBanner />
        </>
      );
    }
    return (
      <>
        {systemMode.mode === 'maintenance' && showAdminLoginDuringMaintenance && (
          <div className="bg-amber-50 border-b border-amber-300 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-950">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>
                {language === 'zh'
                  ? '维护模式已开启 — 仅限超级管理员登录'
                  : language === 'en'
                  ? 'Maintenance mode is active — Super Admin sign in only'
                  : 'Mode Maintenance aktif — Login khusus Super Admin'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAdminLoginDuringMaintenance(false)}
              className="px-2.5 py-1 rounded-md bg-white border border-amber-300 hover:bg-amber-100 font-semibold text-amber-900 transition cursor-pointer flex-shrink-0"
            >
              {language === 'zh' ? '返回' : language === 'en' ? 'Back' : 'Kembali'}
            </button>
          </div>
        )}
        <LoginPage onLoginSuccess={handleLoginSuccess} webhookUrl={webhookUrl} />
        {/* v3.16.3 — mount the version check (FIX-4) on the login branch too, so
            stale bundles parked on the login page auto-reload once (sessionStorage
            guard prevents loops); the banner is the manual fallback if the guard
            cannot persist. Mutually exclusive with the authenticated-view mount —
            never double-mounted. Reuses the existing component, its i18n keys and
            auto-reload logic: zero new logic, zero new i18n keys, zero deps. */}
        <VersionCheckBanner />
        {/* v3.18.0 P2 — PWA install hint, login branch (dismissible; hidden
            when already running standalone). */}
        <PwaInstallHint />
      </>
    );
  }

  if (systemMode.mode === 'maintenance' && !isSuperAdmin) {
    return (
      <>
        <MaintenanceOverlay
          systemMode={systemMode}
          isLoggedIn={true}
          checking={isCheckingSystemMode}
          onRefreshStatus={handleRefreshSystemMode}
          onLogoutOrAdminLogin={() => {
            setShowAdminLoginDuringMaintenance(false);
            handleLogout();
          }}
        />
        <VersionCheckBanner />
      </>
    );
  }

  return (
    <div className="flex h-screen bg-[#F8FAFC] text-[#0F172A] font-sans antialiased overflow-hidden">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className={`fixed top-4 right-4 z-50 px-4 py-2.5 rounded-lg shadow-lg text-xs font-semibold flex items-center gap-2 border transition-all ${
            toastMsg.type === 'ok'
              ? 'bg-[#00204A] text-white border-teal-500/40'
              : toastMsg.type === 'err'
              ? 'bg-rose-900 text-white border-rose-600'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${toastMsg.type === 'ok' ? 'bg-teal-400' : toastMsg.type === 'err' ? 'bg-rose-400' : 'bg-slate-400'}`} />
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed md:static inset-y-0 left-0 bg-white border-slate-200 flex flex-col justify-between flex-shrink-0 z-50 transition-all duration-200 ease-in-out ${
          isMobileMenuOpen ? 'w-64 translate-x-0 shadow-2xl border-r' : '-translate-x-full w-64'
        } ${
          isDesktopSidebarOpen
            ? 'md:w-64 md:translate-x-0 md:border-r'
            : 'md:w-0 md:-translate-x-full md:border-r-0 md:overflow-hidden'
        }`}
      >
        <div className="flex flex-col h-full w-64">
          {/* Brand Header: Centered Official GATE Logo & Real-time Application Online Status */}
          <div className="p-3.5 sm:p-4 border-b border-slate-100 relative flex flex-col items-center justify-center">
            <button
              onClick={() => setIsMobileMenuOpen(false)}
              className="absolute right-3 top-3 p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setIsDesktopSidebarOpen(false)}
              className="hidden md:flex absolute right-2.5 top-2.5 p-1.5 rounded-lg text-slate-400 hover:text-[#00204A] hover:bg-slate-100 transition"
              title={t.hideSidebar}
              aria-label={t.hideSidebar}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
            <div className="flex flex-col items-center justify-center text-center">
              <img
                src={GATE_LOGO_BASE64}
                alt="GATE"
                className="h-10 sm:h-12 w-auto max-w-[180px] object-contain block mx-auto transition-transform hover:scale-102"
              />
              {/* Online Status Indicator near GATE Logo */}
              <div
                className={`mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border shadow-2xs transition ${
                  isAppOnline
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isAppOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                  }`}
                />
                <span>{isAppOnline ? t.appOnlineStatus : t.appOfflineStatus}</span>
              </div>
            </div>
          </div>

          {/* Language Switcher in Sidebar */}
          <div className="px-3 pt-3 pb-1 flex items-center justify-between">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              {t.languageLabel}
            </span>
            <LanguageSwitcher variant="light" size="sm" />
          </div>

          {/* Grouped Navigation Links */}
          <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            {navGroups.map((group, gIdx) => (
              <div key={gIdx} className="space-y-1">
                <p className="px-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {group.groupLabel}
                </p>
                <div className="space-y-0.5">
                  {group.items.map(item => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setActiveTab(item.id as any);
                          setIsMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition font-medium ${
                          isActive
                            ? 'bg-teal-50/70 border-l-[3px] border-[#0F9E8E] text-[#00204A] font-semibold pl-2'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-[#0F9E8E]' : 'text-slate-400'}`} />
                          <span>{item.label}</span>
                        </div>
                        {item.count !== undefined && item.count > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 font-mono">
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Unified Sidebar Footer Card */}
          <div className="p-3 border-t border-slate-100 bg-slate-50/50">
            <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                {user.profilePicture ? (
                  <img
                    src={user.profilePicture}
                    alt={user.name}
                    className="w-8 h-8 rounded-lg object-cover border border-teal-400/80 shadow-2xs flex-shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-[#00204A] text-teal-300 font-bold text-xs flex items-center justify-center flex-shrink-0 shadow-2xs">
                    {user.initials}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs font-bold text-[#00204A] truncate">{user.name}</p>
                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-bold flex-shrink-0">
                      {formatRoleDisplayName(user.role, t)}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 font-mono truncate">{user.email}</p>
                  <div className="flex items-center justify-between gap-1 pt-1 text-[10px] text-slate-600 font-medium">
                    <span className="truncate">{user.department || '-'}</span>
                    <span className="font-mono font-bold text-teal-800 bg-teal-50 px-1 rounded flex-shrink-0">
                      {user.assignedProject}
                    </span>
                  </div>
                </div>
              </div>

              {/* Compact 3-Button Utility Strip */}
              <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => setShowProfileModal(true)}
                  className="py-1.5 px-2 rounded-lg bg-slate-50 hover:bg-teal-50 text-slate-700 hover:text-teal-900 text-[11px] font-semibold flex items-center justify-center gap-1 transition border border-slate-200/80"
                  title={t.profileBtn}
                >
                  <Key className="w-3 h-3 text-teal-600 flex-shrink-0" />
                  <span className="truncate">{t.profileBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowInstructionModal(true)}
                  className="py-1.5 px-2 rounded-lg bg-slate-50 hover:bg-teal-50 text-slate-700 hover:text-teal-900 text-[11px] font-semibold flex items-center justify-center gap-1 transition border border-slate-200/80"
                  title={t.guideBtn}
                >
                  <BookOpen className="w-3 h-3 text-teal-600 flex-shrink-0" />
                  <span className="truncate">{t.guideBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  title={t.logout}
                  className="py-1.5 px-2 rounded-lg bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-rose-700 text-[11px] font-semibold flex items-center justify-center gap-1 transition border border-slate-200/80"
                >
                  <LogOut className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate">{t.logout}</span>
                </button>
              </div>

              {/* Subtle Admin Webhook Status Link */}
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setShowGoogleConnectModal(true)}
                  className="w-full pt-1.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500 hover:text-[#00204A] transition"
                >
                  <span className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${webhookUrl || googleToken ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    <span>{webhookUrl || googleToken ? t.webhookConnected : t.configureWebhook}</span>
                  </span>
                  <ChevronRight className="w-3 h-3 text-slate-400" />
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Clean 3-Zone Top Header Bar */}
        <header className="bg-white border-b border-slate-200 px-3 sm:px-6 py-2.5 flex items-center justify-between flex-shrink-0 z-20">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition md:hidden flex-shrink-0"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5 text-[#00204A]" />
            </button>
            <button
              type="button"
              onClick={() => setIsDesktopSidebarOpen(prev => !prev)}
              className="hidden md:inline-flex items-center justify-center p-1.5 rounded-lg text-slate-600 hover:text-[#00204A] hover:bg-slate-100 transition flex-shrink-0 border border-slate-200/80"
              title={isDesktopSidebarOpen ? t.hideSidebar : t.showSidebar}
              aria-label={isDesktopSidebarOpen ? t.hideSidebar : t.showSidebar}
            >
              {isDesktopSidebarOpen ? (
                <PanelLeftClose className="w-4 h-4 text-[#00204A]" />
              ) : (
                <PanelLeftOpen className="w-4 h-4 text-[#0F9E8E]" />
              )}
            </button>
            <div className="md:hidden flex-shrink-0">
              <GateLogoIcon className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-[#00204A] truncate">
                  {getPageTitle()}
                </h2>
                <span className="hidden sm:inline-block text-slate-300">·</span>
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-500 font-medium truncate">
                  <span>{language === 'zh' ? '项目' : language === 'en' ? 'Project' : 'Proyek'}: <strong className="text-slate-800 font-mono">{user.assignedProject}</strong></span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* v3.16.4 Phase 1 MVP — surface 1: ProjectSwitcher (flag ON only;
                the component itself returns null with ≤1 accessible project). */}
            {projectScopingEnabled && (
              <ProjectSwitcher
                currentProject={currentProjectScope}
                projects={scopingProjectsList}
                onChange={setCurrentProjectScope}
                variant="compact"
              />
            )}
            {activeTab !== 'tambah' && (
              <button
                onClick={() => setActiveTab('tambah')}
                className="h-8 flex items-center gap-1.5 px-3 rounded-lg bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold shadow-xs transition whitespace-nowrap"
              >
                <PlusSquare className="w-3.5 h-3.5" />
                <span>{t.navNewTx}</span>
              </button>
            )}

            <button
              onClick={() => setActiveTab('approval')}
              className="h-8 px-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 relative transition flex items-center gap-1 flex-shrink-0"
              title={t.pendingApprovals}
            >
              <Bell className="w-4 h-4" />
              {pendingCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 font-mono font-bold text-[10px]">
                  {pendingCount}
                </span>
              )}
            </button>

            <div className="flex items-center pl-1.5 border-l border-slate-200">
              <button
                type="button"
                onClick={() => setShowProfileModal(true)}
                title={t.profileBtn}
                className="flex items-center gap-2 p-1 rounded-xl hover:bg-slate-100 transition group text-left"
              >
                {user.profilePicture ? (
                  <img
                    src={user.profilePicture}
                    alt={user.name}
                    className="w-7 h-7 rounded-lg object-cover border border-teal-400/80 shadow-xs flex-shrink-0"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-lg bg-[#00204A] group-hover:bg-[#002B7F] text-teal-300 font-bold text-xs flex items-center justify-center transition shadow-xs">
                    {user.initials}
                  </div>
                )}
                <div className="hidden lg:block text-left text-xs leading-tight pr-1">
                  <span className="font-semibold text-slate-800 block truncate max-w-[110px]">{user.name}</span>
                  <span className="text-[10px] text-slate-400 block truncate">{formatRoleDisplayName(user.role, t)}</span>
                </div>
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable View Container */}
        <main
          className={`flex-1 ${
            activeTab === 'tanya_summary'
              ? 'overflow-hidden p-0 sm:p-4 md:p-6 md:pb-8 flex flex-col min-h-0'
              : 'overflow-y-auto p-4 sm:p-6 md:p-8 pb-24 md:pb-8'
          }`}
        >
          <ViewErrorBoundary
            resetKey={activeTab}
            language={language}
            onGoDashboard={() => setActiveTab('dashboard')}
          >
          {/* SUPER ADMIN ACTIVE MAINTENANCE BANNER */}
          {isSuperAdmin && systemMode.mode === 'maintenance' && (
            <div className="w-full mb-4 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center flex-shrink-0 shadow-2xs">
                  <AlertTriangle className="w-4 h-4 text-white" />
                </div>
                <div>
                  <span className="font-bold text-xs text-amber-950 block">
                    {language === 'zh'
                      ? '维护模式已激活'
                      : language === 'en'
                        ? 'Maintenance Mode is Active'
                        : 'Mode Maintenance Sedang Aktif'}
                  </span>
                  <p className="text-[11px] text-amber-900 mt-0.5 leading-snug">
                    {language === 'zh'
                      ? '所有非超级管理员用户暂时无法访问 GATE。维护完成后请切换回 Live 模式。'
                      : language === 'en'
                        ? 'All non-Super Admin users are currently seeing the maintenance screen. Switch back to Live when ready.'
                        : 'Seluruh pengguna non-Super Admin saat ini melihat halaman pemeliharaan. Kembalikan ke Live jika sudah selesai.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isUpdatingSystemMode}
                onClick={() => handleChangeSystemMode('live', systemMode.message)}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs flex-shrink-0 cursor-pointer disabled:opacity-50"
              >
                {language === 'zh'
                  ? '切换回 Live'
                  : language === 'en'
                    ? 'Switch to Live'
                    : 'Aktifkan Live'}
              </button>
            </div>
          )}

          {/* SERVER SESSION REQUIRED BANNER (shown when user entered via old/offline fallback without 64-hex token) */}
          {!getSessionTokenForWebhook() && (
            <div className="w-full mb-4 p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center font-bold text-xs flex-shrink-0 shadow-2xs">
                  <LogOut className="w-4 h-4 text-white" />
                </div>
                <div>
                  <span className="font-bold text-xs text-rose-950 block">
                    {language === 'zh'
                      ? '服务器登录会话未激活'
                      : language === 'en'
                        ? 'Server Login Session Inactive'
                        : 'Sesi Login Server Belum Aktif'}
                  </span>
                  <p className="text-[11px] text-rose-800 mt-0.5 leading-snug">
                    {language === 'zh'
                      ? '您当前处于本地/离线会话。请联网后点击右侧按钮重新登录，以便将本地待同步交易发送至 Google 表格（本地数据不会丢失）。'
                      : language === 'en'
                        ? 'You are in a local/offline session. Re-login once while online so local queued transactions can sync to Google Sheets (local data stays safe).'
                        : pendingSyncCount > 0
                          ? `Ada ${pendingSyncCount} transaksi di antrean lokal. Klik "Login Ulang Sekarang" saat online lalu masuk kembali agar antrean langsung terkirim ke Google Sheet (data lokal tetap aman).`
                          : 'Klik "Login Ulang Sekarang" saat online agar sinkronisasi otomatis & kirim transaksi ke Google Sheet kembali aktif.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 flex-shrink-0 transition shadow-xs self-start sm:self-auto"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>
                  {language === 'zh'
                    ? '立即重新登录'
                    : language === 'en'
                      ? 'Re-login Now'
                      : 'Login Ulang Sekarang'}
                </span>
              </button>
            </div>
          )}

          {/* PENDING SYNC NOTICE */}
          {pendingSyncCount > 0 && (() => {
            const hasServerSession = Boolean(getSessionTokenForWebhook());
            return (
              <div className="w-full mb-5 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold text-xs flex-shrink-0 shadow-2xs">
                    <AlertTriangle className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-amber-950">
                        {language === 'zh'
                          ? `${pendingSyncCount} 笔交易待同步`
                          : language === 'en'
                            ? `${pendingSyncCount} Unsynced Transactions`
                            : `${pendingSyncCount} Transaksi Belum Terkirim`}
                      </span>
                      <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-amber-200 text-amber-900 font-bold">
                        {language === 'zh' ? '本地队列' : language === 'en' ? 'Local Queue' : 'Antrean Lokal'}
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-800 mt-0.5 leading-snug">
                      {!hasServerSession
                        ? (language === 'zh'
                            ? '请先联网重新登录，然后再同步到 Google 表格。'
                            : language === 'en'
                              ? 'Re-login once online before syncing local transactions to Google Sheets.'
                              : 'Sesi login server belum aktif. Silakan Login Ulang saat online terlebih dahulu agar antrean lokal dapat dikirim ke Google Sheet.')
                        : (language === 'zh'
                            ? '已保存在本地设备。请同步至 Google 表格以进入审批队列。'
                            : language === 'en'
                              ? 'Saved locally on device. Sync to Google Sheet to enter the approval queue.'
                              : 'Tersimpan di perangkat lokal. Kirim ke Google Sheet agar diproses ke antrean approval.')}
                    </p>
                  </div>
                </div>

                {hasServerSession ? (
                  <button
                    type="button"
                    onClick={handleQuickSyncFromGoogleSheets}
                    disabled={inspecting}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 flex-shrink-0 transition shadow-xs self-start sm:self-auto"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${inspecting ? 'animate-spin' : ''}`} />
                    <span>{t.syncBtn}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 flex-shrink-0 transition shadow-xs self-start sm:self-auto"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>
                      {language === 'zh'
                        ? '重新登录同步'
                        : language === 'en'
                          ? 'Re-login to Sync'
                          : 'Login Ulang untuk Sync'}
                    </span>
                  </button>
                )}
              </div>
            );
          })()}

          {/* VIEWER READ-ONLY NOTICE */}
          {isDemoViewer && (
            <div className="w-full mb-5 p-3 rounded-xl bg-slate-50 border border-slate-300 text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-xs flex-shrink-0">
                  <ShieldCheck className="w-4 h-4 text-slate-600" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-xs text-[#00204A]">
                      {t.demoViewerBannerTitle}
                    </span>
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-slate-200 text-slate-700 font-semibold">
                      {user.email}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    {t.demoViewerBannerDesc}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold flex-shrink-0 transition self-start sm:self-auto"
              >
                {t.logout}
              </button>
            </div>
          )}

          {/* VIEW 1: DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="max-w-[1400px] mx-auto w-full space-y-5">
              {/* v3.16.4 Phase 1 MVP — surface 3: Cash on Hand by Project card
                  (flag ON + consolidated 'ALL' scope only). */}
              {projectScopingEnabled && currentProjectScope === 'ALL' && (
                <ProjectCashOnHandCard
                  cashByProject={scopingCash.cashByProject}
                  unassignedAmount={scopingCash.unassignedAmount}
                  totalCash={scopingCash.totalCash}
                  onProjectClick={code => setCurrentProjectScope(code)}
                />
              )}

              {/* 1. Unified Project Scope & Quick Actions Toolbar */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setDashboardProjectFilter('ALL')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                      dashboardProjectFilter === 'ALL'
                        ? 'bg-[#00204A] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{t.allProjectsFilter}</span>
                  </button>

                  {projectBalanceSummaries.map(p => (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => setDashboardProjectFilter(p.code)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-2 whitespace-nowrap ${
                        dashboardProjectFilter === p.code
                          ? 'bg-[#0F9E8E] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                      }`}
                    >
                      <span className="font-mono font-bold">{p.code}</span>
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          dashboardProjectFilter === p.code ? 'text-teal-50' : 'text-slate-500'
                        }`}
                      >
                        {isDemoViewer ? MASKED_RUPIAH : `Rp ${(p.balance / 1000000).toFixed(1)}M`}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-2.5 lg:pt-0 border-t lg:border-t-0 border-slate-100 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (dashboardProjectFilter !== 'ALL') {
                        setTopUpProject(dashboardProjectFilter);
                      }
                      setShowTopUpModal(true);
                    }}
                    className="flex-1 sm:flex-initial justify-center px-3.5 py-2 sm:py-1.5 rounded-lg bg-white hover:bg-slate-50 text-[#00204A] text-xs font-semibold transition inline-flex items-center gap-1.5 border border-slate-300 whitespace-nowrap"
                    title={t.topUpFundBtn}
                  >
                    <Coins className="w-3.5 h-3.5 text-[#0F9E8E]" />
                    <span>{t.topUpFundBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (dashboardProjectFilter !== 'ALL') {
                        setFormProject(dashboardProjectFilter);
                      }
                      setActiveTab('tambah');
                    }}
                    className="btn-tactile flex-1 sm:flex-initial justify-center px-3.5 py-2 sm:py-1.5 rounded-lg bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <PlusSquare className="w-3.5 h-3.5" />
                    <span>{t.navNewTx}</span>
                  </button>
                </div>
              </div>

              {/* 2. Executive Balance Hero + 3 Actionable KPI Cards */}
              <div className="space-y-4">
                <div className="bg-[#00204A] text-white rounded-xl border border-[#0F2F5E] p-5 sm:p-6">
                  <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-teal-200 font-medium">
                        <span>
                          {dashboardProjectFilter === 'ALL'
                            ? t.allProjectsFilter
                            : `${t.balancePerProject}: ${dashboardProjectFilter}`}
                        </span>
                        <span className="text-white/30" aria-hidden="true">·</span>
                        <span className={displayBalance < 0 ? 'text-rose-300 font-semibold' : 'text-emerald-300'}>
                          {displayBalance < 0
                            ? (language === 'zh' ? '需补充资金' : language === 'en' ? 'Refill Needed' : 'Perlu Tambah Kas')
                            : (language === 'zh' ? '资金正常' : language === 'en' ? 'Funds Healthy' : 'Kas Aman')}
                        </span>
                      </div>
                      <div className="text-3xl sm:text-4xl font-extrabold tracking-tight font-mono tabular-nums break-words">
                        {formatRupiah(displayBalance)}
                      </div>
                    </div>

                    {/* Clean Hairline-Divided Breakdown Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-6 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-white/15 lg:pl-6 flex-shrink-0">
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-300 block">{t.totalInflows}</span>
                        <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-300 mt-0.5 block">
                          {formatRupiah(displayIncome, { flow: 'IN' })}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-300 block">{t.totalExpenses}</span>
                        <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-white mt-0.5 block">
                          - {formatRupiah(displayExpense)}
                        </span>
                      </div>
                      <div className="col-span-2 sm:col-span-1 min-w-0">
                        <span className="text-[11px] text-slate-300 block">{t.pendingApprovals}</span>
                        <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-300 mt-0.5 block">
                          {displayPending} {language === 'zh' ? '笔交易' : language === 'en' ? 'Items' : 'Transaksi'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3 Equal-Height KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
                  <StaggerCard
                    index={0}
                    onClick={() => setActiveTab('approval')}
                    className="bg-white border border-slate-200 p-4 rounded-xl hover:border-slate-300 cursor-pointer transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-slate-500 block">{t.pendingApprovals}</span>
                      <span className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1 block">{displayPending}</span>
                      <span className="text-[11px] text-slate-500 mt-1 block truncate">
                        {displayPendingSm} {t.statusPendingSm} · {displayPendingPm} {t.statusPendingPm}
                      </span>
                    </div>
                    <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center flex-shrink-0">
                      <Clock className="w-5 h-5" />
                    </div>
                  </StaggerCard>

                  <StaggerCard
                    index={1}
                    onClick={() => {
                      setTxFilter('APPROVED');
                      setActiveTab('transaksi');
                    }}
                    className="bg-white border border-slate-200 p-4 rounded-xl hover:border-slate-300 cursor-pointer transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-slate-500 block">{t.approvedVouchers}</span>
                      <span className="text-2xl font-bold font-mono tabular-nums text-[#0F9E8E] mt-1 block">{displayApproved}</span>
                      <span className="text-[11px] text-slate-500 mt-1 block truncate">{t.readyToPrintDesc}</span>
                    </div>
                    <div className="w-10 h-10 rounded-lg bg-teal-50 text-[#0F9E8E] flex items-center justify-center flex-shrink-0">
                      <CheckCircle className="w-5 h-5" />
                    </div>
                  </StaggerCard>

                  <StaggerCard
                    index={2}
                    onClick={() => {
                      setTxFilter('REJECTED');
                      setActiveTab('transaksi');
                    }}
                    className="bg-white border border-slate-200 p-4 rounded-xl hover:border-slate-300 cursor-pointer transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-slate-500 block">{t.rejectedRequests}</span>
                      <span className="text-2xl font-bold font-mono tabular-nums text-rose-600 mt-1 block">{displayRejected}</span>
                      <span className="text-[11px] text-slate-500 mt-1 block truncate">{t.needRevisionDesc}</span>
                    </div>
                    <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center flex-shrink-0">
                      <XCircle className="w-5 h-5" />
                    </div>
                  </StaggerCard>
                </div>
              </div>

              {/* 3. Project Cash Balances Grid */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#00204A]">
                      {t.projectBalancesTitle}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t.projectBalancesSub}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 font-medium tabular-nums">
                    {projectBalanceSummaries.length} {language === 'zh' ? '个独立核算项目' : language === 'en' ? 'Site Projects' : 'Proyek Lapangan'}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                  {projectBalanceSummaries
                    .filter(p => dashboardProjectFilter === 'ALL' || dashboardProjectFilter === p.code)
                    .map((p, pIdx) => {
                      return (
                        <StaggerCard
                          key={p.code}
                          index={pIdx}
                          className={`bg-white rounded-xl border transition-colors flex flex-col justify-between overflow-hidden ${
                            dashboardProjectFilter === p.code
                              ? 'border-[#0F9E8E] ring-2 ring-[#0F9E8E]/15'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {/* Card Top: Identity + Health + Balance */}
                          <div className="p-4 sm:p-5 space-y-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                  <span className="font-mono font-bold text-[#00204A]">{p.code}</span>
                                  {user.assignedProject === p.code && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-semibold text-emerald-700">{t.yourSiteBadge}</span>
                                    </>
                                  )}
                                </div>
                                <h3 className="font-bold text-sm text-[#00204A] leading-snug">
                                  {p.name}
                                </h3>
                                <p className="text-xs text-slate-500 truncate">{p.site}</p>
                              </div>

                              <div className="flex-shrink-0">
                                {p.isCritical ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    <span>{t.statusCritical}</span>
                                  </span>
                                ) : p.isLow ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                                    <Clock className="w-3.5 h-3.5" />
                                    <span>{t.statusLow}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                    <CheckCircle className="w-3.5 h-3.5" />
                                    <span>{t.statusSafe}</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Balance Value */}
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span
                                className={`text-2xl font-extrabold font-mono tabular-nums tracking-tight ${
                                  p.balance < 0 ? 'text-rose-600' : 'text-[#00204A]'
                                }`}
                              >
                                {formatRupiah(p.balance)}
                              </span>
                              <span className="text-xs text-slate-500 tabular-nums">
                                {p.txCount} {language === 'zh' ? '笔记录' : language === 'en' ? 'records' : 'transaksi'}
                              </span>
                            </div>

                            {/* Clean Hairline-Divided Inflow / Outflow Row (No Nested Cards) */}
                            <div className="grid grid-cols-2 divide-x divide-slate-100 border-y border-slate-100 py-3 gap-3">
                              <div className="min-w-0">
                                <span className="text-[11px] text-slate-500 block">{t.inflowTotalLabel}</span>
                                <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-emerald-700 mt-0.5 block truncate">
                                  {formatRupiah(p.inflows, { flow: 'IN' })}
                                </span>
                              </div>
                              <div className="pl-3 min-w-0">
                                <span className="text-[11px] text-slate-500 block">{t.expenseTotalLabel}</span>
                                <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-slate-800 mt-0.5 block truncate">
                                  - {formatRupiah(p.expenses)}
                                </span>
                              </div>
                            </div>

                            {/* Utilization Bar + Approval Counts */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>{t.fundUtilization}</span>
                                <span className="font-mono tabular-nums font-semibold text-slate-700">
                                  {p.utilization}%
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    p.utilization > 90
                                      ? 'bg-rose-500'
                                      : p.utilization > 75
                                      ? 'bg-amber-500'
                                      : 'bg-[#0F9E8E]'
                                  }`}
                                  style={{ width: `${Math.min(100, p.utilization)}%` }}
                                />
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-0.5">
                                <span>
                                  {p.pendingCount} {t.pendingApprovals}
                                </span>
                                <span className="font-mono tabular-nums">
                                  {p.approvedCount} {t.approvedVouchers}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Clean 2-Button Card Footer */}
                          <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setFormProject(p.code);
                                setActiveTab('tambah');
                              }}
                              className="btn-tactile px-3.5 py-1.5 bg-[#0F9E8E] hover:bg-[#0C8678] text-white rounded-lg font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <PlusSquare className="w-3.5 h-3.5 flex-shrink-0" />
                              <span>{t.actionAddTxForProject}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTableProjectFilter(p.code);
                                setActiveTab('transaksi');
                              }}
                              className="px-3 py-1.5 text-slate-600 hover:text-[#00204A] hover:bg-slate-200/60 rounded-lg font-semibold text-xs transition inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <span>{t.actionViewTxsForProject}</span>
                              <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
                            </button>
                          </div>
                        </StaggerCard>
                      );
                    })}
                </div>
              </div>

              {/* 4. Department Cash on Hand Quick-Access Row */}
              <div
                onClick={() => setActiveTab('cash_on_hand')}
                className="bg-white border border-slate-200 hover:border-[#0F9E8E] rounded-xl px-4 py-3.5 transition cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-teal-50 text-[#0F9E8E] flex items-center justify-center flex-shrink-0">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-[#00204A] truncate">
                      {t.deptCashBannerTitle}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {t.deptCashBannerSub}
                    </p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F9E8E] group-hover:text-[#00204A] transition flex-shrink-0 whitespace-nowrap self-end sm:self-center">
                  <span>{t.openBtn}</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </div>

              {/* 5. Recent Transactions List */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 border-b border-slate-100">
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-[#00204A]">{t.recentTx}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{t.recentTxSub}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('transaksi')}
                    className="text-xs font-semibold text-[#0F9E8E] hover:text-[#00204A] transition inline-flex items-center gap-1 whitespace-nowrap flex-shrink-0"
                  >
                    <span>{t.viewAll}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {recentTransactions.length === 0 ? (
                    <div className="py-10 text-center text-slate-500 text-xs">
                      {t.noRecentTx}
                    </div>
                  ) : (
                    recentTransactions.map(txItem => (
                      <div
                        key={txItem.txId}
                        onClick={() => setSelectedTx(txItem)}
                        className="px-4 sm:px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 cursor-pointer transition"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                              txItem.flow === 'IN' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {txItem.flow === 'IN' ? <ArrowUpCircle className="w-4 h-4" /> : <ArrowDownCircle className="w-4 h-4" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-semibold text-[#00204A] truncate">
                              {txItem.description}
                            </p>
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5 truncate">
                              <span className="font-mono font-semibold text-slate-700">{txItem.projectCode}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{txItem.txDate}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{txItem.vendor}</span>
                              {txItem.voucherNo && (
                                <>
                                  <span className="hidden sm:inline" aria-hidden="true">·</span>
                                  <span className="hidden sm:inline font-mono text-slate-500">{txItem.voucherNo}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right flex-shrink-0">
                          <p
                            className={`text-xs sm:text-sm font-bold font-mono tabular-nums ${
                              txItem.flow === 'IN' ? 'text-emerald-600' : 'text-[#00204A]'
                            }`}
                          >
                            {formatRupiah(
                              txItem.flow === 'IN' ? (txItem.receivedIdr || txItem.paidIdr) : (txItem.paidIdr || txItem.receivedIdr),
                              { flow: txItem.flow }
                            )}
                          </p>
                          <span
                            className={`text-[11px] font-medium block mt-0.5 ${
                              txItem.status === 'APPROVED'
                                ? 'text-teal-700'
                                : txItem.status === 'PENDING_SM'
                                ? 'text-amber-700'
                                : txItem.status === 'PENDING_PM'
                                ? 'text-blue-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {txItem.status === 'APPROVED'
                              ? t.statusApproved
                              : txItem.status === 'PENDING_SM'
                              ? t.statusPendingSm
                              : txItem.status === 'PENDING_PM'
                              ? t.statusPendingPm
                              : t.statusRejected}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: INPUT TRANSAKSI */}
          {activeTab === 'tambah' && (
            <div className="w-full space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-base text-[#00204A]">{t.formTitle}</h3>
                  <p className="text-xs text-slate-500">
                    {t.formSub}
                  </p>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-medium self-start sm:self-auto shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>
                    No Urut: <strong className="font-mono text-emerald-950 font-bold">#{getNextGlobalNoUrut(transactions)}</strong>
                  </span>
                </div>
              </div>

              {isDemoViewer && (
                <div className="p-2.5 bg-cyan-50 border border-cyan-300 rounded-xl text-xs text-cyan-950 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-cyan-700 flex-shrink-0" />
                  <span>{t.demoViewerFormNotice}</span>
                </div>
              )}

              <form onSubmit={handleFormSubmit} className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-6">
                {/* STEP 1: Input Cepat — Vendor, Nominal & Uraian */}
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-[#00204A] flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-[#00204A] text-teal-300 font-mono text-[11px] flex items-center justify-center">1</span>
                      <span>{t.step1Title}</span>
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono">
                      PIC: <strong className="text-slate-700">{user.name || formPic}</strong> ({user.department || formDept})
                    </span>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">{t.vendorName}</label>
                    <input
                      type="text"
                      value={formVendor}
                      onChange={e => setFormVendor(e.target.value)}
                      placeholder={t.vendorPlaceholder}
                      required
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">{t.amountIdr}</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-2.5 text-xs font-bold text-slate-400">Rp</span>
                      <input
                        type="text"
                        value={formAmount}
                        onChange={e => {
                          const digits = e.target.value.replace(/\D/g, '');
                          setFormAmount(digits ? formatNumberID(digits) : '');
                        }}
                        placeholder="0"
                        required
                        className="w-full pl-9 pr-20 py-2 bg-slate-50 border border-slate-300 rounded-lg text-base font-bold text-[#00204A] font-mono outline-none focus:border-[#0F9E8E] focus:bg-white"
                      />
                      {formAmount && (
                        <button
                          type="button"
                          onClick={() => setFormAmount('')}
                          className="absolute right-2.5 top-2 text-[10px] px-2 py-0.5 rounded bg-slate-200/80 text-slate-600 hover:text-rose-600 font-semibold"
                        >
                          {t.resetBtn}
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">{t.description}</label>
                    <input
                      type="text"
                      value={formDesc}
                      onChange={e => setFormDesc(e.target.value)}
                      placeholder={t.descPlaceholder}
                      required
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">{t.invoiceNo}</label>
                    <input
                      type="text"
                      value={formInv}
                      onChange={e => setFormInv(e.target.value)}
                      placeholder="INV-001"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-xs text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white font-mono"
                    />
                  </div>
                </div>

                {/* STEP 2: Proyek & Tanggal (v3.17.14: modul input Expense Category dihapus — kategori disimpan kosong) */}
                <div className="space-y-3.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-[#00204A] flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-[#00204A] text-teal-300 font-mono text-[11px] flex items-center justify-center">2</span>
                      <span>{t.step2Title}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">{t.projectCode}</label>
                      <select
                        value={formProject}
                        onChange={e => setFormProject(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white"
                      >
                        {activeProjectCodesList.map(code => (
                          <option key={code} value={code}>
                            {code} — {KNOWN_PROJECT_META[code]?.name || `Proyek ${code}`}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">{t.txDate}</label>
                      <input
                        type="date"
                        value={formDate}
                        onChange={e => setFormDate(e.target.value)}
                        required
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white"
                      />
                    </div>
                  </div>
                </div>

                {/* STEP 3: Bukti Nota & Pajak Opsional */}
                <div className="space-y-3.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-[#00204A] flex items-center gap-2">
                      <span className="w-5 h-5 rounded-md bg-[#00204A] text-teal-300 font-mono text-[11px] flex items-center justify-center">3</span>
                      <span>{t.step3Title}</span>
                    </span>
                    <span className="text-[10px] text-teal-700 font-mono font-semibold">
                      Drive: Petty Cash &gt; {formProject}
                    </span>
                  </div>

                  {/* Clean Attachment Bar */}
                  <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/50 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <span className="text-xs font-semibold text-slate-800 block">{t.receiptAttachment}</span>
                        <span className="text-[11px] text-slate-500">{t.receiptAttachmentSub}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          id="notaCameraCapture"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={e => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setScannerInitialFile(file);
                              setShowScannerModal(true);
                            }
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => document.getElementById('notaCameraCapture')?.click()}
                          className="flex-1 sm:flex-initial px-3.5 py-2 rounded-lg bg-[#00204A] hover:bg-[#002B7F] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs"
                        >
                          <Camera className="w-3.5 h-3.5 text-teal-400" />
                          <span>{t.scanCamera}</span>
                        </button>

                        <input
                          type="file"
                          id="notaGalleryScan"
                          accept="image/*"
                          className="hidden"
                          onChange={e => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setScannerInitialFile(file);
                              setShowScannerModal(true);
                            }
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => document.getElementById('notaGalleryScan')?.click()}
                          className="flex-1 sm:flex-initial px-3.5 py-2 rounded-lg bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-white" />
                          <span>{t.uploadGalleryReceipt}</span>
                        </button>

                        <input
                          type="file"
                          id="notaUploadManual"
                          multiple
                          accept="application/pdf,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv"
                          className="hidden"
                          onChange={e => {
                            if (e.target.files && e.target.files.length > 0) {
                              const newFiles = Array.from(e.target.files).map(f => ({
                                name: f.name,
                                size: `${(f.size / 1024).toFixed(0)} KB`,
                                blob: f,
                                previewUrl: URL.createObjectURL(f)
                              }));
                              setFormFiles(prev => [...prev, ...newFiles]);
                              showToast(`${newFiles.length} file dilampirkan`, 'ok');
                              e.target.value = '';
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => document.getElementById('notaUploadManual')?.click()}
                          className="flex-1 sm:flex-initial px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition flex items-center justify-center gap-1.5"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                          <span>{t.chooseFile}</span>
                        </button>
                      </div>
                    </div>

                    {formFiles.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-slate-200">
                        {formFiles.map((f, i) => (
                          <div
                            key={i}
                            className="bg-white p-2 rounded-lg border border-slate-200 flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-teal-50 text-teal-700 font-mono">
                                FILE
                              </span>
                              <span className="font-mono text-xs text-slate-800 truncate">{f.name}</span>
                              <span className="text-[10px] text-slate-400">({f.size})</span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {f.previewUrl && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewPdfModalUrl(f.previewUrl!)}
                                  className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-semibold text-slate-700"
                                >
                                  {t.viewBtn}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setFormFiles(formFiles.filter((_, idx) => idx !== i))}
                                className="p-1 text-slate-400 hover:text-rose-600"
                                title={t.deleteBtn}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Collapsible Tax & Bank Charge Accordion */}
                  {(() => {
                    const hasActiveTaxOrFee = formHasPpn || formHasPph23 || formHasPph21 || formHasPph42 || Boolean(formBankCharge && parseCurrency(formBankCharge) > 0);
                    const isTaxOpen = showFormTaxSection || hasActiveTaxOrFee;
                    return (
                      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                        <button
                          type="button"
                          onClick={() => setShowFormTaxSection(prev => !prev)}
                          className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-xs font-semibold text-slate-700 transition"
                        >
                          <span className="flex items-center gap-2">
                            <span>{t.taxSection}</span>
                            {hasActiveTaxOrFee ? (
                              <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-bold">
                                {t.activeLabel}
                              </span>
                            ) : (
                              <span className="text-[11px] font-normal text-slate-400">{t.optionalLabel}</span>
                            )}
                          </span>
                          <ChevronRight className={`w-4 h-4 text-slate-400 transition-transform ${isTaxOpen ? 'rotate-90' : ''}`} />
                        </button>

                        {isTaxOpen && (
                          <div className="p-3.5 space-y-3 border-t border-slate-200 bg-slate-50/40">
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                              <label className="flex items-center gap-2 cursor-pointer text-slate-700 bg-white p-2 rounded-lg border border-slate-200">
                                <input
                                  type="checkbox"
                                  checked={formHasPpn}
                                  onChange={e => setFormHasPpn(e.target.checked)}
                                  className="rounded accent-[#0F9E8E] w-3.5 h-3.5"
                                />
                                <span>VAT / PPN ({formPpnPct}%)</span>
                              </label>

                              <label className="flex items-center gap-2 cursor-pointer text-slate-700 bg-white p-2 rounded-lg border border-slate-200">
                                <input
                                  type="checkbox"
                                  checked={formHasPph23}
                                  onChange={e => {
                                    const checked = e.target.checked;
                                    setFormHasPph23(checked);
                                    if (checked) {
                                      setFormHasPph21(false);
                                      setFormHasPph42(false);
                                    }
                                  }}
                                  className="rounded accent-[#0F9E8E] w-3.5 h-3.5"
                                />
                                <span>WHT PPh 23 ({formTanpaNpwp ? formPph23Pct * 2 : formPph23Pct}%)</span>
                              </label>

                              <label className="flex items-center gap-2 cursor-pointer text-slate-700 bg-white p-2 rounded-lg border border-slate-200">
                                <input
                                  type="checkbox"
                                  checked={formHasPph21}
                                  onChange={e => {
                                    const checked = e.target.checked;
                                    setFormHasPph21(checked);
                                    if (checked) {
                                      setFormHasPph23(false);
                                      setFormHasPph42(false);
                                    }
                                  }}
                                  className="rounded accent-[#0F9E8E] w-3.5 h-3.5"
                                />
                                <span>WHT PPh 21 ({formTanpaNpwp ? formPph21Pct * 2 : formPph21Pct}%)</span>
                              </label>

                              <label className="flex items-center gap-2 cursor-pointer text-slate-700 bg-white p-2 rounded-lg border border-slate-200">
                                <input
                                  type="checkbox"
                                  checked={formHasPph42}
                                  onChange={e => {
                                    const checked = e.target.checked;
                                    setFormHasPph42(checked);
                                    if (checked) {
                                      setFormHasPph23(false);
                                      setFormHasPph21(false);
                                    }
                                  }}
                                  className="rounded accent-[#0F9E8E] w-3.5 h-3.5"
                                />
                                <span>WHT PPh 4(2) ({formTanpaNpwp ? formPph42Pct * 2 : formPph42Pct}%)</span>
                              </label>

                              <label
                                className={`flex items-center gap-2 cursor-pointer bg-white p-2 rounded-lg border border-slate-200 ${formHasPph23 || formHasPph21 || formHasPph42 ? 'text-amber-800' : 'text-slate-400'}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={formTanpaNpwp}
                                  onChange={e => setFormTanpaNpwp(e.target.checked)}
                                  disabled={!formHasPph23 && !formHasPph21 && !formHasPph42}
                                  className="rounded accent-amber-500 w-3.5 h-3.5"
                                />
                                <span className="font-semibold">Tanpa NPWP (2× WHT)</span>
                              </label>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                              <label className="flex flex-col gap-1 text-xs">
                                <span className="font-semibold text-slate-700">NPWP Vendor (Opsional)</span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={formVendorNpwp}
                                  onChange={e => setFormVendorNpwp(e.target.value)}
                                  disabled={formTanpaNpwp}
                                  placeholder="15 digit NPWP"
                                  maxLength={20}
                                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-[#0F9E8E]"
                                />
                              </label>

                              <label className="flex flex-col gap-1 text-xs">
                                <span className="font-semibold text-slate-700">Bank Charge / Biaya Transfer (Opsional)</span>
                                <input
                                  type="text"
                                  value={formBankCharge}
                                  onChange={e => setFormBankCharge(e.target.value)}
                                  placeholder="Contoh: 6500"
                                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs focus:outline-none focus:border-[#0F9E8E]"
                                />
                              </label>
                            </div>

                            {/* v3.17.16: optional smaller PPh base — shown only when a PPh checkbox is on */}
                            {(formHasPph23 || formHasPph21 || formHasPph42) && (() => {
                              const grossAmt = parseCurrency(formAmount) || 0;
                              const whtBaseVal = parseCurrency(formWhtBase) || 0;
                              const exceeds = whtBaseVal > 0 && grossAmt > 0 && whtBaseVal > grossAmt;
                              const basePct = formHasPph23 ? formPph23Pct : (formHasPph21 ? formPph21Pct : formPph42Pct);
                              const effPct = formTanpaNpwp ? basePct * 2 : basePct;
                              return (
                                <div className="flex flex-col gap-1 text-xs">
                                  <label className="flex flex-col gap-1">
                                    <span className="font-semibold text-slate-700">{t.whtBaseLabel}</span>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={formWhtBase}
                                      onChange={e => setFormWhtBase(e.target.value)}
                                      placeholder={t.whtBasePlaceholder}
                                      className={`w-full bg-white border rounded-lg px-2.5 py-1.5 text-slate-800 font-mono text-xs focus:outline-none ${exceeds ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-[#0F9E8E]'}`}
                                    />
                                  </label>
                                  {exceeds && (
                                    <span className="text-red-600 font-semibold">{t.whtBaseExceeds}</span>
                                  )}
                                  {whtBaseVal > 0 && !exceeds && (
                                    <span className="text-slate-500">
                                      PPh = {formatRupiah(whtBaseVal)} × {effPct}% = {formatRupiah(Math.round(whtBaseVal * (effPct / 100)))}
                                    </span>
                                  )}
                                </div>
                              );
                            })()}

                            {hasActiveTaxOrFee && (() => {
                              // v3.17.13 (Batch C DL-01): extracted pure function
                              // (was a verbatim duplicate of the voucher-print site below).
                              const { dpp, ppnAmt, rawBc, whtAmt, whtArticle, effWhtPct, netVoucher } = computeVoucherTaxes({
                                amountText: formAmount,
                                hasPpn: formHasPpn,
                                ppnPct: formPpnPct,
                                hasPph23: formHasPph23,
                                pph23Pct: formPph23Pct,
                                hasPph21: formHasPph21,
                                pph21Pct: formPph21Pct,
                                hasPph42: formHasPph42,
                                pph42Pct: formPph42Pct,
                                tanpaNpwp: formTanpaNpwp,
                                bankChargeText: formBankCharge,
                                whtBaseText: formWhtBase
                              });
                              return (
                                <div className="space-y-1.5 text-xs bg-white p-3 rounded-lg border border-teal-200">
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span>DPP:</span>
                                    <span className="font-mono font-bold text-slate-900">{formatRupiah(dpp)}</span>
                                  </div>
                                  {formHasPpn && (
                                    <div className="flex items-center justify-between text-emerald-700">
                                      <span>+ VAT ({formPpnPct}%):</span>
                                      <span className="font-mono font-bold">+ {formatRupiah(ppnAmt)}</span>
                                    </div>
                                  )}
                                  {whtAmt > 0 && (
                                    <div className="flex items-center justify-between text-rose-700">
                                      <span>- WHT {whtArticle} ({effWhtPct}%):</span>
                                      <span className="font-mono font-bold">- {formatRupiah(whtAmt)}</span>
                                    </div>
                                  )}
                                  {rawBc > 0 && (
                                    <div className="flex items-center justify-between text-indigo-700">
                                      <span>+ Bank Charge:</span>
                                      <span className="font-mono font-bold">+ {formatRupiah(rawBc)}</span>
                                    </div>
                                  )}
                                  <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between font-bold text-[#00204A]">
                                    <span>Net Voucher:</span>
                                    <span className="text-sm font-mono text-[#00204A] bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                                      {formatRupiah(netVoucher)}
                                    </span>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Submit Action */}
                {isDemoViewer ? (
                  <div className="space-y-2">
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-center justify-between gap-2">
                      <span>{t.demoViewerFormNotice}</span>
                      <span className="font-bold text-amber-800 whitespace-nowrap">{t.demoViewerReadOnlyTag}</span>
                    </div>
                    <button
                      type="button"
                      disabled
                      title={t.demoViewerSubmitBlocked}
                      className="w-full bg-slate-200 text-slate-500 py-3 rounded-xl font-bold text-xs sm:text-sm cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      <Send className="w-4 h-4" />
                      <span>{t.submitBtn} ({t.demoViewerReadOnlyTag})</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="submit"
                    disabled={isSubmittingForm}
                    className="btn-tactile w-full bg-[#0F9E8E] hover:bg-[#0C8678] text-white py-3 rounded-xl font-bold text-xs sm:text-sm shadow-md disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSubmittingForm ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>{t.savingTxBusy}</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>{t.submitBtn}</span>
                      </>
                    )}
                  </button>
                )}
              </form>
            </div>
          )}

          {/* VIEW 3: DAFTAR TRANSAKSI */}
          {activeTab === 'transaksi' && (
            <div ref={txListTopRef} className="w-full max-w-[1400px] mx-auto space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-base text-[#00204A]">{t.txListTitle}</h3>
                  <p className="text-xs text-slate-500">{t.txListSub}</p>
                </div>

                {/* Search Bar with "/" keyboard shortcut & clear button */}
                <div className="relative w-full sm:w-80">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={txSearchInputRef}
                    type="text"
                    value={txSearch}
                    onChange={e => setTxSearch(e.target.value)}
                    placeholder={t.searchPlaceholder}
                    className="w-full pl-8 pr-14 py-2 sm:py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:border-[#0F9E8E] focus:ring-1 focus:ring-[#0F9E8E]"
                  />
                  {txSearch ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTxSearch('');
                        txSearchInputRef.current?.focus();
                      }}
                      aria-label={language === 'en' ? 'Clear search' : 'Hapus pencarian'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <kbd
                      aria-hidden="true"
                      className="hidden sm:inline-flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-slate-50 border border-slate-200 rounded"
                    >
                      /
                    </kbd>
                  )}
                </div>
              </div>

              {/* Offline Pending Sync Banner */}
              {pendingSyncCount > 0 && (() => {
                const hasServerSession = Boolean(getSessionTokenForWebhook());
                return (
                  <div className="p-3 bg-gradient-to-r from-amber-500/10 via-amber-500/15 to-amber-500/10 border border-amber-300 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 shadow-2xs">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-800 flex items-center justify-center flex-shrink-0">
                        <RefreshCw className={`w-4 h-4 ${inspecting ? 'animate-spin' : ''}`} />
                      </div>
                      <div>
                        <strong className="font-bold">
                          {language === 'zh'
                            ? `有 ${pendingSyncCount} 笔离线录入的交易尚未同步至 Google 表格。`
                            : language === 'en'
                              ? `There are ${pendingSyncCount} offline transactions not yet synced to Google Sheets.`
                              : `Ada ${pendingSyncCount} transaksi input offline yang belum masuk ke Google Sheets.`}
                        </strong>
                        <p className="text-[11px] text-amber-800">
                          {!hasServerSession
                            ? (language === 'zh'
                                ? '当前会话为离线状态（无服务器令牌）。请先退出并在联网状态下重新登录，然后点击立即重试同步。'
                                : language === 'en'
                                  ? 'No active server session token. Please log out and sign in online, then click Retry Sync Now.'
                                  : 'Sesi server belum aktif (masuk offline). Silakan klik Login Ulang saat online agar antrean lokal bisa langsung dikirim ke Google Sheets.')
                            : isSuperAdmin
                              ? (googleToken || webhookUrl
                                  ? (language === 'zh'
                                      ? '当前设备已连接 Google。点击右侧按钮同步至 db 工作表。'
                                      : language === 'en'
                                        ? 'Google connection active on this device. Click the button on the right to sync to the db tab.'
                                        : 'Koneksi Google aktif di perangkat ini. Klik tombol di kanan untuk menyelaraskan ke tab db.')
                                  : (language === 'zh'
                                      ? '设备尚未连接 Webhook。请通过连接菜单绑定 Webhook，以便交易自动写入表格。'
                                      : language === 'en'
                                        ? 'Device is not connected to Webhook. Connect via the Connection menu so transactions sync automatically.'
                                        : 'Perangkat belum terhubung ke Webhook. Hubungkan Webhook melalui menu Koneksi agar transaksi otomatis masuk ke Sheets.'))
                              : (language === 'zh'
                                  ? '数据已安全保存在本地队列，点击右侧按钮即可立即上传至 Google 表格。'
                                  : language === 'en'
                                    ? 'Data is safely stored in your local queue. Click Retry Sync Now to push directly to Google Sheets.'
                                    : 'Data tersimpan aman di antrean lokal. Klik tombol Kirim Ulang ke Sheet untuk mengirim langsung ke Google Sheets.')}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-shrink-0">
                      {!hasServerSession && (
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold flex items-center justify-center gap-1.5 transition shadow-xs text-xs"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>{language === 'zh' ? '重新登录同步' : language === 'en' ? 'Re-login to Sync' : 'Login Ulang untuk Sync'}</span>
                        </button>
                      )}
                      {isSuperAdmin && !googleToken && !webhookUrl && (
                        <button
                          type="button"
                          onClick={handleGoogleLogin}
                          className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold flex items-center justify-center gap-1.5 transition shadow-xs text-xs"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>{language === 'zh' ? '连接 Google' : language === 'en' ? 'Connect Google' : 'Hubungkan Google'}</span>
                        </button>
                      )}
                      {isSuperAdmin ? (
                        <button
                          type="button"
                          onClick={handleQuickSyncFromGoogleSheets}
                          disabled={inspecting}
                          className="px-3.5 py-1.5 bg-[#00204A] hover:bg-[#002B7F] text-white rounded-lg font-bold flex items-center justify-center gap-1.5 transition shadow-xs flex-shrink-0 text-xs"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 text-teal-300 ${inspecting ? 'animate-spin' : ''}`} />
                          <span>{inspecting ? t.syncingBtn : t.syncBtn}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleRetryPendingPushOnly}
                          disabled={inspecting}
                          className="px-3.5 py-1.5 bg-[#00204A] hover:bg-[#002B7F] text-white rounded-lg font-bold flex items-center justify-center gap-1.5 transition shadow-xs flex-shrink-0 text-xs"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 text-teal-300 ${inspecting ? 'animate-spin' : ''}`} />
                          <span>{inspecting ? t.syncingBtn : (language === 'zh' ? '立即重试同步' : language === 'en' ? 'Retry Sync Now' : 'Kirim Ulang ke Sheet')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Unified Filter, Search & Sync Card */}
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                  {/* Status Segmented Tabs */}
                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 p-1 bg-slate-100 rounded-xl text-xs font-medium w-full lg:w-auto">
                    {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map(f => (
                      <button
                        key={f}
                        onClick={() => setTxFilter(f)}
                        className={`px-3 py-1.5 rounded-lg text-center transition whitespace-nowrap ${
                          txFilter === f
                            ? 'bg-white text-[#00204A] font-bold shadow-xs ring-1 ring-slate-200'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {f === 'ALL'
                          ? `${t.filterAll} (${mainTx.length})`
                          : f === 'PENDING'
                          ? `${t.filterPending} (${pendingCount})`
                          : f === 'APPROVED'
                          ? `${t.filterApproved} (${approvedCount})`
                          : `${t.filterRejected} (${rejectedCount})`}
                      </button>
                    ))}
                  </div>

                  {/* Filters & Quick Sync */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {isDepartmentUnrestricted ? (
                      <select
                        value={selectedDeptFilter}
                        onChange={e => setSelectedDeptFilter(e.target.value)}
                        className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#00204A] outline-none focus:border-[#0F9E8E]"
                        title="Filter Departemen"
                      >
                        <option value="ALL">{t.allDeptsFilter}</option>
                        {availableDepartmentsList.map(d => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="px-2.5 py-1.5 bg-teal-50 border border-teal-200 text-teal-900 rounded-lg text-xs font-bold">
                        {user.department || '-'}
                      </span>
                    )}

                    <select
                      value={selectedTableProjectFilter}
                      onChange={e => setSelectedTableProjectFilter(e.target.value)}
                      className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#00204A] outline-none focus:border-[#0F9E8E]"
                      title="Filter Proyek"
                    >
                      <option value="ALL">{t.allProjectsFilter}</option>
                      {activeProjectCodesList.map(code => {
                        const count = mainTx.filter(t => t.projectCode === code).length;
                        return (
                          <option key={code} value={code}>
                            {code} ({count})
                          </option>
                        );
                      })}
                    </select>

                    <button
                      type="button"
                      onClick={handleQuickSyncFromGoogleSheets}
                      disabled={inspecting}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-[#00204A] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition border border-slate-300"
                      title={t.syncBtn}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-teal-600 ${inspecting ? 'animate-spin' : ''}`} />
                      <span>{inspecting ? t.syncingBtn : t.syncBtn}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Bulk Action Toolbar (Shown when rows are selected) */}
              {selectedTxTableIds.length > 0 && (
                <div className="p-3 bg-[#00204A] text-white rounded-xl shadow-md flex flex-wrap items-center justify-between gap-3 animate-fadeIn">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-bold text-xs tabular-nums">
                      {selectedTxTableIds.length} {t.bulkSelected}
                    </span>
                    <span className="text-xs text-teal-300 font-mono tabular-nums">
                      ({formatRupiah(
                        transactions
                          .filter(t => selectedTxTableIds.includes(t.txId))
                          .reduce((s, t) => s + (parseCurrency(t.paidIdr) || parseCurrency(t.receivedIdr) || 0), 0)
                      )})
                    </span>
                    {sortedTransactions.length > paginatedTx.items.length &&
                      !sortedTransactions.every(t => selectedTxTableIds.includes(t.txId)) && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedTxTableIds(
                              Array.from(new Set([...selectedTxTableIds, ...sortedTransactions.map(t => t.txId)]))
                            )
                          }
                          className="text-[11px] font-semibold text-teal-200 hover:text-white underline underline-offset-2 whitespace-nowrap"
                        >
                          {language === 'zh'
                            ? `全选筛选结果 (${sortedTransactions.length})`
                            : language === 'en'
                              ? `Select all ${sortedTransactions.length} filtered`
                              : `Pilih semua ${sortedTransactions.length} hasil filter`}
                        </button>
                      )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleBulkPrintFromTable}
                      className="px-3 py-1.5 bg-[#0F9E8E] hover:bg-[#0C8678] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t.bulkPrintVoucher} ({selectedTxTableIds.length})</span>
                    </button>

                    {(() => {
                      const approvableSelected = transactions
                        .filter(t => selectedTxTableIds.includes(t.txId))
                        .filter(canUserApproveTx);

                      if (approvableSelected.length === 0) return null;

                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              handleBulkApprove(approvableSelected.map(t => t.txId));
                            }}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition whitespace-nowrap"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>{t.bulkApprove} ({approvableSelected.length})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenBulkReject('table')}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{t.bulkReject} ({approvableSelected.length})</span>
                          </button>
                        </>
                      );
                    })()}

                    <button
                      type="button"
                      onClick={() => setSelectedTxTableIds([])}
                      className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-slate-200 rounded-lg text-xs font-semibold transition whitespace-nowrap"
                    >
                      {t.clearSelection}
                    </button>
                  </div>
                </div>
              )}

              {/* Desktop Table View */}
              <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-8">
                        <input
                          type="checkbox"
                          checked={
                            paginatedTx.items.length > 0 &&
                            paginatedTx.items.every(t => selectedTxTableIds.includes(t.txId))
                          }
                          onChange={e => {
                            if (e.target.checked) {
                              const pageIds = Array.from(new Set([...selectedTxTableIds, ...paginatedTx.items.map(t => t.txId)]));
                              setSelectedTxTableIds(pageIds);
                            } else {
                              const removeSet = new Set(paginatedTx.items.map(t => t.txId));
                              setSelectedTxTableIds(prev => prev.filter(id => !removeSet.has(id)));
                            }
                          }}
                          className="rounded accent-[#0F9E8E] w-3.5 h-3.5"
                          title={t.selectAll}
                        />
                      </th>
                      <th
                        onClick={() => handleToggleSort('txDate')}
                        className="py-2.5 px-3 cursor-pointer select-none hover:bg-slate-100 transition group"
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{t.colDate}</span>
                          {txSortField === 'txDate' ? (
                            txSortDirection === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover:text-slate-500" />
                          )}
                        </div>
                      </th>
                      {/* v3.16.4 Phase 1 MVP — surface 4: Project column in the
                          transaction list (flag ON + consolidated 'ALL' scope). */}
                      {projectScopingEnabled && currentProjectScope === 'ALL' && (
                        <th className="py-2.5 px-3">{t.projects}</th>
                      )}
                      <th
                        onClick={() => handleToggleSort('voucherNo')}
                        className="py-2.5 px-3 cursor-pointer select-none hover:bg-slate-100 transition group"
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{t.colVoucher}</span>
                          {txSortField === 'voucherNo' ? (
                            txSortDirection === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover:text-slate-500" />
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleToggleSort('description')}
                        className="py-2.5 px-3 cursor-pointer select-none hover:bg-slate-100 transition group"
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{t.colDescVendor}</span>
                          {txSortField === 'description' ? (
                            txSortDirection === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover:text-slate-500" />
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleToggleSort('simplifiedCategory')}
                        className="py-2.5 px-3 cursor-pointer select-none hover:bg-slate-100 transition group"
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{t.colCategory}</span>
                          {txSortField === 'simplifiedCategory' ? (
                            txSortDirection === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover:text-slate-500" />
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleToggleSort('amount')}
                        className="py-2.5 px-3 text-right cursor-pointer select-none hover:bg-slate-100 transition group"
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          <span>{t.colAmount}</span>
                          {txSortField === 'amount' ? (
                            txSortDirection === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover:text-slate-500" />
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleToggleSort('status')}
                        className="py-2.5 px-3 cursor-pointer select-none hover:bg-slate-100 transition group"
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{t.colStatus}</span>
                          {txSortField === 'status' ? (
                            txSortDirection === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-[#0F9E8E]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover:text-slate-500" />
                          )}
                        </div>
                      </th>
                      <th className="py-2.5 px-3 text-center">{t.colActions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedTx.items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={projectScopingEnabled && currentProjectScope === 'ALL' ? 9 : 8}
                          className="py-12 px-6 text-center"
                        >
                          <div className="max-w-sm mx-auto space-y-2.5">
                            <p className="text-sm font-bold text-[#00204A]">
                              {language === 'zh'
                                ? '未找到匹配的交易记录'
                                : language === 'en'
                                  ? 'No matching transactions found'
                                  : 'Tidak ada transaksi yang cocok'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {txSearch || txFilter !== 'ALL' || selectedTableProjectFilter !== 'ALL' || selectedDeptFilter !== 'ALL'
                                ? (language === 'zh'
                                    ? '请尝试调整筛选条件或清空搜索关键词。'
                                    : language === 'en'
                                      ? 'Try adjusting your active filters or clearing your search query.'
                                      : 'Coba ubah filter status/proyek atau hapus kata kunci pencarian.')
                                : (language === 'zh'
                                    ? '还没有录入交易。点击下方按钮创建第一笔交易。'
                                    : language === 'en'
                                      ? 'No transactions recorded yet. Create your first voucher to get started.'
                                      : 'Belum ada transaksi tercatat. Mulai dengan mencatat transaksi pertama.')}
                            </p>
                            {(txSearch || txFilter !== 'ALL' || selectedTableProjectFilter !== 'ALL' || (isDepartmentUnrestricted && selectedDeptFilter !== 'ALL')) ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setTxSearch('');
                                  setTxFilter('ALL');
                                  setSelectedTableProjectFilter('ALL');
                                  if (isDepartmentUnrestricted) setSelectedDeptFilter('ALL');
                                }}
                                className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#00204A] text-xs font-bold transition whitespace-nowrap"
                              >
                                {language === 'zh' ? '重置筛选' : language === 'en' ? 'Reset Filters' : 'Reset Filter'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setActiveTab('tambah')}
                                className="px-3.5 py-1.5 rounded-lg bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold transition whitespace-nowrap"
                              >
                                {t.navNewTx}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ) : (
                    paginatedTx.items.map(tx => {
                      const isSelected = selectedTxTableIds.includes(tx.txId);
                      return (
                        <tr
                          key={tx.txId}
                          className={`transition ${isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50/80'}`}
                        >
                          <td className="py-2.5 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={e => {
                                if (e.target.checked) setSelectedTxTableIds(prev => [...prev, tx.txId]);
                                else setSelectedTxTableIds(prev => prev.filter(id => id !== tx.txId));
                              }}
                              className="rounded accent-[#0F9E8E] w-3.5 h-3.5"
                            />
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">{formatToDmy(tx.txDate) || tx.txDate}</td>
                          {/* v3.16.4 surface 4: Project column body cell */}
                          {projectScopingEnabled && currentProjectScope === 'ALL' && (
                            <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">{tx.projectCode || '—'}</td>
                          )}
                          <td className="py-2.5 px-3 font-bold font-mono tabular-nums text-[#00204A] whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span>{tx.voucherNo}</span>
                              {tx.txId.endsWith('_WHT') && (
                                <span className="text-[10px] font-semibold text-emerald-700" title="Anak Transaksi Potongan WHT (Menambah Kas/Received)">
                                  · WHT
                                </span>
                              )}
                              {tx.txId.endsWith('_PPN') && (
                                <span className="text-[10px] font-semibold text-amber-700" title="Child Transaction: VAT (Reduces Cash/Paid)">
                                  · VAT
                                </span>
                              )}
                              {tx.txId.endsWith('_BC') && (
                                <span className="text-[10px] font-semibold text-indigo-700" title="Anak Transaksi Biaya Transfer / Bank Charge (Mengurangi Kas/Paid)">
                                  · BC
                                </span>
                              )}
                              {tx.syncStatus === 'pending_sync' && (
                                <span className="text-[10px] font-semibold text-amber-700" title="Data tersimpan di penyimpanan offline PWA, belum tersinkron ke Google Sheets">
                                  · Offline
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 min-w-[200px]">
                            <p className="font-semibold text-[#00204A] leading-snug">{tx.description}</p>
                            <p className="text-[11px] text-slate-500">{tx.vendor} · {tx.pic}</p>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 truncate max-w-[150px]">{tx.simplifiedCategory}</td>
                          <td className={`py-2.5 px-3 text-right font-bold font-mono tabular-nums whitespace-nowrap ${tx.flow === 'IN' ? 'text-emerald-600' : 'text-[#00204A]'}`}>
                            {tx.flow === 'IN' ? `+ ${formatRupiah(tx.receivedIdr || tx.paidIdr)}` : formatRupiah(tx.paidIdr || tx.receivedIdr)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {tx.status === 'APPROVED' ? (
                              <span className="text-emerald-700 font-semibold text-[11px]">{t.statusApproved}</span>
                            ) : tx.status === 'PENDING_SM' ? (
                              <span className="text-amber-700 font-semibold text-[11px]">{t.statusPendingSm}</span>
                            ) : tx.status === 'PENDING_PM' ? (
                              <span className="text-blue-700 font-semibold text-[11px]">{t.statusPendingPm}</span>
                            ) : (
                              <span className="text-rose-700 font-semibold text-[11px]">{t.statusRejected}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTx(tx);
                                  setDetailModalTab('split');
                                }}
                                title={t.detailBtn}
                                className="h-7 px-2 inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-900 font-semibold text-[11px] transition whitespace-nowrap"
                              >
                                <Eye className="w-3.5 h-3.5 text-teal-600" />
                                <span>{t.detailBtn}</span>
                                {(tx.attachmentUrls || tx.attachmentIds) && (
                                  <Paperclip className="w-3 h-3 text-teal-600" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => triggerPrintVoucher(tx)}
                                title={t.printA5}
                                className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {canUserEditTransaction(user, tx) && (
                                <button
                                  type="button"
                                  onClick={() => setEditingTx(tx)}
                                  title="Edit Transaksi / Tambah Lampiran Nota"
                                  className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-amber-600 hover:text-amber-800 hover:bg-amber-50 transition"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {(isSuperAdmin || (tx.createdBy === user.email && (tx.status || '').startsWith('PENDING'))) && (
                                <button
                                  type="button"
                                  onClick={() => setDeletingTx(tx)}
                                  title="Hapus Transaksi"
                                  className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    }))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List View */}
              <div className="md:hidden space-y-2.5 pb-4">
                {/* Mobile Sorting Toolbar */}
                <div className="flex items-center justify-between gap-2 p-2.5 bg-slate-100 rounded-xl text-xs">
                  <span className="font-semibold text-slate-600 flex items-center gap-1 whitespace-nowrap">
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#0F9E8E]" />
                    <span>{t.sortByLabel}</span>
                  </span>
                  <div className="flex items-center gap-1.5 flex-1 justify-end">
                    <select
                      value={txSortField}
                      onChange={e => handleToggleSort(e.target.value as any)}
                      className="bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#00204A]"
                    >
                      <option value="txDate">{t.colDate}</option>
                      <option value="voucherNo">{t.colVoucher}</option>
                      <option value="amount">{t.colAmount}</option>
                      <option value="description">{t.colDescVendor}</option>
                      <option value="simplifiedCategory">{t.colCategory}</option>
                      <option value="status">{t.colStatus}</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setTxSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'))}
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-[#0F9E8E] flex items-center gap-1 whitespace-nowrap"
                      title="Ubah Arah Urutan"
                    >
                      {txSortDirection === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                      <span>{txSortDirection === 'asc' ? 'Asc' : 'Desc'}</span>
                    </button>
                  </div>
                </div>

                {paginatedTx.items.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-2.5">
                    <p className="text-sm font-bold text-[#00204A]">
                      {language === 'zh'
                        ? '未找到匹配的交易记录'
                        : language === 'en'
                          ? 'No matching transactions found'
                          : 'Tidak ada transaksi yang cocok'}
                    </p>
                    {(txSearch || txFilter !== 'ALL' || selectedTableProjectFilter !== 'ALL' || (isDepartmentUnrestricted && selectedDeptFilter !== 'ALL')) && (
                      <button
                        type="button"
                        onClick={() => {
                          setTxSearch('');
                          setTxFilter('ALL');
                          setSelectedTableProjectFilter('ALL');
                          if (isDepartmentUnrestricted) setSelectedDeptFilter('ALL');
                        }}
                        className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#00204A] text-xs font-bold transition"
                      >
                        {language === 'zh' ? '重置筛选' : language === 'en' ? 'Reset Filters' : 'Reset Filter'}
                      </button>
                    )}
                  </div>
                ) : (
                paginatedTx.items.map((tx, txIdx) => {
                  const isSelected = selectedTxTableIds.includes(tx.txId);
                  return (
                    <StaggerCard
                      key={tx.txId}
                      index={Math.min(txIdx, 8)}
                      className={`border p-3.5 rounded-xl shadow-xs space-y-2.5 transition-colors ${
                        isSelected ? 'bg-teal-50/50 border-teal-400' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={e => {
                              if (e.target.checked) setSelectedTxTableIds(prev => [...prev, tx.txId]);
                              else setSelectedTxTableIds(prev => prev.filter(id => id !== tx.txId));
                            }}
                            className="rounded accent-[#0F9E8E] w-4 h-4 mt-0.5 flex-shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums text-xs font-bold text-[#00204A]">
                              <span>{tx.voucherNo}</span>
                              {tx.txId.endsWith('_WHT') && (
                                <span className="text-[10px] font-semibold text-emerald-700">· WHT</span>
                              )}
                              {tx.txId.endsWith('_PPN') && (
                                <span className="text-[10px] font-semibold text-amber-700">· VAT</span>
                              )}
                              {tx.txId.endsWith('_BC') && (
                                <span className="text-[10px] font-semibold text-indigo-700">· BC</span>
                              )}
                              {tx.syncStatus === 'pending_sync' && (
                                <span className="text-[10px] font-semibold text-amber-700">· Offline</span>
                              )}
                              <span className="text-[11px] text-slate-400 font-normal">· {formatToDmy(tx.txDate) || tx.txDate}</span>
                            </div>
                            <h4 className="text-xs font-semibold text-slate-800 mt-0.5 line-clamp-2">{tx.description}</h4>
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">{tx.vendor} · {tx.pic}</p>
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <span className={`font-mono tabular-nums font-bold text-xs block ${tx.flow === 'IN' ? 'text-emerald-600' : 'text-[#00204A]'}`}>
                            {tx.flow === 'IN' ? `+ ${formatRupiah(tx.receivedIdr || tx.paidIdr)}` : formatRupiah(tx.paidIdr || tx.receivedIdr)}
                          </span>
                          <div className="text-[11px] mt-0.5 text-right font-semibold">
                            {tx.status === 'APPROVED' ? (
                              <span className="text-emerald-700">{t.statusApproved}</span>
                            ) : tx.status === 'PENDING_SM' ? (
                              <span className="text-amber-700">{t.statusPendingSm}</span>
                            ) : tx.status === 'PENDING_PM' ? (
                              <span className="text-blue-700">{t.statusPendingPm}</span>
                            ) : (
                              <span className="text-rose-700">{t.statusRejected}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTx(tx);
                            setDetailModalTab('split');
                          }}
                          className="min-h-[38px] px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg inline-flex items-center gap-1.5 transition whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5 text-teal-600" />
                          <span>{t.detailBtn}</span>
                          {(tx.attachmentUrls || tx.attachmentIds) && (
                            <Paperclip className="w-3 h-3 text-teal-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerPrintVoucher(tx)}
                          className="min-h-[38px] px-3 bg-[#0F9E8E] hover:bg-[#0C8678] text-white font-semibold text-xs rounded-lg inline-flex items-center gap-1.5 shadow-2xs transition whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>{t.printA5}</span>
                        </button>
                        {canUserEditTransaction(user, tx) && (
                          <button
                            type="button"
                            onClick={() => setEditingTx(tx)}
                            title={t.editAddReceiptBtn}
                            className="min-h-[38px] px-3 rounded-lg inline-flex items-center justify-center gap-1.5 bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 font-semibold text-xs transition whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{t.editAddReceiptBtn}</span>
                          </button>
                        )}
                        {(isSuperAdmin || (tx.createdBy === user.email && (tx.status || '').startsWith('PENDING'))) && (
                          <button
                            type="button"
                            onClick={() => setDeletingTx(tx)}
                            title={t.delete}
                            className="min-h-[38px] min-w-[38px] rounded-lg inline-flex items-center justify-center bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </StaggerCard>
                  );
                }))}
              </div>

              {/* Pagination Footer Bar (Desktop & Mobile) */}
              {paginatedTx.totalItems > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs mb-20 md:mb-0">
                  <div className="flex flex-wrap items-center gap-2 text-slate-600 tabular-nums">
                    <span>
                      {language === 'zh'
                        ? `显示 ${paginatedTx.startIndex}–${paginatedTx.endIndex}，共 ${paginatedTx.totalItems} 笔`
                        : language === 'en'
                          ? `Showing ${paginatedTx.startIndex}–${paginatedTx.endIndex} of ${paginatedTx.totalItems} transactions`
                          : `Menampilkan ${paginatedTx.startIndex}–${paginatedTx.endIndex} dari ${paginatedTx.totalItems} transaksi`}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
                    <label className="inline-flex items-center gap-1.5 text-slate-500">
                      <span className="whitespace-nowrap">
                        {language === 'zh' ? '每页' : language === 'en' ? 'Rows' : 'Per hal.'}
                      </span>
                      <select
                        value={String(txPageSize)}
                        onChange={e => {
                          const v = e.target.value;
                          handleChangeTxPageSize(v === 'ALL' ? 'ALL' : (Number(v) as 25 | 50 | 100));
                        }}
                        className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#00204A] outline-none focus:border-[#0F9E8E]"
                      >
                        <option value="25">25</option>
                        <option value="50">50</option>
                        <option value="100">100</option>
                        <option value="ALL">
                          {language === 'zh' ? '全部' : language === 'en' ? 'All' : 'Semua'}
                        </option>
                      </select>
                    </label>

                    {paginatedTx.totalPages > 1 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={paginatedTx.currentPage <= 1}
                          onClick={() => {
                            setTxPage(p => Math.max(1, p - 1));
                            txListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-[#00204A] font-semibold inline-flex items-center gap-1 transition whitespace-nowrap"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">
                            {language === 'zh' ? '上一页' : language === 'en' ? 'Prev' : 'Sebelumnya'}
                          </span>
                        </button>

                        <span className="px-2.5 py-1 font-mono tabular-nums font-bold text-[#00204A] whitespace-nowrap">
                          {paginatedTx.currentPage} / {paginatedTx.totalPages}
                        </span>

                        <button
                          type="button"
                          disabled={paginatedTx.currentPage >= paginatedTx.totalPages}
                          onClick={() => {
                            setTxPage(p => Math.min(paginatedTx.totalPages, p + 1));
                            txListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-[#00204A] font-semibold inline-flex items-center gap-1 transition whitespace-nowrap"
                        >
                          <span className="hidden sm:inline">
                            {language === 'zh' ? '下一页' : language === 'en' ? 'Next' : 'Berikutnya'}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 4: PERSETUJUAN */}
          {activeTab === 'approval' && (
            <div className="w-full space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-base text-[#00204A]">{t.approvalTitle}</h3>
                  <p className="text-xs text-slate-500">
                    {t.approvalSub}
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-600">
                  {pendingCount} {t.pendingCountLabel}
                </span>
              </div>

              {/* User Authority Info */}
              {isSuperAdmin && (
                <div className="p-3 bg-indigo-50/90 border border-indigo-200 rounded-xl text-xs text-indigo-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center flex-shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <span className="font-bold text-indigo-950 text-xs">{t.approvalSuperAdminAuth}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto flex-shrink-0">
                    {transactions.some(tx => tx.status !== 'DELETED' && isUnnumberedVoucherPlaceholder(tx.voucherNo)) && (
                      <button
                        type="button"
                        onClick={handleFixVoucherNumbering}
                        disabled={isFixingVouchers}
                        className="px-3 py-1.5 bg-[#0F9E8E] hover:bg-[#0C8678] disabled:opacity-60 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 transition shadow-xs"
                        title={t.approvalFixVoucherBtn}
                      >
                        <Hash className={`w-3.5 h-3.5 ${isFixingVouchers ? 'animate-spin' : ''}`} />
                        <span>{isFixingVouchers ? t.approvalFixingVoucherBtn : t.approvalFixVoucherBtn}</span>
                      </button>
                    )}
                    <span className="font-mono font-bold text-indigo-900 bg-indigo-100/90 px-2.5 py-1 rounded-lg border border-indigo-300 text-xs">
                      {pendingCount} {t.pendingCountLabel}
                    </span>
                  </div>
                </div>
              )}

              {!isSuperAdmin && (user.role === 'SITE_MANAGER' || user.role === 'APPROVER_L1') && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center justify-between">
                  <span><strong>{t('approvalSmStage1Auth', { dept: user.assignedProject })}</strong></span>
                  <span className="font-mono font-bold text-emerald-800">{pendingSmCount} {t.pendingCountLabel}</span>
                </div>
              )}

              {!isSuperAdmin && (user.role === 'PROJECT_MANAGER' || user.role === 'APPROVER_L2') && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 flex items-center justify-between">
                  <span><strong>{t.approvalPmStage2Auth}</strong></span>
                  <span className="font-mono font-bold text-blue-800">{pendingPmCount} {t.pendingCountLabel}</span>
                </div>
              )}

              {user.role === 'VIEWER' && (
                <div className="p-3 bg-cyan-50/90 border border-cyan-300 rounded-xl text-xs text-cyan-950 flex items-center justify-between gap-2 shadow-xs">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-700 flex-shrink-0" />
                    <span className="font-bold text-cyan-950 text-xs">{t.approvalDemoReadOnly}</span>
                  </div>
                  <span className="font-mono font-bold text-cyan-900 bg-cyan-100 px-2 py-0.5 rounded border border-cyan-200 text-[11px]">
                    VIEWER
                  </span>
                </div>
              )}

              {/* Unified Filter & Select All Toolbar */}
              <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setApprovalStageFilter('ALL')}
                      className={`px-2.5 py-1.5 rounded-md transition text-center ${
                        approvalStageFilter === 'ALL' ? 'bg-white text-[#00204A] font-bold shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      {t.filterAll} ({pendingCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setApprovalStageFilter('PENDING_SM')}
                      className={`px-2.5 py-1.5 rounded-md transition text-center ${
                        approvalStageFilter === 'PENDING_SM' ? 'bg-white text-[#00204A] font-bold shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      {t.stage1Sm} ({pendingSmCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setApprovalStageFilter('PENDING_PM')}
                      className={`px-2.5 py-1.5 rounded-md transition text-center ${
                        approvalStageFilter === 'PENDING_PM' ? 'bg-white text-[#00204A] font-bold shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      {t.stage2Pm} ({pendingPmCount})
                    </button>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
                    {projectBalanceSummaries.length > 1 && (
                      <select
                        value={selectedApprovalProjectFilter}
                        onChange={e => setSelectedApprovalProjectFilter(e.target.value)}
                        className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono font-semibold text-[#00204A] outline-none focus:border-[#0F9E8E]"
                      >
                        <option value="ALL">{t.allProjectsFilter}</option>
                        {projectBalanceSummaries.map(p => (
                          <option key={p.code} value={p.code}>{p.code}</option>
                        ))}
                      </select>
                    )}

                    {pendingApprovals.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedApprovalIds.length === pendingApprovals.length) {
                            setSelectedApprovalIds([]);
                          } else {
                            setSelectedApprovalIds(pendingApprovals.map(tx => tx.txId));
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
                          selectedApprovalIds.length === pendingApprovals.length
                            ? 'bg-teal-600 border-teal-700 text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {selectedApprovalIds.length === pendingApprovals.length ? (
                          <CheckSquare className="w-3.5 h-3.5 text-white" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span>
                          {selectedApprovalIds.length === pendingApprovals.length ? t.deselectAll : t.selectAll} ({pendingApprovals.length})
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* v3.17.9 Quick Convenience Filter Chips: Menunggu Approval Saya & Mengendap >= 3 Hari */}
                <div className="flex items-center gap-2 flex-wrap border-t border-slate-100 pt-2">
                  {(user.role === 'SITE_MANAGER' || user.role === 'APPROVER_L1' || user.role === 'PROJECT_MANAGER' || user.role === 'APPROVER_L2' || user.role === 'ADMIN') && (() => {
                    const myTargetStage: 'PENDING_SM' | 'PENDING_PM' | null =
                      user.role === 'SITE_MANAGER' || user.role === 'APPROVER_L1'
                        ? 'PENDING_SM'
                        : user.role === 'PROJECT_MANAGER' || user.role === 'APPROVER_L2'
                          ? 'PENDING_PM'
                          : null;
                    const isMyPendingActive = myTargetStage ? approvalStageFilter === myTargetStage : approvalStageFilter !== 'ALL';
                    const myCount = myTargetStage === 'PENDING_SM'
                      ? pendingSmCount
                      : myTargetStage === 'PENDING_PM'
                        ? pendingPmCount
                        : pendingCount;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          if (!myTargetStage) {
                            setApprovalStageFilter('ALL');
                            return;
                          }
                          setApprovalStageFilter(prev => (prev === myTargetStage ? 'ALL' : myTargetStage));
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition border ${
                          isMyPendingActive
                            ? 'bg-[#00204A] border-[#00204A] text-white shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <CheckCircle className="w-3 h-3 text-teal-400" />
                        <span>
                          {t('approvalFilterMyTurn', { count: myCount })}
                        </span>
                      </button>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={() => setApprovalAgingOnly(prev => !prev)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition border ${
                      approvalAgingOnly
                        ? 'bg-amber-600 border-amber-700 text-white shadow-2xs'
                        : 'bg-amber-50/70 border-amber-200 text-amber-800 hover:bg-amber-100/70'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    <span>{t('approvalFilterAging', { count: agingPendingCount })}</span>
                  </button>

                  {(approvalStageFilter !== 'ALL' || approvalAgingOnly || selectedApprovalProjectFilter !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setApprovalStageFilter('ALL');
                        setApprovalAgingOnly(false);
                        setSelectedApprovalProjectFilter('ALL');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
                    >
                      <X className="w-3 h-3" />
                      <span>{t.resetFilterBtn}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Bulk Approval Action Toolbar */}
              {selectedApprovalIds.length > 0 && (
                <div className="p-3 bg-[#00204A] text-white rounded-xl shadow-md flex flex-wrap items-center justify-between gap-3 animate-fadeIn">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-teal-400 animate-pulse" />
                    <span className="font-bold text-xs">
                      {selectedApprovalIds.length} {t.bulkSelected} ·{' '}
                      <span className="font-mono text-teal-300">
                        {formatRupiah(
                          transactions
                            .filter(tx => selectedApprovalIds.includes(tx.txId))
                            .reduce((s, tx) => s + (parseCurrency(tx.paidIdr) || parseCurrency(tx.receivedIdr) || 0), 0)
                        )}
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleBulkApprove(selectedApprovalIds)}
                      className="btn-tactile px-3 py-1.5 bg-[#0F9E8E] hover:bg-[#0C8678] text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>{t.bulkApprove} ({selectedApprovalIds.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenBulkReject('approval')}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{t.bulkReject} ({selectedApprovalIds.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedApprovalIds([])}
                      className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-slate-200 rounded-lg text-xs font-semibold transition"
                    >
                      {t.cancel}
                    </button>
                  </div>
                </div>
              )}

              {pendingApprovals.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
                  <CheckCircle className="w-8 h-8 text-teal-600 mx-auto" />
                  <h4 className="font-semibold text-[#00204A] text-sm">{t.noPendingApprovals}</h4>
                  <p className="text-xs text-slate-400">{t.noPendingApprovalsSub}</p>
                </div>
              ) : (
                <div className="space-y-2.5 pb-24 md:pb-0">
                  {pendingApprovals.map((txItem, appIdx) => {
                    const isSelected = selectedApprovalIds.includes(txItem.txId);
                    const hasNota = Boolean(txItem.attachmentUrls || txItem.attachmentIds);
                    const ageDays = getVoucherAgeDays(txItem);
                    return (
                      <StaggerCard
                        key={txItem.txId}
                        index={appIdx}
                        className={`rounded-xl border p-4 shadow-2xs space-y-3 transition-colors ${
                          isSelected ? 'bg-teal-50/30 border-teal-400 ring-1 ring-teal-400/40' : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={e => {
                                if (e.target.checked) setSelectedApprovalIds(prev => [...prev, txItem.txId]);
                                else setSelectedApprovalIds(prev => prev.filter(id => id !== txItem.txId));
                              }}
                              className="rounded accent-[#0F9E8E] w-4 h-4 mt-1 flex-shrink-0"
                            />
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono font-bold text-xs text-[#00204A] bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                  {txItem.voucherNo || txItem.txId}
                                </span>
                                <span className="font-mono text-[11px] font-semibold text-slate-600 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200">
                                  {txItem.projectCode}
                                </span>
                                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold border border-amber-200">
                                  {txItem.status === 'PENDING_SM' ? t.stage1Sm : t.stage2Pm}
                                </span>
                                {ageDays !== null && (
                                  <span
                                    className={`text-[10px] px-2 py-0.5 rounded font-semibold border inline-flex items-center gap-1 ${
                                      ageDays > 5
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : ageDays >= 3
                                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                                          : 'bg-slate-100 text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    <Clock className="w-2.5 h-2.5" />
                                    <span>
                                      {ageDays === 0
                                        ? t.approvalAgeToday
                                        : ageDays >= 3
                                          ? t('approvalAgeStaleDays', { days: ageDays })
                                          : t('approvalAgeDaysAgo', { days: ageDays })}
                                    </span>
                                  </span>
                                )}
                                {hasNota ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedTx(txItem);
                                      setDetailModalTab('attachment');
                                    }}
                                    className="text-[10px] px-2 py-0.5 rounded bg-teal-50 hover:bg-teal-100 text-teal-700 font-bold border border-teal-200 inline-flex items-center gap-1 transition cursor-pointer"
                                    title={t.approvalPreviewNotaBtn}
                                  >
                                    <Paperclip className="w-2.5 h-2.5" />
                                    <span>{t.notaAttached} · {t.viewBtn}</span>
                                  </button>
                                ) : (
                                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-500 font-medium">
                                    {t.noNota}
                                  </span>
                                )}
                              </div>
                              <h4 className="font-bold text-sm text-[#00204A] mt-1">{txItem.description}</h4>
                              <p className="text-xs text-slate-500 mt-0.5">
                                <strong>{txItem.vendor}</strong> · {txItem.dept} · {txItem.pic} · {txItem.txDate}
                              </p>
                            </div>
                          </div>

                          <div className="sm:text-right flex-shrink-0 pl-7 sm:pl-0">
                            <span className="text-base font-bold font-mono text-[#00204A] block">
                              {formatRupiah(txItem.paidIdr || txItem.receivedIdr)}
                            </span>
                          </div>
                        </div>

                        {/* Inline Rejection Reason Box */}
                        {rejectingTxId === txItem.txId && (
                          <div className="bg-rose-50 border border-rose-200 p-3 rounded-lg space-y-2">
                            <label className="text-xs font-semibold text-rose-800 block">{t.rejectReasonLabel}</label>
                            <input
                              type="text"
                              value={rejectNote}
                              onChange={e => setRejectNote(e.target.value)}
                              placeholder={t.rejectReasonPlaceholder}
                              className="w-full bg-white border border-rose-300 rounded-md px-3 py-1.5 text-xs text-slate-800 outline-none"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingTxId(null);
                                  setRejectNote('');
                                }}
                                className="px-2.5 py-1 rounded bg-slate-200 text-xs font-medium text-slate-700"
                              >
                                {t.cancel}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReject(txItem.txId)}
                                className="px-3 py-1 rounded bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                              >
                                {t.rejectBtn}
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Single Unified Action Footer */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-slate-100 pt-2.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTx(txItem);
                                setDetailModalTab('split');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                            >
                              <Eye className="w-3.5 h-3.5 text-teal-700" />
                              <span>{t.inspectVoucherReceiptBtn}</span>
                            </button>
                            {hasNota && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTx(txItem);
                                  setDetailModalTab('attachment');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold inline-flex items-center gap-1.5 transition"
                                title={t.approvalPreviewNotaBtn}
                              >
                                <ImageIcon className="w-3.5 h-3.5 text-teal-700" />
                                <span>{t.approvalPreviewNotaBtn}</span>
                              </button>
                            )}
                            {user.role !== 'VIEWER' && (
                              <button
                                type="button"
                                onClick={() => handleSendApprovalReminder(txItem)}
                                disabled={remindingTxId === txItem.txId}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 disabled:opacity-60 text-[#00204A] border border-blue-200 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                title={txItem.status === 'PENDING_SM' ? t.approvalRemindSmBtn : t.approvalRemindPmBtn}
                              >
                                <Bell className={`w-3.5 h-3.5 text-blue-700 ${remindingTxId === txItem.txId ? 'animate-bounce' : ''}`} />
                                <span>
                                  {remindingTxId === txItem.txId
                                    ? t.approvalRemindSendingBtn
                                    : txItem.status === 'PENDING_SM'
                                      ? t.approvalRemindSmBtn
                                      : t.approvalRemindPmBtn}
                                </span>
                              </button>
                            )}
                            {canUserEditTransaction(user, txItem) && (
                              <button
                                type="button"
                                onClick={() => setEditingTx(txItem)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold inline-flex items-center gap-1 transition"
                                title={t.editAddReceiptBtn}
                              >
                                <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                                <span>{t.editAddReceiptBtn}</span>
                              </button>
                            )}
                            {txItem.attachmentUrls && (
                              <a
                                href={extractCleanUrl(txItem.attachmentUrls)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200 transition"
                                title="Buka file di Google Drive"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
                            {user.role === 'VIEWER' ? (
                              <div className="col-span-2 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-medium border border-slate-200 text-center">
                                {t.readOnlyMode}
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectingTxId(txItem.txId);
                                    setRejectNote('');
                                  }}
                                  className="w-full sm:w-auto text-center px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-bold transition"
                                >
                                  {t.rejectBtn}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleApprove(txItem.txId)}
                                  className="btn-tactile w-full sm:w-auto justify-center px-3.5 py-1.5 rounded-lg bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs"
                                >
                                  <CheckCircle className="w-3.5 h-3.5 flex-shrink-0" />
                                  <span>
                                    {isSuperAdmin
                                      ? (txItem.status === 'PENDING_SM' ? t.approveBothBtn : t.approveFinalBtn)
                                      : (txItem.status === 'PENDING_SM'
                                        ? ((user.role === 'PROJECT_MANAGER' || user.role === 'APPROVER_L2') ? t.approvePmAutoSmBtn : t.approveSmBtn)
                                        : t.approvePmBtn)}
                                  </span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </StaggerCard>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* VIEW 5: CETAK VOUCHER */}
          {activeTab === 'cetak' && (() => {
            // Exclude child tax and bank charge transactions (_PPN, _WHT, _BC, _VAT) from standalone voucher printing
            const isParentVoucher = (t: Transaction) =>
              !t.txId.endsWith('_PPN') &&
              !t.txId.endsWith('_WHT') &&
              !t.txId.endsWith('_BC') &&
              !t.voucherNo?.endsWith('_VAT') &&
              !t.voucherNo?.endsWith('_WHT') &&
              !t.voucherNo?.endsWith('_BC');

            const matchesPrintProjectAndDate = (t: Transaction) => {
              if (printProjectFilter !== 'ALL' && (t.projectCode || '').trim().toUpperCase() !== printProjectFilter) {
                return false;
              }
              if (printStartDate || printEndDate) {
                const txYmd = formatToYmd(t.txDate) || t.txDate || '';
                if (printStartDate && (!txYmd || txYmd < printStartDate)) return false;
                if (printEndDate && (!txYmd || txYmd > printEndDate)) return false;
              }
              return true;
            };

            const basePrintableTxs = mainTx.filter(
              t => isParentVoucher(t) && t.status !== 'REJECT_SM' && t.status !== 'REJECT_PM'
            );
            const scopedPrintableTxs = basePrintableTxs.filter(matchesPrintProjectAndDate);

            const allPrintableCount = scopedPrintableTxs.length;
            const pendingPrintableCount = scopedPrintableTxs.filter(
              t => t.status === 'PENDING_SM' || t.status === 'PENDING_PM'
            ).length;
            const approvedPrintableCount = scopedPrintableTxs.filter(
              t => t.status === 'APPROVED' || t.status === 'REIMBURSED'
            ).length;

            const printableTxs = scopedPrintableTxs.filter(t => {
              if (printTabFilter === 'PENDING') return t.status === 'PENDING_SM' || t.status === 'PENDING_PM';
              if (printTabFilter === 'APPROVED') return t.status === 'APPROVED' || t.status === 'REIMBURSED';
              return true;
            });

            const isPrintFiltered =
              printProjectFilter !== 'ALL' || Boolean(printStartDate) || Boolean(printEndDate);

            return (
              <div className="w-full space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-base text-[#00204A]">{t.printViewTitle}</h3>
                    <p className="text-xs text-slate-500">
                      {t.printViewSub}
                    </p>
                  </div>
                  <button
                    onClick={handleBulkPrint}
                    disabled={selectedVoucherIds.length === 0}
                    className="btn-tactile px-3.5 py-2 bg-[#0F9E8E] hover:bg-[#0C8678] disabled:opacity-40 text-white rounded-lg text-xs font-semibold flex items-center gap-2 shadow-xs"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t.printBatchBtn} ({selectedVoucherIds.length})</span>
                  </button>
                </div>

                {/* Project & Date Range Filter Bar */}
                <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 block">
                        {t.selectProjectLabel}
                      </label>
                      <select
                        value={printProjectFilter}
                        onChange={e => setPrintProjectFilter(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition"
                      >
                        <option value="ALL">{t.allProjectsFilter} ({basePrintableTxs.length})</option>
                        {activeProjectCodesList.map(code => {
                          const count = basePrintableTxs.filter(
                            item => (item.projectCode || '').trim().toUpperCase() === code
                          ).length;
                          return (
                            <option key={code} value={code}>
                              {code} ({count})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 block">
                        {t.startDateLabel}
                      </label>
                      <input
                        type="date"
                        value={printStartDate}
                        onChange={e => setPrintStartDate(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-semibold text-slate-600 block">
                          {t.endDateLabel}
                        </label>
                        {isPrintFiltered && (
                          <button
                            type="button"
                            onClick={() => {
                              setPrintProjectFilter('ALL');
                              setPrintStartDate('');
                              setPrintEndDate('');
                            }}
                            className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 transition flex items-center gap-1"
                          >
                            <X className="w-3 h-3" />
                            <span>{t.resetFilterBtn}</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="date"
                        value={printEndDate}
                        onChange={e => setPrintEndDate(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition"
                      />
                    </div>
                  </div>
                </div>

                {/* Filter Tabs & Select All */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-medium overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => setPrintTabFilter('ALL')}
                      className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap ${
                        printTabFilter === 'ALL' ? 'bg-white text-[#00204A] font-bold shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.filterAll} ({allPrintableCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintTabFilter('PENDING')}
                      className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap ${
                        printTabFilter === 'PENDING' ? 'bg-white text-[#00204A] font-bold shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.filterPending} ({pendingPrintableCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintTabFilter('APPROVED')}
                      className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap ${
                        printTabFilter === 'APPROVED' ? 'bg-white text-[#00204A] font-bold shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.filterApproved} ({approvedPrintableCount})
                    </button>
                  </div>

                  {printableTxs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const curIds = printableTxs.map(item => item.txId);
                        const allSelected = curIds.every(id => selectedVoucherIds.includes(id));
                        if (allSelected) {
                          setSelectedVoucherIds(prev => prev.filter(id => !curIds.includes(id)));
                        } else {
                          setSelectedVoucherIds(prev => Array.from(new Set([...prev, ...curIds])));
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition border self-end sm:self-auto ${
                        printableTxs.every(item => selectedVoucherIds.includes(item.txId))
                          ? 'bg-teal-600 border-teal-700 text-white'
                          : selectedVoucherIds.length > 0
                          ? 'bg-teal-50 border-teal-300 text-teal-800'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {printableTxs.every(item => selectedVoucherIds.includes(item.txId)) ? (
                        <>
                          <CheckSquare className="w-3.5 h-3.5 text-white" />
                          <span>{t.deselectAll} ({printableTxs.length})</span>
                        </>
                      ) : (
                        <>
                          <Square className="w-3.5 h-3.5 text-slate-400" />
                          <span>{t.selectAll} ({printableTxs.length})</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
                  {printableTxs.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <Printer className="w-8 h-8 text-slate-300 mx-auto" />
                      <h4 className="font-semibold text-slate-700 text-sm">{t.noPrintVouchersTitle}</h4>
                      <p className="text-xs text-slate-400">{t.noPrintVouchersSub}</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {printableTxs.map((item, prtIdx) => {
                        const isChecked = selectedVoucherIds.includes(item.txId);
                        return (
                          <StaggerCard
                            key={item.txId}
                            index={prtIdx}
                            className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors rounded-xl border sm:border-0 ${
                              isChecked ? 'bg-teal-50/50 border-teal-300' : 'hover:bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={e => {
                                  if (e.target.checked) setSelectedVoucherIds(prev => [...prev, item.txId]);
                                  else setSelectedVoucherIds(prev => prev.filter(id => id !== item.txId));
                                }}
                                className="rounded accent-[#0F9E8E] w-4 h-4 mt-0.5 flex-shrink-0"
                              />
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-xs font-mono text-[#00204A]">{item.voucherNo}</span>
                                  {item.status === 'APPROVED' ? (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-teal-50 text-teal-700 font-semibold border border-teal-200">{t.statusApproved}</span>
                                  ) : item.status === 'PENDING_SM' ? (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold border border-amber-200">{t.waitingSiteManager}</span>
                                  ) : item.status === 'PENDING_PM' ? (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-semibold border border-blue-200">{t.waitingProjectManager}</span>
                                  ) : (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold border border-purple-200">Reimbursed</span>
                                  )}
                                  <span className="font-mono text-[10px] text-slate-400">· Proyek: {item.projectCode}</span>
                                </div>
                                <p className="text-xs text-slate-700 font-medium mt-1">{item.description}</p>
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  Vendor: <strong>{item.vendor}</strong> · Tgl: {item.txDate} · PIC: {item.pic} · Dicetak: {item.printCount || 0}x
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                              <span className="font-mono font-bold text-sm sm:text-xs text-[#00204A] mr-1">
                                {formatRupiah(item.paidIdr || item.receivedIdr)}
                              </span>
                              <button
                                onClick={() => {
                                  setSelectedTx(item);
                                  setDetailModalTab('split');
                                }}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition flex items-center gap-1.5 border border-slate-200"
                                title={t.previewBtn}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">{t.previewBtn}</span>
                              </button>
                              <button
                                onClick={() => {
                                  recordPrintVoucher([item.txId], user.email);
                                  triggerPrintVoucher(item);
                                  showToast(`Voucher ${item.voucherNo} dicetak!`, 'ok');
                                  setTransactions(getTransactions());
                                }}
                                className="btn-tactile px-3 py-1.5 bg-[#00204A] hover:bg-[#002B7F] text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-xs"
                                title={t.printA5}
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>{t.printA5}</span>
                              </button>
                            </div>
                          </StaggerCard>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* VIEW 6: LAPORAN */}
          {activeTab === 'laporan' && (() => {
            const filteredReportTxs = mainTx.filter(t => {
              if (reportProjectFilter !== 'ALL' && (t.projectCode || '').trim().toUpperCase() !== reportProjectFilter) {
                return false;
              }
              if (reportStartDate && t.txDate && t.txDate < reportStartDate) {
                return false;
              }
              if (reportEndDate && t.txDate && t.txDate > reportEndDate) {
                return false;
              }
              return true;
            });

            const reportExpense = filteredReportTxs
              .filter(t => t.flow === 'OUT' && t.status !== 'DELETED')
              .reduce((s, t) => s + (parseCurrency(t.paidIdr) || 0), 0);
            const reportIncome = filteredReportTxs
              .filter(t => t.flow === 'IN' && t.status !== 'DELETED')
              .reduce((s, t) => s + (parseCurrency(t.receivedIdr) || parseCurrency(t.paidIdr) || 0), 0);
            const reportBalance = reportIncome - reportExpense;

            const isFiltered = reportProjectFilter !== 'ALL' || Boolean(reportStartDate) || Boolean(reportEndDate);

            return (
              <div className="w-full space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-base text-[#00204A]">
                      {language === 'zh' ? '项目费用汇总与分析' : language === 'en' ? 'Project Expense Summary & Analytics' : 'Rekapitulasi & Analitik Biaya Proyek'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {language === 'zh' ? '按9项标准分类统计项目备用金实际支出情况。' : language === 'en' ? 'Distribution of petty cash expenses based on 9 standard categories.' : 'Distribusi realisasi pengeluaran kas kecil berdasarkan 9 kategori standar.'}
                    </p>
                  </div>
                  {isFiltered && (
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 border border-teal-200">
                        {filteredReportTxs.length} {t.filteredTxBadge}
                      </span>
                    </div>
                  )}
                </div>

                {/* Filter Toolbar: Project & Date Range */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3.5">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <span className="text-xs font-bold text-[#00204A] flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-teal-600" />
                      <span>{t.filterReportTitle}</span>
                    </span>
                    {isFiltered && (
                      <button
                        type="button"
                        onClick={() => {
                          setReportProjectFilter('ALL');
                          setReportStartDate('');
                          setReportEndDate('');
                        }}
                        className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 transition flex items-center gap-1"
                      >
                        <X className="w-3 h-3" />
                        <span>{t.resetFilterBtn}</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    {/* Project Filter */}
                    <div className="md:col-span-4 space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 block">
                        {t.selectProjectLabel}
                      </label>
                      <select
                        value={reportProjectFilter}
                        onChange={e => setReportProjectFilter(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition"
                      >
                        <option value="ALL">{t.allProjectsFilter} ({mainTx.length})</option>
                        {activeProjectCodesList.map(code => {
                          const count = mainTx.filter(t => (t.projectCode || '').trim().toUpperCase() === code).length;
                          return (
                            <option key={code} value={code}>
                              {code} ({count})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {/* Start Date */}
                    <div className="md:col-span-4 space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 block">
                        {t.startDateLabel}
                      </label>
                      <div className="relative">
                        <input
                          type="date"
                          value={reportStartDate}
                          onChange={e => setReportStartDate(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition"
                        />
                      </div>
                    </div>

                    {/* End Date */}
                    <div className="md:col-span-4 space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 block">
                        {t.endDateLabel}
                      </label>
                      <div className="relative">
                        <input
                          type="date"
                          value={reportEndDate}
                          onChange={e => setReportEndDate(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Quick Preset Buttons */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    <span className="text-[10px] text-slate-400 font-medium mr-1">{t.quickPresetLabel}</span>
                    {[
                      { id: 'all', label: t.presetAllTime },
                      { id: 'today', label: t.presetToday },
                      { id: 'this_month', label: t.presetThisMonth },
                      { id: 'last_month', label: t.presetLastMonth },
                      { id: 'last_30_days', label: t.presetLast30Days }
                    ].map(p => {
                      const isActive = reportDatePreset === p.id && (p.id !== 'all' || (!reportStartDate && !reportEndDate));
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setReportDatePreset(p.id as any)}
                          className={`text-[10px] px-2.5 py-1 rounded-lg font-medium transition border ${
                            isActive
                              ? 'bg-[#00204A] text-white border-[#00204A] shadow-2xs font-bold'
                              : 'bg-slate-50 hover:bg-teal-50 text-slate-700 hover:text-teal-900 border-slate-200'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Summary Metrics */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-2xs">
                    <span className="text-xs text-slate-500 block">{t.totalExpenses}</span>
                    <span className="text-xl font-bold font-mono text-[#00204A] mt-1 block">
                      {formatRupiah(reportExpense)}
                    </span>
                  </div>
                  <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-2xs">
                    <span className="text-xs text-slate-500 block">{t.totalInflows}</span>
                    <span className="text-xl font-bold font-mono text-emerald-600 mt-1 block">
                      {formatRupiah(reportIncome)}
                    </span>
                  </div>
                  <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-2xs">
                    <span className="text-xs text-slate-500 block">{t.remainingCashLabel}</span>
                    <span className="text-xl font-bold font-mono text-teal-700 mt-1 block">
                      {formatRupiah(reportBalance)}
                    </span>
                  </div>
                </div>

                {/* Category Breakdown Table */}
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-xs text-[#00204A] uppercase tracking-wider">
                      {t.categoryBreakdownTitle}
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      Total: <strong>{formatRupiah(reportExpense)}</strong>
                    </span>
                  </div>
                  <div className="space-y-3">
                    {CATEGORIES.map(cat => {
                      const catNum = cat.charAt(0);
                      const catTxs = filteredReportTxs.filter(t => {
                        if (t.status === 'DELETED' || t.flow === 'IN' || t.type === 'TOPUP') return false;
                        const norm = normalizeToStandardCategory(t.simplifiedCategory, t.description, t.costCode);
                        return norm === cat || norm.startsWith(catNum + '.');
                      });
                      const catTotal = catTxs.reduce((s, t) => s + (parseCurrency(t.paidIdr) || 0), 0);
                      const pct = reportExpense > 0 ? (catTotal / reportExpense) * 100 : 0;

                      return (
                        <div key={cat} className="space-y-1">
                          <div className="flex justify-between text-xs font-medium">
                            <span className="text-slate-700 truncate mr-2">{cat} ({catTxs.length})</span>
                            <span className="font-mono text-[#00204A] flex-shrink-0">
                              {formatRupiah(catTotal)} ({pct.toFixed(1)}%)
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#0F9E8E] rounded-full transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* VIEW: DASHBOARD CASH ON HAND DEPARTEMEN */}
          {activeTab === 'cash_on_hand' && (
            <Suspense fallback={<ViewSkeleton variant="panel" />}>
              <DeptCashOnHandDashboard
                transactions={transactions}
                currentUser={user}
                webhookUrl={webhookUrl}
                showToast={showToast}
                onNavigateToTx={(deptFilter) => {
                  if (deptFilter) {
                    setSelectedDeptFilter(deptFilter);
                  }
                  setActiveTab('transaksi');
                }}
              />
            </Suspense>
          )}

          {/* VIEW: KELOLA PENGGUNA (USER MANAGEMENT DASHBOARD) */}
          {activeTab === 'signer_mgmt' && isSuperAdmin && (
            <Suspense fallback={<ViewSkeleton variant="table" />}>
              <SignerManagementDashboard
                currentUser={user}
                showToast={showToast}
                signerDisplay={signerDisplay}
                onChangeSignerDisplay={handleChangeSignerDisplay}
                isUpdatingSignerDisplay={isUpdatingSignerDisplay}
              />
            </Suspense>
          )}
          {activeTab === 'kelola_user' && (
            <Suspense fallback={<ViewSkeleton variant="table" />}>
              <UserManagementDashboard
                currentUser={user}
                googleToken={googleToken}
                /* v3.16.4 Phase 1 MVP — surfaces 5 & 8 (both no-op when flag OFF) */
                projectScopingEnabled={projectScopingEnabled}
                scopingProjects={scopingProjectsList}
                onSwitchUser={u => {
                  setCurrentUser(u);
                  showToast(`Beralih ke akun ${u.name} (${u.role})`, 'ok');
                }}
                onUserUpdated={setCurrentUser}
                showToast={showToast}
              />
            </Suspense>
          )}

          {/* VIEW: PROJECTS (v3.16.4 Phase 1 MVP — surface 2; flag ON + Admin-or-above).
              v3.17.2 Phase 2: real registry via list_projects; Create Project
              (Super Admin only) opens the CreateProjectModal → create_project. */}
          {activeTab === 'projects' && canAccessProjectsTab && (
            <div className="w-full space-y-4">
              <ProjectsList
                projects={scopingProjectsList}
                canCreate={scopingIsSuperAdmin}
                onCreate={() => setShowCreateProjectModal(true)}
              />
            </div>
          )}

          {/* v3.17.2 Phase 2 — create-project modal (flag ON + Super Admin only). */}
          <AnimatePresence>
            {projectScopingEnabled && scopingIsSuperAdmin && showCreateProjectModal && (
              <CreateProjectModal
                key="create-project-modal"
                onClose={() => setShowCreateProjectModal(false)}
                onCreated={project => {
                  setShowCreateProjectModal(false);
                  showToast(`Proyek ${project.code} berhasil dibuat.`, 'ok');
                  refreshScopingProjects();
                }}
              />
            )}
          </AnimatePresence>

          {/* VIEW: SETUP HEADER & FORMAT KOLOM (KHUSUS SUPER ADMIN) */}
          {activeTab === 'setup_header' && isSuperAdmin && (
            <Suspense fallback={<ViewSkeleton variant="panel" />}>
              <HeaderFormatSetupDashboard
                currentUser={user}
                googleToken={googleToken}
                showToast={showToast}
                onConnectGoogle={handleGoogleLogin}
              />
            </Suspense>
          )}

          {/* VIEW 7: PENGATURAN */}
          {activeTab === 'pengaturan' && (
            <div className="w-full space-y-4">
              <div>
                <h3 className="font-bold text-base text-[#00204A]">
                  {language === 'zh' ? '系统设置' : language === 'en' ? 'Settings' : 'Pengaturan'}
                </h3>
              </div>

              {/* Super Admin Live / Maintenance Operational Mode Toggle */}
              {isSuperAdmin && (
                <SystemModeControlCard
                  systemMode={systemMode}
                  updating={isUpdatingSystemMode}
                  onChangeMode={handleChangeSystemMode}
                  onSaveMessage={handleSaveMaintenanceMessage}
                />
              )}

              {/* Unified Admin Quick Tools Card */}
              {(isSuperAdmin || canAccessUserManagement) && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#00204A] uppercase tracking-wider">{t.adminConfigTitle}</span>
                    {isSuperAdmin && (
                      <div className="flex flex-col gap-1.5 items-end">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-slate-600">QR Voucher:</span>
                          <SpringToggleSwitch
                            checked={showQrOnVoucher}
                            onChange={next => {
                              setShowQrOnVoucher(next);
                              const current = getSettings();
                              saveSettings({ ...current, SHOW_QR_ON_VOUCHER: next ? 'TRUE' : 'FALSE' });
                              showToast(
                                next ? 'QR Code voucher diaktifkan.' : 'QR Code voucher dinonaktifkan.',
                                'ok'
                              );
                            }}
                            ariaLabel="QR Voucher"
                            onColorClass="bg-emerald-500"
                            size="sm"
                          />
                        </div>
                        {/* Global separate SM / PM hide switches (Super Admin -> all users follow). */}
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-slate-600">{t.sm_hide_retired_sm_label}</span>
                          <SpringToggleSwitch
                            checked={signerDisplay.hideRetiredSm === true}
                            onChange={next => handleChangeSignerDisplay({ hideRetiredSm: next })}
                            disabled={isUpdatingSignerDisplay}
                            ariaLabel={t.sm_hide_retired_sm_label}
                            title={t.sm_hide_retired_sm_title}
                            onColorClass="bg-emerald-500"
                            size="sm"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-slate-600">{t.sm_hide_retired_pm_label}</span>
                          <SpringToggleSwitch
                            checked={signerDisplay.hideRetiredPm === true}
                            onChange={next => handleChangeSignerDisplay({ hideRetiredPm: next })}
                            disabled={isUpdatingSignerDisplay}
                            ariaLabel={t.sm_hide_retired_pm_label}
                            title={t.sm_hide_retired_pm_title}
                            onColorClass="bg-emerald-500"
                            size="sm"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {canAccessUserManagement && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('kelola_user')}
                        className="p-3 rounded-xl border border-slate-200 hover:border-teal-300 bg-slate-50/70 hover:bg-teal-50/40 flex items-center justify-between transition text-left"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center flex-shrink-0">
                            <Users className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-xs text-[#00204A] block">{t.navManageUsers}</span>
                            <span className="text-[10px] text-slate-500">{t.settingsManageUsersSub}</span>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </button>
                    )}

                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('setup_header')}
                        className="p-3 rounded-xl border border-slate-200 hover:border-teal-300 bg-slate-50/70 hover:bg-teal-50/40 flex items-center justify-between transition text-left"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-800 flex items-center justify-center flex-shrink-0">
                            <Table className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-xs text-[#00204A] block">{t.navSetupHeader}</span>
                            <span className="text-[10px] text-slate-500">{t.settingsSetupHeaderSub}</span>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 text-xs">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">{t.activeProjectsCount}</label>
                    <input
                      type="text"
                      defaultValue="26IN04, 22IN06"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Form A5</label>
                    <input
                      type="text"
                      defaultValue="Form No. FI-FIN-0213-04-RO"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">VAT / PPN (%)</label>
                    <input
                      type="number"
                      defaultValue="11"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">PPh 23 (%)</label>
                    <input
                      type="number"
                      defaultValue="2"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">PPh 21 (%)</label>
                    <input
                      type="number"
                      defaultValue="2.5"
                      step="0.1"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">PPh 4(2) (%)</label>
                    <input
                      type="number"
                      defaultValue="10"
                      step="0.1"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">No NPWP (×)</label>
                    <input
                      type="number"
                      defaultValue="2"
                      step="0.1"
                      min="1"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-800 font-mono"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs rounded-lg border border-rose-200 flex items-center gap-1.5 transition"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t.logout}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => showToast('OK', 'ok')}
                    className="px-4 py-2 bg-[#00204A] hover:bg-[#002B7F] text-white font-semibold text-xs rounded-lg transition"
                  >
                    {t.saveChangesBtn}
                  </button>
                </div>
              </div>

              {/* Card Keamanan Akun & Ganti Kata Sandi */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 flex-shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-[#00204A]">
                        {language === 'zh' ? '账户安全与密码管理' : language === 'en' ? 'Account Security & Password' : 'Keamanan Akun & Kata Sandi'}
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        {language === 'zh'
                          ? '更改您的登录密码并自动同步到 Google Sheets (Users 表)。'
                          : language === 'en'
                          ? 'Change your login password and auto-sync with Google Sheets (Users tab).'
                          : 'Ubah kata sandi Anda dan sinkronkan secara otomatis ke Google Sheets (Tab Users).'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowChangePasswordModal(true)}
                    className="px-4 py-2 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-xs flex-shrink-0 self-start sm:self-auto"
                  >
                    <Key className="w-3.5 h-3.5 text-teal-300" />
                    <span>{language === 'zh' ? '修改密码' : language === 'en' ? 'Change Password' : 'Ganti Kata Sandi'}</span>
                  </button>
                </div>
              </div>

              {/* v3.14.0 Paket 1: Sesi Aktif & Logout Semua Device */}
              <SettingsPanel
                currentUser={currentUser}
                onAllSessionsRevoked={handleLogout}
                showToast={showToast}
              />

              {/* v3.15.8 B: Versi & Kesegaran Data — display-only card
                  (version, build time, last sync, data source + Periksa
                  Sekarang). Pure display: no data-path or state changes. */}
              <VersionFreshnessPanel />

              {/* v3.17.7: Panel Admin Integrasi Bot Feishu Interaktif & Email Internal Perusahaan */}
              {(isSuperAdmin || user.role === 'ADMIN') && (
                <Suspense fallback={<ViewSkeleton variant="panel" />}>
                  <FeishuEmailAdminPanel
                    currentUserEmail={user.email}
                    showToast={showToast}
                  />
                </Suspense>
              )}

              {/* v3.16.4 Phase 1 MVP — surface 6: Settings "Project" section
                  (flag ON + Project-Admin-or-above). PA sees own project
                  details; Admin/SA sees consolidated scope. */}
              {projectScopingEnabled && (scopingIsProjectAdmin || scopingIsAdminOrAbove) && (
                <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 flex-shrink-0">
                      <Building className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-[#00204A]">{t.projectSettings}</h4>
                      <p className="text-[11px] text-slate-500">{t.projectDetails}</p>
                    </div>
                  </div>

                  {scopingIsProjectAdmin && scopingPaProject ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t.projCode}</span>
                        <span className="font-mono font-bold text-[#00204A]">{scopingPaProject.code}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t.projectName}</span>
                        <span className="font-semibold text-slate-800">{scopingPaProject.name}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t.projSite}</span>
                        <span className="font-semibold text-slate-800">{scopingPaProject.site || '-'}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t.projectStatus}</span>
                        <span className="font-semibold text-slate-800">{scopingPaProject.status === 'archived' ? t.archived : t.active}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t.projectAdmin}</span>
                        <span className="font-mono text-[11px] text-slate-600">{scopingPaProject.projectAdminEmail || '-'}</span>
                      </div>
                      {/* usersInThisProject: Phase 2 handoff (needs real user-project mapping) */}
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2 sm:col-span-3">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{t.usersInThisProject}</span>
                        <span className="text-[11px] text-slate-400 italic">{t.noDataInProject}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mr-2">{t.projectAccess}:</span>
                      <span className="font-bold text-[#00204A]">{t.allProjects}</span>
                    </div>
                  )}
                </div>
              )}

              {/* v3.16.4 Phase 1 MVP — surface 7: Settings "Projects" section
                  (flag ON; Super Admin full, Admin read-only, Project Admin
                  hidden). Reuses the same ProjectsList as the projects tab. */}
              {projectScopingEnabled && scopingIsAdminOrAbove && (
                <ProjectsList
                  projects={scopingProjectsList}
                  canCreate={scopingIsSuperAdmin}
                  onCreate={() => setShowCreateProjectModal(true)}
                />
              )}

              {/* Card Master Proyek Google Sheets (Tab 'Projects') */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 flex-shrink-0">
                      <Building className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-[#00204A]">
                        {t.settingsMasterProjectsTitle}
                      </h4>
                    </div>
                  </div>

                  {isSuperAdmin && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSyncProjects}
                        disabled={isSyncingProjects}
                        className="px-3.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-[#0F9E8E] border border-teal-200 text-xs font-semibold flex items-center gap-1.5 transition"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncingProjects ? 'animate-spin' : ''}`} />
                        <span>{isSyncingProjects ? t.syncingBtn : t.pullProjectDataBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleInitProjectsTab}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
                      >
                        <Database className="w-3.5 h-3.5 text-slate-500" />
                        <span>{t.createSheetTabBtn}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Active Projects List */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                  {syncedProjects.map((p, projIdx) => (
                    <StaggerCard key={p.code} index={projIdx} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-xs text-[#00204A]">{p.code}</span>
                          <span className="text-[11px] font-semibold text-slate-700">· {p.name}</span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">{p.site}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {p.status || 'ACTIVE'}
                      </span>
                    </StaggerCard>
                  ))}
                </div>
              </div>

              {/* Card Direktori Google Drive & Folder Proyek Lampiran (Khusus Super Admin) */}
              {isSuperAdmin && (
                <>
                  <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-[#0F9E8E] flex-shrink-0">
                      <FolderOpen className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-xs text-[#00204A]">
                          {t.settingsDriveFolderTitle}
                        </h4>
                        <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-teal-100 text-teal-800">
                          Auto-Routing
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Folder ID: <code className="font-mono text-teal-800 bg-teal-50 px-1 py-0.5 rounded border border-teal-200 text-[10px]">{ROOT_ATTACHMENT_FOLDER_ID}</code>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleLoadDriveFolder}
                      disabled={isLoadingDriveFolder}
                      className="px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-[#0F9E8E] border border-teal-200 text-xs font-semibold flex items-center gap-1.5 transition"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDriveFolder ? 'animate-spin' : ''}`} />
                      <span>{isLoadingDriveFolder ? t.settingsLoading : t.settingsViewContentsBtn}</span>
                    </button>
                    <a
                      href={`https://drive.google.com/drive/folders/${ROOT_ATTACHMENT_FOLDER_ID}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-[#00204A] hover:bg-[#002B7F] text-white text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-teal-300" />
                      <span>{t.settingsOpenDriveBtn}</span>
                    </a>
                  </div>
                </div>

                {/* Live Folder Explorer Items */}
                {isLoadingDriveFolder && (
                  <div className="p-4 text-center bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 text-[#0F9E8E] animate-spin" />
                    <span className="text-xs text-slate-600">{t.settingsLoading}</span>
                  </div>
                )}

                {driveFolderError && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between">
                    <span>{driveFolderError}</span>
                    <button
                      type="button"
                      onClick={handleLoadDriveFolder}
                      className="text-xs font-bold underline"
                    >
                      {t.feishuRefreshBtn}
                    </button>
                  </div>
                )}

                {driveFolderItems && !isLoadingDriveFolder && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-medium">({driveFolderItems.length} item):</span>
                    </div>

                    {driveFolderItems.length === 0 ? (
                      <div className="p-4 text-center bg-slate-50 rounded-xl text-xs text-slate-500">
                        -
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                        {driveFolderItems.map(item => (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {item.isFolder ? (
                                <FolderOpen className="w-4 h-4 text-amber-500 flex-shrink-0" />
                              ) : (
                                <FileText className="w-4 h-4 text-teal-600 flex-shrink-0" />
                              )}
                              <div className="min-w-0">
                                <span className="font-semibold text-slate-800 truncate block text-[11px]">
                                  {item.name}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {item.isFolder ? 'Folder' : item.size || 'File'}
                                </span>
                              </div>
                            </div>
                            <a
                              href={extractCleanUrl(item.webViewLink) || `https://drive.google.com/file/d/${encodeURIComponent(String(item.id || ''))}/view`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 rounded bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold flex items-center gap-1 flex-shrink-0"
                            >
                              <span>{t.openBtn}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Card Reset / Pembersihan Cache Transaksi Lokal */}
              <div className="bg-rose-50/40 rounded-xl border border-rose-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-rose-100/70 border border-rose-200 flex items-center justify-center text-rose-700 flex-shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-[#00204A]">{t.resetLocalCacheTitle}</h4>
                    <p className="text-[11px] text-slate-600">
                      {t.resetLocalCacheSub}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={handleForceLiveReload}
                    className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-xs flex-shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-teal-400" />
                    <span>{t.reloadBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearTransactions}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-xs flex-shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.clearCacheBtn}</span>
                  </button>
                </div>
              </div>
            </>
          )}
          </div>
        )}

          {/* VIEW 8: SHEET LIVE INSPECT (Super Admin Only) */}
          {activeTab === 'sheet_inspect' && isSuperAdmin && (
            <div className="w-full space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-2xs space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 font-bold text-sm text-[#00204A]">
                      <Search className="w-4 h-4 text-teal-600" />
                      <span>{t.navSheetInspect}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {language === 'zh'
                        ? <>与 Google 表格中的 <strong>db</strong> 工作表进行双向同步。</>
                        : language === 'en'
                          ? <>Two-way synchronization with the <strong>db</strong> tab in Google Sheets.</>
                          : <>Sinkronisasi dua arah dengan tab <strong>db</strong> di Google Sheets.</>}
                    </p>
                  </div>

                  {/* Primary Sync Actions vs Secondary Repair Utilities */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {!googleUser ? (
                      <button
                        onClick={handleGoogleLogin}
                        className="px-3.5 py-2 bg-[#00204A] text-white font-semibold text-xs rounded-lg flex items-center gap-1.5"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-teal-400" />
                        <span>{language === 'zh' ? '登录 Google' : language === 'en' ? 'Google Login' : 'Login Google'}</span>
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={handleQuickSyncFromGoogleSheets}
                          disabled={inspecting}
                          className="px-3.5 py-2 bg-[#0F9E8E] hover:bg-[#0C8678] text-white font-bold text-xs rounded-lg flex items-center gap-1.5 transition shadow-2xs"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${inspecting ? 'animate-spin' : ''}`} />
                          <span>
                            {inspecting
                              ? t.syncingBtn
                              : language === 'zh'
                                ? '从表格拉取'
                                : language === 'en'
                                  ? 'Pull from Sheet'
                                  : 'Tarik dari Sheet'}
                          </span>
                        </button>
                        <button
                          onClick={handleWriteBackApprovalsToSheet}
                          disabled={isWritingBack}
                          className="px-3 py-2 bg-[#00204A] hover:bg-[#002B7F] text-white font-semibold text-xs rounded-lg flex items-center gap-1.5 transition"
                        >
                          <ShieldCheck className={`w-3.5 h-3.5 text-teal-300 ${isWritingBack ? 'animate-spin' : ''}`} />
                          <span>
                            {isWritingBack
                              ? (language === 'zh' ? '写入中...' : language === 'en' ? 'Writing...' : 'Menulis...')
                              : (language === 'zh' ? '写入表格' : language === 'en' ? 'Write to Sheet' : 'Tulis ke Sheet')}
                          </span>
                        </button>
                        <button
                          onClick={handleInspectSheet}
                          disabled={inspecting}
                          className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg flex items-center gap-1.5 transition border border-slate-200"
                        >
                          <Search className="w-3.5 h-3.5 text-slate-500" />
                          <span>{language === 'zh' ? '检查行数据' : language === 'en' ? 'Inspect Rows' : 'Tinjau Baris'}</span>
                        </button>
                      </>
                    )}
                    <button
                      onClick={handleFixVoucherNumbering}
                      disabled={isFixingVouchers}
                      className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-semibold text-xs rounded-lg flex items-center gap-1.5 transition"
                      title={t.approvalFixVoucherBtn}
                    >
                      <Hash className={`w-3.5 h-3.5 text-amber-600 ${isFixingVouchers ? 'animate-spin' : ''}`} />
                      <span>{isFixingVouchers ? t.approvalFixingVoucherBtn : t.approvalFixVoucherBtn}</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">Spreadsheet ID:</span>
                  <input
                    type="text"
                    value={sheetIdInput}
                    onChange={e => setSheetIdInput(e.target.value)}
                    placeholder="Masukkan Spreadsheet ID…"
                    className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-800 flex-1 outline-none focus:border-[#0F9E8E]"
                  />
                </div>

                {inspectError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-lg text-xs">
                    {inspectError}
                  </div>
                )}
              </div>

              {sheetReport && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-white border border-slate-200 p-3 rounded-lg">
                      <span className="text-[11px] text-slate-500 block">{language === 'zh' ? 'db 总行数' : language === 'en' ? 'Total db Rows' : 'Total Baris db'}</span>
                      <span className="text-xl font-bold font-mono text-[#00204A]">{sheetReport.totalRows}</span>
                    </div>
                    <div className="bg-white border border-slate-200 p-3 rounded-lg">
                      <span className="text-[11px] text-slate-500 block">{language === 'zh' ? '总收入 (IN)' : language === 'en' ? 'Total Inflow (IN)' : 'Total Pemasukan (IN)'}</span>
                      <span className="text-sm sm:text-base font-bold font-mono text-emerald-600 block mt-1">
                        {formatRupiah(sheetReport.diagnostics.totalAmountReceived)}
                      </span>
                    </div>
                    <div className="bg-white border border-slate-200 p-3 rounded-lg">
                      <span className="text-[11px] text-slate-500 block">{language === 'zh' ? '总支出 (OUT)' : language === 'en' ? 'Total Outflow (OUT)' : 'Total Pengeluaran (OUT)'}</span>
                      <span className="text-sm sm:text-base font-bold font-mono text-rose-600 block mt-1">
                        {formatRupiah(sheetReport.diagnostics.totalAmountPaid)}
                      </span>
                    </div>
                    <div className="bg-white border border-slate-200 p-3 rounded-lg">
                      <span className="text-[11px] text-slate-500 block">{language === 'zh' ? '预计现金余额' : language === 'en' ? 'Est. Cash Balance' : 'Estimasi Saldo Kas'}</span>
                      <span className="text-sm sm:text-base font-bold font-mono text-teal-700 block mt-1">
                        {formatRupiah(sheetReport.diagnostics.totalAmountReceived - sheetReport.diagnostics.totalAmountPaid)}
                      </span>
                    </div>
                  </div>

                  {/* Table Preview */}
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-xs text-[#00204A]">
                          {language === 'zh'
                            ? `电子表格预览 (${sheetReport.sampleTransactions.length} 行)`
                            : language === 'en'
                              ? `Spreadsheet Preview (${sheetReport.sampleTransactions.length} Rows)`
                              : `Pratinjau Spreadsheet (${sheetReport.sampleTransactions.length} Baris)`}
                        </h4>
                        {Object.entries(sheetReport.diagnostics.projectCounts).map(([pCode, count]) => (
                          <span key={pCode} className="px-2 py-0.5 bg-slate-100 rounded text-slate-700 font-mono font-semibold text-[10px] border border-slate-200">
                            {pCode}: {count}
                          </span>
                        ))}
                      </div>
                      <button
                        onClick={handleImportSheetData}
                        className="px-3.5 py-1.5 bg-[#0F9E8E] hover:bg-[#0C8678] text-white font-bold text-xs rounded-lg shadow-2xs transition flex items-center gap-1.5 self-start sm:self-auto"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{language === 'zh' ? '导入至网页应用' : language === 'en' ? 'Import to Webapp' : 'Impor ke Webapp'}</span>
                      </button>
                    </div>

                    <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
                      <table className="w-full text-left text-xs font-mono">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold sticky top-0 text-[10px]">
                          <tr>
                            <th className="py-2 px-2.5">No</th>
                            <th className="py-2 px-2.5">Tanggal</th>
                            <th className="py-2 px-2.5">Vendor</th>
                            <th className="py-2 px-2.5">Deskripsi</th>
                            <th className="py-2 px-2.5 text-right">Paid IDR</th>
                            <th className="py-2 px-2.5">TX_ID</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-[11px]">
                          {sheetReport.sampleTransactions.map((t, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="py-1.5 px-2.5 text-slate-500">{t.noUrut}</td>
                              <td className="py-1.5 px-2.5 whitespace-nowrap">{t.txDate}</td>
                              <td className="py-1.5 px-2.5 font-sans font-medium text-slate-800 whitespace-nowrap">{t.vendor}</td>
                              <td className="py-1.5 px-2.5 font-sans text-slate-600 truncate max-w-xs">{t.description}</td>
                              <td className="py-1.5 px-2.5 text-right font-bold text-[#00204A] whitespace-nowrap">
                                {formatRupiah(t.paidIdr)}
                              </td>
                              <td className="py-1.5 px-2.5 whitespace-nowrap">
                                {t.txId.startsWith('PREVIEW_UNMIGRATED') ? (
                                  <span className="text-rose-600 font-semibold text-[10px]">KOSONG</span>
                                ) : (
                                  <span className="text-emerald-700 font-semibold text-[10px]">TERDAFTAR</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 9: TANYA SUMMARY DATA */}
          {activeTab === 'tanya_summary' && (
            <div className="w-full flex-1 flex flex-col sm:rounded-xl sm:border sm:border-slate-200 shadow-xs overflow-hidden bg-white pb-14 md:pb-0 min-h-0">
              <Suspense fallback={<ViewSkeleton variant="panel" />}>
                <SummaryInquiryView
                  transactions={mainTx}
                  currentUser={user}
                  onSwitchUser={setCurrentUser}
                />
              </Suspense>
            </div>
          )}
          </ViewErrorBoundary>
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around z-30 shadow-md">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`min-h-[44px] min-w-[52px] flex flex-col items-center justify-center gap-0.5 px-1.5 rounded-lg transition-colors ${
              activeTab === 'dashboard' ? 'text-[#0F9E8E]' : 'text-slate-400'
            }`}
          >
            <GateLogoIcon className="w-5 h-5" />
            <span className="text-[10px] font-semibold leading-none">{t.navDashboard}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('transaksi')}
            className={`min-h-[44px] min-w-[52px] flex flex-col items-center justify-center gap-0.5 px-1.5 rounded-lg transition-colors ${
              activeTab === 'transaksi' ? 'text-[#0F9E8E]' : 'text-slate-400'
            }`}
          >
            <List className="w-5 h-5" />
            <span className="text-[10px] font-semibold leading-none">{t.navTxList}</span>
          </button>

          {/* Center Action Button */}
          <button
            type="button"
            onClick={() => setActiveTab('tambah')}
            className="w-11 h-11 rounded-full bg-[#0F9E8E] hover:bg-[#0C8678] text-white flex items-center justify-center shadow-md -mt-4 border-2 border-white transition-colors"
            aria-label={t.navNewTx}
          >
            <PlusSquare className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('approval')}
            className={`min-h-[44px] min-w-[52px] flex flex-col items-center justify-center gap-0.5 px-1.5 rounded-lg relative transition-colors ${
              activeTab === 'approval' ? 'text-[#0F9E8E]' : 'text-slate-400'
            }`}
          >
            <CheckSquare className="w-5 h-5" />
            <span className="text-[10px] font-semibold leading-none">{t.navApproval}</span>
            {pendingCount > 0 && (
              <span className="absolute top-0.5 right-1 min-w-[16px] h-4 px-1 bg-amber-500 text-white rounded-full text-[9px] font-bold tabular-nums flex items-center justify-center">
                {pendingCount > 99 ? '99+' : pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('cetak')}
            className={`min-h-[44px] min-w-[52px] flex flex-col items-center justify-center gap-0.5 px-1.5 rounded-lg transition-colors ${
              activeTab === 'cetak' ? 'text-[#0F9E8E]' : 'text-slate-400'
            }`}
          >
            <Printer className="w-5 h-5" />
            <span className="text-[10px] font-semibold leading-none">{t.navPrint}</span>
          </button>
        </nav>
      </div>

      {/* DETAIL MODAL & 2-IN-1 DUAL PREVIEW */}
      <AnimatePresence>
        {selectedTx && (
          <AnimatedModalBackdrop
            key={selectedTx.txId}
            onClick={e => {
              if (e.target === e.currentTarget) setSelectedTx(null);
            }}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
          >
            <AnimatedModalCard className="bg-white rounded-2xl max-w-[1320px] w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
              {/* Pinned Header + Clean Segmented Tab Bar */}
              <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-white flex-shrink-0 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200/80 flex items-center justify-center text-[#0F9E8E] flex-shrink-0">
                      <Eye className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm sm:text-base text-[#00204A] truncate">
                        {t.detailModalTitle}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5 truncate">
                        <span className="font-mono tabular-nums font-semibold text-slate-700">
                          {selectedTx.voucherNo || selectedTx.txId}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{selectedTx.projectCode}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{selectedTx.vendor}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTx(null)}
                    className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition flex-shrink-0"
                    aria-label={t.closeBtn}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Segmented Tab Controls */}
                <div className="overflow-x-auto scrollbar-none">
                  <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => setDetailModalTab('split')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                        detailModalTab === 'split'
                          ? 'bg-white text-[#00204A] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5 text-[#0F9E8E]" />
                      <span>{t.detailTabSplit}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailModalTab('voucher')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                        detailModalTab === 'voucher'
                          ? 'bg-white text-[#00204A] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Printer className="w-3.5 h-3.5 text-[#0F9E8E]" />
                      <span>{t.detailTabVoucher}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailModalTab('attachment')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                        detailModalTab === 'attachment'
                          ? 'bg-white text-[#00204A] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Paperclip className="w-3.5 h-3.5 text-[#0F9E8E]" />
                      <span>{t.detailTabNota}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailModalTab('info')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                        detailModalTab === 'info'
                          ? 'bg-white text-[#00204A] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 text-[#0F9E8E]" />
                      <span>{t.detailTabMeta}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Scrollable Modal Body */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 bg-slate-50/70">
                {/* TAB: SPLIT (2-IN-1 DUAL VIEW — 7/5 desktop ratio so Voucher A5 never cramps) */}
                {detailModalTab === 'split' && (
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start w-full">
                    <div className="xl:col-span-7 min-w-0">
                      {renderVoucherCard(selectedTx, true)}
                    </div>
                    <div className="xl:col-span-5 min-w-0">
                      {renderAttachmentPreview(selectedTx, true)}
                    </div>
                  </div>
                )}

                {/* TAB: VOUCHER ONLY */}
                {detailModalTab === 'voucher' && (
                  <div className="max-w-4xl mx-auto w-full">
                    {renderVoucherCard(selectedTx, false)}
                  </div>
                )}

                {/* TAB: ATTACHMENT ONLY */}
                {detailModalTab === 'attachment' && (
                  <div className="max-w-4xl mx-auto w-full">
                    {renderAttachmentPreview(selectedTx, false)}
                  </div>
                )}

                {/* TAB: RINCIAN METADATA */}
                {detailModalTab === 'info' && (
                  <div className="max-w-3xl mx-auto bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                      <div className="p-3.5">
                        <span className="text-[11px] text-slate-500 block">{t.colVoucher}</span>
                        <span className="font-bold text-[#00204A] font-mono tabular-nums mt-0.5 block">
                          {selectedTx.voucherNo || selectedTx.txId}
                        </span>
                      </div>
                      <div className="p-3.5">
                        <span className="text-[11px] text-slate-500 block">{t.colStatus}</span>
                        <span className="font-bold text-[#0F9E8E] mt-0.5 block">{selectedTx.status}</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                      <div className="p-3.5">
                        <span className="text-[11px] text-slate-500 block">{t.txDate}</span>
                        <span className="font-medium font-mono tabular-nums text-slate-800 mt-0.5 block">{selectedTx.txDate}</span>
                      </div>
                      <div className="p-3.5">
                        <span className="text-[11px] text-slate-500 block">{t.projectCode}</span>
                        <span className="font-semibold font-mono text-slate-800 mt-0.5 block">{selectedTx.projectCode}</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                      <div className="p-3.5">
                        <span className="text-[11px] text-slate-500 block">{t.vendorName}</span>
                        <span className="font-medium text-slate-800 mt-0.5 block break-words">{selectedTx.vendor}</span>
                      </div>
                      <div className="p-3.5">
                        <span className="text-[11px] text-slate-500 block">{t.colAmount}</span>
                        <span className="font-bold text-[#00204A] font-mono tabular-nums mt-0.5 block">
                          {formatRupiah(selectedTx.flow === 'IN' ? (selectedTx.receivedIdr || selectedTx.paidIdr) : (selectedTx.paidIdr || selectedTx.receivedIdr))}
                        </span>
                      </div>
                    </div>
                    <div className="p-3.5">
                      <span className="text-[11px] text-slate-500 block">{t.description}</span>
                      <span className="font-medium text-slate-800 mt-0.5 block break-words leading-relaxed">
                        {selectedTx.description}
                      </span>
                    </div>
                    <div className="p-3.5">
                      <span className="text-[11px] text-slate-500 block">COA</span>
                      <span className="font-mono text-slate-700 mt-0.5 block">{selectedTx.costCode || '-'}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                      <div className="p-3.5">
                        <span className="text-[11px] text-slate-500 block">{t.stage1Sm}</span>
                        <span className="font-medium text-slate-800 mt-0.5 block">{selectedTx.approvalSm || '-'}</span>
                      </div>
                      <div className="p-3.5">
                        <span className="text-[11px] text-slate-500 block">{t.stage2Pm}</span>
                        <span className="font-medium text-slate-800 mt-0.5 block">{selectedTx.approvalPm || '-'}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Pinned Bottom Footer Actions */}
              <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-white flex-shrink-0 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>
                    Status: <strong className="text-[#00204A] font-mono font-bold">{selectedTx.status}</strong>
                  </span>
                  {selectedTx.attachmentUrls && extractCleanUrl(selectedTx.attachmentUrls) && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <a
                        href={extractCleanUrl(selectedTx.attachmentUrls)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[#0F9E8E] font-semibold hover:underline whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Google Drive</span>
                      </a>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTx(null)}
                    className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition whitespace-nowrap"
                  >
                    {t.closeBtn}
                  </button>
                  {canUserEditTransaction(user, selectedTx) ? (
                    <button
                      type="button"
                      onClick={() => setEditingTx(selectedTx)}
                      className="px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                      <span>{t.editAddReceiptBtn}</span>
                    </button>
                  ) : user.role === 'MAKER' && isTransactionLockedForMaker(selectedTx) ? (
                    <span
                      className="px-3 py-2 rounded-lg bg-slate-100 text-slate-500 border border-slate-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                      title={t.makerEditLockedMsg}
                    >
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{t.makerEditLockedBadge}</span>
                    </span>
                  ) : null}
                  {(selectedTx.status === 'PENDING_SM' || selectedTx.status === 'PENDING_PM') && user.role !== 'VIEWER' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const reason = prompt('Masukkan alasan/catatan penolakan:');
                          if (reason !== null && reason.trim()) {
                            handleReject(selectedTx.txId, reason.trim());
                            setSelectedTx(null);
                          }
                        }}
                        className="px-3.5 py-2 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{t.rejectBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleApprove(selectedTx.txId);
                          setSelectedTx(null);
                        }}
                        className="btn-tactile px-4 py-2 rounded-lg bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>
                          {isSuperAdmin
                            ? (selectedTx.status === 'PENDING_SM' ? t.approveBothBtn : t.approveFinalBtn)
                            : (selectedTx.status === 'PENDING_SM'
                              ? ((user.role === 'PROJECT_MANAGER' || user.role === 'APPROVER_L2') ? t.approvePmAutoSmBtn : t.approveSmBtn)
                              : t.approvePmBtn)}
                        </span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      recordPrintVoucher([selectedTx.txId], user.email);
                      triggerPrintVoucher(selectedTx, 'DJOLLY.P');
                      showToast(`Voucher ${selectedTx.voucherNo} dicetak (PDF A5)!`, 'ok');
                      setTransactions(getTransactions());
                    }}
                    className="btn-tactile px-4 py-2 rounded-lg bg-[#00204A] hover:bg-[#002B7F] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t.printPdfA5}</span>
                  </button>
                </div>
              </div>
            </AnimatedModalCard>
          </AnimatedModalBackdrop>
        )}
      </AnimatePresence>

      {/* VOUCHER A5 MODAL PREVIEW (Form No. FI-FIN-0213-04-RO) */}
      <AnimatePresence>
        {voucherPreviewTx && (
          <AnimatedModalBackdrop
            key={voucherPreviewTx.txId}
            onClick={e => {
              if (e.target === e.currentTarget) setVoucherPreviewTx(null);
            }}
            className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
          >
            <AnimatedModalCard className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
              {/* Pinned Modal Header */}
              <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-white flex-shrink-0 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200/80 text-[#0F9E8E] flex items-center justify-center flex-shrink-0">
                    <Printer className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm sm:text-base text-[#00204A] truncate">
                      Pratinjau Formulir Kas Kecil (A5 Landscape)
                    </h3>
                    <p className="text-xs text-slate-500 font-mono truncate">
                      Form No. FI-FIN-0213-04-RO · {voucherPreviewTx.voucherNo || voucherPreviewTx.txId}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setVoucherPreviewTx(null)}
                  className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition flex-shrink-0"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable A5 Landscape Preview Stage */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 bg-slate-50/70">
                <PettyCashVoucherCard
                  tx={voucherPreviewTx}
                  allTransactions={transactions}
                  onOpenApprovalLog={() => setActiveApprovalLogTx(voucherPreviewTx)}
                  showToolbar={false}
                  compact={false}
                />
              </div>

              {/* Pinned Modal Footer */}
              <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-white flex-shrink-0 flex flex-wrap items-center justify-between gap-2.5">
                <span className="text-xs text-slate-500 hidden sm:inline">
                  Format standar A5 Landscape — siap cetak PDF.
                </span>
                <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setVoucherPreviewTx(null)}
                    className="flex-1 sm:flex-initial px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition text-center whitespace-nowrap"
                  >
                    {t.closeBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      recordPrintVoucher([voucherPreviewTx.txId], user.email);
                      triggerPrintVoucher(voucherPreviewTx, 'DJOLLY.P');
                      showToast(`Voucher ${voucherPreviewTx.voucherNo} diunduh (PDF A5)!`, 'ok');
                      setTransactions(getTransactions());
                    }}
                    className="btn-tactile flex-1 sm:flex-initial px-4 py-2 rounded-lg bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{t.printPdfA5}</span>
                  </button>
                </div>
              </div>
            </AnimatedModalCard>
          </AnimatedModalBackdrop>
        )}
      </AnimatePresence>

      {/* WARNING KONFIRMASI SUBMIT EXPENSE MODAL */}
      <AnimatePresence>
        {showSubmitWarningModal && (
          <AnimatedModalBackdrop
            key="submit-warning-modal"
            className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          >
            <AnimatedModalCard className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4 my-auto">
            {/* Header Warning */}
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-300 text-amber-600 flex items-center justify-center flex-shrink-0 shadow-xs">
                <AlertTriangle className="w-6 h-6 text-amber-600 animate-pulse" />
              </div>
              <div className="space-y-0.5">
                <h3 className="font-bold text-base sm:text-lg text-[#00204A]">
                  {t.submitConfirmTitle} (SUBMIT EXPENSE)
                </h3>
                <p className="text-xs text-slate-500">
                  {t.formSub}
                </p>
              </div>
            </div>

            {/* Warning Box */}
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-amber-800">
                <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <span>{t.submitConfirmTitle}</span>
              </div>
            </div>

            {/* Expense Summary Table */}
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 space-y-2 text-xs">
              <div className="flex justify-between items-center py-1 border-b border-slate-200">
                <span className="text-slate-500">{t.projectCode}:</span>
                <span className="font-bold font-mono text-[#00204A] bg-white px-2 py-0.5 rounded border border-slate-200">{formProject}</span>
              </div>
              {(() => {
                const hasActiveTaxOrFee =
                  formHasPpn ||
                  formHasPph23 ||
                  formHasPph21 ||
                  formHasPph42 ||
                  Boolean(formBankCharge && parseCurrency(formBankCharge) > 0);
                // v3.17.13 (Batch C DL-01): extracted pure function
                // (was a verbatim duplicate of the preview-panel site above).
                const { dpp, ppnAmt, rawBc, whtAmt, whtArticle, effWhtPct, netVoucher } = computeVoucherTaxes({
                  amountText: formAmount,
                  hasPpn: formHasPpn,
                  ppnPct: formPpnPct,
                  hasPph23: formHasPph23,
                  pph23Pct: formPph23Pct,
                  hasPph21: formHasPph21,
                  pph21Pct: formPph21Pct,
                  hasPph42: formHasPph42,
                  pph42Pct: formPph42Pct,
                  tanpaNpwp: formTanpaNpwp,
                  bankChargeText: formBankCharge,
                  whtBaseText: formWhtBase
                });
                return (
                  <>
                    <div className="flex justify-between items-center py-1 border-b border-slate-200">
                      <span className="text-slate-500">{t.colAmount}:</span>
                      <span className="font-bold font-mono text-base text-[#0F9E8E]">
                        {formatRupiah(dpp)}
                      </span>
                    </div>
                    {hasActiveTaxOrFee && (
                      <div className="bg-white rounded-lg border border-teal-200 p-2.5 space-y-1 text-[11px]">
                        {formHasPpn && (
                          <div className="flex justify-between items-center text-emerald-700">
                            <span>+ PPN ({formPpnPct}%):</span>
                            <span className="font-mono font-bold">+ {formatRupiah(ppnAmt)}</span>
                          </div>
                        )}
                        {whtArticle && (
                          <div className="flex justify-between items-center text-rose-700">
                            <span>- WHT ({whtArticle}) {effWhtPct}%{formTanpaNpwp ? ' (No NPWP)' : ''}:</span>
                            <span className="font-mono font-bold">- {formatRupiah(whtAmt)}</span>
                          </div>
                        )}
                        {rawBc > 0 && (
                          <div className="flex justify-between items-center text-amber-800">
                            <span>+ Bank Charge:</span>
                            <span className="font-mono font-bold">+ {formatRupiah(rawBc)}</span>
                          </div>
                        )}
                        <div className="flex justify-between items-center pt-1 border-t border-slate-200 font-bold text-[#00204A]">
                          <span>Net Voucher:</span>
                          <span className="font-mono text-sm text-[#0F9E8E]">{formatRupiah(netVoucher)}</span>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
              <div className="flex justify-between items-center py-1 border-b border-slate-200">
                <span className="text-slate-500">{t.txDate}:</span>
                <span className="font-semibold text-slate-800">{formDate}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-200">
                <span className="text-slate-500">{t.vendorName}:</span>
                <span className="font-medium text-slate-800">{formVendor || '-'}</span>
              </div>
              <div className="flex justify-between items-start py-1 border-b border-slate-200 gap-2">
                <span className="text-slate-500 flex-shrink-0">{t.description}:</span>
                <span className="font-medium text-slate-800 text-right text-xs truncate max-w-[240px]">{formDesc}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-200">
                <span className="text-slate-500">{t.dept} / {t.pic}:</span>
                <span className="font-medium text-slate-800">{user.department || formDept} · {user.name || formPic}</span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-slate-500">{t.receiptAttachment}:</span>
                <span className="font-semibold text-teal-700">
                  {formFiles.length > 0 ? `${formFiles.length} file (${formFiles.map(f => f.name).join(', ')})` : t.noNota}
                </span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowSubmitWarningModal(false)}
                disabled={isSubmittingForm}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition text-center"
              >
                {t.submitConfirmCancelBtn}
              </button>
              <button
                type="button"
                onClick={executeFormSubmit}
                disabled={isSubmittingForm}
                className="btn-tactile w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md disabled:opacity-60"
              >
                {isSubmittingForm ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>{t.submitConfirmBusyBtn}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>{t.submitConfirmYesBtn}</span>
                  </>
                )}
              </button>
            </div>
            </AnimatedModalCard>
          </AnimatedModalBackdrop>
        )}
      </AnimatePresence>

      {/* RECEIPT SCANNER & AUTO PDF STUDIO MODAL (lazy-mounted on demand) */}
      {showScannerModal && (
        <Suspense fallback={<ViewSkeleton variant="modal" />}>
          <ReceiptScannerModal
            isOpen={showScannerModal}
            initialFile={scannerInitialFile}
            onClose={() => {
              setShowScannerModal(false);
              setScannerInitialFile(null);
              setScannerTargetTx(null);
            }}
        onAttachFile={async attached => {
          if (scannerTargetTx) {
            try {
              const target = scannerTargetTx;
              const blobToSave = attached.blob;
              if (blobToSave) {
                const dataUrl = await blobToDataUrl(blobToSave);
                await saveStoredAttachment({
                  txId: target.txId,
                  voucherNo: target.voucherNo,
                  fileName: attached.name,
                  mimeType: blobToSave.type || 'application/pdf',
                  size: blobToSave.size,
                  dataUrl,
                  blob: blobToSave,
                  updatedAt: Date.now()
                });
                updateTransactionAttachment(target.txId, '', attached.name);
                setTransactions(getTransactions());
                if (selectedTx && selectedTx.txId === target.txId) {
                  setSelectedTx({ ...selectedTx, attachmentIds: attached.name });
                }
                uploadAttachmentsForTransaction(target, [{ name: attached.name, blob: blobToSave }])
                  .then(res => {
                    if (res.success && res.uploadedUrls.length > 0) {
                      const joinedUrls = res.uploadedUrls.join('\n');
                      updateTransactionAttachment(target.txId, joinedUrls, attached.name);
                      setTransactions(getTransactions());
                      if (selectedTx && selectedTx.txId === target.txId) {
                        setSelectedTx(prev => prev ? { ...prev, attachmentUrls: joinedUrls, attachmentIds: attached.name } : prev);
                      }
                    }
                  })
                  .catch(() => {});
              }
              showToast(`Nota ${attached.name} (${attached.size}) berhasil dilampirkan!`, 'ok');
            } catch {
              showToast('Gagal menyimpan lampiran hasil scan nota', 'err');
            }
            setScannerTargetTx(null);
            setScannerInitialFile(null);
            return;
          }
          setFormFiles(prev => [...prev, attached]);
          setScannerInitialFile(null);
          showToast(`File ${attached.name} (${attached.size}) berhasil dilampirkan!`, 'ok');
        }}
        transactionContext={
          scannerTargetTx
            ? {
                vendor: scannerTargetTx.vendor,
                projectCode: scannerTargetTx.projectCode,
                date: scannerTargetTx.txDate,
                voucherNo: scannerTargetTx.voucherNo || scannerTargetTx.txId,
                pettyCashNo: scannerTargetTx.voucherNo || scannerTargetTx.txId,
                description: scannerTargetTx.description,
                amount: Number(scannerTargetTx.paidIdr || scannerTargetTx.receivedIdr) || 0
              }
            : {
                vendor: formVendor,
                projectCode: formProject,
                date: formDate,
                voucherNo: generateProjectVoucherNo(transactions, formProject, formDate),
                pettyCashNo: generateProjectVoucherNo(transactions, formProject, formDate),
                description: formDesc,
                amount: Number(formAmount.replace(/[^\d]/g, '')) || 0
              }
        }
      />
        </Suspense>
      )}

      {/* PDF PREVIEW MODAL (Chrome-Safe) */}
      <AnimatePresence>
        {previewPdfModalUrl && (
          <AnimatedModalBackdrop
            key="preview-pdf-modal"
            onClick={e => {
              if (e.target === e.currentTarget) setPreviewPdfModalUrl(null);
            }}
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          >
            <AnimatedModalCard className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-[#00204A]">
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-[#0F9E8E] flex items-center justify-center flex-shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">{t.pdfModalTitle}</h3>
                  <p className="text-[10px] text-slate-400">PT. Geotekindo</p>
                </div>
              </div>
              <button
                onClick={() => setPreviewPdfModalUrl(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-center space-y-3">
              <div className="w-10 h-10 rounded-full bg-teal-50 text-teal-600 mx-auto flex items-center justify-center">
                <CheckCircle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#00204A]">{t.pdfModalReady}</p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 pt-1">
                <a
                  href={previewPdfModalUrl}
                  download="Lampiran_Nota_PettyCash.pdf"
                  className="btn-tactile w-full sm:w-auto px-4 py-2 bg-[#0F9E8E] hover:bg-[#0C8678] text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.pdfModalDownloadBtn}</span>
                </a>

                <a
                  href={previewPdfModalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto px-4 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-xs rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{t.pdfModalOpenTabBtn}</span>
                </a>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => setPreviewPdfModalUrl(null)}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs text-center"
              >
                {t.closeBtn}
              </button>
            </div>
            </AnimatedModalCard>
          </AnimatedModalBackdrop>
        )}
      </AnimatePresence>

      {/* BULK REJECT CONFIRMATION MODAL */}
      <AnimatePresence>
        {showBulkRejectModal && (
          <AnimatedModalBackdrop
            key="bulk-reject-modal"
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          >
            <AnimatedModalCard className="bg-white rounded-xl max-w-md w-full shadow-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-rose-700">
                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                  <XCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#00204A]">{t.bulkRejectModalTitle}</h3>
                  <p className="text-[10px] text-slate-400">
                    {bulkRejectSource === 'approval' ? selectedApprovalIds.length : selectedTxTableIds.length} {t.bulkRejectModalSub}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowBulkRejectModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">
                {t.rejectReasonLabel}
              </label>
              <textarea
                value={bulkRejectNote}
                onChange={e => setBulkRejectNote(e.target.value)}
                placeholder={t.bulkRejectReasonPlaceholder}
                rows={3}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 outline-none focus:border-rose-500 focus:bg-white resize-none"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowBulkRejectModal(false)}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs text-center"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleBulkRejectConfirm}
                className="btn-tactile w-full sm:w-auto px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs text-center"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>
                  {t.bulkReject} ({bulkRejectSource === 'approval' ? selectedApprovalIds.length : selectedTxTableIds.length})
                </span>
              </button>
            </div>
            </AnimatedModalCard>
          </AnimatedModalBackdrop>
        )}
      </AnimatePresence>

      {/* TOP-UP / CASH DROPPING MODAL (PENGISIAN KAS KECIL PROYEK) */}
      <AnimatePresence>
        {showTopUpModal && (
          <AnimatedModalBackdrop
            key="top-up-modal"
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          >
            <AnimatedModalCard className="bg-white rounded-xl max-w-md w-full shadow-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-[#0F9E8E] flex items-center justify-center">
                  <Coins className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#00204A]">{t.topUpModalTitle}</h3>
                  <p className="text-[10px] text-slate-400">{t.topUpModalSub}</p>
                </div>
              </div>
              <button
                onClick={() => setShowTopUpModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleTopUpSubmit} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  {t.projectCode}
                </label>
                <select
                  value={topUpProject}
                  onChange={e => setTopUpProject(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white"
                >
                  {activeProjectCodesList.map(code => (
                    <option key={code} value={code}>
                      {code} - {KNOWN_PROJECT_META[code]?.name || `Proyek ${code}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    {t.topUpDateLabel}
                  </label>
                  <input
                    type="date"
                    value={topUpDate}
                    onChange={e => setTopUpDate(e.target.value)}
                    required
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    {t.topUpAmountLabel}
                  </label>
                  <input
                    type="text"
                    value={topUpAmount}
                    onChange={e => {
                      const val = e.target.value.replace(/\D/g, '');
                      setTopUpAmount(val ? formatNumberID(val) : '');
                    }}
                    placeholder="e.g. 15.000.000"
                    required
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  {t.topUpSourceLabel}
                </label>
                <input
                  type="text"
                  value={topUpSource}
                  onChange={e => setTopUpSource(e.target.value)}
                  placeholder="PT. GEOTEKINDO - HO FINANCE JAKARTA"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#0F9E8E] focus:bg-white"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  {t.topUpDescLabel}
                </label>
                <input
                  type="text"
                  value={topUpDesc}
                  onChange={e => setTopUpDesc(e.target.value)}
                  placeholder={`Dropping Kas Kecil Proyek ${topUpProject}`}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#0F9E8E] focus:bg-white"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowTopUpModal(false)}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs text-center"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isDemoViewer}
                  title={isDemoViewer ? t.demoViewerSubmitBlocked : undefined}
                  className="btn-tactile w-full sm:w-auto px-4 py-2 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs text-center"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>{isDemoViewer ? `${t.topUpSubmitBtn} (${t.demoViewerReadOnlyTag})` : t.topUpSubmitBtn}</span>
                </button>
              </div>
            </form>
            </AnimatedModalCard>
          </AnimatedModalBackdrop>
        )}
      </AnimatePresence>

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={showChangePasswordModal}
        onClose={() => setShowChangePasswordModal(false)}
        currentUser={user}
        onSuccessToast={msg => showToast(msg, 'ok')}
      />

      {/* User Profile & Password Sync Modal */}
      <UserProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        currentUser={user}
        showToast={showToast}
        onUserUpdated={setCurrentUser}
      />

      {/* Operational Instruction / Panduan Sistem Modal */}
      <InstructionModal
        isOpen={showInstructionModal}
        onClose={() => setShowInstructionModal(false)}
        onNavigateTab={tab => setActiveTab(tab)}
      />

      {/* DIGITAL APPROVAL LOG METADATA MODAL */}
      <AnimatePresence>
        {activeApprovalLogTx && (
          <ApprovalLogModal
            key={`approval-log-${activeApprovalLogTx.txId}`}
            transaction={activeApprovalLogTx}
            onClose={() => setActiveApprovalLogTx(null)}
          />
        )}
      </AnimatePresence>

      {/* STANDALONE SCAN VERIFICATION VIEW (When scanned via smartphone camera) */}
      <AnimatePresence>
        {scannedApprovalLog && (
          <ApprovalLogModal
            key={`scanned-log-${scannedApprovalLog.txId}`}
            transaction={scannedApprovalLog}
            isStandalonePage={true}
            onClose={() => {
              setScannedApprovalLog(null);
              window.history.replaceState({}, '', window.location.pathname);
            }}
          />
        )}
      </AnimatePresence>

      {/* GOOGLE WORKSPACE CONNECTION MODAL (Super Admin) */}
      <AnimatePresence>
        {showGoogleConnectModal && isSuperAdmin && (
          <AnimatedModalBackdrop
            key="google-connect-modal"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
          >
            <AnimatedModalCard className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            {/* Header */}
            <div className="bg-[#00204A] p-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-teal-500/20 border border-teal-500/30">
                  <FolderOpen className="w-5 h-5 text-teal-300" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">Koneksi Webhook</h3>
                  <p className="text-[11px] text-teal-200/80">Google Drive &amp; Spreadsheet Synchronization — tanpa login Google</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGoogleConnectModal(false)}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Status Banner */}
              <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                webhookUrl || googleToken
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}>
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${webhookUrl || googleToken ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                  <div>
                    <span className="text-xs font-bold block">
                      {webhookUrl
                        ? 'Google Apps Script Webhook Aktif (Terpusat)'
                        : googleToken
                        ? 'Google Drive & Sheets Terhubung (OAuth Super Admin)'
                        : 'Google Workspace Belum Terhubung'}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {webhookUrl
                        ? 'Semua akun Maker, SM, PM otomatis sinkron tanpa perlu login Google.'
                        : googleToken
                        ? 'Koneksi aktif via token sesi Super Admin (sesi lama).'
                        : 'Hubungkan Webhook di bawah untuk koneksi permanen multi-user.'}
                    </span>
                  </div>
                </div>
                {(webhookUrl || googleToken) && (
                  <button
                    type="button"
                    onClick={handleGoogleDisconnect}
                    className="px-2.5 py-1 text-[11px] font-bold text-rose-700 bg-rose-100 hover:bg-rose-200 rounded-lg transition"
                  >
                    {language === 'zh' ? '断开连接' : language === 'en' ? 'Disconnect' : 'Putuskan'}
                  </button>
                )}
              </div>

              {/* v3.14.2: Method 2 (OAuth Pop-up) and Method 3 (Token Manual)
                  removed — the Webhook is the ONLY connection method now. */}
              <div className="space-y-3">
                  <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl space-y-1.5 text-xs text-teal-950">
                    <div className="font-bold flex items-center gap-1.5 text-teal-900">
                      <Sparkles className="w-4 h-4 text-teal-600" />
                      <span>{language === 'zh' ? '全员免登录解决方案：' : language === 'en' ? 'Zero-Login Solution for All Accounts:' : 'Solusi Bebas Login untuk Seluruh Akun:'}</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-teal-800">
                      {language === 'zh'
                        ? <>超级管理员只需部署此脚本 <strong>1 次</strong>。之后，<strong>所有用户（制单人、现场经理、项目经理）</strong>均可直接创建、查看、审批、删除交易并上传票据至 Google 云端硬盘，无需再次登录 Google！</>
                        : language === 'en'
                          ? <>Super Admin only needs to deploy this script <strong>once</strong>. Afterwards, <strong>all users (Maker, Site Manager, Project Manager)</strong> can Create, Read, Approve/Reject, Delete, and upload receipts to Google Drive without ever logging into Google!</>
                          : <>Super Admin cukup memasang script ini <strong>1 kali saja</strong>. Setelah itu, <strong>seluruh user (Maker, Site Manager, Project Manager)</strong> bisa langsung Create, Read, Update/Approval, Delete, dan upload nota ke Google Drive tanpa pernah diminta login Google lagi!</>}
                    </p>
                  </div>

                  {/* Copy Script Button — v3.18.1: the backend source is no longer
                      bundled inside the app; the Super Admin copies webhook.gs
                      from the site's code repository instead. */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {language === 'zh' ? '步骤 1：获取 Apps Script 代码' : language === 'en' ? 'Step 1: Get the Apps Script Code' : 'Langkah 1: Ambil Kode Apps Script'}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                      {language === 'zh'
                        ? <>v3.18.1 起后端源码不再打包进本应用（任何人都无法从部署页面读到服务器代码）。请打开你站点代码仓库中的 <strong>webhook.gs</strong> 文件，全选复制其内容，然后粘贴到下方第 3 步。</>
                        : language === 'en'
                          ? <>Since v3.18.1 the backend source is no longer bundled inside this app (nobody can read the server code from the deployed page). Open the <strong>webhook.gs</strong> file in your site's code repository, copy its full content, and paste it in step 3 below.</>
                          : <>Mulai v3.18.1 kode backend tidak lagi dibundel di dalam aplikasi ini (tidak ada yang bisa membaca kode server dari halaman yang dideploy). Buka file <strong>webhook.gs</strong> di repo kode site Anda, salin seluruh isinya, lalu tempel pada langkah 3 di bawah.</>}
                    </p>
                    <ol className="text-[11px] text-slate-600 space-y-1.5 list-decimal pl-4 leading-relaxed">
                      <li>Buka spreadsheet Google Anda (Tab <span className="font-mono font-bold text-[#00204A]">db</span>).</li>
                      <li>Klik menu <strong>Ekstensi (Extensions) &gt; Apps Script</strong>.</li>
                      <li>Hapus kode bawaan (atau buat file baru), tempel isi <strong>webhook.gs</strong> yang Anda salin dari repo, lalu <strong>Simpan</strong> (Ctrl+S).</li>
                      <li>
                        Jika membuat penerapan pertama: Klik <strong>Terapkan (Deploy) &gt; Penerapan Baru (New Deployment)</strong>.
                        <br />
                        Jika memperbarui script lama: Klik <strong>Terapkan &gt; Kelola Penerapan &gt; Edit (ikon pensil) &gt; Versi: Versi Baru</strong>.
                      </li>
                      <li>
                        Pilih jenis <strong>Aplikasi Web (Web App)</strong>:
                        <ul className="list-disc pl-4 text-[10px] text-slate-500 mt-0.5 space-y-0.5">
                          <li>Jalankan sebagai (Execute as): <strong>Saya (finance.geotekindo@gmail.com)</strong></li>
                          <li>Yang memiliki akses (Who has access): <strong className="text-emerald-700">Siapa saja (Anyone)</strong> <span className="text-slate-400">— wajib agar field user bisa CRUD tanpa login</span></li>
                        </ul>
                      </li>
                      <li>Klik <strong>Terapkan</strong>, izinkan akses Google jika diminta, lalu salin URL Webhook berakhiran <code className="bg-slate-200 px-1 rounded font-mono font-bold text-[#00204A]">/exec</code>.</li>
                    </ol>
                  </div>

                  {/* Webhook URL Input */}
                  <div className="p-3 bg-white border border-teal-300 rounded-xl space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-[#00204A] block">
                        {language === 'zh' ? '步骤 2：粘贴 Web 应用 Webhook URL' : language === 'en' ? 'Step 2: Paste Web App Webhook URL' : 'Langkah 2: Tempel URL Webhook Aplikasi Web'}
                      </label>
                      {webhookUrl && (
                        <div className="flex items-center gap-1.5">
                          {getResolvedWebhookEndpoint().isCanonical ? (
                            <span className="text-[10px] font-bold text-teal-800 bg-teal-100 px-2 py-0.5 rounded-full flex items-center gap-1" title="Menggunakan URL Webhook Kanonikal Bawaan (Aktif Selamanya)">
                              <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
                              <span>{language === 'zh' ? '默认标准地址已启用' : language === 'en' ? 'Canonical Default Active' : 'Kanonikal Bawaan Aktif'}</span>
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1" title="Menggunakan URL Webhook Kustom Super Admin">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              <span>{language === 'zh' ? '自定义覆盖已启用' : language === 'en' ? 'Custom Override Active' : 'Kustom Override Aktif'}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 leading-snug">
                      💡 <strong>Catatan Update Script:</strong> Anda tidak wajib memutuskan webhook jika hanya ingin mengupdate kode. Cukup salin kode terbaru, tempel ke Apps Script Google, lalu pilih <em>Versi: Versi Baru</em> saat Menerapkan.
                    </p>

                    <input
                      type="url"
                      value={webhookInput}
                      onChange={e => setWebhookInput(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
                    />

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-[#00204A] block">
                        Secret Key (GATE_SHARED_SECRET)
                      </label>
                      <input
                        type="password"
                        value={webhookSecretInput}
                        onChange={e => setWebhookSecretInput(e.target.value)}
                        placeholder="Sama dengan Script Property GATE_SHARED_SECRET di Apps Script"
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
                      />
                      <p className="text-[10px] text-slate-500 leading-snug">
                        Wajib sama persis dengan <strong>GATE_SHARED_SECRET</strong> di Apps Script (Project Settings → Script Properties). Tanpa ini, semua aksi tulis ditolak webhook.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      <button
                        type="button"
                        onClick={handleTestWebhookOnly}
                        disabled={isTestingWebhook || !webhookInput.trim()}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg border border-slate-300 flex items-center gap-1.5 transition disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 text-teal-600 ${isTestingWebhook ? 'animate-spin' : ''}`} />
                        <span>
                          {isTestingWebhook
                            ? (language === 'zh' ? '测试中...' : language === 'en' ? 'Testing...' : 'Menguji...')
                            : (language === 'zh' ? '测试连接' : language === 'en' ? 'Test Connection' : 'Uji Koneksi')}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveWebhook}
                        disabled={isTestingWebhook || !webhookInput.trim()}
                        className="btn-tactile flex-1 py-1.5 px-3 bg-[#0F9E8E] hover:bg-[#0C8678] text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50 min-w-[160px]"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>
                          {language === 'zh'
                            ? '保存并应用到所有账户'
                            : language === 'en'
                              ? 'Save & Apply to All Accounts'
                              : 'Simpan & Terapkan ke Seluruh Akun'}
                        </span>
                      </button>
                      {webhookUrl && (
                        <button
                          type="button"
                          onClick={handleDisconnectWebhook}
                          className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg border border-rose-200 flex items-center gap-1.5 transition"
                          title="Hapus konfigurasi webhook saat ini"
                        >
                          <Unlink className="w-3.5 h-3.5 text-rose-600" />
                          <span>{language === 'zh' ? '断开 Webhook' : language === 'en' ? 'Disconnect Webhook' : 'Putuskan Webhook'}</span>
                        </button>
                      )}
                    </div>
                  </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGoogleConnectModal(false)}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200 transition"
              >
                {t.closeBtn}
              </button>
            </div>
            </AnimatedModalCard>
          </AnimatedModalBackdrop>
        )}
      </AnimatePresence>

      {/* EDIT TRANSACTION MODAL (lazy-loaded on demand) */}
      <AnimatePresence>
        {editingTx && canUserEditTransaction(user, editingTx) && (
          <Suspense key={`edit-tx-${editingTx.txId}`} fallback={<ViewSkeleton variant="modal" />}>
            <EditTransactionModal
              tx={editingTx}
              onClose={() => setEditingTx(null)}
              onSave={handleSaveEditTransaction}
            />
          </Suspense>
        )}
      </AnimatePresence>

      {/* DELETE TRANSACTION CONFIRMATION MODAL */}
      <AnimatePresence>
        {deletingTx && (
          <DeleteConfirmationModal
            key={`delete-tx-${deletingTx.txId}`}
            tx={deletingTx}
            onClose={() => setDeletingTx(null)}
            onConfirm={handleConfirmDeleteTransaction}
          />
        )}
      </AnimatePresence>

      {/* FEISHU / INTERNAL EMAIL QUICK ACTION DEEP-LINK MODAL */}
      <AnimatePresence>
        {feishuQuickAction && (
          <AnimatedModalBackdrop
            key="feishu-quick-action-modal"
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <AnimatedModalCard className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="bg-[#00204A] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-teal-300 block">
                  {t.feishuQuickModalBadge}
                </span>
                <h3 className="text-sm font-bold mt-0.5">
                  {feishuQuickAction.action === 'approve'
                    ? t.feishuQuickApproveNowBtn
                    : feishuQuickAction.action === 'reject'
                      ? t.feishuQuickConfirmRejectBtn
                      : t.detailModalTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={clearFeishuQuickActionFromUrl}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {!feishuQuickTargetTx ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-2">
                  <p className="font-semibold text-[#00204A]">
                    <span className="font-mono">{feishuQuickAction.voucherNo || feishuQuickAction.txId}</span>...
                  </p>
                  <button
                    type="button"
                    onClick={handleQuickSyncFromGoogleSheets}
                    className="px-3.5 py-2 rounded-lg bg-[#00204A] text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${inspecting ? 'animate-spin' : ''}`} />
                    <span>{t.syncBtn}</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t.colVoucher}</span>
                      <span className="font-mono font-bold text-[#00204A]">{feishuQuickTargetTx.voucherNo}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t.projectCode} & {t.colDate}</span>
                      <span className="font-semibold text-slate-800">
                        {feishuQuickTargetTx.projectCode} · {feishuQuickTargetTx.txDate}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t.colAmount}</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-[#00A859]">
                        {formatRupiah(Number(feishuQuickTargetTx.paidIdr || feishuQuickTargetTx.receivedIdr || 0))}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t.pic} / {t.dept}</span>
                      <span className="font-medium text-slate-800">
                        {feishuQuickTargetTx.pic || feishuQuickTargetTx.createdBy || '-'} ({feishuQuickTargetTx.dept || '-'})
                      </span>
                    </div>
                    <div className="pt-2 border-t border-slate-200">
                      <span className="text-slate-500 block mb-0.5">{t.description}</span>
                      <p className="font-medium text-slate-900">{feishuQuickTargetTx.description}</p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                      <span className="text-slate-500">{t.colStatus}</span>
                      <span className="font-mono font-bold text-[#002B7F]">{feishuQuickTargetTx.status}</span>
                    </div>
                  </div>

                  {feishuQuickAction.action === 'reject' && canUserApproveTx(feishuQuickTargetTx) && (
                    <div>
                      <label className="block text-xs font-bold text-rose-800 mb-1.5">
                        {t.rejectReasonLabel} *
                      </label>
                      <textarea
                        rows={3}
                        value={feishuQuickRejectReason}
                        onChange={e => setFeishuQuickRejectReason(e.target.value)}
                        placeholder={t.rejectReasonPlaceholder}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-rose-300 focus:border-rose-600 outline-none"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const target = feishuQuickTargetTx;
                        clearFeishuQuickActionFromUrl();
                        setSelectedTx(target);
                      }}
                      className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                    >
                      {t.feishuQuickViewNotaBtn}
                    </button>

                    {canUserApproveTx(feishuQuickTargetTx) ? (
                      <div className="flex items-center gap-2">
                        {feishuQuickAction.action !== 'reject' && (
                          <button
                            type="button"
                            onClick={() =>
                              setFeishuQuickAction({
                                ...feishuQuickAction,
                                action: 'reject'
                              })
                            }
                            className="px-3.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold"
                          >
                            {t.rejectBtn}
                          </button>
                        )}
                        {feishuQuickAction.action === 'reject' ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (!feishuQuickRejectReason.trim()) {
                                showToast(t.rejectReasonLabel, 'err');
                                return;
                              }
                              handleReject(feishuQuickTargetTx.txId, feishuQuickRejectReason.trim());
                              clearFeishuQuickActionFromUrl();
                            }}
                            className="btn-tactile px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>{t.feishuQuickConfirmRejectBtn}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              const id = feishuQuickTargetTx.txId;
                              clearFeishuQuickActionFromUrl();
                              await handleApprove(id);
                            }}
                            className="btn-tactile px-4 py-2 rounded-lg bg-[#00A859] hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                          >
                            <CheckCircle className="w-4 h-4" />
                            <span>{t.feishuQuickApproveNowBtn}</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-500 font-medium">
                        {t('feishuQuickAlreadyProcessed', { status: feishuQuickTargetTx.status || '-' })}
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
            </AnimatedModalCard>
          </AnimatedModalBackdrop>
        )}
      </AnimatePresence>

      {/* PWA Offline Connectivity & Sync Queue Indicator */}
      <OfflineIndicator pendingCount={pendingSyncCount} />

      {/* v3.14.3 P1-4: Data Freshness Indicator — notifies users when a newer
          build is deployed while their tab is still on an old bundle */}
      <VersionCheckBanner />
        {/* v3.18.0 P2 — PWA install hint, authenticated view (same dismissible hint). */}
        <PwaInstallHint />
    </div>
  );
}
