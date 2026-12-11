import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  MessageSquare,
  Send,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Unlock,
  Building,
  TrendingDown,
  TrendingUp,
  DollarSign,
  PieChart,
  CheckCircle,
  Clock,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Bot,
  User,
  HelpCircle,
  ChevronRight,
  Filter,
  Check,
  Layers,
  Copy,
  Info,
  Calendar,
  X
} from 'lucide-react';
import { Transaction, UserProfile } from '../types';
import { useLanguage } from '../utils/i18n';
import { formatRupiah, parseCurrency } from '../utils/formatters';
import { isDemoViewerMaskActive } from '../utils/demoViewerMask';
import { normalizeToStandardCategory, CATEGORIES } from '../services/coaEngine';
// v3.15.7 FIX-2: single source of truth for department-name normalization
// (same one App.tsx's main-dashboard filter chain uses).
import { normalizeDepartmentName } from '../services/cashOnHandService';

interface SummaryInquiryViewProps {
  transactions: Transaction[];
  currentUser: UserProfile;
  onSwitchUser?: (user: UserProfile) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  isRestricted?: boolean;
  departmentScope?: string;
}

// Known departments in Geotekindo projects
const KNOWN_DEPTS = [
  {
    name: 'PURCHASING',
    aliases: ['purchasing', 'procurement', 'pengadaan', 'logistik', 'logistic', 'gudang', 'beli']
  },
  {
    name: 'SITE OPERATIONS',
    aliases: ['site operations', 'operations', 'operasional', 'operasi', 'site ops', 'lapangan', 'alat berat', 'workshop', 'plant']
  },
  {
    name: 'COMMERCIAL ENGINEERING',
    aliases: ['commercial engineering', 'engineering', 'eng', 'teknik', 'komersial', 'survey', 'estimator']
  },
  {
    name: 'FINANCE & ACCOUNTING',
    aliases: ['finance & accounting', 'finance', 'accounting', 'keuangan', 'akuntansi', 'pajak', 'kasir']
  },
  {
    name: 'PROJECT MANAGEMENT',
    aliases: ['project management', 'manajemen proyek', 'pm office', 'direksi kit']
  },
  {
    name: 'SHE',
    aliases: ['she', 'hse', 'safety', 'k3', 'lingkungan', 'kesehatan']
  },
  {
    name: 'HRD',
    aliases: ['hrd', 'hr', 'personalia', 'ga', 'general affairs']
  }
];

// ---------------------------------------------------------------------------
// v3.15.7 FIX-2 — department access control mirrored 1:1 from App.tsx.
// This component receives `mainTx` (already filtered by App.tsx), but it must
// also stand correct on its own (defense in depth — QA boundary comment
// 7699042398646651908) and use the EXACT same predicates, so its numbers can
// never diverge from the main dashboard. The previous dual includes() fuzzy
// match was a substring leak ("DRIVER" matched "PROJECT DIRECTOR DRIVER"),
// and the old PM/SM/accountant role heuristic restricted OPERATOR here while
// the main dashboard showed every department.
// ---------------------------------------------------------------------------

// Mirrors App.tsx matchDepartment — punctuation-tolerant EQUALITY, never
// substring matching.
const matchDepartment = (txDept?: string, userDept?: string): boolean => {
  if (!userDept || !userDept.trim()) return false;
  const u = userDept.trim().toLowerCase();
  if (u === 'all' || u === '*' || u === 'semua' || u === 'semua departemen') return true;
  if (!txDept || !txDept.trim()) return false;
  return normalizeDepartmentName(txDept) === normalizeDepartmentName(userDept);
};

// Mirrors App.tsx isGeneralProjectTopUpInflow — general project/finance IN
// (Uang Masuk / Top-Up) transactions, kept visible to MAKER so Uang Masuk &
// Saldo Kas always read after login.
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

/**
 * The exact App.tsx mainTx department access predicate: non-MAKER roles get
 * full access (App.tsx: "Department restriction logic strictly applies to
 * role MAKER only"); MAKER gets own department (normalized strict equality)
 * + PIC/createdBy ownership path + general project top-up IN exemption.
 * Exported so the regression suite (scripts/verify-dana-masuk-fix.ts section
 * [9]) exercises this real code path, not a copy.
 */
export function filterSummaryPermittedTransactions(
  transactions: Transaction[],
  user: Pick<UserProfile, 'role' | 'department' | 'name' | 'email'>
): Transaction[] {
  if (user.role !== 'MAKER') {
    return transactions;
  }
  return transactions.filter(tx => {
    const isMyTransaction =
      (tx.pic && user.name && tx.pic.trim().toUpperCase() === user.name.trim().toUpperCase()) ||
      (tx.createdBy && user.email && tx.createdBy.trim().toLowerCase() === user.email.trim().toLowerCase());
    return (
      isMyTransaction ||
      matchDepartment(tx.dept, user.department) ||
      isGeneralProjectTopUpInflow(tx)
    );
  });
}

export const SummaryInquiryView: React.FC<SummaryInquiryViewProps> = ({
  transactions,
  currentUser,
  onSwitchUser
}) => {
  const { t, language } = useLanguage();
  const [inputQuery, setInputQuery] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showMobileStats, setShowMobileStats] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Filter state for Project and Date Range
  const [selectedProject, setSelectedProject] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'this_month' | 'last_month' | 'last_30_days'>('all');
  const [showCategoryPanel, setShowCategoryPanel] = useState<boolean>(false);

  // Extract all available project codes dynamically from transactions
  const availableProjects = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach(t => {
      const p = (t.projectCode || '').trim().toUpperCase();
      if (p) set.add(p);
    });
    if (set.size === 0) {
      set.add('26IN04');
      set.add('22IN06');
    }
    return Array.from(set).sort();
  }, [transactions]);

  // Date preset helper with local timezone YYYY-MM-DD
  const applyDatePreset = (preset: 'all' | 'today' | 'this_month' | 'last_month' | 'last_30_days') => {
    setDatePreset(preset);
    const now = new Date();
    const formatYmd = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'today') {
      const todayStr = formatYmd(now);
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === 'this_month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setStartDate(formatYmd(start));
      setEndDate(formatYmd(end));
    } else if (preset === 'last_month') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      setStartDate(formatYmd(start));
      setEndDate(formatYmd(end));
    } else if (preset === 'last_30_days') {
      const start = new Date();
      start.setDate(now.getDate() - 30);
      setStartDate(formatYmd(start));
      setEndDate(formatYmd(now));
    }
  };

  // v3.15.7 FIX-2: role gate mirrored 1:1 from App.tsx — "Department
  // restriction logic strictly applies to role MAKER only. OPERATOR, ADMIN,
  // and other management roles can view all departments without filter."
  // (The old PM/SM/accountant heuristic wrongly restricted OPERATOR here
  // while the main dashboard showed every department — QA boundary #3.)
  const hasFullDeptAccess = useMemo(() => {
    return currentUser.role !== 'MAKER';
  }, [currentUser.role]);

  // Filter transactions permitted for the current user.
  // v3.15.7 FIX-2: replaces the dual includes() fuzzy match (substring leak:
  // "DRIVER" matched "PROJECT DIRECTOR DRIVER") with the exact App.tsx MAKER
  // predicate — normalized strict department equality + PIC/createdBy
  // ownership + general project top-up IN exemption — so Summary numbers can
  // never diverge from the main dashboard.
  const permittedTransactions = useMemo(
    () => filterSummaryPermittedTransactions(transactions, currentUser),
    [transactions, currentUser]
  );

  // Apply project and date filter on top of permitted transactions
  const filteredTransactions = useMemo(() => {
    return permittedTransactions.filter(tx => {
      if (tx.status === 'DELETED') return false;
      if (selectedProject !== 'ALL') {
        const pCode = (tx.projectCode || '').trim().toUpperCase();
        if (pCode !== selectedProject) return false;
      }
      if (startDate && tx.txDate && tx.txDate < startDate) {
        return false;
      }
      if (endDate && tx.txDate && tx.txDate > endDate) {
        return false;
      }
      return true;
    });
  }, [permittedTransactions, selectedProject, startDate, endDate]);

  const isFiltered = selectedProject !== 'ALL' || Boolean(startDate) || Boolean(endDate);

  // Real-time statistics computed strictly from filtered transactions
  const stats = useMemo(() => {
    const list = filteredTransactions;
    const totalInflow = list
      .filter(t => t.flow === 'IN' || t.type === 'TOPUP')
      .reduce((acc, t) => acc + (parseCurrency(t.receivedIdr) || 0), 0);
    const totalExpenses = list
      .filter(t => t.flow === 'OUT' || (parseCurrency(t.paidIdr) > 0 && t.type !== 'TOPUP'))
      .reduce((acc, t) => acc + (parseCurrency(t.paidIdr) || 0), 0);
    const balance = totalInflow - totalExpenses;

    const approvedCount = list.filter(t => t.status === 'APPROVED' || t.status === 'REIMBURSED').length;
    const pendingSmCount = list.filter(t => t.status === 'PENDING_SM').length;
    const pendingPmCount = list.filter(t => t.status === 'PENDING_PM').length;
    const rejectedCount = list.filter(t => t.status === 'REJECT_SM' || t.status === 'REJECT_PM').length;

    // Category breakdown: Pre-initialize all 9 standard categories with 0
    const categoryMap: Record<string, { amount: number; count: number }> = {};
    CATEGORIES.forEach(cat => {
      categoryMap[cat] = { amount: 0, count: 0 };
    });

    list.filter(t => (parseCurrency(t.paidIdr) || 0) > 0 && t.flow !== 'IN' && t.type !== 'TOPUP').forEach(t => {
      const cat = normalizeToStandardCategory(t.simplifiedCategory, t.description, t.costCode);
      if (!categoryMap[cat]) categoryMap[cat] = { amount: 0, count: 0 };
      categoryMap[cat].amount += parseCurrency(t.paidIdr);
      categoryMap[cat].count += 1;
    });

    // Department breakdown (only meaningful for full access or own dept)
    const deptMap: Record<string, { amount: number; count: number; inCount: number }> = {};
    list.forEach(t => {
      const d = (t.dept || 'UNKNOWN').toUpperCase();
      if (!deptMap[d]) deptMap[d] = { amount: 0, count: 0, inCount: 0 };
      const paid = parseCurrency(t.paidIdr);
      const received = parseCurrency(t.receivedIdr);
      if (paid > 0) {
        deptMap[d].amount += paid;
        deptMap[d].count += 1;
      }
      if (received > 0) {
        deptMap[d].inCount += 1;
      }
    });

    // Top vendors
    const vendorMap: Record<string, number> = {};
    list.filter(t => (parseCurrency(t.paidIdr) || 0) > 0 && t.flow !== 'IN' && t.type !== 'TOPUP').forEach(t => {
      const v = (t.vendor || 'Unknown Vendor').trim();
      vendorMap[v] = (vendorMap[v] || 0) + parseCurrency(t.paidIdr);
    });
    const topVendors = Object.entries(vendorMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return {
      totalCount: list.length,
      totalInflow,
      totalExpenses,
      balance,
      approvedCount,
      pendingSmCount,
      pendingPmCount,
      rejectedCount,
      categoryMap,
      deptMap,
      topVendors
    };
  }, [filteredTransactions]);

  // Initialize welcome message when user changes
  useEffect(() => {
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    let welcomeText = '';

    if (hasFullDeptAccess) {
      welcomeText = `**Ringkasan Kas Konsolidasi:**\n` +
        `- **Masuk:** ${formatRupiah(stats.totalInflow)}\n` +
        `- **Pengeluaran:** ${formatRupiah(stats.totalExpenses)}\n` +
        `- **Saldo:** ${formatRupiah(stats.balance)}\n` +
        `- **Menunggu:** ${stats.pendingSmCount} (Site Manager) · ${stats.pendingPmCount} (Project Manager)`;
    } else {
      welcomeText = `**Ringkasan ${currentUser.department}:**\n` +
        `- **Pengeluaran:** ${formatRupiah(stats.totalExpenses)}\n` +
        `- **Transaksi:** ${stats.totalCount} voucher (${stats.approvedCount} disetujui, ${stats.pendingSmCount + stats.pendingPmCount} menunggu)`;
    }

    setMessages([
      {
        id: 'welcome-msg',
        sender: 'assistant',
        text: welcomeText,
        timestamp: timeStr,
        departmentScope: hasFullDeptAccess ? 'ALL_DEPTS' : currentUser.department
      }
    ]);
  }, [currentUser, hasFullDeptAccess, stats.totalInflow, stats.totalExpenses, stats.balance, stats.pendingSmCount, stats.pendingPmCount, stats.approvedCount, stats.totalCount, currentUser.department, currentUser.name, currentUser.role]);

  // Scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isProcessing]);

  // Check if a query from a restricted user is asking about OTHER departments
  const detectCrossDepartmentRestriction = (query: string): { restricted: boolean; targetDept?: string; isAllDepts?: boolean } => {
    if (hasFullDeptAccess) {
      return { restricted: false };
    }

    const lowerQuery = query.toLowerCase();
    const myDept = currentUser.department.toLowerCase();

    // Check for "seluruh departemen", "semua departemen", "all departments", "cross-department", "antar departemen"
    const allDeptsKeywords = [
      'seluruh departemen',
      'semua departemen',
      'all department',
      'all departments',
      'all depts',
      'every department',
      'cross-department',
      'cross department',
      'other department',
      'other departments',
      'across departments',
      'company-wide',
      'seluruh divisi',
      'semua divisi',
      'all divisions',
      'antar departemen',
      'departemen lain',
      'divisi lain',
      'departemen apa yang',
      'perbandingan departemen',
      'banding departemen',
      'tiap departemen',
      'masing-masing departemen',
      'total semua',
      'total all'
    ];

    for (const kw of allDeptsKeywords) {
      if (lowerQuery.includes(kw)) {
        return { restricted: true, isAllDepts: true };
      }
    }

    // Check if user specifically mentions other known departments
    for (const d of KNOWN_DEPTS) {
      // If it's my own department, it's allowed!
      if (myDept.includes(d.name.toLowerCase()) || d.name.toLowerCase().includes(myDept)) {
        continue;
      }

      // Check if query contains aliases of this other department
      for (const alias of d.aliases) {
        // Use word boundary check
        const regex = new RegExp(`\\b${alias}\\b`, 'i');
        if (regex.test(lowerQuery)) {
          return { restricted: true, targetDept: d.name };
        }
      }
    }

    return { restricted: false };
  };

  // Generate answer based on query
  const processQuery = (query: string) => {
    const q = query.trim();
    if (!q) return;

    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: q,
      timestamp: timeStr
    };

    setMessages(prev => [...prev, userMsg]);
    setInputQuery('');
    setIsProcessing(true);

    setTimeout(() => {
      // 1. Check for cross-department restriction
      const restrictionCheck = detectCrossDepartmentRestriction(q);

      if (restrictionCheck.restricted) {
        let restrictedResponse = '';
        if (restrictionCheck.isAllDepts) {
          restrictedResponse =
            `🔒 **Restricted View (Akses Terbatas)**\n\n` +
            `Permintaan data ringkasan **seluruh departemen** dibatasi untuk profil Anda.\n\n` +
            `• **Departemen Anda:** ${currentUser.department}\n` +
            `• **Role Anda:** ${currentUser.role.replace(/_/g, ' ')}\n` +
            `• **Kebijakan Akses:** Hanya **Project Manager**, **Site Manager**, dan **Accountant / Accounting** yang memiliki hak akses untuk menanyakan data departemen lain atau seluruh departemen.\n` +
            `• **Ketentuan Role Lain:** Pengguna role lainnya hanya dapat melihat total pengeluaran mereka pada **Dashboard**.\n\n` +
            `📩 **Silakan hubungi Administrator untuk meminta izin lebih tinggi (*higher permissions*).**\n` +
            `💡 Anda dapat menanyakan data pengeluaran dan status voucher untuk departemen Anda (**${currentUser.department}**).`;
        } else {
          restrictedResponse =
            `🔒 **Restricted View (Akses Terbatas)**\n\n` +
            `Anda tidak memiliki izin untuk menanyakan data departemen **${restrictionCheck.targetDept}**.\n\n` +
            `• **Departemen Anda:** ${currentUser.department}\n` +
            `• **Departemen yang Diminta:** ${restrictionCheck.targetDept}\n` +
            `• **Kebijakan Akses:** Hanya **Project Manager**, **Site Manager**, dan **Accountant / Accounting** yang memiliki hak akses ke departemen ini. Role lainnya hanya dapat melihat total pengeluaran pada **Dashboard**.\n\n` +
            `📩 **Silakan hubungi Administrator untuk meminta izin lebih tinggi (*higher permissions*).**\n` +
            `💡 Anda dapat menanyakan data untuk departemen Anda sendiri (**${currentUser.department}**).`;
        }

        setMessages(prev => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            sender: 'assistant',
            text: restrictedResponse,
            timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            isRestricted: true
          }
        ]);
        setIsProcessing(false);
        return;
      }

      // 2. Answer queries within allowed scope
      const lower = q.toLowerCase();
      let answer = '';

      // Check if query is targeting a specific category (1 to 9)
      let targetCat: string | null = null;
      if (lower.includes('kategori 1') || lower.includes('pos 1') || lower.includes('materials') || lower.includes('material') || lower.includes('semen') || lower.includes('pasir')) {
        targetCat = CATEGORIES[0];
      } else if (lower.includes('kategori 2') || lower.includes('pos 2') || lower.includes('alat berat') || lower.includes('heavy machinery') || lower.includes('excavator') || lower.includes('sparepart')) {
        targetCat = CATEGORIES[1];
      } else if (lower.includes('kategori 3') || lower.includes('pos 3') || lower.includes('fuel') || lower.includes('lubricant') || lower.includes('solar') || lower.includes('bbm genset') || lower.includes('oli')) {
        targetCat = CATEGORIES[2];
      } else if (lower.includes('kategori 4') || lower.includes('pos 4') || lower.includes('meal') || lower.includes('meals') || lower.includes('staff welfare') || lower.includes('welfare') || lower.includes('makan') || lower.includes('catering') || lower.includes('konsumsi')) {
        targetCat = CATEGORIES[3];
      } else if (lower.includes('kategori 5') || lower.includes('pos 5') || lower.includes('vehicle') || lower.includes('kendaraan') || lower.includes('mobil') || lower.includes('tol') || lower.includes('parkir') || lower.includes('bensin')) {
        targetCat = CATEGORIES[4];
      } else if (lower.includes('kategori 6') || lower.includes('pos 6') || lower.includes('ppe') || lower.includes('apd') || lower.includes('safety') || lower.includes('helm') || lower.includes('hand tool')) {
        targetCat = CATEGORIES[5];
      } else if (lower.includes('kategori 7') || lower.includes('pos 7') || lower.includes('office') || lower.includes('kantor') || lower.includes('atk') || lower.includes('internet') || lower.includes('wifi') || lower.includes('listrik') || lower.includes('pln')) {
        targetCat = CATEGORIES[6];
      } else if (lower.includes('kategori 8') || lower.includes('pos 8') || lower.includes('subcon') || lower.includes('subkontraktor') || lower.includes('testing') || lower.includes('sondir') || lower.includes('boring')) {
        targetCat = CATEGORIES[7];
      } else if (lower.includes('kategori 9') || lower.includes('pos 9') || lower.includes('permit') || lower.includes('pajak') || lower.includes('bank') || lower.includes('materai') || lower.includes('retribusi')) {
        targetCat = CATEGORIES[8];
      }

      // Check if query is targeting a specific real transaction or description
      const quoteMatch = q.match(/["“']([^"”']+)["”']/);
      let searchKeyword = quoteMatch ? quoteMatch[1].trim() : '';

      if (!searchKeyword) {
        const colonSplit = q.split(':');
        if (colonSplit.length > 1 && (lower.includes('details') || lower.includes('audit') || lower.includes('breakdown') || lower.includes('rincian'))) {
          searchKeyword = colonSplit[1].replace(/["“']/g, '').trim();
        }
      }

      let matchingTxs: Transaction[] = [];
      if (searchKeyword && searchKeyword.length >= 3) {
        const kw = searchKeyword.toLowerCase();
        matchingTxs = filteredTransactions.filter(t =>
          (t.description || '').toLowerCase().includes(kw) ||
          (t.vendor || '').toLowerCase().includes(kw) ||
          (t.costCode || '').toLowerCase().includes(kw) ||
          (t.voucherNo || '').toLowerCase().includes(kw)
        );
      }

      if (targetCat && !searchKeyword) {
        // Targeted Specific Category Audit
        const catNum = targetCat.charAt(0);
        const catMatchingTxs = filteredTransactions.filter(t => {
          if (t.status === 'DELETED') return false;
          const norm = normalizeToStandardCategory(t.simplifiedCategory, t.description, t.costCode);
          return norm === targetCat || norm.startsWith(catNum + '.') || (t.simplifiedCategory && t.simplifiedCategory.startsWith(catNum + '.'));
        });
        const catSum = catMatchingTxs.reduce((s, t) => s + (parseCurrency(t.paidIdr) || 0), 0);
        const scopeTitle = hasFullDeptAccess ? 'All Departments' : `${currentUser.department} Department`;
        const filterTitle = [
          selectedProject !== 'ALL' ? `Proyek: ${selectedProject}` : 'Semua Proyek',
          startDate || endDate ? `Periode: ${startDate || 'Awal'} s/d ${endDate || 'Sekarang'}` : 'Semua Waktu'
        ].join(' • ');

        answer = `📑 **Audit Rincian Kategori: ${targetCat}**\n` +
          `*(${scopeTitle} • ${filterTitle})*\n\n` +
          `Total pengeluaran tercatat: **${formatRupiah(catSum)}** (${catMatchingTxs.length} voucher).\n\n`;

        if (catMatchingTxs.length === 0) {
          answer += `⚪ *Belum ada transaksi pengeluaran kas kecil yang tercatat untuk kategori ini pada filter aktif (${formatRupiah(0)}).*`;
        } else {
          answer += `| No | Tanggal | No Voucher | Rekanan / Payee | Deskripsi Riil | Nominal (IDR) | Status |\n` +
            `|:---|:---|:---|:---|:---|:---|:---|\n`;

          catMatchingTxs.forEach((t, idx) => {
            const statusBadge =
              t.status === 'APPROVED'
                ? '✅ APPROVED'
                : t.status === 'PENDING_SM'
                ? '🟡 PENDING SITE MANAGER'
                : t.status === 'PENDING_PM'
                ? '🟠 PENDING PROJECT MANAGER'
                : t.status;
            answer += `| ${idx + 1} | ${t.txDate || '-'} | **${t.voucherNo || t.txId}** | ${t.vendor || '-'} | ${t.description} | ${formatRupiah(t.paidIdr)} | ${statusBadge} |\n`;
          });
        }
      } else if (matchingTxs.length > 0) {
        const totalMatched = matchingTxs.reduce((sum, t) => sum + (parseCurrency(t.paidIdr) || 0), 0);
        const scopeTitle = hasFullDeptAccess ? 'All Departments' : `${currentUser.department} Department`;
        answer = `🔎 **Real Transaction Details & Voucher Audit Record:**\n\n` +
          `Found **${matchingTxs.length} transaction(s)** matching *"**${searchKeyword}**"* (${scopeTitle}):\n\n` +
          `| No | Date | Voucher No | Payee / Vendor | Real Description | Amount (IDR) | Status |\n` +
          `|:---|:---|:---|:---|:---|:---|:---|\n`;

        matchingTxs.slice(0, 10).forEach((t, idx) => {
          const statusBadge =
            t.status === 'APPROVED'
              ? '✅ APPROVED'
              : t.status === 'PENDING_SM'
              ? '🟡 PENDING SITE MANAGER'
              : t.status === 'PENDING_PM'
              ? '🟠 PENDING PROJECT MANAGER'
              : t.status;
          answer += `| ${idx + 1} | ${t.txDate || '-'} | **${t.voucherNo || t.txId}** | ${t.vendor || '-'} | ${t.description} | ${formatRupiah(t.paidIdr)} | ${statusBadge} |\n`;
        });

        if (matchingTxs.length > 10) {
          answer += `\n*... and ${matchingTxs.length - 10} more matching vouchers.*`;
        }

        answer += `\n\n💰 **Total Verified Expenditure:** **${formatRupiah(totalMatched)}**\n` +
          `📑 **Cost Code / COA:** ${matchingTxs[0].costCode || 'Standard Project Cost'}\n` +
          `👤 **Received By (PIC):** ${matchingTxs[0].pic || '-'}`;
      } else {
        // Check query intents in English and Indonesian
        const isAskingTotalOrSummary =
          lower.includes('summary') ||
          lower.includes('overview') ||
          lower.includes('total expense') ||
          lower.includes('total spending') ||
          lower.includes('expenditure') ||
          lower.includes('ringkasan') ||
          lower.includes('total pengeluaran') ||
          lower.includes('berapa pengeluaran') ||
          lower.includes('posisi kas') ||
          lower.includes('rekap');

        const isAskingBalance =
          lower.includes('balance') ||
          lower.includes('liquidity') ||
          lower.includes('cash flow') ||
          lower.includes('remaining') ||
          lower.includes('cash') ||
          lower.includes('saldo') ||
          lower.includes('sisa') ||
          lower.includes('kas tersisa') ||
          lower.includes('dropping');

        const isAskingCategory =
          lower.includes('category') ||
          lower.includes('categories') ||
          lower.includes('breakdown') ||
          lower.includes('distribution') ||
          lower.includes('kategori') ||
          lower.includes('pos biaya') ||
          lower.includes('pos pengeluaran') ||
          lower.includes('peruntukan') ||
          lower.includes('rincian biaya');

        const isAskingApproval =
          lower.includes('approval') ||
          lower.includes('pending') ||
          lower.includes('queue') ||
          lower.includes('status') ||
          lower.includes('persetujuan') ||
          lower.includes('disetujui') ||
          lower.includes('ditolak');

        const isAskingVendors =
          lower.includes('vendor') ||
          lower.includes('vendors') ||
          lower.includes('supplier') ||
          lower.includes('suppliers') ||
          lower.includes('payee') ||
          lower.includes('toko') ||
          lower.includes('rekanan') ||
          lower.includes('terbesar') ||
          lower.includes('terbanyak') ||
          lower.includes('top 5');

        const isAskingDepartments =
          (hasFullDeptAccess &&
            (lower.includes('department') ||
              lower.includes('departments') ||
              lower.includes('cross-dept') ||
              lower.includes('departemen') ||
              lower.includes('dept') ||
              lower.includes('divisi')));

        if (isAskingDepartments) {
          // Detailed cross-department breakdown (ONLY FOR PM/SM/ADMIN)
          const deptEntries = Object.entries(stats.deptMap).sort((a, b) => b[1].amount - a[1].amount);
          answer = `🏢 **Executive Cross-Department Spending Comparison (Full PM/SM Authority):**\n\n` +
            `Total recorded expenditure across all departments is **${formatRupiah(stats.totalExpenses)}**.\n\n` +
            `| No | Department | Total Expenditure | Share (%) | Voucher Count |\n` +
            `|:---|:---|:---|:---|:---|\n`;

          deptEntries.forEach(([deptName, dData], idx) => {
            const pct = isDemoViewerMaskActive()
              ? '••'
              : stats.totalExpenses > 0
                ? ((dData.amount / stats.totalExpenses) * 100).toFixed(1)
                : '0';
            answer += `| ${idx + 1} | **${deptName}** | ${formatRupiah(dData.amount)} | ${pct}% | ${dData.count} |\n`;
          });

          const topDept = deptEntries[0];
          if (topDept) {
            answer += `\n📌 **Executive Finding:** The department with the largest expenditure is **${topDept[0]}** totaling ${formatRupiah(topDept[1].amount)}.`;
          }
        } else if (isAskingCategory) {
          const scopeTitle = hasFullDeptAccess ? 'All Departments' : `${currentUser.department} Department`;
          const filterTitle = [
            selectedProject !== 'ALL' ? `Proyek: ${selectedProject}` : 'Semua Proyek',
            startDate || endDate ? `Periode: ${startDate || 'Awal'} s/d ${endDate || 'Sekarang'}` : 'Semua Waktu'
          ].join(' • ');

          answer = `📑 **Rekapitulasi 9 Kategori Biaya Standar GEOTEKINDO:**\n` +
            `*(${scopeTitle} • ${filterTitle})*\n\n` +
            `Total pengeluaran: **${formatRupiah(stats.totalExpenses)}** across **9 Pos Biaya** (${filteredTransactions.length} voucher terfilter).\n\n` +
            `| No | Pos Kategori Biaya | Total Pengeluaran | Porsi (%) | Jml Voucher |\n` +
            `|:---|:---|:---|:---|:---|\n`;

          CATEGORIES.forEach((catName, idx) => {
            const cData = stats.categoryMap[catName] || { amount: 0, count: 0 };
            const pct = isDemoViewerMaskActive()
              ? '••'
              : stats.totalExpenses > 0
                ? ((cData.amount / stats.totalExpenses) * 100).toFixed(1)
                : '0';
            const statusIcon = cData.amount > 0 ? '🟢' : '⚪';
            answer += `| ${idx + 1} | ${statusIcon} **${catName}** | ${formatRupiah(cData.amount)} | ${pct}% | ${cData.count} tx |\n`;
          });

          const activeCatEntries = Object.entries(stats.categoryMap).filter(([_, d]) => d.amount > 0).sort((a, b) => b[1].amount - a[1].amount);
          if (activeCatEntries.length > 0) {
            answer += `\n💡 **Pos Biaya Terbesar:** **${activeCatEntries[0][0]}** senilai ${formatRupiah(activeCatEntries[0][1].amount)} (${activeCatEntries[0][1].count} transaksi).`;
          }
        } else if (isAskingApproval) {
          const scopeTitle = hasFullDeptAccess ? 'All Departments' : `${currentUser.department} Department`;
          answer = `⏳ **Voucher Approval Status & Audit Queue (${scopeTitle}):**\n\n` +
            `- ✅ **Approved:** ${stats.approvedCount} vouchers\n` +
            `- 🟡 **Pending Site Manager:** ${stats.pendingSmCount} vouchers\n` +
            `- 🟠 **Pending Project Manager:** ${stats.pendingPmCount} vouchers\n` +
            `- ❌ **Rejected / Under Revision:** ${stats.rejectedCount} vouchers\n\n`;

          const pendingList = filteredTransactions.filter(t => t.status === 'PENDING_SM' || t.status === 'PENDING_PM').slice(0, 5);
          if (pendingList.length > 0) {
            answer += `📋 **Recent Pending Vouchers:**\n`;
            pendingList.forEach(p => {
              const roleWait = p.status === 'PENDING_SM' ? 'Site Manager' : 'Project Manager';
              answer += `- **${p.voucherNo || p.txId}**: ${formatRupiah(p.paidIdr)} - ${p.vendor} (*${p.description}*) → Awaiting **${roleWait}**\n`;
            });
          } else {
            answer += `✨ No pending vouchers currently in the approval queue.`;
          }
        } else if (isAskingVendors) {
          const scopeTitle = hasFullDeptAccess ? 'All Departments' : `${currentUser.department} Department`;
          answer = `🏆 **Top 5 Payees & Suppliers by Payment Volume (${scopeTitle}):**\n\n` +
            `| Rank | Vendor / Payee Name | Total Paid (IDR) |\n` +
            `|:---|:---|:---|\n`;

          stats.topVendors.forEach(([vName, vAmt], idx) => {
            answer += `| #${idx + 1} | **${vName}** | ${formatRupiah(vAmt)} |\n`;
          });

          if (stats.topVendors.length > 0) {
            answer += `\n📌 **Key Supplier:** **${stats.topVendors[0][0]}** leads with cumulative disbursements of ${formatRupiah(stats.topVendors[0][1])}.`;
          }
        } else if (isAskingBalance) {
          if (hasFullDeptAccess) {
            answer = `💰 **Project Cash Position & Liquidity (HO Jakarta Dropping):**\n\n` +
              `- **Total Cash Dropping (Inflow):** ${formatRupiah(stats.totalInflow)}\n` +
              `- **Total Realized Disbursements (Outflow):** ${formatRupiah(stats.totalExpenses)}\n` +
              `- **Current Available Cash Balance:** **${formatRupiah(stats.balance)}**\n\n` +
              `Liquidity Status: ${stats.balance > 5000000 ? '🟢 **SAFE** (Adequate site liquidity)' : stats.balance >= 0 ? '🟡 **WARNING** (Replenishment request recommended)' : '🔴 **CRITICAL** (Petty cash deficit)'}`;
          } else {
            answer = `💰 **Expenditure Summary for ${currentUser.department} Department:**\n\n` +
              `- **Total Realized Spending:** ${formatRupiah(stats.totalExpenses)}\n` +
              `- **Total Vouchers Processed:** ${stats.totalCount} transactions\n` +
              `- **Approved Vouchers:** ${stats.approvedCount} transactions\n\n` +
              `*Note: Master project consolidated cash balances are administered by HO Finance, Site Manager, and Project Manager.*`;
          }
        } else {
          // General comprehensive summary
          const scopeTitle = hasFullDeptAccess ? 'Consolidated All Departments' : `${currentUser.department} Department`;
          answer = `📊 **Financial & Cash Position Summary (${scopeTitle}):**\n\n` +
            `- **Total Verified Expenditure:** **${formatRupiah(stats.totalExpenses)}**\n` +
            (hasFullDeptAccess ? `- **Total Inflow (Cash Dropping):** ${formatRupiah(stats.totalInflow)}\n- **Remaining Liquidity Balance:** ${formatRupiah(stats.balance)}\n` : '') +
            `- **Total Transaction Vouchers:** ${stats.totalCount}\n` +
            `- **Approval Breakdown:** ${stats.approvedCount} Approved, ${stats.pendingSmCount + stats.pendingPmCount} Awaiting Review\n\n` +
            `📌 **Top Spending Categories:**\n`;

          const topCats = Object.entries(stats.categoryMap).sort((a, b) => b[1].amount - a[1].amount).slice(0, 3);
          topCats.forEach(([cat, val]) => {
            answer += `- ${cat}: ${formatRupiah(val.amount)} (${val.count} tx)\n`;
          });

          if (stats.topVendors.length > 0) {
            answer += `\n🏢 **Top Payee:** ${stats.topVendors[0][0]} (${formatRupiah(stats.topVendors[0][1])})\n`;
          }

          answer += `\n*Tip: You can query specific real descriptions (e.g., fuel, repairs, spare parts), suppliers, or approval statuses.*`;
        }
      }

      setMessages(prev => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          sender: 'assistant',
          text: answer,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          departmentScope: hasFullDeptAccess ? 'ALL_DEPTS' : currentUser.department
        }
      ]);
      setIsProcessing(false);
    }, 400);
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResetChat = () => {
    setMessages([]);
    setTimeout(() => {
      const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      setMessages([
        {
          id: 'welcome-msg-reset',
          sender: 'assistant',
          text: `Percakapan telah direset. Silakan ajukan pertanyaan summary data baru untuk ${hasFullDeptAccess ? 'seluruh departemen' : `departemen ${currentUser.department}`}.`,
          timestamp: timeStr
        }
      ]);
    }, 100);
  };

  // Quick Questions strictly in English and dynamically referencing real transaction descriptions
  const quickQuestions = useMemo(() => {
    // Extract real, distinctive descriptions from actual permitted transactions
    const realDescriptions: string[] = [];
    const seen = new Set<string>();

    for (const t of permittedTransactions) {
      const desc = (t.description || '').trim();
      // Skip empty, short, or generic topup/dropping descriptions
      if (
        desc.length >= 4 &&
        !desc.toLowerCase().startsWith('topup') &&
        !desc.toLowerCase().includes('dropping') &&
        !seen.has(desc.toLowerCase())
      ) {
        seen.add(desc.toLowerCase());
        realDescriptions.push(desc);
      }
    }

    const realDesc1 = realDescriptions[0] || 'Site Operational Equipment Fuel';
    const realDesc2 = realDescriptions[1] || 'Heavy Machinery Spare Parts & Maintenance';
    const realDesc3 = realDescriptions[2] || 'Office Supplies & Field Logistics';

    const truncate = (s: string, len = 28) => (s.length > len ? s.slice(0, len).trim() + '...' : s);

    if (hasFullDeptAccess) {
      return [
        '📑 Rekapitulasi 9 Kategori Biaya',
        '🍲 Rincian Kategori 4: Meals & Staff Welfare',
        '📊 Executive Expense Summary for All Departments',
        `🔍 Real Expense Details: "${truncate(realDesc1)}"`,
        '🏢 Cross-Department Spending Comparison',
        `📋 Voucher Cost Audit: "${truncate(realDesc2)}"`,
        '⏳ Pending Approvals Status for Site & Project Managers',
        '🏆 Top 5 Vendors & Suppliers by Payment Volume',
        '💰 Remaining Project Cash Balance & Liquidity'
      ];
    } else {
      return [
        '📑 Rekapitulasi 9 Kategori Biaya',
        '🍲 Rincian Kategori 4: Meals & Staff Welfare',
        `📊 ${currentUser.department} Department Expense Summary`,
        `🔍 Real Expense Details: "${truncate(realDesc1)}"`,
        `⏳ Pending Voucher Approvals for My Department`,
        `📋 Voucher Cost Audit: "${truncate(realDesc2)}"`,
        `🏆 Top Vendors & Suppliers for My Department`,
        `💰 Total Outflow & Budget Realization`
      ];
    }
  }, [permittedTransactions, hasFullDeptAccess, currentUser.department]);

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC]">
      {/* Top Banner: Role & Access Level Notification */}
      <div className="bg-white border-b border-slate-200 px-3 py-2 sm:px-6 sm:py-3 flex-shrink-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 sm:gap-3">
          {/* Identity & Scope Info */}
          <div className="flex items-center justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <div
                className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center flex-shrink-0 shadow-xs ${
                  hasFullDeptAccess
                    ? 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white'
                    : 'bg-gradient-to-br from-amber-500 to-indigo-600 text-white'
                }`}
              >
                {hasFullDeptAccess ? <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" /> : <Lock className="w-4 h-4 sm:w-5 sm:h-5" />}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="font-bold text-slate-800 text-xs sm:text-base truncate">
                    {t.summaryInquiryTitle}
                  </h3>
                  {hasFullDeptAccess ? (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap">
                      <ShieldCheck className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                      Full Access
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-300 whitespace-nowrap">
                      <Lock className="w-2.5 h-2.5 text-slate-500" />
                      {currentUser.department}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Mobile KPI Toggle Button */}
            <button
              onClick={() => setShowMobileStats(!showMobileStats)}
              className="sm:hidden px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-semibold flex items-center gap-1 flex-shrink-0 border border-slate-200"
              aria-label="Toggle ringkasan angka"
            >
              <span>{showMobileStats ? '▲ Tutup' : '▼ Saldo'}</span>
            </button>
          </div>
        </div>

        {/* Real-time KPI Metric Pills: Collapsible on mobile, always visible on sm+ */}
        <div className={`${showMobileStats ? 'grid' : 'hidden'} sm:grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 pt-2 sm:mt-3 sm:pt-3 border-t border-slate-100`}>
          <div className="bg-slate-50 rounded-lg p-1.5 sm:p-2 border border-slate-100">
            <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium block truncate">
              {hasFullDeptAccess ? 'Total Dropping Masuk' : 'Departemen Aktif'}
            </span>
            <span className="text-xs sm:text-sm font-bold text-emerald-700 truncate block">
              {hasFullDeptAccess ? formatRupiah(stats.totalInflow) : currentUser.department}
            </span>
          </div>
          <div className="bg-slate-50 rounded-lg p-1.5 sm:p-2 border border-slate-100">
            <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium block truncate">
              {hasFullDeptAccess ? 'Total Pengeluaran' : 'Pengeluaran Dept'}
            </span>
            <span className="text-xs sm:text-sm font-bold text-rose-700 truncate block">
              {formatRupiah(stats.totalExpenses)}
            </span>
          </div>
          <div className="bg-slate-50 rounded-lg p-1.5 sm:p-2 border border-slate-100">
            <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium block truncate">
              {hasFullDeptAccess ? 'Sisa Saldo Kas' : 'Jumlah Transaksi'}
            </span>
            <span className="text-xs sm:text-sm font-bold text-teal-700 truncate block">
              {hasFullDeptAccess ? formatRupiah(stats.balance) : `${stats.totalCount} Voucher`}
            </span>
          </div>
          <div className="bg-slate-50 rounded-lg p-1.5 sm:p-2 border border-slate-100">
            <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium block truncate">Status Approval</span>
            <span className="text-xs sm:text-sm font-bold text-amber-700 truncate block">
              {stats.pendingSmCount + stats.pendingPmCount} Menunggu
            </span>
          </div>
        </div>

        {/* Filter Toolbar: Project & Date Range */}
        <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-teal-600" />
              <span className="text-[11px] font-bold text-[#00204A]">
                Filter Proyek & Periode Tanggal
              </span>
              {isFiltered && (
                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-teal-100 text-teal-800 border border-teal-200">
                  {filteredTransactions.length} Voucher
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCategoryPanel(!showCategoryPanel)}
                className={`text-[10px] font-semibold px-2.5 py-1 rounded-lg border transition flex items-center gap-1.5 ${
                  showCategoryPanel
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 shadow-2xs'
                }`}
              >
                <PieChart className="w-3 h-3 text-teal-500" />
                <span>9 Pos Kategori Biaya</span>
                <span className="text-[9px] px-1 rounded-full bg-slate-100 text-slate-700 font-mono">
                  {Object.values(stats.categoryMap).filter(c => c.amount > 0).length}/9
                </span>
              </button>

              {isFiltered && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProject('ALL');
                    setStartDate('');
                    setEndDate('');
                    setDatePreset('all');
                  }}
                  className="text-[10px] font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1 transition px-1.5 py-0.5"
                >
                  <X className="w-3 h-3" />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            {/* Project Filter */}
            <div className="sm:col-span-4">
              <div className="relative">
                <select
                  value={selectedProject}
                  onChange={e => setSelectedProject(e.target.value)}
                  className="w-full bg-slate-50 hover:bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition"
                >
                  <option value="ALL">Semua Proyek ({permittedTransactions.length} Voucher)</option>
                  {availableProjects.map(pCode => {
                    const count = permittedTransactions.filter(t => (t.projectCode || '').trim().toUpperCase() === pCode).length;
                    return (
                      <option key={pCode} value={pCode}>
                        Proyek {pCode} ({count} Voucher)
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Date Pickers */}
            <div className="sm:col-span-8 flex items-center gap-1.5 flex-nowrap">
              <div className="relative flex-1 min-w-0">
                <input
                  type="date"
                  value={startDate}
                  onChange={e => {
                    setStartDate(e.target.value);
                    setDatePreset('all');
                  }}
                  title="Dari Tanggal"
                  placeholder="YYYY-MM-DD"
                  className="w-full bg-slate-50 hover:bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-mono text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition"
                />
              </div>
              <span className="text-[10px] text-slate-400 font-semibold px-0.5">s/d</span>
              <div className="relative flex-1 min-w-0">
                <input
                  type="date"
                  value={endDate}
                  onChange={e => {
                    setEndDate(e.target.value);
                    setDatePreset('all');
                  }}
                  title="Sampai Tanggal"
                  placeholder="YYYY-MM-DD"
                  className="w-full bg-slate-50 hover:bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-mono text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white transition"
                />
              </div>
            </div>
          </div>

          {/* Quick Date Presets */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-0.5 pb-0.5">
            <span className="text-[9px] text-slate-400 font-medium mr-1 flex-shrink-0">Preset:</span>
            {[
              { id: 'all', label: 'Semua Waktu' },
              { id: 'today', label: 'Hari Ini' },
              { id: 'this_month', label: 'Bulan Ini' },
              { id: 'last_month', label: 'Bulan Lalu' },
              { id: 'last_30_days', label: '30 Hari Terakhir' }
            ].map(p => {
              const isActive = datePreset === p.id && (p.id !== 'all' || (!startDate && !endDate));
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyDatePreset(p.id as any)}
                  className={`text-[9px] px-2 py-0.5 rounded-md font-semibold transition whitespace-nowrap flex-shrink-0 border ${
                    isActive
                      ? 'bg-[#00204A] text-white border-[#00204A]'
                      : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Collapsible 9 Pos Kategori Biaya Interactive Grid */}
          {showCategoryPanel && (
            <div className="mt-2 p-3 bg-gradient-to-br from-slate-50 to-teal-50/40 rounded-xl border border-teal-200/80 space-y-2 animate-fadeIn">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#00204A] flex items-center gap-1.5">
                  <PieChart className="w-3.5 h-3.5 text-teal-600" />
                  <span>Distribusi 9 Pos Biaya Standar GEOTEKINDO</span>
                </span>
                <span className="text-[10px] text-slate-500 font-medium">
                  Total Terfilter: <strong className="text-[#00204A] font-mono">{formatRupiah(stats.totalExpenses)}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {CATEGORIES.map(cat => {
                  const catData = stats.categoryMap[cat] || { amount: 0, count: 0 };
                  const pct = isDemoViewerMaskActive()
                    ? '••'
                    : stats.totalExpenses > 0
                      ? ((catData.amount / stats.totalExpenses) * 100).toFixed(1)
                      : '0';
                  const hasExpense = catData.amount > 0;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        processQuery(`Tampilkan rincian transaksi untuk ${cat}`);
                      }}
                      title="Klik untuk mengaudit rincian transaksi kategori ini"
                      className={`text-left p-2 rounded-lg border transition space-y-1 ${
                        hasExpense
                          ? 'bg-white hover:border-teal-500 hover:shadow-xs border-teal-200'
                          : 'bg-slate-50/80 hover:bg-white border-slate-200 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-semibold">
                        <span className={`truncate mr-1 ${hasExpense ? 'text-[#00204A]' : 'text-slate-500'}`}>
                          {cat}
                        </span>
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-slate-100 text-slate-700 flex-shrink-0">
                          {catData.count} tx
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between text-[11px] font-mono font-bold">
                        <span className={hasExpense ? 'text-teal-700' : 'text-slate-400'}>
                          {formatRupiah(catData.amount)}
                        </span>
                        <span className="text-[9px] text-slate-400 font-normal">
                          {pct}%
                        </span>
                      </div>
                      <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-teal-600 rounded-full transition-all"
                          style={{ width: `${Math.min(Number(pct), 100)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Chat Message Stream */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-3 sm:space-y-4 min-h-0">
        {messages.map(msg => {
          const isUser = msg.sender === 'user';
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2 sm:gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
            >
              {/* Avatar */}
              <div
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold ${
                  isUser
                    ? 'bg-[#00204A] text-white shadow-xs'
                    : msg.isRestricted
                    ? 'bg-rose-100 text-rose-700 border border-rose-300'
                    : 'bg-emerald-600 text-white shadow-xs'
                }`}
              >
                {isUser ? <User className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : msg.isRestricted ? <ShieldAlert className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
              </div>

              {/* Message Bubble */}
              <div
                className={`max-w-[92%] sm:max-w-[78%] rounded-2xl p-3 sm:p-4 text-xs sm:text-sm leading-relaxed relative shadow-xs break-words min-w-0 ${
                  isUser
                    ? 'bg-[#00204A] text-white rounded-tr-none'
                    : msg.isRestricted
                    ? 'bg-rose-50 border border-rose-200 text-slate-800 rounded-tl-none'
                    : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none'
                }`}
              >
                {/* Header tag */}
                <div className="flex items-center justify-between gap-2 mb-1.5 border-b pb-1 border-black/5">
                  <span className={`text-[10px] font-bold truncate ${isUser ? 'text-teal-300' : msg.isRestricted ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {isUser ? currentUser.name : msg.isRestricted ? 'SISTEM KEAMANAN GATE' : 'ASISTEN DATA SUMMARY GATE'}
                  </span>
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                    <span className={`text-[9px] ${isUser ? 'text-slate-300' : 'text-slate-400'}`}>
                      {msg.timestamp}
                    </span>
                    {!isUser && (
                      <button
                        onClick={() => handleCopy(msg.id, msg.text)}
                        title="Salin Pesan"
                        className="text-slate-400 hover:text-slate-600 transition p-0.5"
                      >
                        {copiedId === msg.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      </button>
                    )}
                  </div>
                </div>

                {/* Content formatted */}
                <div className="whitespace-pre-line space-y-2 overflow-hidden">
                  {msg.text.split('\n\n').map((paragraph, pIdx) => {
                    // Check if paragraph is a markdown table
                    if (paragraph.includes('|')) {
                      const rows = paragraph.trim().split('\n').filter(r => !r.includes(':---') && !r.includes('---'));
                      if (rows.length > 0) {
                        const headerRow = rows[0].split('|').map(c => c.trim()).filter(Boolean);
                        const bodyRows = rows.slice(1).map(r => r.split('|').map(c => c.trim()).filter(Boolean));
                        return (
                          <div key={pIdx} className="overflow-x-auto max-w-full my-2 rounded-lg border border-slate-200 -mx-1 sm:mx-0">
                            <table className="min-w-full text-left text-[11px] sm:text-xs bg-white">
                              <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                                <tr>
                                  {headerRow.map((h, hIdx) => (
                                    <th key={hIdx} className="px-2 sm:px-2.5 py-1 sm:py-1.5 whitespace-nowrap">{h}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {bodyRows.map((cols, rIdx) => (
                                  <tr key={rIdx} className="hover:bg-slate-50">
                                    {cols.map((col, cIdx) => (
                                      <td key={cIdx} className="px-2 sm:px-2.5 py-1 sm:py-1.5 whitespace-nowrap">{col.replace(/\*\*/g, '')}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        );
                      }
                    }

                    // Normal paragraph with bold highlights
                    const parts = paragraph.split(/(\*\*.*?\*\*)/g);
                    return (
                      <p key={pIdx}>
                        {parts.map((part, idx) => {
                          if (part.startsWith('**') && part.endsWith('**')) {
                            return <strong key={idx} className="font-bold text-slate-900">{part.slice(2, -2)}</strong>;
                          }
                          return part;
                        })}
                      </p>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}

        {isProcessing && (
          <div className="flex items-start gap-2 sm:gap-3">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center flex-shrink-0 text-xs">
              <Bot className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-none p-2.5 sm:p-3 shadow-xs">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                Menganalisis data transaksi &amp; memvalidasi otorisasi departemen...
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Prompts */}
      <div className="px-3 sm:px-4 py-1.5 sm:py-2 bg-slate-50 border-t border-slate-200 flex-shrink-0">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-teal-600" />
            {language === 'zh' ? '推荐快捷提问：' : language === 'en' ? 'Quick Suggestions:' : 'Quick Suggestions (Saran Cepat):'}
          </span>
          <button
            onClick={handleResetChat}
            className="text-[9px] sm:text-[10px] text-slate-400 hover:text-rose-600 transition flex items-center gap-1 font-medium"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            {language === 'zh' ? '清空' : language === 'en' ? 'Reset' : 'Reset'}
          </button>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar flex-nowrap">
          {quickQuestions.map((q, idx) => {
            const isTestPrompt = q.includes('Security Check') || q.includes('Test') || q.includes('Uji') || q.includes('Tes');
            return (
              <button
                key={idx}
                onClick={() => {
                  if (isTestPrompt) {
                    processQuery('What is the total expenditure for PURCHASING and all departments?');
                  } else {
                    processQuery(q.replace(/^[^\w]+/, ''));
                  }
                }}
                className={`text-[10px] sm:text-[11px] px-2.5 py-1 rounded-full whitespace-nowrap font-medium transition border flex items-center gap-1 shadow-2xs flex-shrink-0 ${
                  isTestPrompt
                    ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-teal-50 hover:border-teal-300 hover:text-teal-900'
                }`}
              >
                {q}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chat Input Bar */}
      <div className="p-2 sm:p-3.5 bg-white border-t border-slate-200 flex-shrink-0">
        <form
          onSubmit={e => {
            e.preventDefault();
            processQuery(inputQuery);
          }}
          className="flex items-center gap-1.5 sm:gap-2 w-full"
        >
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={inputQuery}
              onChange={e => setInputQuery(e.target.value)}
              placeholder={
                hasFullDeptAccess
                  ? 'Tanyakan ringkasan data seluruh departemen...'
                  : `Tanyakan data departemen ${currentUser.department}...`
              }
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm text-[#00204A] outline-none focus:border-[#0F9E8E] focus:bg-white focus:ring-2 focus:ring-teal-100 transition pr-8 sm:pr-10"
            />
            {inputQuery && (
              <button
                type="button"
                onClick={() => setInputQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs p-1"
                aria-label="Hapus input"
              >
                ✕
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={!inputQuery.trim() || isProcessing}
            className="bg-[#00204A] hover:bg-[#002B7F] disabled:bg-slate-300 text-white px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 sm:gap-2 transition shadow-xs flex-shrink-0"
          >
            <span className="hidden sm:inline">{language === 'zh' ? '提问' : language === 'en' ? 'Ask' : 'Tanya'}</span>
            <Send className="w-3.5 h-3.5 text-teal-300" />
          </button>
        </form>
      </div>
    </div>
  );
};
