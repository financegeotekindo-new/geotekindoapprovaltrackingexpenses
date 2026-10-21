import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export type Language = 'id' | 'en' | 'zh';

/**
 * Normalizes any role identifier (including legacy L1/SM and L2/PM codes)
 * into a proper, user-facing role title.
 */
export function formatRoleDisplayName(role?: string, lang: Language | any = 'id'): string {
  const raw = (role || '').trim().toUpperCase();
  if (raw === 'SITE_MANAGER' || raw === 'APPROVER_L1' || raw === 'SM' || raw === 'L1') {
    return 'Site Manager';
  }
  if (raw === 'PROJECT_MANAGER' || raw === 'APPROVER_L2' || raw === 'PM' || raw === 'L2') {
    return 'Project Manager';
  }
  if (raw === 'ADMIN' || raw === 'SUPER_ADMIN') {
    return 'Administrator';
  }
  if (raw === 'MAKER') {
    return 'Maker';
  }
  if (raw === 'OPERATOR') {
    return 'Operator';
  }
  if (raw === 'VIEWER') {
    return lang === 'zh' ? '只读访客 (Viewer)' : lang === 'en' ? 'Viewer' : 'Peninjau (Viewer)';
  }
  return role ? role.replace(/_/g, ' ') : 'User';
}

export interface Translations {
  // Brand & Nav
  brandTitle: string;
  brandSubtitle: string;
  navDashboard: string;
  navNewTx: string;
  navTxList: string;
  navApproval: string;
  navPrint: string;
  navReports: string;
  navSummaryInquiry: string;
  summaryInquiryTitle: string;
  summaryInquirySub: string;
  navSheetInspect: string;
  navSettings: string;
  navCashOnHand: string;
  navSetupHeader: string;
  navMainGroup: string;
  navFinanceGroup: string;
  navSystemGroup: string;
  logout: string;
  welcomeBack: string;
  appStatusOnline: string;
  appStatusOffline: string;
  hideSidebar: string;
  showSidebar: string;
  profileBtn: string;
  guideBtn: string;
  webhookConnected: string;
  webhookConfigure: string;

  // Login
  loginTitle: string;
  loginSubtitle: string;
  loginDescription: string;
  emailLabel: string;
  passwordLabel: string;
  rememberMe: string;
  signInBtn: string;
  signingIn: string;
  quickDemoAccounts: string;
  quickDemoTip: string;
  requestAccess: string;
  requestAccessTitle: string;
  requestAccessDesc: string;
  sendRequest: string;
  requestSentMsg: string;
  cancel: string;
  accessDenied: string;
  invalidCreds: string;

  // Dashboard Metrics
  cashBalance: string;
  totalExpenses: string;
  totalInflows: string;
  pendingApprovals: string;
  approvedVouchers: string;
  rejectedRequests: string;
  readyToPrintDesc: string;
  needRevisionDesc: string;
  recentTx: string;
  recentTxSub: string;
  viewAll: string;
  projectSite: string;
  activeProjectsCount: string;
  consolidatedLabel: string;
  yourSiteBadge: string;
  deptCashBannerTitle: string;
  deptCashBannerSub: string;
  openBtn: string;
  noRecentTx: string;

  // Project Cash Balances
  projectBalancesTitle: string;
  projectBalancesSub: string;
  allProjectsFilter: string;
  balancePerProject: string;
  projectSiteDetail: string;
  inflowTotalLabel: string;
  expenseTotalLabel: string;
  remainingCashLabel: string;
  fundUtilization: string;
  topUpFundBtn: string;
  topUpModalTitle: string;
  topUpModalSub: string;
  topUpAmountLabel: string;
  topUpSourceLabel: string;
  topUpDescLabel: string;
  topUpDateLabel: string;
  topUpSubmitBtn: string;
  statusSafe: string;
  statusLow: string;
  statusCritical: string;
  actionAddTxForProject: string;
  actionViewTxsForProject: string;

  // New Transaction Form
  formTitle: string;
  formSub: string;
  step1Title: string;
  step2Title: string;
  step3Title: string;
  projectCode: string;
  txDate: string;
  category: string;
  selectCategoryLabel: string;
  vendorName: string;
  vendorPlaceholder: string;
  description: string;
  descPlaceholder: string;
  exampleLabel: string;
  quickAmountLabel: string;
  dept: string;
  pic: string;
  invoiceNo: string;
  amountIdr: string;
  taxSection: string;
  taxSectionSub: string;
  hasPpn: string;
  hasPph23: string;
  submitTxBtn: string;
  saveAndSubmitBtn: string;
  savingTxBusy: string;
  receiptAttachment: string;
  receiptAttachmentSub: string;
  openFairScan: string;
  scanCameraBtn: string;
  uploadGalleryBtn: string;
  chooseFileBtn: string;
  optionalLabel: string;
  activeLabel: string;
  viewBtn: string;
  deleteBtn: string;
  resetBtn: string;

  // Transactions List Table
  txListTitle: string;
  txListSub: string;
  searchPlaceholder: string;
  filterAll: string;
  filterPending: string;
  filterApproved: string;
  filterRejected: string;
  allDeptsFilter: string;
  syncBtn: string;
  syncingBtn: string;
  sortByLabel: string;
  colDate: string;
  colVoucher: string;
  colDescVendor: string;
  colCategory: string;
  colAmount: string;
  colStatus: string;
  colActions: string;
  viewDetail: string;
  printA5: string;
  editBtn: string;
  bulkSelected: string;
  bulkTotal: string;
  bulkPrintVoucher: string;
  bulkApprove: string;
  bulkReject: string;
  clearSelection: string;
  selectAll: string;
  deselectAll: string;
  previewBtn: string;
  printBatchBtn: string;
  directApprove: string;
  previewDocModal: string;
  previewVoucherModal: string;

  // Approval View
  approvalTitle: string;
  approvalSub: string;
  pendingCountLabel: string;
  roleSiteManagerInfo: string;
  roleProjectManagerInfo: string;
  stageAll: string;
  stage1Sm: string;
  stage2Pm: string;
  noPendingApprovals: string;
  noPendingApprovalsSub: string;
  approveBtnSm: string;
  approveBtnPm: string;
  approveDirectBothBtn: string;
  approveFinalPmBtn: string;
  rejectBtn: string;
  confirmRejectBtn: string;
  rejectReasonLabel: string;
  rejectReasonPlaceholder: string;
  bulkApproveAllBtn: string;
  bulkRejectAllBtn: string;
  bulkRejectModalTitle: string;
  bulkRejectModalSub: string;
  bulkRejectReasonPlaceholder: string;
  inspectVoucherNotaBtn: string;
  editNotaBtn: string;
  notaAttached: string;
  noNota: string;
  readOnlyMode: string;

  // Print View
  printViewTitle: string;
  printViewSub: string;
  printSelectedBtn: string;
  printBatchTitle: string;
  printCountTimes: string;
  printedVoucherSuccess: string;
  waitingSmBadge: string;
  waitingPmBadge: string;
  noPrintVouchersTitle: string;
  noPrintVouchersSub: string;

  // Reports View
  filterReportTitle: string;
  resetFilterBtn: string;
  selectProjectLabel: string;
  startDateLabel: string;
  endDateLabel: string;
  quickPresetLabel: string;
  presetAllTime: string;
  presetToday: string;
  presetThisMonth: string;
  presetLastMonth: string;
  presetLast30Days: string;
  categoryBreakdownTitle: string;
  filteredTxBadge: string;

  // Settings View
  adminConfigTitle: string;
  saveChangesBtn: string;
  resetLocalCacheTitle: string;
  resetLocalCacheSub: string;
  reloadBtn: string;
  clearCacheBtn: string;
  pullProjectDataBtn: string;
  createSheetTabBtn: string;

  // Statuses
  statusApproved: string;
  statusPendingSm: string;
  statusPendingPm: string;
  statusRejected: string;

  // FairScan Scanner
  fairScanAutoBtn: string;
  fairScanFitNota: string;
  fairScanRotate: string;
  fairScanFullFrame: string;
  fairScanLoupeActive: string;
  fairScanUpload: string;
  fairScanDeskewWarp: string;
  fairScanAutoContrast: string;
  fairScanAutoPdf: string;

  // v3.11.0: User Management & Profile
  userMgmtTitle: string;
  userMgmtSub: string;
  addUserBtn: string;
  editUserBtn: string;
  deleteUserBtn: string;
  resetPasswordBtn: string;
  userNameLabel: string;
  userEmailLabel: string;
  userRoleLabel: string;
  userDeptLabel: string;
  userProjectLabel: string;
  userStatusLabel: string;
  userPositionLabel: string;
  userPhoneLabel: string;
  userLanguageLabel: string;
  resetPasswordTitle: string;
  newPasswordLabel: string;
  newPasswordPlaceholder: string;
  changePasswordTitle: string;
  changePasswordSub: string;
  currentPasswordLabel: string;
  newPasswordFieldLabel: string;
  confirmPasswordLabel: string;
  updatePasswordBtn: string;
  passwordStrengthWeak: string;
  passwordStrengthFair: string;
  passwordStrengthStrong: string;
  passwordMismatch: string;
  userProfileTitle: string;
  saveProfileBtn: string;
  uploadAvatarBtn: string;
  cancelBtn: string;
  saveBtn: string;
  closeBtn: string;

  // UserManagementDashboard
  umTitleAdmin: string;
  umTitleSelf: string;
  umPullFromSheet: string;
  umPullFromSheetBusy: string;
  umSyncToSheet: string;
  umSyncToSheetBusy: string;
  umAddUser: string;
  umOpenSheetTab: string;
  umHidePassword: string;
  umShowPassword: string;
  umChangeMyPassword: string;
  umChangeResetPassword: string;
  umEditMyProfile: string;
  umEditUser: string;
  umDeleteUser: string;
  umAddNewUser: string;
  umEditUserModal: string;
  umUploadPhotoBusy: string;
  umUploadPhoto: string;
  umRemovePhoto: string;
  umOperatorOption: string;
  umCustomColsHeader: string;
  umCustomColsToggleAdd: string;
  umCustomColsToggleCancel: string;
  umCustomColsDelete: string;
  umSaveUser: string;
  umSavingPassword: string;
  umUpdatePassword: string;
  umImgProcessFail: string;
  umEmailNameRequired: string;
  umEmptyList: string;
  umColPhoto: string;
  umColName: string;
  umColEmail: string;
  umColRole: string;
  umColDept: string;
  umColProject: string;
  umColStatus: string;
  umColActions: string;
  umFilterAll: string;
  umFilterActive: string;
  umFilterInactive: string;
  umSearchPlaceholder: string;
  umConfirmDeleteTitle: string;
  umConfirmDeleteMsg: string;
  navManageUsers: string;
  scanCamera: string;
  uploadGalleryReceipt: string;
  chooseFile: string;
  appOnlineStatus: string;
  appOfflineStatus: string;
  languageLabel: string;
  configureWebhook: string;
  submitBtn: string;
  detailBtn: string;
  editAddReceiptBtn: string;
  delete: string;
  inspectVoucherReceiptBtn: string;
  approveBothBtn: string;
  approveFinalBtn: string;
  approveSmBtn: string;
  approvePmBtn: string;
  waitingSiteManager: string;
  waitingProjectManager: string;
  printPdfA5: string;
}

export const TRANSLATIONS: Record<Language, Translations> = {
  id: {
    brandTitle: 'GATE Petty Cash',
    brandSubtitle: 'PT. GEOTEKINDO',
    navDashboard: 'Dasbor',
    navNewTx: 'Input Biaya',
    navTxList: 'Transaksi',
    navApproval: 'Persetujuan',
    navPrint: 'Cetak Voucher',
    navReports: 'Laporan',
    navSummaryInquiry: 'Ringkasan Data',
    summaryInquiryTitle: 'Ringkasan Kas',
    summaryInquirySub: 'Analisis kas per kategori & departemen.',
    navSheetInspect: 'Sync Sheet',
    navSettings: 'Pengaturan',
    navCashOnHand: 'Kas Departemen',
    navSetupHeader: 'Setup Header & Kolom',
    navMainGroup: 'Utama',
    navFinanceGroup: 'Keuangan',
    navSystemGroup: 'Sistem',
    logout: 'Keluar',
    welcomeBack: 'Selamat datang',
    appStatusOnline: ' Aplikasi Online',
    appStatusOffline: 'Aplikasi Offline',
    hideSidebar: 'Sembunyikan Navigasi',
    showSidebar: 'Tampilkan Navigasi',
    profileBtn: 'Profil',
    guideBtn: 'Panduan',
    webhookConnected: 'Webhook Terhubung',
    webhookConfigure: 'Atur Webhook',

    loginTitle: 'GATE Petty Cash',
    loginSubtitle: 'PT. GEOTEKINDO',
    loginDescription: '',
    emailLabel: 'Email',
    passwordLabel: 'Password',
    rememberMe: 'Ingat saya',
    signInBtn: 'Masuk',
    signingIn: 'Masuk...',
    quickDemoAccounts: 'Akun Demo:',
    quickDemoTip: '',
    requestAccess: 'Ajukan Akses',
    requestAccessTitle: 'Ajukan Akses',
    requestAccessDesc: 'Kirim permohonan akses ke Admin Finance.',
    sendRequest: 'Kirim',
    requestSentMsg: 'Permohonan terkirim.',
    cancel: 'Batal',
    accessDenied: 'Akses Ditolak',
    invalidCreds: 'Email atau password salah.',

    cashBalance: 'Saldo Kas',
    totalExpenses: 'Pengeluaran',
    totalInflows: 'Dana Masuk',
    pendingApprovals: 'Menunggu Approval',
    approvedVouchers: 'Disetujui',
    rejectedRequests: 'Ditolak',
    readyToPrintDesc: 'Siap cetak',
    needRevisionDesc: 'Perlu revisi',
    recentTx: 'Transaksi Terkini',
    recentTxSub: '10 mutasi terakhir',
    viewAll: 'Lihat Semua',
    projectSite: 'Proyek',
    activeProjectsCount: 'Proyek Aktif',
    consolidatedLabel: 'Konsolidasi',
    yourSiteBadge: 'Site Anda',
    deptCashBannerTitle: 'Kas Departemen',
    deptCashBannerSub: 'Alokasi dan pemakaian kas per departemen.',
    openBtn: 'Buka',
    noRecentTx: 'Belum ada transaksi untuk ditampilkan.',

    // Project Cash Balances
    projectBalancesTitle: 'Saldo Kas Proyek',
    projectBalancesSub: '',
    allProjectsFilter: 'Semua Proyek',
    balancePerProject: 'Saldo Kas',
    projectSiteDetail: 'Lokasi',
    inflowTotalLabel: 'Dana Masuk',
    expenseTotalLabel: 'Pengeluaran',
    remainingCashLabel: 'Sisa Saldo',
    fundUtilization: 'Realisasi',
    topUpFundBtn: 'Top Up Kas',
    topUpModalTitle: 'Top Up Kas Proyek',
    topUpModalSub: 'Catat dana masuk proyek.',
    topUpAmountLabel: 'Nominal (IDR)',
    topUpSourceLabel: 'Sumber Dana',
    topUpDescLabel: 'Keterangan',
    topUpDateLabel: 'Tanggal',
    topUpSubmitBtn: 'Simpan',
    statusSafe: 'Aman',
    statusLow: 'Menipis',
    statusCritical: 'Kritis',
    actionAddTxForProject: '+ Biaya',
    actionViewTxsForProject: 'Mutasi',

    formTitle: 'Input Pengeluaran',
    formSub: '',
    step1Title: 'Proyek, Tanggal & Nominal',
    step2Title: 'Kategori & Detail Pengeluaran',
    step3Title: 'Bukti Nota & Opsi Pajak',
    projectCode: 'Proyek',
    txDate: 'Tanggal Transaksi',
    category: 'Kategori',
    selectCategoryLabel: 'Pilih Kategori Biaya (1–9)',
    vendorName: 'Vendor / Toko',
    vendorPlaceholder: 'Nama toko / penerima',
    description: 'Uraian Pengeluaran',
    descPlaceholder: 'Contoh: Pembelian BBM solar genset...',
    exampleLabel: 'Contoh:',
    quickAmountLabel: 'Nominal Cepat:',
    dept: 'Departemen',
    pic: 'PIC',
    invoiceNo: 'No. Nota / Invoice (Opsional)',
    amountIdr: 'Nominal Pengeluaran / DPP (IDR)',
    taxSection: 'Pajak & Biaya Transfer (PPN / WHT / Bank Charge)',
    taxSectionSub: '',
    hasPpn: 'PPN',
    hasPph23: 'PPh 23',
    submitTxBtn: 'SUBMIT',
    saveAndSubmitBtn: 'Simpan & Ajukan Transaksi',
    savingTxBusy: 'Menyimpan Transaksi...',
    receiptAttachment: 'Lampiran Nota / Kwitansi',
    receiptAttachmentSub: 'Scan kamera, upload foto nota dari galeri (FairScan 4-sudut), atau pilih file dokumen',
    openFairScan: 'Scan Nota',
    scanCameraBtn: 'Scan Kamera',
    uploadGalleryBtn: 'Upload Nota Galeri',
    chooseFileBtn: 'Pilih File',
    optionalLabel: '(Opsional)',
    activeLabel: 'Aktif',
    viewBtn: 'Lihat',
    deleteBtn: 'Hapus',
    resetBtn: 'Reset',

    txListTitle: 'Daftar Transaksi',
    txListSub: '',
    searchPlaceholder: 'Cari uraian, vendor, voucher...',
    filterAll: 'Semua',
    filterPending: 'Menunggu',
    filterApproved: 'Disetujui',
    filterRejected: 'Ditolak',
    allDeptsFilter: 'Semua Dept',
    syncBtn: 'Sinkron',
    syncingBtn: 'Sinkron...',
    sortByLabel: 'Urutkan:',
    colDate: 'Tanggal',
    colVoucher: 'No. Voucher',
    colDescVendor: 'Uraian & Vendor',
    colCategory: 'Kategori',
    colAmount: 'Nominal (IDR)',
    colStatus: 'Status',
    colActions: 'Aksi',
    viewDetail: 'Rincian',
    printA5: 'Cetak A5',
    editBtn: 'Edit / Nota',
    bulkSelected: 'Dipilih',
    bulkTotal: 'Total',
    bulkPrintVoucher: 'Cetak A5',
    bulkApprove: 'Setujui',
    bulkReject: 'Tolak',
    clearSelection: 'Batal',
    selectAll: 'Pilih Semua',
    deselectAll: 'Batal Pilih',
    previewBtn: 'Detail',
    printBatchBtn: 'Cetak Terpilih',
    directApprove: 'Setujui Langsung',
    previewDocModal: 'Detail Transaksi',
    previewVoucherModal: 'Pratinjau Voucher (A5)',

    approvalTitle: 'Antrean Persetujuan',
    approvalSub: 'Tahap 1 (Site Manager) → Tahap 2 (Project Manager)',
    pendingCountLabel: 'Menunggu',
    roleSiteManagerInfo: 'Site Manager (Tahap 1)',
    roleProjectManagerInfo: 'Project Manager (Tahap 2)',
    stageAll: 'Semua',
    stage1Sm: 'Tahap 1: Site Manager',
    stage2Pm: 'Tahap 2: Project Manager',
    noPendingApprovals: 'Tidak Ada Antrean',
    noPendingApprovalsSub: 'Semua pengajuan telah diproses.',
    approveBtnSm: 'Setujui (Site Manager)',
    approveBtnPm: 'Setujui (Project Manager)',
    approveDirectBothBtn: 'Setujui (Site Manager & Project Manager)',
    approveFinalPmBtn: 'Setujui Final (Project Manager)',
    rejectBtn: 'Tolak',
    confirmRejectBtn: 'Konfirmasi Tolak',
    rejectReasonLabel: 'Alasan Penolakan:',
    rejectReasonPlaceholder: 'Tuliskan catatan perbaikan atau alasan penolakan...',
    bulkApproveAllBtn: 'Setujui Terpilih',
    bulkRejectAllBtn: 'Tolak Terpilih',
    bulkRejectModalTitle: 'Konfirmasi Tolak Massal',
    bulkRejectModalSub: 'transaksi akan ditolak',
    bulkRejectReasonPlaceholder: 'Alasan penolakan...',
    inspectVoucherNotaBtn: 'Periksa Voucher & Nota',
    editNotaBtn: 'Edit / + Nota',
    notaAttached: 'Nota Terlampir',
    noNota: 'Tanpa Nota',
    readOnlyMode: 'Mode Baca Saja',

    printViewTitle: 'Cetak Voucher',
    printViewSub: 'Form A5 (FI-FIN-0213-04-RO)',
    printSelectedBtn: 'Cetak Terpilih',
    printBatchTitle: 'Daftar Voucher',
    printCountTimes: 'Dicetak',
    printedVoucherSuccess: 'Voucher dicetak!',
    waitingSmBadge: 'Menunggu Site Manager',
    waitingPmBadge: 'Menunggu Project Manager',
    noPrintVouchersTitle: 'Tidak Ada Voucher pada Kategori Ini',
    noPrintVouchersSub: 'Silakan ubah filter atau input transaksi baru melalui menu Input Biaya.',

    filterReportTitle: 'Filter Laporan & Periode Analisis',
    resetFilterBtn: 'Reset Filter',
    selectProjectLabel: 'Pilih Proyek:',
    startDateLabel: 'Dari Tanggal:',
    endDateLabel: 'Sampai Tanggal:',
    quickPresetLabel: 'Preset Cepat:',
    presetAllTime: 'Semua Waktu',
    presetToday: 'Hari Ini',
    presetThisMonth: 'Bulan Ini',
    presetLastMonth: 'Bulan Lalu',
    presetLast30Days: '30 Hari Terakhir',
    categoryBreakdownTitle: 'Rincian Berdasarkan 9 Kategori Biaya',
    filteredTxBadge: 'Transaksi Terfilter',

    adminConfigTitle: 'Administrasi & Konfigurasi',
    saveChangesBtn: 'Simpan Perubahan',
    resetLocalCacheTitle: 'Reset Cache Lokal',
    resetLocalCacheSub: 'Kosongkan cache lokal dan tarik ulang dari Google Sheets.',
    reloadBtn: 'Muat Ulang',
    clearCacheBtn: 'Bersihkan Cache',
    pullProjectDataBtn: 'Tarik Data Proyek',
    createSheetTabBtn: 'Buat Tab di Sheet',

    statusApproved: 'Disetujui',
    statusPendingSm: 'Site Manager',
    statusPendingPm: 'Project Manager',
    statusRejected: 'Ditolak',

    fairScanAutoBtn: 'Auto 4-Titik',
    fairScanFitNota: 'Fit 3:4',
    fairScanRotate: 'Putar 90°',
    fairScanFullFrame: 'Penuh',
    fairScanLoupeActive: 'FairScan Aktif',
    fairScanUpload: 'Upload Foto',
    fairScanDeskewWarp: 'Lanjut →',
    fairScanAutoContrast: 'Auto Contrast',
    fairScanAutoPdf: 'Simpan PDF',

    // v3.11.0: User Management & Profile
    userMgmtTitle: 'Kelola Pengguna',
    userMgmtSub: 'Kelola akun & hak akses',
    addUserBtn: 'Tambah',
    editUserBtn: 'Edit',
    deleteUserBtn: 'Hapus',
    resetPasswordBtn: 'Reset Sandi',
    userNameLabel: 'Nama',
    userEmailLabel: 'Email',
    userRoleLabel: 'Peran',
    userDeptLabel: 'Departemen',
    userProjectLabel: 'Proyek',
    userStatusLabel: 'Status',
    userPositionLabel: 'Jabatan',
    userPhoneLabel: 'Telepon',
    userLanguageLabel: 'Bahasa',
    resetPasswordTitle: 'Ganti Sandi',
    newPasswordLabel: 'Sandi Baru',
    newPasswordPlaceholder: 'Min. 6 karakter...',
    changePasswordTitle: 'Ganti Sandi',
    changePasswordSub: '',
    currentPasswordLabel: 'Sandi Saat Ini',
    newPasswordFieldLabel: 'Sandi Baru',
    confirmPasswordLabel: 'Konfirmasi Sandi',
    updatePasswordBtn: 'Simpan Sandi',
    passwordStrengthWeak: 'Lemah',
    passwordStrengthFair: 'Sedang',
    passwordStrengthStrong: 'Kuat',
    passwordMismatch: 'Sandi tidak cocok',
    userProfileTitle: 'Profil',
    saveProfileBtn: 'Simpan',
    uploadAvatarBtn: 'Upload Foto',
    cancelBtn: 'Batal',
    saveBtn: 'Simpan',
    closeBtn: 'Tutup',
    umTitleAdmin: 'Manajemen Pengguna',
    umTitleSelf: 'Profil Akun',
    umPullFromSheet: 'Tarik Sheet',
    umPullFromSheetBusy: 'Menarik...',
    umSyncToSheet: 'Sync Sheet',
    umSyncToSheetBusy: 'Sync...',
    umAddUser: '+ Pengguna',
    umOpenSheetTab: "Buka Tab '{tab}'",
    umHidePassword: 'Sembunyikan',
    umShowPassword: 'Lihat',
    umChangeMyPassword: 'Ganti Sandi',
    umChangeResetPassword: 'Reset Sandi',
    umEditMyProfile: 'Edit Profil',
    umEditUser: 'Edit',
    umDeleteUser: 'Hapus',
    umAddNewUser: 'Tambah Pengguna',
    umEditUserModal: 'Edit Pengguna',
    umUploadPhotoBusy: 'Memproses...',
    umUploadPhoto: 'Upload Foto',
    umRemovePhoto: 'Hapus',
    umOperatorOption: 'OPERATOR (Lihat & Cetak)',
    umCustomColsHeader: 'Kolom Tambahan',
    umCustomColsToggleAdd: '+ Kolom',
    umCustomColsToggleCancel: 'Batal',
    umCustomColsDelete: 'Hapus',
    umSaveUser: 'Simpan',
    umSavingPassword: 'Menyimpan...',
    umUpdatePassword: 'Simpan Sandi',
    umImgProcessFail: 'Format gambar tidak didukung.',
    umEmailNameRequired: 'Email dan Nama wajib diisi',
    umEmptyList: 'Belum ada pengguna.',
    umColPhoto: 'Foto',
    umColName: 'Nama',
    umColEmail: 'Email',
    umColRole: 'Peran',
    umColDept: 'Departemen',
    umColProject: 'Proyek',
    umColStatus: 'Status',
    umColActions: 'Aksi',
    umFilterAll: 'Semua',
    umFilterActive: 'Aktif',
    umFilterInactive: 'Nonaktif',
    umSearchPlaceholder: 'Cari nama atau email...',
    umConfirmDeleteTitle: 'Hapus pengguna?',
    umConfirmDeleteMsg: 'Pengguna akan dihapus permanen.',
    navManageUsers: 'Kelola Pengguna',
    scanCamera: 'Scan Kamera',
    uploadGalleryReceipt: 'Upload Galeri',
    chooseFile: 'Pilih File',
    appOnlineStatus: 'Aplikasi Online',
    appOfflineStatus: 'Aplikasi Offline',
    languageLabel: 'Bahasa',
    configureWebhook: 'Atur Webhook',
    submitBtn: 'Kirim Pengajuan',
    detailBtn: 'Detail',
    editAddReceiptBtn: 'Edit / + Nota',
    delete: 'Hapus',
    inspectVoucherReceiptBtn: 'Periksa Voucher & Nota',
    approveBothBtn: 'Setujui Langsung (Site Manager & Project Manager)',
    approveFinalBtn: 'Setujui Final (Project Manager)',
    approveSmBtn: 'Setujui Site Manager',
    approvePmBtn: 'Setujui Project Manager',
    waitingSiteManager: 'Menunggu Site Manager',
    waitingProjectManager: 'Menunggu Project Manager',
    printPdfA5: 'Cetak / PDF A5',
  },

  en: {
    brandTitle: 'GATE Petty Cash',
    brandSubtitle: 'PT. GEOTEKINDO',
    navDashboard: 'Dashboard',
    navNewTx: 'Add Expense',
    navTxList: 'Transactions',
    navApproval: 'Approvals',
    navPrint: 'Print Vouchers',
    navReports: 'Reports',
    navSummaryInquiry: 'Summary',
    summaryInquiryTitle: 'Cash Summary',
    summaryInquirySub: 'Expense analytics by category & department.',
    navSheetInspect: 'Sheet Sync',
    navSettings: 'Settings',
    navCashOnHand: 'Dept Cash on Hand',
    navSetupHeader: 'Header & Column Setup',
    navMainGroup: 'Main',
    navFinanceGroup: 'Finance',
    navSystemGroup: 'System',
    logout: 'Log Out',
    welcomeBack: 'Welcome',
    appStatusOnline: 'App Online',
    appStatusOffline: 'App Offline',
    hideSidebar: 'Hide Sidebar',
    showSidebar: 'Show Sidebar',
    profileBtn: 'Profile',
    guideBtn: 'Guide',
    webhookConnected: 'Webhook Connected',
    webhookConfigure: 'Configure Webhook',

    loginTitle: 'GATE Petty Cash',
    loginSubtitle: 'PT. GEOTEKINDO',
    loginDescription: '',
    emailLabel: 'Email',
    passwordLabel: 'Password',
    rememberMe: 'Remember me',
    signInBtn: 'Sign In',
    signingIn: 'Signing in...',
    quickDemoAccounts: 'Demo Profiles:',
    quickDemoTip: '',
    requestAccess: 'Request Access',
    requestAccessTitle: 'Request Access',
    requestAccessDesc: 'Request account registration from Finance Admin.',
    sendRequest: 'Send',
    requestSentMsg: 'Request sent.',
    cancel: 'Cancel',
    accessDenied: 'Access Denied',
    invalidCreds: 'Invalid email or password.',

    cashBalance: 'Cash Balance',
    totalExpenses: 'Expenses',
    totalInflows: 'Inflow',
    pendingApprovals: 'Pending',
    approvedVouchers: 'Approved',
    rejectedRequests: 'Rejected',
    readyToPrintDesc: 'Ready to print',
    needRevisionDesc: 'Needs revision',
    recentTx: 'Recent Transactions',
    recentTxSub: 'Latest 10 entries',
    viewAll: 'View All',
    projectSite: 'Project',
    activeProjectsCount: 'Active Projects',
    consolidatedLabel: 'Consolidated',
    yourSiteBadge: 'Your Site',
    deptCashBannerTitle: 'Department Cash on Hand',
    deptCashBannerSub: 'Cash allocation and utilization per department.',
    openBtn: 'Open',
    noRecentTx: 'No transactions to display yet.',

    // Project Cash Balances
    projectBalancesTitle: 'Project Balances',
    projectBalancesSub: '',
    allProjectsFilter: 'All Projects',
    balancePerProject: 'Cash Balance',
    projectSiteDetail: 'Location',
    inflowTotalLabel: 'Inflow',
    expenseTotalLabel: 'Expenses',
    remainingCashLabel: 'Balance',
    fundUtilization: 'Utilization',
    topUpFundBtn: 'Top Up',
    topUpModalTitle: 'Project Cash Top Up',
    topUpModalSub: 'Record cash inflow.',
    topUpAmountLabel: 'Amount (IDR)',
    topUpSourceLabel: 'Source',
    topUpDescLabel: 'Notes',
    topUpDateLabel: 'Date',
    topUpSubmitBtn: 'Save',
    statusSafe: 'Healthy',
    statusLow: 'Low',
    statusCritical: 'Critical',
    actionAddTxForProject: '+ Expense',
    actionViewTxsForProject: 'Transactions',

    formTitle: 'New Expense',
    formSub: '',
    step1Title: 'Project, Date & Amount',
    step2Title: 'Category & Expense Details',
    step3Title: 'Receipt Attachment & Tax Options',
    projectCode: 'Project',
    txDate: 'Transaction Date',
    category: 'Category',
    selectCategoryLabel: 'Select Expense Category (1–9)',
    vendorName: 'Vendor / Store',
    vendorPlaceholder: 'Store or payee name',
    description: 'Expense Description',
    descPlaceholder: 'Example: Purchase of generator diesel fuel...',
    exampleLabel: 'Example:',
    quickAmountLabel: 'Quick Amount:',
    dept: 'Department',
    pic: 'PIC',
    invoiceNo: 'Invoice / Receipt No. (Optional)',
    amountIdr: 'Expense Amount / Tax Base (IDR)',
    taxSection: 'Tax & Transfer Fee (VAT / WHT / Bank Charge)',
    taxSectionSub: '',
    hasPpn: 'VAT',
    hasPph23: 'PPh 23',
    submitTxBtn: 'Submit',
    saveAndSubmitBtn: 'Save & Submit Expense',
    savingTxBusy: 'Saving Expense...',
    receiptAttachment: 'Receipt / Invoice Attachment',
    receiptAttachmentSub: 'Camera scan, upload receipt from gallery (4-corner FairScan), or choose document file',
    openFairScan: 'Scan Receipt',
    scanCameraBtn: 'Camera Scan',
    uploadGalleryBtn: 'Upload from Gallery',
    chooseFileBtn: 'Choose File',
    optionalLabel: '(Optional)',
    activeLabel: 'Active',
    viewBtn: 'View',
    deleteBtn: 'Delete',
    resetBtn: 'Reset',

    txListTitle: 'Transactions',
    txListSub: '',
    searchPlaceholder: 'Search description, vendor, voucher...',
    filterAll: 'All',
    filterPending: 'Pending',
    filterApproved: 'Approved',
    filterRejected: 'Rejected',
    allDeptsFilter: 'All Depts',
    syncBtn: 'Sync',
    syncingBtn: 'Syncing...',
    sortByLabel: 'Sort by:',
    colDate: 'Date',
    colVoucher: 'Voucher',
    colDescVendor: 'Description & Vendor',
    colCategory: 'Category',
    colAmount: 'Amount (IDR)',
    colStatus: 'Status',
    colActions: 'Actions',
    viewDetail: 'Details',
    printA5: 'Print A5',
    editBtn: 'Edit / Receipt',
    bulkSelected: 'Selected',
    bulkTotal: 'Total',
    bulkPrintVoucher: 'Print A5',
    bulkApprove: 'Approve',
    bulkReject: 'Reject',
    clearSelection: 'Cancel',
    selectAll: 'Select All',
    deselectAll: 'Deselect All',
    previewBtn: 'Details',
    printBatchBtn: 'Print Selected',
    directApprove: 'Direct Approve',
    previewDocModal: 'Transaction Details',
    previewVoucherModal: 'Voucher Preview (A5)',

    approvalTitle: 'Approval Queue',
    approvalSub: 'Stage 1 (Site Manager) → Stage 2 (Project Manager)',
    pendingCountLabel: 'Pending',
    roleSiteManagerInfo: 'Site Manager (Stage 1)',
    roleProjectManagerInfo: 'Project Manager (Stage 2)',
    stageAll: 'All',
    stage1Sm: 'Stage 1: Site Manager',
    stage2Pm: 'Stage 2: Project Manager',
    noPendingApprovals: 'No Pending Approvals',
    noPendingApprovalsSub: 'All items processed.',
    approveBtnSm: 'Approve (Site Manager)',
    approveBtnPm: 'Approve (Project Manager)',
    approveDirectBothBtn: 'Approve (Site Manager & Project Manager)',
    approveFinalPmBtn: 'Final Approve (Project Manager)',
    rejectBtn: 'Reject',
    confirmRejectBtn: 'Confirm Reject',
    rejectReasonLabel: 'Rejection Reason:',
    rejectReasonPlaceholder: 'Enter revision notes or rejection reason...',
    bulkApproveAllBtn: 'Approve Selected',
    bulkRejectAllBtn: 'Reject Selected',
    bulkRejectModalTitle: 'Confirm Bulk Reject',
    bulkRejectModalSub: 'items will be rejected',
    bulkRejectReasonPlaceholder: 'Rejection reason...',
    inspectVoucherNotaBtn: 'Inspect Voucher & Receipt',
    editNotaBtn: 'Edit / + Receipt',
    notaAttached: 'Receipt Attached',
    noNota: 'No Receipt',
    readOnlyMode: 'Read-Only Mode',

    printViewTitle: 'Print Vouchers',
    printViewSub: 'Form A5 (FI-FIN-0213-04-RO)',
    printSelectedBtn: 'Print Selected',
    printBatchTitle: 'Vouchers',
    printCountTimes: 'Printed',
    printedVoucherSuccess: 'Vouchers printed!',
    waitingSmBadge: 'Pending Site Manager',
    waitingPmBadge: 'Pending Project Manager',
    noPrintVouchersTitle: 'No Vouchers in This Category',
    noPrintVouchersSub: 'Change the filter or submit a new expense via Add Expense.',

    filterReportTitle: 'Report Filter & Analytics Period',
    resetFilterBtn: 'Reset Filter',
    selectProjectLabel: 'Select Project:',
    startDateLabel: 'From Date:',
    endDateLabel: 'To Date:',
    quickPresetLabel: 'Quick Preset:',
    presetAllTime: 'All Time',
    presetToday: 'Today',
    presetThisMonth: 'This Month',
    presetLastMonth: 'Last Month',
    presetLast30Days: 'Last 30 Days',
    categoryBreakdownTitle: 'Breakdown by 9 Standard Cost Categories',
    filteredTxBadge: 'Filtered Transactions',

    adminConfigTitle: 'Administration & Configuration',
    saveChangesBtn: 'Save Changes',
    resetLocalCacheTitle: 'Reset Local Cache',
    resetLocalCacheSub: 'Clear local cache and re-pull fresh data from Google Sheets.',
    reloadBtn: 'Reload Live',
    clearCacheBtn: 'Clear Cache',
    pullProjectDataBtn: 'Pull Projects',
    createSheetTabBtn: 'Init Sheet Tab',

    statusApproved: 'Approved',
    statusPendingSm: 'Site Manager',
    statusPendingPm: 'Project Manager',
    statusRejected: 'Rejected',

    fairScanAutoBtn: 'Auto 4-Point',
    fairScanFitNota: 'Fit 3:4',
    fairScanRotate: 'Rotate 90°',
    fairScanFullFrame: 'Full Frame',
    fairScanLoupeActive: 'FairScan Active',
    fairScanUpload: 'Upload Photo',
    fairScanDeskewWarp: 'Next →',
    fairScanAutoContrast: 'Auto Contrast',
    fairScanAutoPdf: 'Save PDF',

    // v3.11.0: User Management & Profile
    userMgmtTitle: 'User Management',
    userMgmtSub: 'Manage accounts & permissions',
    addUserBtn: 'Add User',
    editUserBtn: 'Edit',
    deleteUserBtn: 'Delete',
    resetPasswordBtn: 'Reset Password',
    userNameLabel: 'Name',
    userEmailLabel: 'Email',
    userRoleLabel: 'Role',
    userDeptLabel: 'Department',
    userProjectLabel: 'Project',
    userStatusLabel: 'Status',
    userPositionLabel: 'Position',
    userPhoneLabel: 'Phone',
    userLanguageLabel: 'Language',
    resetPasswordTitle: 'Reset Password',
    newPasswordLabel: 'New Password',
    newPasswordPlaceholder: 'Min. 6 characters...',
    changePasswordTitle: 'Change Password',
    changePasswordSub: '',
    currentPasswordLabel: 'Current Password',
    newPasswordFieldLabel: 'New Password',
    confirmPasswordLabel: 'Confirm Password',
    updatePasswordBtn: 'Update Password',
    passwordStrengthWeak: 'Weak',
    passwordStrengthFair: 'Fair',
    passwordStrengthStrong: 'Strong',
    passwordMismatch: 'Passwords do not match',
    userProfileTitle: 'Profile',
    saveProfileBtn: 'Save',
    uploadAvatarBtn: 'Upload Photo',
    cancelBtn: 'Cancel',
    saveBtn: 'Save',
    closeBtn: 'Close',
    umTitleAdmin: 'User Management',
    umTitleSelf: 'My Profile',
    umPullFromSheet: 'Pull Sheet',
    umPullFromSheetBusy: 'Pulling...',
    umSyncToSheet: 'Sync Sheet',
    umSyncToSheetBusy: 'Syncing...',
    umAddUser: '+ Add User',
    umOpenSheetTab: "Open '{tab}'",
    umHidePassword: 'Hide',
    umShowPassword: 'Show',
    umChangeMyPassword: 'Change Password',
    umChangeResetPassword: 'Reset Password',
    umEditMyProfile: 'Edit Profile',
    umEditUser: 'Edit',
    umDeleteUser: 'Delete',
    umAddNewUser: 'Add User',
    umEditUserModal: 'Edit User',
    umUploadPhotoBusy: 'Processing...',
    umUploadPhoto: 'Upload Photo',
    umRemovePhoto: 'Remove',
    umOperatorOption: 'OPERATOR (View & Print)',
    umCustomColsHeader: 'Extra Columns',
    umCustomColsToggleAdd: '+ Column',
    umCustomColsToggleCancel: 'Cancel',
    umCustomColsDelete: 'Remove',
    umSaveUser: 'Save',
    umSavingPassword: 'Saving...',
    umUpdatePassword: 'Save Password',
    umImgProcessFail: 'Unsupported image format.',
    umEmailNameRequired: 'Email and Name are required',
    umEmptyList: 'No users found.',
    umColPhoto: 'Photo',
    umColName: 'Name',
    umColEmail: 'Email',
    umColRole: 'Role',
    umColDept: 'Department',
    umColProject: 'Project',
    umColStatus: 'Status',
    umColActions: 'Actions',
    umFilterAll: 'All',
    umFilterActive: 'Active',
    umFilterInactive: 'Inactive',
    umSearchPlaceholder: 'Search name or email...',
    umConfirmDeleteTitle: 'Delete user?',
    umConfirmDeleteMsg: 'User will be permanently removed.',
    navManageUsers: 'Manage Users',
    scanCamera: 'Scan Camera',
    uploadGalleryReceipt: 'Upload Gallery',
    chooseFile: 'Choose File',
    appOnlineStatus: 'App Online',
    appOfflineStatus: 'App Offline',
    languageLabel: 'Language',
    configureWebhook: 'Configure Webhook',
    submitBtn: 'Submit Expense',
    detailBtn: 'Details',
    editAddReceiptBtn: 'Edit / + Receipt',
    delete: 'Delete',
    inspectVoucherReceiptBtn: 'Inspect Voucher & Receipt',
    approveBothBtn: 'Direct Approve (Site Manager & Project Manager)',
    approveFinalBtn: 'Final Approve (Project Manager)',
    approveSmBtn: 'Approve Site Manager',
    approvePmBtn: 'Approve Project Manager',
    waitingSiteManager: 'Waiting Site Manager',
    waitingProjectManager: 'Waiting Project Manager',
    printPdfA5: 'Print / PDF A5',
  },

  zh: {
    brandTitle: 'GATE Petty Cash',
    brandSubtitle: 'PT. GEOTEKINDO',
    navDashboard: '仪表盘',
    navNewTx: '登记支出',
    navTxList: '收支明细',
    navApproval: '审批',
    navPrint: '打印凭证',
    navReports: '报表',
    navSummaryInquiry: '汇总',
    summaryInquiryTitle: '备用金汇总',
    summaryInquirySub: '按部门及类别查看支出统计。',
    navSheetInspect: '表格同步',
    navSettings: '设置',
    navCashOnHand: '部门备用金',
    navSetupHeader: '表头与列设置',
    navMainGroup: '主菜单',
    navFinanceGroup: '财务',
    navSystemGroup: '系统',
    logout: '退出',
    welcomeBack: '欢迎',
    appStatusOnline: '系统在线',
    appStatusOffline: '系统离线',
    hideSidebar: '隐藏侧边栏',
    showSidebar: '显示侧边栏',
    profileBtn: '资料',
    guideBtn: '指南',
    webhookConnected: 'Webhook 已连接',
    webhookConfigure: '配置 Webhook',

    loginTitle: 'GATE 备用金',
    loginSubtitle: 'PT. GEOTEKINDO',
    loginDescription: '',
    emailLabel: '邮箱',
    passwordLabel: '密码',
    rememberMe: '记住我',
    signInBtn: '登录',
    signingIn: '登录中...',
    quickDemoAccounts: '演示账号：',
    quickDemoTip: '',
    requestAccess: '申请权限',
    requestAccessTitle: '申请权限',
    requestAccessDesc: '向财务管理员申请开通账户。',
    sendRequest: '发送',
    requestSentMsg: '已发送。',
    cancel: '取消',
    accessDenied: '访问被拒',
    invalidCreds: '邮箱或密码错误。',

    cashBalance: '现金余额',
    totalExpenses: '累计支出',
    totalInflows: '资金拨入',
    pendingApprovals: '待审',
    approvedVouchers: '已批',
    rejectedRequests: '已驳回',
    readyToPrintDesc: '可打印',
    needRevisionDesc: '需修改',
    recentTx: '最新交易',
    recentTxSub: '最近 10 笔',
    viewAll: '全部',
    projectSite: '项目',
    activeProjectsCount: '个活跃项目',
    consolidatedLabel: '汇总',
    yourSiteBadge: '当前项目',
    deptCashBannerTitle: '部门备用金',
    deptCashBannerSub: '各部门备用金拨入与支出明细。',
    openBtn: '打开',
    noRecentTx: '暂无交易记录。',

    // Project Cash Balances
    projectBalancesTitle: '项目余额',
    projectBalancesSub: '',
    allProjectsFilter: '全部项目',
    balancePerProject: '备用金余额',
    projectSiteDetail: '地点',
    inflowTotalLabel: '拨入',
    expenseTotalLabel: '支出',
    remainingCashLabel: '余额',
    fundUtilization: '使用率',
    topUpFundBtn: '拨入',
    topUpModalTitle: '备用金拨入',
    topUpModalSub: '记录备用金拨入。',
    topUpAmountLabel: '金额 (IDR)',
    topUpSourceLabel: '来源',
    topUpDescLabel: '说明',
    topUpDateLabel: '日期',
    topUpSubmitBtn: '保存',
    statusSafe: '正常',
    statusLow: '偏低',
    statusCritical: '告急',
    actionAddTxForProject: '+ 支出',
    actionViewTxsForProject: '明细',

    formTitle: '新增支出',
    formSub: '',
    step1Title: '项目、日期与金额',
    step2Title: '费用类别与明细',
    step3Title: '单据附件与税费选项',
    projectCode: '项目',
    txDate: '交易日期',
    category: '类别',
    selectCategoryLabel: '选择费用类别 (1–9)',
    vendorName: '收款方 / 商户',
    vendorPlaceholder: '商户或收款人名称',
    description: '支出说明',
    descPlaceholder: '例如：购买发电机柴油...',
    exampleLabel: '示例：',
    quickAmountLabel: '快捷金额：',
    dept: '部门',
    pic: '责任人',
    invoiceNo: '单据号 / 发票号 (选填)',
    amountIdr: '支出金额 / 税前金额 (IDR)',
    taxSection: '税费与转账手续费 (VAT / WHT / Bank Charge)',
    taxSectionSub: '',
    hasPpn: 'PPN',
    hasPph23: 'PPh 23',
    submitTxBtn: '提交',
    saveAndSubmitBtn: '保存并提交申请',
    savingTxBusy: '正在保存...',
    receiptAttachment: '单据 / 收据附件',
    receiptAttachmentSub: '拍照扫描、从相册上传单据 (FairScan 四角矫正) 或选择文件',
    openFairScan: '扫描单据',
    scanCameraBtn: '拍照扫描',
    uploadGalleryBtn: '相册上传单据',
    chooseFileBtn: '选择文件',
    optionalLabel: '(选填)',
    activeLabel: '已启用',
    viewBtn: '查看',
    deleteBtn: '删除',
    resetBtn: '重置',

    txListTitle: '收支明细',
    txListSub: '',
    searchPlaceholder: '搜索说明、收款方、凭证号...',
    filterAll: '全部',
    filterPending: '待审',
    filterApproved: '已批',
    filterRejected: '驳回',
    allDeptsFilter: '全部部门',
    syncBtn: '同步',
    syncingBtn: '同步中...',
    sortByLabel: '排序：',
    colDate: '日期',
    colVoucher: '凭证号',
    colDescVendor: '摘要与收款方',
    colCategory: '分类',
    colAmount: '金额 (IDR)',
    colStatus: '状态',
    colActions: '操作',
    viewDetail: '详情',
    printA5: '打印 A5',
    editBtn: '编辑 / 单据',
    bulkSelected: '已选',
    bulkTotal: '合计',
    bulkPrintVoucher: '打印 A5',
    bulkApprove: '批准',
    bulkReject: '驳回',
    clearSelection: '取消',
    selectAll: '全选',
    deselectAll: '取消全选',
    previewBtn: '详情',
    printBatchBtn: '批量打印',
    directApprove: '直接批准',
    previewDocModal: '交易详情',
    previewVoucherModal: '凭证预览 (A5)',

    approvalTitle: '审批列表',
    approvalSub: '阶段 1 (Site Manager) → 阶段 2 (Project Manager)',
    pendingCountLabel: '待审',
    roleSiteManagerInfo: 'Site Manager (阶段 1)',
    roleProjectManagerInfo: 'Project Manager (阶段 2)',
    stageAll: '全部',
    stage1Sm: '阶段 1: Site Manager',
    stage2Pm: '阶段 2: Project Manager',
    noPendingApprovals: '暂无待审项',
    noPendingApprovalsSub: '所有单据均已处理。',
    approveBtnSm: '批准 (Site Manager)',
    approveBtnPm: '批准 (Project Manager)',
    approveDirectBothBtn: '直接批准 (Site Manager & Project Manager)',
    approveFinalPmBtn: '最终批准 (Project Manager)',
    rejectBtn: '驳回',
    confirmRejectBtn: '确认驳回',
    rejectReasonLabel: '驳回原因：',
    rejectReasonPlaceholder: '输入修改意见或驳回原因...',
    bulkApproveAllBtn: '批准所选',
    bulkRejectAllBtn: '驳回所选',
    bulkRejectModalTitle: '确认批量驳回',
    bulkRejectModalSub: '项将被驳回',
    bulkRejectReasonPlaceholder: '输入驳回原因...',
    inspectVoucherNotaBtn: '查看凭证与单据',
    editNotaBtn: '编辑 / + 单据',
    notaAttached: '已附单据',
    noNota: '无单据',
    readOnlyMode: '只读模式',

    printViewTitle: '凭证打印',
    printViewSub: 'A5 模板 (FI-FIN-0213-04-RO)',
    printSelectedBtn: '打印所选',
    printBatchTitle: '已批凭证',
    printCountTimes: '已印',
    printedVoucherSuccess: '凭证已生成打印！',
    waitingSmBadge: '待 Site Manager 审批',
    waitingPmBadge: '待 Project Manager 审批',
    noPrintVouchersTitle: '当前分类下暂无凭证',
    noPrintVouchersSub: '请切换筛选条件或通过“登记支出”新增记录。',

    filterReportTitle: '报表筛选与分析周期',
    resetFilterBtn: '重置筛选',
    selectProjectLabel: '选择项目：',
    startDateLabel: '开始日期：',
    endDateLabel: '结束日期：',
    quickPresetLabel: '快捷周期：',
    presetAllTime: '全部时间',
    presetToday: '今天',
    presetThisMonth: '本月',
    presetLastMonth: '上月',
    presetLast30Days: '近 30 天',
    categoryBreakdownTitle: '按 9 项标准费用类别统计',
    filteredTxBadge: '条筛选记录',

    adminConfigTitle: '系统管理与配置',
    saveChangesBtn: '保存更改',
    resetLocalCacheTitle: '重置本地缓存',
    resetLocalCacheSub: '清空浏览器本地缓存并重新从 Google Sheets 拉取数据。',
    reloadBtn: '重新加载',
    clearCacheBtn: '清除缓存',
    pullProjectDataBtn: '拉取项目数据',
    createSheetTabBtn: '初始化工作表',

    statusApproved: '已批',
    statusPendingSm: 'Site Manager',
    statusPendingPm: 'Project Manager',
    statusRejected: '驳回',

    fairScanAutoBtn: '智能四点',
    fairScanFitNota: '比例 3:4',
    fairScanRotate: '旋转 90°',
    fairScanFullFrame: '全幅',
    fairScanLoupeActive: 'FairScan 已启用',
    fairScanUpload: '上传照片',
    fairScanDeskewWarp: '下一步 →',
    fairScanAutoContrast: '增强对比度',
    fairScanAutoPdf: '保存 PDF',

    // v3.11.0: User Management & Profile
    userMgmtTitle: '用户管理',
    userMgmtSub: '管理账户与权限',
    addUserBtn: '添加用户',
    editUserBtn: '编辑',
    deleteUserBtn: '删除',
    resetPasswordBtn: '重置密码',
    userNameLabel: '姓名',
    userEmailLabel: '邮箱',
    userRoleLabel: '角色',
    userDeptLabel: '部门',
    userProjectLabel: '项目',
    userStatusLabel: '状态',
    userPositionLabel: '职位',
    userPhoneLabel: '电话',
    userLanguageLabel: '语言',
    resetPasswordTitle: '重置密码',
    newPasswordLabel: '新密码',
    newPasswordPlaceholder: '至少 6 位...',
    changePasswordTitle: '修改密码',
    changePasswordSub: '',
    currentPasswordLabel: '当前密码',
    newPasswordFieldLabel: '新密码',
    confirmPasswordLabel: '确认密码',
    updatePasswordBtn: '更新密码',
    passwordStrengthWeak: '弱',
    passwordStrengthFair: '中',
    passwordStrengthStrong: '强',
    passwordMismatch: '密码不一致',
    userProfileTitle: '个人资料',
    saveProfileBtn: '保存',
    uploadAvatarBtn: '上传照片',
    cancelBtn: '取消',
    saveBtn: '保存',
    closeBtn: '关闭',
    umTitleAdmin: '用户管理',
    umTitleSelf: '我的资料',
    umPullFromSheet: '拉取表格',
    umPullFromSheetBusy: '拉取中...',
    umSyncToSheet: '同步表格',
    umSyncToSheetBusy: '同步中...',
    umAddUser: '+ 新增用户',
    umOpenSheetTab: "打开 '{tab}'",
    umHidePassword: '隐藏',
    umShowPassword: '显示',
    umChangeMyPassword: '修改密码',
    umChangeResetPassword: '重置密码',
    umEditMyProfile: '编辑资料',
    umEditUser: '编辑',
    umDeleteUser: '删除',
    umAddNewUser: '新增用户',
    umEditUserModal: '编辑用户',
    umUploadPhotoBusy: '处理中...',
    umUploadPhoto: '上传照片',
    umRemovePhoto: '移除',
    umOperatorOption: 'OPERATOR (查看与打印)',
    umCustomColsHeader: '附加列',
    umCustomColsToggleAdd: '+ 添加列',
    umCustomColsToggleCancel: '取消',
    umCustomColsDelete: '删除',
    umSaveUser: '保存',
    umSavingPassword: '保存中...',
    umUpdatePassword: '更新密码',
    umImgProcessFail: '不支持的图片格式。',
    umEmailNameRequired: '邮箱和姓名为必填项',
    umEmptyList: '暂无用户。',
    umColPhoto: '照片',
    umColName: '姓名',
    umColEmail: '邮箱',
    umColRole: '角色',
    umColDept: '部门',
    umColProject: '项目',
    umColStatus: '状态',
    umColActions: '操作',
    umFilterAll: '全部',
    umFilterActive: '启用',
    umFilterInactive: '停用',
    umSearchPlaceholder: '搜索姓名或邮箱...',
    umConfirmDeleteTitle: '删除用户?',
    umConfirmDeleteMsg: '用户将被永久删除。',
    navManageUsers: '用户管理',
    scanCamera: '相机扫描',
    uploadGalleryReceipt: '从相册上传',
    chooseFile: '选择文件',
    appOnlineStatus: '系统在线',
    appOfflineStatus: '系统离线',
    languageLabel: '语言',
    configureWebhook: '配置 Webhook',
    submitBtn: '提交报销',
    detailBtn: '详情',
    editAddReceiptBtn: '编辑 / + 票据',
    delete: '删除',
    inspectVoucherReceiptBtn: '核对凭证与票据',
    approveBothBtn: '直接批准 (Site Manager & Project Manager)',
    approveFinalBtn: '最终批准 (Project Manager)',
    approveSmBtn: '批准 Site Manager',
    approvePmBtn: '批准 Project Manager',
    waitingSiteManager: '等待 Site Manager',
    waitingProjectManager: '等待 Project Manager',
    printPdfA5: '打印 / PDF A5',
  }
};

export type TranslationFunction = Translations & {
  (key: keyof Translations, params?: Record<string, any>): string;
};

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslationFunction;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const STORAGE_LANG_KEY = 'gate_petty_cash_lang';

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LANG_KEY) as Language;
      if (saved && (saved === 'id' || saved === 'en' || saved === 'zh')) {
        return saved;
      }
    } catch {
      // Safe fallback
    }
    return 'id';
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(STORAGE_LANG_KEY, lang);
    } catch {
      // Safe fallback
    }
  };

  const dict = TRANSLATIONS[language];
  const t = Object.assign(
    (key: keyof Translations, params?: Record<string, any>) => {
      let val = dict[key] || '';
      if (params) {
        Object.keys(params).forEach(p => {
          val = val.replace(new RegExp(`\\{${p}\\}`, 'g'), String(params[p]));
        });
      }
      return val;
    },
    dict
  ) as TranslationFunction;

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextType {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}

export const useTranslation = useLanguage;

interface LanguageSwitcherProps {
  className?: string;
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md';
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  className = '',
  variant = 'light',
  size = 'sm'
}) => {
  const { language, setLanguage } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const options: { code: Language; label: string; fullLabel: string; flag: string }[] = [
    { code: 'id', label: 'ID', fullLabel: 'Bahasa Indonesia', flag: '🇮🇩' },
    { code: 'en', label: 'EN', fullLabel: 'English', flag: '🇬🇧' },
    { code: 'zh', label: 'ZH', fullLabel: '中文 (Chinese)', flag: '🇨🇳' }
  ];

  const currentOption = options.find(opt => opt.code === language) || options[0];
  const isDark = variant === 'dark';

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={dropdownRef} className={`relative inline-block text-left select-none ${className}`}>
      {/* Trigger Button: Flag Only with Subtle Dropdown Arrow */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-haspopup="true"
        aria-expanded={isOpen}
        title={`Pilih Bahasa (${currentOption.fullLabel})`}
        className={`flex items-center justify-center gap-1 rounded-lg border transition-all duration-200 cursor-pointer ${
          size === 'sm' ? 'px-2 py-1 min-w-[38px]' : 'px-2.5 py-1.5 min-w-[44px]'
        } ${
          isDark
            ? isOpen
              ? 'bg-white/20 border-emerald-400 text-white shadow-md'
              : 'bg-white/10 hover:bg-white/15 border-white/20 text-white'
            : isOpen
            ? 'bg-slate-200 border-slate-300 text-slate-900 shadow-xs'
            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
        }`}
      >
        <span className={`${size === 'sm' ? 'text-base' : 'text-lg'} leading-none`}>
          {currentOption.flag}
        </span>
        <ChevronDown
          className={`w-3 h-3 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-emerald-500' : isDark ? 'text-slate-400' : 'text-slate-500'
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          role="menu"
          className={`absolute right-0 mt-1.5 w-44 rounded-xl shadow-xl border p-1 z-50 animate-fadeIn ${
            isDark
              ? 'bg-slate-900/95 backdrop-blur-xl border-slate-700/80 text-slate-200'
              : 'bg-white border-slate-200 text-slate-800'
          }`}
        >
          <div className="px-2.5 py-1.5 border-b border-slate-100/10 mb-1">
            <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-400'}`}>
              Pilih Bahasa / Language
            </span>
          </div>
          {options.map(opt => {
            const isActive = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                role="menuitem"
                onClick={() => {
                  setLanguage(opt.code);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                  isActive
                    ? isDark
                      ? 'bg-emerald-600/30 text-emerald-300 font-bold border border-emerald-500/30'
                      : 'bg-emerald-50 text-emerald-800 font-bold border border-emerald-200'
                    : isDark
                    ? 'hover:bg-slate-800 hover:text-white'
                    : 'hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-base leading-none">{opt.flag}</span>
                  <span className="truncate">{opt.fullLabel}</span>
                </div>
                {isActive && <Check className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
