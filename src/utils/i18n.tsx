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
  loginDemoAccountBtn: string;
  loginDemoAccountSub: string;
  loginDemoAccountBadge: string;
  demoViewerBannerTitle: string;
  demoViewerBannerDesc: string;
  demoViewerFormNotice: string;
  demoViewerReadOnlyTag: string;
  demoViewerSubmitBlocked: string;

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
  vendorName: string;
  vendorPlaceholder: string;
  description: string;
  descPlaceholder: string;
  quickAmountLabel: string;
  dept: string;
  pic: string;
  invoiceNo: string;
  amountIdr: string;
  taxSection: string;
  taxSectionSub: string;
  whtBaseLabel: string;
  whtBasePlaceholder: string;
  whtBaseExceeds: string;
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
  smBypassNote: string;
  /** v3.19.0: cleared-state placeholder shown where an approval name was removed (scan page / log modal). */
  sm_scan_cleared: string;

  // v3.19.0 Signer Management (Super Admin) — sm_ prefix per spec §8
  sm_hdr_title: string;
  sm_hdr_subtitle: string;
  sm_safety_title: string;
  sm_safety_body: string;
  sm_tab_signers: string;
  sm_tab_audit: string;
  sm_stat_total: string;
  sm_stat_active: string;
  sm_stat_resigned: string;
  sm_search_placeholder: string;
  sm_filter_all: string;
  sm_filter_pm: string;
  sm_filter_sm: string;
  sm_filter_pic: string;
  sm_col_name: string;
  sm_col_role: string;
  sm_col_vouchers: string;
  sm_col_status: string;
  sm_col_projects: string;
  sm_col_actions: string;
  sm_badge_active: string;
  sm_badge_resigned: string;
  sm_badge_cleared: string;
  sm_action_clear: string;
  sm_action_resign: string;
  sm_action_reassign: string;
  sm_empty_title: string;
  sm_empty_body: string;
  sm_loading: string;
  sm_error_title: string;
  sm_error_body: string;
  sm_error_retry: string;
  sm_clear_title: string;
  sm_clear_body1: string;
  sm_clear_body2: string;
  sm_clear_body3: string;
  sm_clear_cancel: string;
  sm_clear_confirm: string;
  sm_clear_toast: string;
  sm_clear_undo: string;
  sm_clear_countdown: string;
  sm_undone_toast: string;
  sm_resign_title: string;
  sm_resign_body1: string;
  sm_resign_body2: string;
  sm_resign_body3: string;
  sm_resign_preview: string;
  sm_resign_before: string;
  sm_resign_after: string;
  sm_resign_cancel: string;
  sm_resign_confirm: string;
  sm_resign_success: string;
  sm_reassign_step1_title: string;
  sm_reassign_step1_of: string;
  sm_reassign_from: string;
  sm_reassign_to: string;
  sm_reassign_select_placeholder: string;
  sm_reassign_helper: string;
  sm_reassign_back: string;
  sm_reassign_cancel: string;
  sm_reassign_next: string;
  sm_reassign_step2_title: string;
  sm_reassign_step2_of: string;
  sm_scope_all: string;
  sm_scope_all_desc: string;
  sm_scope_pending: string;
  sm_scope_pending_desc: string;
  sm_scope_project: string;
  sm_scope_project_desc: string;
  sm_scope_project_label: string;
  sm_reassign_step3_title: string;
  sm_reassign_step3_of: string;
  sm_review_from: string;
  sm_review_to: string;
  sm_review_scope: string;
  sm_review_count: string;
  sm_review_projects: string;
  sm_review_warning: string;
  sm_reassign_confirm: string;
  sm_reassign_success_title: string;
  sm_reassign_success_body: string;
  sm_reassign_success_close: string;
  sm_audit_all: string;
  sm_audit_clear: string;
  sm_audit_resign: string;
  sm_audit_reassign: string;
  sm_audit_undo: string;
  sm_audit_settings: string;
  sm_hide_retired_label: string;
  sm_hide_retired_title: string;
  sm_hide_retired_sm_label: string;
  sm_hide_retired_sm_title: string;
  sm_hide_retired_pm_label: string;
  sm_hide_retired_pm_title: string;
  sm_hide_global_note: string;
  sm_audit_col_time: string;
  sm_audit_col_admin: string;
  sm_audit_col_action: string;
  sm_audit_col_signer: string;
  sm_audit_col_old: string;
  sm_audit_col_new: string;
  sm_audit_col_records: string;
  sm_act_clear: string;
  sm_act_resign: string;
  sm_act_reassign: string;
  sm_act_undo: string;
  sm_audit_empty_title: string;
  sm_audit_empty_body: string;
  /** v3.19.0: generic failure toast for a signer-management backend call. */
  sm_action_failed: string;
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
  navSignerManagement: string;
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
  makerEditLockedBadge: string;
  makerEditLockedMsg: string;
  delete: string;
  inspectVoucherReceiptBtn: string;
  approveBothBtn: string;
  approveFinalBtn: string;
  approveSmBtn: string;
  approvePmBtn: string;
  approvePmAutoSmBtn: string;
  waitingSiteManager: string;
  waitingProjectManager: string;
  printPdfA5: string;
  // v3.16.0 — Phase 2 Google Drive ADMIN connect block + error-code display (P0 i18n)
  loginConnectGoogleDriveAdmin: string;
  loginOpeningGoogleLogin: string;
  loginVerifyingAdmin: string;
  loginNotConnectedAdminNote: string;
  loginConnectedAs: string;
  loginDisconnect: string;
  loginFailedOpenGoogleLogin: string;
  loginAdminVerifyFailedWebhook: string;
  loginOnlyAdminCanConnectDrive: string;
  appGoogleDriveConnectedAs: string;
  loginErrGisLoadFailed: string;
  loginErrGisUnavailable: string;
  loginErrLoginCancelled: string;
  loginErrEmptyToken: string;
  loginErrEmailNotFound: string;
  loginErrUsersUnreadable: string;
  loginErrNotAdminRole: string;
  loginErrEmailNotRegistered: string;
  // v3.16.0 P1 — OfflineIndicator + BrandLogos alt text
  offlineModeActive: string;
  offlinePendingSync: string;
  brandAltGateApp: string;
  brandAltGate: string;
  brandAltGeotekindoPolos: string;
  brandAltGeoharbourPolos: string;
  brandAltGeotekindoColor: string;
  brandAltGeoharbourColor: string;
  // v3.16.0 P1 — DeleteConfirmationModal + GateSplashScreen + SettingsPanel
  delTitle: string;
  delConfirmQuestion: string;
  delWarningDetail: string;
  delVoucherNoLabel: string;
  delDateLabel: string;
  delVendorLabel: string;
  delDescriptionLabel: string;
  delAmountLabel: string;
  delConfirmBtn: string;
  splashLoading: string;
  splashFullTitle: string;
  splashPettyCashTagline: string;
  splashVerifyingAccount: string;
  settingsDeviceUnknown: string;
  settingsDeviceMobile: string;
  settingsDeviceDesktop: string;
  settingsBrowserOther: string;
  settingsAllSessionsRevoked: string;
  settingsServerUnreachable: string;
  settingsActiveSessionsTitle: string;
  settingsActiveSessionsSubtitle: string;
  settingsLoading: string;
  settingsReloadBtn: string;
  settingsNoActiveSessions: string;
  settingsThisDeviceBadge: string;
  settingsSessionMeta: string;
  settingsRevokingSessions: string;
  settingsClickAgainToConfirm: string;
  settingsLogoutAllBtn: string;
  // v3.16.0 i18n — VersionCheckBanner (P1)
  verBannerNewVersion: string;
  verBannerRefreshBtn: string;
  verBannerRefreshTitle: string;
  verBannerDismissTitle: string;
  // v3.16.0 i18n — VersionFreshnessPanel (P1)
  verFreshTitle: string;
  verFreshSubtitle: string;
  verFreshCheckNow: string;
  verFreshChecking: string;
  verFreshAppVersion: string;
  verFreshBuildTime: string;
  verFreshLastSync: string;
  verFreshNoFullSync: string;
  verFreshDataSource: string;
  verFreshSourceLocalQueue: string;
  verFreshSourceLocalQueueDetail: string;
  verFreshSourceSheets: string;
  verFreshSourceSheetsDetail: string;
  verFreshSourceLocalCache: string;
  verFreshSourceLocalCacheDetail: string;
  verFreshCheckFailed: string;
  verFreshNewVersionDetected: string;
  verFreshUpToDate: string;
  verFreshFooterHint: string;
  // v3.16.1 — Reset Cache button (VersionFreshnessPanel + LoginPage) and its
  // confirmation dialog.
  verFreshResetCacheBtn: string;
  verFreshResettingCache: string;
  verFreshResetCacheTitle: string;
  resetCacheConfirmText: string;
  resetCacheConfirmBtn: string;
  // v3.16.0 i18n — InstructionModal (P1). Long instructional sentences with
  // inline <strong>/<em> emphasis are split into segment keys (Pre/F*/Sep/
  // Mid/Post/End) so every visible string routes through t.* while the
  // emphasis markup stays byte-identical.
  instrEyebrow: string;
  instrTitle: string;
  instrCloseAria: string;
  instrTabInput: string;
  instrTabPrint: string;
  instrTabReport: string;
  instrTabSummary: string;
  instrFooterBrand: string;
  instrCloseBtn: string;
  instrInputTitle: string;
  instrInputSubtitle: string;
  instrInputS1Title: string;
  instrInputS1Pre: string;
  instrInputS1F1: string;
  instrInputS1Sep1: string;
  instrInputS1F2: string;
  instrInputS1Sep2: string;
  instrInputS1F3: string;
  instrInputS1Sep3: string;
  instrInputS1F4: string;
  instrInputS1End: string;
  instrInputS2Title: string;
  instrInputS2Pre: string;
  instrInputS2F1: string;
  instrInputS2Post: string;
  instrInputS3Title: string;
  instrInputS3Pre: string;
  instrInputS3F1: string;
  instrInputS3M1: string;
  instrInputS3F2: string;
  instrInputS3M2: string;
  instrInputS3F3: string;
  instrInputS3M3: string;
  instrInputS3F4: string;
  instrInputS3Post: string;
  instrInputOpenBtn: string;
  instrPrintTitle: string;
  instrPrintSubtitle: string;
  instrPrintS1Title: string;
  instrPrintS1Pre: string;
  instrPrintS1F1: string;
  instrPrintS1Post: string;
  instrPrintS2Title: string;
  instrPrintS2Pre: string;
  instrPrintS2F1: string;
  instrPrintS2Post: string;
  instrPrintS3Title: string;
  instrPrintS3Body: string;
  instrPrintOpenBtn: string;
  instrReportTitle: string;
  instrReportSubtitle: string;
  instrReportS1Title: string;
  instrReportS1Pre: string;
  instrReportS1F1: string;
  instrReportS1M1: string;
  instrReportS1F2: string;
  instrReportS1Sep: string;
  instrReportS1F3: string;
  instrReportS1End: string;
  instrReportS2Title: string;
  instrReportS2Pre: string;
  instrReportS2F1: string;
  instrReportS2Sep1: string;
  instrReportS2F2: string;
  instrReportS2Sep2: string;
  instrReportS2F3: string;
  instrReportS2End: string;
  instrReportS3Title: string;
  instrReportS3Body: string;
  instrReportOpenBtn: string;
  instrSummaryTitle: string;
  instrSummarySubtitle: string;
  instrSummaryS1Title: string;
  instrSummaryS1Body: string;
  instrSummaryS2Title: string;
  instrSummaryS2Body: string;
  instrSummaryS3Title: string;
  instrSummaryS3Pre: string;
  instrSummaryS3Em: string;
  instrSummaryS3Post: string;
  instrSummaryOpenBtn: string;

  // ── EditTransactionModal (v3.16.0 i18n: P1 full coverage) ──
  editTxTitle: string;
  editTxCloseAria: string;
  editTxAttachmentTitle: string;
  editTxAttachmentHint: string;
  editTxAttachedBadge: string;
  editTxNoAttachmentBadge: string;
  editTxCurrentAttachment: string;
  editTxOpenBtn: string;
  editTxScanCameraBtn: string;
  editTxUploadGalleryBtn: string;
  editTxPickFileBtn: string;
  editTxDriveLinkBtn: string;
  editTxDriveLinkCloseBtn: string;
  editTxDriveLinkLabel: string;
  editTxNewFilesReady: string; // {count}
  editTxNewBadge: string;
  editTxPreviewTitle: string;
  editTxRemoveFileTitle: string;
  editTxDateLabel: string;
  editTxAmountDppLabel: string;
  editTxAmountInLabel: string;
  editTxAmountPlaceholder: string;
  editTxVendorLabel: string;
  editTxVendorPlaceholder: string;
  editTxDescLabel: string;
  editTxCategoryLabel: string;
  editTxInvNoLabel: string;
  editTxInvNoPlaceholder: string;
  editTxPicLabel: string;
  editTxDeptLabel: string;
  editTxTaxTitle: string;
  editTxDppTag: string;
  editTxVatLabel: string;
  editTxWhtLabel: string;
  editTxWhtDeduction: string; // {rate}
  editTxNoNpwpLabel: string;
  editTxNpwpPlaceholder: string;
  editTxBankChargePlaceholder: string;
  editTxNetLabel: string;
  editTxSavingBtn: string;
  editTxSaveBtn: string;
  editTxErrDate: string;
  editTxErrVendor: string;
  editTxErrDesc: string;
  editTxErrCategory: string;
  editTxErrAmount: string;
  // ── HeaderFormatSetupDashboard (v3.16.0 i18n: P1 full coverage) ──
  hdrAuditRefreshed: string;
  hdrAuditFailed: string;
  hdrProgress1: string;
  hdrProgress2: string;
  hdrProgress3: string;
  hdrResultSuccessTitle: string;
  hdrResultFailTitle: string;
  hdrEnsureAdminAccess: string;
  hdrSystemError: string;
  hdrFailedWith: string;
  hdrErrorTitle: string;
  hdrCheckNetwork: string;
  hdrTextPlain: string;
  hdrStatusMatch: string;
  hdrStatusTitleUpdate: string;
  hdrStatusNewColumn: string;
  hdrStatusCustom: string;
  hdrAccessDeniedTitle: string;
  hdrAccessDeniedPre: string;
  hdrAccessDeniedPost: string;
  hdrYourRole: string;
  hdrSuperAdminOnly: string;
  hdrGoogleConnected: string;
  hdrWebhookActive: string;
  hdrNotConnected: string;
  hdrSheetId: string;
  hdrPageTitle: string;
  hdrPageDescPre: string;
  hdrPageDescStrong: string;
  hdrPageDescMid: string;
  hdrPageDescEm: string;
  hdrPageDescPost: string;
  hdrLoginAdminTitle: string;
  hdrLoginAdminBtn: string;
  hdrCheckNowTitle: string;
  hdrChecking: string;
  hdrCheckNow: string;
  hdrOpenSheets: string;
  sheetIdMissing: string;
  sessionExpired: string;
  hdrSafetyTitle: string;
  hdrNonDestructive: string;
  hdrSafetyDescPre1: string;
  hdrSafetyDescEm1: string;
  hdrSafetyDescMid1: string;
  hdrSafetyDescEm2: string;
  hdrSafetyDescMid2: string;
  hdrSafetyDescPost: string;
  hdrApplyAllTitle: string;
  hdrApplying: string;
  hdrApplyAllBtn: string;
  hdrTabDb: string;
  hdrColumnsUnit: string;
  hdrTabUsers: string;
  hdrApplyTabBtn: string;
  hdrSumTabName: string;
  hdrSumDataRows: string;
  hdrSumDataRowsValue: string;
  hdrSumStdCols: string;
  hdrSumStdColsValue: string;
  hdrSumCustomCols: string;
  hdrSumCustomColsValue: string;
  hdrMappingTitle: string;
  hdrMappingTabDb: string;
  hdrMappingTabUsers: string;
  hdrMappingSubtitle: string;
  hdrMappingTotalCols: string;
  hdrThColumn: string;
  hdrThStdTitle: string;
  hdrThCurrentTitle: string;
  hdrThFormat: string;
  hdrThStatus: string;
  hdrThDescription: string;
  hdrMandatory: string;
  hdrNotInRow1: string;
  hdrConfirmTitle: string;
  hdrConfirmTarget: string;
  hdrConfirmTargetAll: string;
  hdrConfirmTargetDb: string;
  hdrConfirmTargetUsers: string;
  hdrConfirmSafe: string;
  hdrConfirmNoOverwritePre: string;
  hdrConfirmNoOverwriteEm: string;
  hdrConfirmNoOverwritePost: string;
  hdrConfirmLi1Pre: string;
  hdrConfirmLi1Em: string;
  hdrConfirmLi1Post: string;
  hdrConfirmLi2Pre: string;
  hdrConfirmLi2Sep: string;
  hdrConfirmLi2Post: string;
  hdrConfirmLi3: string;
  hdrConfirmApplyBtn: string;
  hdrApplyingTitle: string;
  hdrProcessingApi: string;
  hdrDontClose: string;
  hdrStatusOk: string;
  hdrStatusFail: string;
  hdrDetailsLabel: string;
  hdrCloseBtn: string;
  // ── ReceiptScannerModal (v3.16.0 i18n: P1 full coverage) ──
  scanTitle: string;
  scanSubtitle: string;
  scanCloseAria: string;
  scanStep1: string;
  scanStep2: string;
  scanAuto4Title: string;
  scanAuto4Btn: string;
  scanFitBtn: string;
  scanRotateBtn: string;
  scanResetBtn: string;
  scanMagneticBadge: string;
  scanGalleryBtn: string;
  scanEmptyTitle: string;
  scanEmptyDescPre: string;
  scanEmptyDescEm: string;
  scanEmptyDescPost: string;
  scanOpenCameraBtn: string;
  scanUploadGalleryBtn: string;
  scanAutoHintStrong: string;
  scanAutoHintRest: string;
  scanPreviewBtn: string;
  scanProcessAttachBtn: string;
  scanDoneTitle: string;
  scanDoneDescPre: string;
  scanDoneDescMid: string;
  scanDoneDescPost: string;
  scanDownloadBtn: string;
  scanDocProjectLabel: string;
  scanDocDateLabel: string;
  scanDocPettyCashLabel: string;
  scanImgAlt: string;
  scanDocFooterText: string;
  scanBackToCropBtn: string;
  scanAttachBtn: string;
  scanStatusLocked: string;
  scanStatusAutoLocked: string;
  scanStatusRotated: string;
  scanStatusFit: string;
  scanStatusReset: string;
  scanStatusAttached: string;
  scanStatusProcessed: string;
  scanStatusDownloaded: string;
  scanStatusAttachedForm: string;
  // ── DeptCashOnHandDashboard (v3.16.0 i18n: P1 full coverage) ──
  deptCashLoadFailed: string;
  deptCashServerUnreachable: string;
  deptCashCreateSheetFailed: string;
  deptCashHeadersCopied: string;
  deptCashErrAmount: string;
  deptCashErrDept: string;
  deptCashSaveFailed: string;
  deptCashTitle: string;
  deptCashDesc: string;
  deptCashPullTitle: string;
  deptCashSyncing: string;
  deptCashPullBtn: string;
  deptCashCreateTabTitle: string;
  deptCashCreating: string;
  deptCashCreateTabBtn: string;
  deptCashAddBtn: string;
  deptCashKpiTransfer: string;
  deptCashKpiTransferSub: string;
  deptCashKpiSafetyNetSuffix: string;
  deptCashKpiExpense: string;
  deptCashKpiVouchersApproved: string;
  deptCashKpiRemaining: string;
  deptCashDeficit: string;
  deptCashAvailable: string;
  deptCashKpiUtilization: string;
  deptCashTabDepts: string;
  deptCashTabHistory: string;
  deptCashTabSources: string;
  deptCashSheetWord: string;
  deptCashSafetyStrong1: string;
  deptCashSafetyMid1: string;
  deptCashSafetyMid2: string;
  deptCashSafetyPost: string;
  deptCashShowAll: string;
  deptCashFilterSafetyNet: string;
  deptCashFilterAll: string;
  deptCashSafetyNetTerm: string;
  deptCashDeptsUnit: string;
  deptCashEmptyTitle: string;
  deptCashEmptyDescPre: string;
  deptCashEmptyDescMid: string;
  deptCashEmptyDescPost: string;
  deptCashEmptyAddBtn: string;
  deptCashNoMatchDesc: string;
  deptCashResetFilterBtn: string;
  deptCashCardTransferCount: string;
  deptCashCardNotaCount: string;
  deptCashLow: string;
  deptCashSafe: string;
  deptCashCardTransferLabel: string;
  deptCashCardNotaLabel: string;
  deptCashCardDirectLabel: string;
  deptCashTopUpBtn: string;
  deptCashTxTitle: string;
  deptCashTxBtn: string;
  deptCashSearchPlaceholder: string;
  deptCashAllDeptsOption: string;
  deptCashThOrder: string;
  deptCashThDate: string;
  deptCashThSource: string;
  deptCashThDept: string;
  deptCashThTransfer: string;
  deptCashThDetail: string;
  deptCashThPic: string;
  deptCashNoData: string;
  deptCashSourceCount: string;
  deptCashSourceTotalLabel: string;
  deptCashSourceDescPre: string;
  deptCashSourceDescPost: string;
  deptCashAddModalTitle: string;
  deptCashLabelDept: string;
  deptCashDeptPlaceholder: string;
  deptCashDeptHint: string;
  deptCashLabelAmount: string;
  deptCashAmountPlaceholder: string;
  deptCashLabelDate: string;
  deptCashLabelPic: string;
  deptCashPicPlaceholder: string;
  deptCashLabelOrder: string;
  deptCashOrderPlaceholder: string;
  deptCashLabelDetail: string;
  deptCashDetailPlaceholder: string;
  deptCashSavingBtn: string;
  deptCashSaveBtn: string;
  deptCashSetupTitle: string;
  deptCashSetupDesc: string;
  deptCashDiagTitle: string;
  deptCashDiagScriptUpdate: string;
  deptCashOpt1Title: string;
  deptCashOpt1Badge: string;
  deptCashOpt1DescPre: string;
  deptCashOpt1DescPost: string;
  deptCashOpt1Creating: string;
  deptCashOpt1Btn: string;
  deptCashOpt2Title: string;
  deptCashOpt2Badge: string;
  deptCashOpt2DescPre: string;
  deptCashOpt2DescMid: string;
  deptCashOpt2DescPost: string;
  deptCashOpt2DescTail: string;
  deptCashCopiedBadge: string;
  deptCashCopyHeadersBtn: string;
  deptCashOpenSheetBtn: string;
  deptCashOpt3Title: string;
  deptCashOpt3Desc: string;
  deptCashCodeFromRepo: string;
  deptCashRecheckBtn: string;
  deptCashCloseBtn: string;
  // ---- v3.16.4 Phase 1 MVP: project scoping (kit keys; projectCode/projectSite
  //      renamed to projCode/projSite because those names already exist in the
  //      v3.16.3 baseline with different values — existing keys never modified) ----
  allProjects: string;
  selectProject: string;
  projectAccess: string;
  assignProjectAccess: string;
  searchProjects: string;
  selectedNProjects: string;
  cashOnHandByProject: string;
  unassigned: string;
  totalNProjects: string;
  projects: string;
  projCode: string;
  projectName: string;
  projSite: string;
  projectStatus: string;
  projectAdmin: string;
  active: string;
  archived: string;
  createProject: string;
  viewOnly: string;
  addUserToProject: string;
  temporaryPassword: string;
  generatePassword: string;
  copyPassword: string;
  passwordCopied: string;
  mustChangePassword: string;
  emailAlreadyExists: string;
  projectSettings: string;
  projectDetails: string;
  usersInThisProject: string;
  noProjectAccess: string;
  noDataInProject: string;
  noProjectsYet: string;
  // v3.17.10 — Full Trilingual UI/UX & Button Coverage (Feishu/Email Admin, Version Parity, Approval Conveniences, Modals)
  verFreshBackendRepoVersion: string;
  verFreshBackendLiveLabel: string;
  verFreshBackendSyncBadge: string;
  verFreshBackendOutdatedBadge: string;
  verFreshBackendCopyHint: string;
  feishuPanelTitle: string;
  feishuPanelSub: string;
  feishuRefreshBtn: string;
  feishuStatusBotCard: string;
  feishuStatusActive: string;
  feishuStatusInactive: string;
  feishuSecretConfigured: string;
  feishuSecretMissing: string;
  feishuStatusEmailCard: string;
  feishuSenderLabel: string;
  feishuStatusMappingCard: string;
  feishuMappedUsersUnit: string;
  feishuTotalRegisteredUnit: string;
  feishuStatusLogCard: string;
  feishuSuccessCountUnit: string;
  feishuFailedTotalUnit: string;
  feishuTabConfig: string;
  feishuTabMappings: string;
  feishuTabLogs: string;
  feishuAutoSyncTitle: string;
  feishuAutoSyncDesc: string;
  feishuUseCurrentUrlBtn: string;
  feishuEnableBotTitle: string;
  feishuEnableBotSub: string;
  feishuEnableEmailTitle: string;
  feishuEnableEmailSub: string;
  feishuAppIdLabel: string;
  feishuAppSecretLabel: string;
  feishuDefaultChatIdLabel: string;
  feishuDefaultChatIdHint: string;
  feishuEmailSenderLabel: string;
  feishuGateAppUrlLabel: string;
  feishuUseThisUrlBtn: string;
  feishuCallbackNote: string;
  feishuSaveConfigBtn: string;
  feishuSavingBtn: string;
  feishuTestTitle: string;
  feishuTestSub: string;
  feishuTestChannelLabel: string;
  feishuTestChannelBoth: string;
  feishuTestChannelFeishu: string;
  feishuTestChannelEmail: string;
  feishuTestEmailTargetLabel: string;
  feishuTestOpenIdLabel: string;
  feishuTestSendBtn: string;
  feishuTestSendingBtn: string;
  feishuSearchMappingPlaceholder: string;
  feishuAutoLookupAllBtn: string;
  feishuManualAddBtn: string;
  feishuManualFormTitle: string;
  feishuCloseBtn: string;
  feishuSaveMappingBtn: string;
  feishuThUser: string;
  feishuThRoleProject: string;
  feishuThOpenId: string;
  feishuThChatId: string;
  feishuThNotifyStatus: string;
  feishuThActions: string;
  feishuConnectedBadge: string;
  feishuGroupOnlyBadge: string;
  feishuUnmappedBadge: string;
  feishuLookupBtn: string;
  feishuEditBtn: string;
  feishuLogDesc: string;
  feishuLogFilterAll: string;
  feishuLogEmpty: string;
  feishuThTime: string;
  feishuThEvent: string;
  feishuThChannel: string;
  feishuThTarget: string;
  feishuThStatus: string;
  feishuThDetail: string;
  approvalSuperAdminAuth: string;
  approvalFixVoucherBtn: string;
  approvalFixingVoucherBtn: string;
  approvalSmStage1Auth: string;
  approvalPmStage2Auth: string;
  approvalDemoReadOnly: string;
  approvalFilterMyTurn: string;
  approvalFilterAging: string;
  approvalAgeToday: string;
  approvalAgeStaleDays: string;
  approvalAgeDaysAgo: string;
  approvalPreviewNotaBtn: string;
  approvalRemindSmBtn: string;
  approvalRemindPmBtn: string;
  approvalRemindSendingBtn: string;
  feishuQuickModalBadge: string;
  feishuQuickViewNotaBtn: string;
  feishuQuickApproveNowBtn: string;
  feishuQuickConfirmRejectBtn: string;
  feishuQuickAlreadyProcessed: string;
  submitConfirmTitle: string;
  submitConfirmCancelBtn: string;
  submitConfirmYesBtn: string;
  submitConfirmBusyBtn: string;
  detailModalTitle: string;
  detailTabSplit: string;
  detailTabVoucher: string;
  detailTabNota: string;
  detailTabMeta: string;
  pdfModalTitle: string;
  pdfModalReady: string;
  pdfModalDownloadBtn: string;
  pdfModalOpenTabBtn: string;
  settingsManageUsersSub: string;
  settingsSetupHeaderSub: string;
  settingsMasterProjectsTitle: string;
  settingsDriveFolderTitle: string;
  settingsViewContentsBtn: string;
  settingsOpenDriveBtn: string;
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
    loginDemoAccountBtn: 'Masuk Akun Demo',
    loginDemoAccountSub: 'Coba tampilan dashboard & form (nominal disensor)',
    loginDemoAccountBadge: 'DEMO VIEWER',
    demoViewerBannerTitle: 'Mode Demo Viewer (Hanya Baca)',
    demoViewerBannerDesc: 'Semua angka nominal keuangan disensor. Keterangan transaksi, lampiran nota, dan pratinjau form input tetap dapat dilihat.',
    demoViewerFormNotice: 'Mode Demo Viewer: Anda dapat membuka dan mencoba mengisi form, namun pengiriman transaksi dinonaktifkan.',
    demoViewerReadOnlyTag: 'Hanya Baca',
    demoViewerSubmitBlocked: 'Akun Demo Viewer hanya dapat melihat tampilan form dan tidak dapat mengirim transaksi.',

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
    step2Title: 'Proyek & Tanggal',
    step3Title: 'Bukti Nota & Opsi Pajak',
    projectCode: 'Proyek',
    txDate: 'Tanggal Transaksi',
    category: 'Kategori',
    vendorName: 'Vendor / Toko',
    vendorPlaceholder: 'Nama toko / penerima',
    description: 'Uraian Pengeluaran',
    descPlaceholder: 'Contoh: Pembelian BBM solar genset...',
    quickAmountLabel: 'Nominal Cepat:',
    dept: 'Departemen',
    pic: 'PIC',
    invoiceNo: 'No. Nota / Invoice (Opsional)',
    amountIdr: 'Nominal Pengeluaran / DPP (IDR)',
    taxSection: 'Pajak & Biaya Transfer (PPN / WHT / Bank Charge)',
    taxSectionSub: '',
    whtBaseLabel: 'Dasar PPh (DPP)',
    whtBasePlaceholder: 'Kosongkan = pakai jumlah penuh',
    whtBaseExceeds: 'Dasar PPh tidak boleh melebihi jumlah kotor',
    hasPpn: 'PPN',
    hasPph23: 'PPh 23',
    submitTxBtn: 'SUBMIT',
    saveAndSubmitBtn: 'Simpan & Ajukan Transaksi',
    savingTxBusy: 'Menyimpan Transaksi...',
    receiptAttachment: 'Lampiran Nota / Kwitansi',
    receiptAttachmentSub: 'Scan kamera, upload foto nota dari galeri (FairScan 4-sudut), atau pilih file dokumen',
    openFairScan: 'Scan Nota',
    scanCameraBtn: 'Foto Kamera',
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
    smBypassNote: 'Disetujui otomatis oleh PM (tahap SM dilewati) — {time}',
    sm_scan_cleared: 'Nama approval telah dihapus',

    // v3.19.0 Signer Management — ID copy per spec
    sm_hdr_title: 'Pengelola Tanda Tangan',
    sm_hdr_subtitle: 'Kelola nama yang tercetak pada baris tanda tangan voucher',
    sm_safety_title: 'Semua perubahan tercatat di jejak audit',
    sm_safety_body: 'Tindakan "Hapus Nama" dapat dibatalkan dalam 8 detik. Tindakan "Tandai Resign" dan "Serahkan" tidak dapat dibatalkan.',
    sm_tab_signers: 'Daftar Penandatangan',
    sm_tab_audit: 'Jejak Audit',
    sm_stat_total: 'Total Penandatangan',
    sm_stat_active: 'Aktif',
    sm_stat_resigned: 'Resign',
    sm_search_placeholder: 'Cari nama penandatangan...',
    sm_filter_all: 'Semua Peran',
    sm_filter_pm: 'PM (Project Manager)',
    sm_filter_sm: 'SM (Site Manager)',
    sm_filter_pic: 'PIC (Person in Charge)',
    sm_col_name: 'Nama',
    sm_col_role: 'Peran',
    sm_col_vouchers: 'Jumlah Voucher',
    sm_col_status: 'Status',
    sm_col_projects: 'Proyek',
    sm_col_actions: 'Aksi',
    sm_badge_active: 'Aktif',
    sm_badge_resigned: 'Resign',
    sm_badge_cleared: 'Dihapus',
    sm_action_clear: 'Hapus Nama dari Tanda Tangan',
    sm_action_resign: 'Tandai sebagai Resign',
    sm_action_reassign: 'Serahkan ke Pengganti',
    sm_empty_title: 'Tidak ada penandatangan yang ditemukan',
    sm_empty_body: 'Coba ubah kata kunci pencarian atau filter peran',
    sm_loading: 'Memuat data penandatangan...',
    sm_error_title: 'Gagal memuat data',
    sm_error_body: 'Terjadi kesalahan saat mengambil data. Silakan coba lagi.',
    sm_error_retry: 'Coba Lagi',
    sm_clear_title: 'Hapus Nama dari Tanda Tangan?',
    sm_clear_body1: 'Nama **{name}** akan dihapus dari baris tanda tangan pada **{count} voucher**.',
    sm_clear_body2: 'Voucher yang sudah dicetak tidak akan berubah. Hanya cetakan ulang yang akan menampilkan perubahan.',
    sm_clear_body3: 'Anda dapat membatalkan tindakan ini dalam **8 detik** setelah konfirmasi.',
    sm_clear_cancel: 'Batal',
    sm_clear_confirm: 'Hapus Nama',
    sm_clear_toast: 'Nama dihapus dari {count} voucher.',
    sm_clear_undo: 'Batalkan',
    sm_clear_countdown: 'Tersisa {n}s',
    sm_undone_toast: 'Penghapusan dibatalkan. Nama telah dikembalikan.',
    sm_resign_title: 'Tandai sebagai Resign?',
    sm_resign_body1: '**{name}** akan ditandai sebagai resign pada **{count} voucher**.',
    sm_resign_body2: 'Nama tetap tercetak untuk keperluan audit, dengan label "(Resign)".',
    sm_resign_body3: 'Tindakan ini **tidak dapat dibatalkan**.',
    sm_resign_preview: 'Pratinjau tampilan tanda tangan:',
    sm_resign_before: 'Sebelum',
    sm_resign_after: 'Sesudah',
    sm_resign_cancel: 'Batal',
    sm_resign_confirm: 'Tandai Resign',
    sm_resign_success: '{name} telah ditandai sebagai resign pada {count} voucher.',
    sm_reassign_step1_title: 'Serahkan ke Pengganti',
    sm_reassign_step1_of: 'Langkah 1 dari 3',
    sm_reassign_from: 'Penandatangan lama',
    sm_reassign_to: 'Pengganti',
    sm_reassign_select_placeholder: 'Pilih pengganti...',
    sm_reassign_helper: 'Pilih pengguna aktif dengan peran yang sama ({role}).',
    sm_reassign_back: 'Kembali',
    sm_reassign_cancel: 'Batal',
    sm_reassign_next: 'Lanjutkan',
    sm_reassign_step2_title: 'Pilih Cakupan',
    sm_reassign_step2_of: 'Langkah 2 dari 3',
    sm_scope_all: 'Semua voucher',
    sm_scope_all_desc: 'Ganti nama di semua voucher ({count} lembar)',
    sm_scope_pending: 'Hanya voucher yang menunggu persetujuan',
    sm_scope_pending_desc: 'Hanya voucher dengan status Menunggu {role} ({count} lembar)',
    sm_scope_project: 'Berdasarkan proyek',
    sm_scope_project_desc: 'Pilih proyek mana saja yang akan dialihkan',
    sm_scope_project_label: 'Pilih proyek:',
    sm_reassign_step3_title: 'Tinjau & Konfirmasi',
    sm_reassign_step3_of: 'Langkah 3 dari 3',
    sm_review_from: 'Dari:',
    sm_review_to: 'Ke:',
    sm_review_scope: 'Cakupan:',
    sm_review_count: 'Jumlah voucher:',
    sm_review_projects: 'Proyek:',
    sm_review_warning: 'Tindakan ini **tidak dapat dibatalkan**. Semua perubahan akan tercatat di jejak audit.',
    sm_reassign_confirm: 'Serahkan Sekarang',
    sm_reassign_success_title: 'Berhasil Diserahkan',
    sm_reassign_success_body: '{count} voucher telah dialihkan dari **{oldName}** ke **{newName}**.',
    sm_reassign_success_close: 'Tutup',
    sm_audit_all: 'Semua Aksi',
    sm_audit_clear: 'Hapus Nama',
    sm_audit_resign: 'Tandai Resign',
    sm_audit_reassign: 'Serahkan',
    sm_audit_undo: 'Batalkan (Undo)',
    sm_audit_settings: 'Pengaturan Tampilan',
    sm_hide_retired_label: 'Sembunyikan Nama Signer Resign:',
    sm_hide_retired_title: 'Sembunyikan atau tampilkan kembali nama signer resign pada semua voucher. Berlaku global untuk semua pengguna dan perangkat.',
    sm_hide_retired_sm_label: 'Sembunyikan Nama SM Resign:',
    sm_hide_retired_sm_title: 'Sembunyikan nama Site Manager (SM / Checked By) yang berstatus Resign/Cleared pada semua voucher & QR. Tidak memengaruhi PM.',
    sm_hide_retired_pm_label: 'Sembunyikan Nama PM Resign:',
    sm_hide_retired_pm_title: 'Sembunyikan nama Project Manager (PM / Approve By) yang berstatus Resign/Cleared pada semua voucher & QR. Tidak memengaruhi SM.',
    sm_hide_global_note: 'Diatur oleh Super Admin dan berlaku otomatis untuk seluruh user di semua perangkat.',
    sm_audit_col_time: 'Waktu',
    sm_audit_col_admin: 'Admin',
    sm_audit_col_action: 'Aksi',
    sm_audit_col_signer: 'Penandatangan',
    sm_audit_col_old: 'Nilai Lama',
    sm_audit_col_new: 'Nilai Baru',
    sm_audit_col_records: 'Jumlah Record',
    sm_act_clear: 'Hapus Nama',
    sm_act_resign: 'Tandai Resign',
    sm_act_reassign: 'Serahkan',
    sm_act_undo: 'Dibatalkan',
    sm_audit_empty_title: 'Belum ada catatan audit',
    sm_audit_empty_body: 'Setiap perubahan pada nama penandatangan akan tercatat di sini.',
    sm_action_failed: 'Aksi gagal dijalankan. Silakan coba lagi.',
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
    navSignerManagement: 'Kelola Signer',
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
    makerEditLockedBadge: 'Terkunci (Tahap PM)',
    makerEditLockedMsg: 'Transaksi yang sudah sampai tahap approval PM tidak dapat diedit oleh user Maker.',
    delete: 'Hapus',
    inspectVoucherReceiptBtn: 'Periksa Voucher & Nota',
    approveBothBtn: 'Setujui Langsung (Site Manager & Project Manager)',
    approveFinalBtn: 'Setujui Final (Project Manager)',
    approveSmBtn: 'Setujui Site Manager',
    approvePmBtn: 'Setujui Project Manager',
    approvePmAutoSmBtn: 'Setujui (SM otomatis)',
    waitingSiteManager: 'Menunggu Site Manager',
    waitingProjectManager: 'Menunggu Project Manager',
    printPdfA5: 'Cetak / PDF A5',
    // v3.16.0 — Phase 2 Google Drive ADMIN connect block + error-code display (P0 i18n)
    loginConnectGoogleDriveAdmin: 'Hubungkan Google Drive (Admin)',
    loginOpeningGoogleLogin: 'Membuka login Google...',
    loginVerifyingAdmin: 'Memverifikasi ADMIN...',
    loginNotConnectedAdminNote: 'Belum terhubung — khusus ADMIN (opsional; login webhook tetap jalur utama).',
    loginConnectedAs: 'Terhubung sebagai {email}',
    loginDisconnect: 'Putuskan koneksi',
    loginFailedOpenGoogleLogin: 'Gagal membuka login Google.',
    loginAdminVerifyFailedWebhook: 'Verifikasi ADMIN gagal (webhook).',
    loginOnlyAdminCanConnectDrive: 'Hanya ADMIN yang dapat menghubungkan Google Drive.',
    appGoogleDriveConnectedAs: 'Google Drive terhubung sebagai {email}',
    loginErrGisLoadFailed: 'Gagal memuat Google Identity Services',
    loginErrGisUnavailable: 'Google Identity Services tidak tersedia di browser ini.',
    loginErrLoginCancelled: 'Login Google dibatalkan.',
    loginErrEmptyToken: 'Token akses tidak diterima dari Google.',
    loginErrEmailNotFound: 'Email tidak ditemukan dari sesi Google.',
    loginErrUsersUnreadable: 'Daftar Users tidak dapat dibaca via webhook (fail-closed).',
    loginErrNotAdminRole: 'Akun terdaftar dengan role "{role}", bukan ADMIN.',
    loginErrEmailNotRegistered: 'Email tidak terdaftar di tab Users.',
    // v3.16.0 P1 — OfflineIndicator + BrandLogos alt text
    offlineModeActive: 'Mode Offline Aktif — Transaksi tersimpan lokal & siap disinkronkan otomatis saat online.',
    offlinePendingSync: '{count} Transaksi Offline Menunggu Sinkronisasi ke Spreadsheet',
    brandAltGateApp: 'Logo Aplikasi GATE',
    brandAltGate: 'Logo GATE',
    brandAltGeotekindoPolos: 'Logo Polos PT. Geotekindo',
    brandAltGeoharbourPolos: 'Logo Polos Geoharbour Group',
    brandAltGeotekindoColor: 'Logo Warna Penuh PT. Geotekindo',
    brandAltGeoharbourColor: 'Logo Warna Penuh Geoharbour Group',
    // v3.16.0 P1 — DeleteConfirmationModal + GateSplashScreen + SettingsPanel
    delTitle: 'Hapus Transaksi',
    delConfirmQuestion: 'Apakah Anda yakin ingin menghapus transaksi ini?',
    delWarningDetail: 'Tindakan ini akan menghapus voucher dari sistem pembukuan Cloud Firestore, antrean sinkronisasi, dan menghapus baris terkait di spreadsheet tab db.',
    delVoucherNoLabel: 'Nomor Voucher:',
    delDateLabel: 'Tanggal:',
    delVendorLabel: 'Penerima / Toko:',
    delDescriptionLabel: 'Uraian:',
    delAmountLabel: 'Nominal:',
    delConfirmBtn: 'Ya, Hapus Transaksi',
    splashLoading: 'MEMUAT',
    splashFullTitle: 'Geotekindo Approval & Tracking Expenses',
    splashPettyCashTagline: 'MANAJEMEN PETTY CASH',
    splashVerifyingAccount: 'Memverifikasi Akun...',
    settingsDeviceUnknown: 'Perangkat tidak dikenal',
    settingsDeviceMobile: 'Perangkat mobile',
    settingsDeviceDesktop: 'Desktop',
    settingsBrowserOther: 'Browser lain',
    settingsAllSessionsRevoked: 'Semua sesi dicabut ({count} sesi). Anda akan keluar.',
    settingsServerUnreachable: 'Gagal menghubungi server.',
    settingsActiveSessionsTitle: 'Sesi Aktif',
    settingsActiveSessionsSubtitle: 'Perangkat yang sedang login ke akun ini.',
    settingsLoading: 'Memuat...',
    settingsReloadBtn: 'Muat Ulang',
    settingsNoActiveSessions: 'Tidak ada sesi aktif.',
    settingsThisDeviceBadge: 'Perangkat ini',
    settingsSessionMeta: 'Login: {login} · Aktivitas terakhir: {activity}',
    settingsRevokingSessions: 'Mencabut sesi...',
    settingsClickAgainToConfirm: 'Klik lagi untuk konfirmasi',
    settingsLogoutAllBtn: 'Logout Semua Device',
    // v3.16.0 — VersionCheckBanner
    verBannerNewVersion: 'Versi baru tersedia ({version}). Muat ulang untuk memperbarui.',
    verBannerRefreshBtn: 'Muat Ulang',
    verBannerRefreshTitle: 'Muat ulang aplikasi',
    verBannerDismissTitle: 'Tutup notifikasi',
    // v3.16.0 — VersionFreshnessPanel
    verFreshTitle: 'Versi & Kesegaran Data',
    verFreshSubtitle: 'Pastikan perangkat ini menjalankan versi terbaru dengan data teranyar.',
    verFreshCheckNow: 'Periksa Sekarang',
    verFreshChecking: 'Memeriksa...',
    verFreshAppVersion: 'Versi Aplikasi',
    verFreshBuildTime: 'Waktu Build',
    verFreshLastSync: 'Sinkronisasi Terakhir',
    verFreshNoFullSync: 'Belum ada sinkronisasi penuh di sesi ini',
    verFreshDataSource: 'Sumber Data',
    verFreshSourceLocalQueue: 'Sheet + antrean lokal',
    verFreshSourceLocalQueueDetail: '{count} transaksi lokal antre sync ke Sheet.',
    verFreshSourceSheets: 'Google Sheets',
    verFreshSourceSheetsDetail: 'Data terakhir ditarik langsung dari Sheet (sumber kebenaran).',
    verFreshSourceLocalCache: 'Cache lokal',
    verFreshSourceLocalCacheDetail: 'Belum ada sinkronisasi penuh di sesi ini.',
    verFreshCheckFailed: 'Gagal membaca versi terbaru — periksa koneksi, lalu coba lagi.',
    verFreshNewVersionDetected: 'Versi baru {version} terdeteksi — pembaruan diproses otomatis.',
    verFreshUpToDate: 'Versi Anda terbaru ({version}).',
    verFreshFooterHint: 'Jika versi di sini berbeda dari rilis terbaru, klik Periksa Sekarang — pembaruan diproses otomatis.',
    // v3.16.1 — Reset Cache + dialog konfirmasi
    verFreshResetCacheBtn: 'Reset Cache',
    verFreshResettingCache: 'Sedang mereset cache...',
    verFreshResetCacheTitle: 'Reset Cache',
    resetCacheConfirmText: 'Tindakan ini akan menghapus cache lokal (data sheet yang di-cache, metadata sinkronisasi) lalu memuat ulang aplikasi. Transaksi Anda (termasuk yang belum tersinkron) dan status login TIDAK terpengaruh.',
    resetCacheConfirmBtn: 'Ya, Reset Cache',
    // v3.16.0 — InstructionModal
    instrEyebrow: 'PANDUAN OPERASIONAL CEPAT',
    instrTitle: 'Instruksi Penggunaan Sistem GATE',
    instrCloseAria: 'Tutup panduan',
    instrTabInput: 'Input Transaksi',
    instrTabPrint: 'Cetak Voucher',
    instrTabReport: 'Laporan Proyek',
    instrTabSummary: 'Summary Dept',
    instrFooterBrand: 'Sistem Finansial Kas Kecil GATE · PT Geotekindo',
    instrCloseBtn: 'Tutup Panduan',
    instrInputTitle: 'Input Transaksi Cepat (3 Langkah)',
    instrInputSubtitle: 'Dirancang agar input pengeluaran harian selesai dalam hitungan detik.',
    instrInputS1Title: 'Isi 4 Kolom Inti',
    instrInputS1Pre: 'Pilih ',
    instrInputS1F1: 'Kode Proyek',
    instrInputS1Sep1: ', ',
    instrInputS1F2: 'Tanggal',
    instrInputS1Sep2: ', ',
    instrInputS1F3: 'Nominal (IDR)',
    instrInputS1Sep3: ', dan ',
    instrInputS1F4: 'Keterangan Pengeluaran',
    instrInputS1End: '.',
    instrInputS2Title: 'Pajak & Biaya Admin (Opsional)',
    instrInputS2Pre: 'Klik panel ',
    instrInputS2F1: '"+ Pajak & Biaya Admin (Opsional)"',
    instrInputS2Post: ' hanya jika transaksi memiliki PPN, PPh (23/21/4(2)), atau biaya admin bank.',
    instrInputS3Title: 'Unggah, Scan, atau Susulkan Nota via Edit',
    instrInputS3Pre: 'Klik ',
    instrInputS3F1: 'Pilih File',
    instrInputS3M1: ' atau ',
    instrInputS3F2: 'Buka Scanner & PDF Studio',
    instrInputS3M2: ', lalu tekan ',
    instrInputS3F3: 'SUBMIT EXPENSE',
    instrInputS3M3: '. Jika nota fisik baru ada belakangan, Anda dapat menyusulkan foto/PDF kapan saja lewat tombol ',
    instrInputS3F4: 'Edit',
    instrInputS3Post: ' (termasuk setelah transaksi disetujui) tanpa mereset status approval.',
    instrInputOpenBtn: 'Buka Form Input Transaksi',
    instrPrintTitle: 'Cara Mencetak Voucher Resmi 2-in-1',
    instrPrintSubtitle: 'Format standar A5 resmi PT Geotekindo dilengkapi QR Code verifikasi approval.',
    instrPrintS1Title: 'Pilih Voucher yang Akan Dicetak',
    instrPrintS1Pre: 'Buka menu ',
    instrPrintS1F1: 'Cetak Voucher',
    instrPrintS1Post: ', cari berdasarkan nomor BKK/BKM, nama vendor, atau proyek.',
    instrPrintS2Title: 'Pilih Opsi Cetak Standar atau 2-in-1',
    instrPrintS2Pre: 'Gunakan tombol ',
    instrPrintS2F1: 'Cetak 2-in-1',
    instrPrintS2Post: ' untuk menggabungkan voucher form A5 dengan pratinjau nota fisik dari Google Drive dalam satu dokumen cetak.',
    instrPrintS3Title: 'Verifikasi QR Code Log Approval',
    instrPrintS3Body: 'Setiap voucher mencantumkan QR Code otentik yang dapat di-scan dengan HP tanpa perlu login untuk memverifikasi keabsahan tanda tangan Site Manager & Project Manager.',
    instrPrintOpenBtn: 'Buka Menu Cetak Voucher',
    instrReportTitle: 'Cara Filter Laporan & Analitik Biaya',
    instrReportSubtitle: 'Rekapitulasi realisasi anggaran per proyek dan periode waktu tertentu.',
    instrReportS1Title: 'Filter Berdasarkan Proyek',
    instrReportS1Pre: 'Gunakan dropdown proyek untuk memilih ',
    instrReportS1F1: 'Semua Proyek',
    instrReportS1M1: ' atau proyek spesifik (misal: ',
    instrReportS1F2: '26IN04',
    instrReportS1Sep: ', ',
    instrReportS1F3: '22IN06',
    instrReportS1End: ').',
    instrReportS2Title: 'Pilih Rentang Tanggal atau Preset Cepat',
    instrReportS2Pre: 'Pilih tanggal mulai & selesai, atau klik preset cepat seperti ',
    instrReportS2F1: 'Bulan Ini',
    instrReportS2Sep1: ', ',
    instrReportS2F2: 'Bulan Lalu',
    instrReportS2Sep2: ', atau ',
    instrReportS2F3: '30 Hari Terakhir',
    instrReportS2End: '.',
    instrReportS3Title: 'Pantau Rincian 9 Kategori Biaya',
    instrReportS3Body: 'Sistem menampilkan persentase dan total rupiah riil per pos pengeluaran secara terstruktur tanpa ada kategori yang tertukar.',
    instrReportOpenBtn: 'Buka Laporan Proyek',
    instrSummaryTitle: 'Melihat Ringkasan Finansial Departemen',
    instrSummarySubtitle: 'Analisis belanja per departemen (SHE, Sipil, Mekanik, HRD, dsb.) dengan privasi hak akses yang aman.',
    instrSummaryS1Title: 'Hak Akses Otomatis Sesuai Departemen',
    instrSummaryS1Body: 'Pengguna umum hanya melihat ringkasan departemennya sendiri. Project Manager, Site Manager, dan Finance memiliki akses seluruh departemen.',
    instrSummaryS2Title: 'Filter Proyek & Periode Aktif',
    instrSummaryS2Body: 'Gunakan filter proyek dan tanggal di bagian atas untuk mempersempit analisis keuangan yang ingin Anda evaluasi.',
    instrSummaryS3Title: 'Klik Pertanyaan Cepat atau Pos Kategori',
    instrSummaryS3Pre: 'Klik tombol pos biaya (misal: ',
    instrSummaryS3Em: 'Meals & Staff Welfare',
    instrSummaryS3Post: ') atau pertanyaan cepat untuk langsung mendapatkan audit transaksi instan.',
    instrSummaryOpenBtn: 'Buka Ringkasan Finansial',

    // ── EditTransactionModal (v3.16.0) ──
    editTxTitle: 'Edit Transaksi & Lampiran Nota',
    editTxCloseAria: 'Tutup',
    editTxAttachmentTitle: 'Lampiran Bukti / Nota Kwitansi',
    editTxAttachmentHint: 'Bisa ditambahkan sebelum maupun sesudah persetujuan',
    editTxAttachedBadge: 'Nota Terlampir',
    editTxNoAttachmentBadge: 'Belum Ada Nota',
    editTxCurrentAttachment: 'Lampiran Saat Ini:',
    editTxOpenBtn: 'Buka',
    editTxScanCameraBtn: 'Scan Kamera',
    editTxUploadGalleryBtn: 'Upload Nota Galeri',
    editTxPickFileBtn: 'Pilih File',
    editTxDriveLinkBtn: 'Link Google Drive',
    editTxDriveLinkCloseBtn: 'Tutup Link',
    editTxDriveLinkLabel: 'Tautan File Google Drive (Opsional):',
    editTxNewFilesReady: 'File Baru Siap Diunggah ({count}):',
    editTxNewBadge: 'BARU',
    editTxPreviewTitle: 'Pratinjau File',
    editTxRemoveFileTitle: 'Hapus file',
    editTxDateLabel: 'Tanggal Transaksi',
    editTxAmountDppLabel: 'Nominal (DPP)',
    editTxAmountInLabel: 'Nominal Kas Masuk',
    editTxAmountPlaceholder: 'Contoh: 250000',
    editTxVendorLabel: 'Dibayar Kepada / Rekanan / Toko',
    editTxVendorPlaceholder: 'Nama vendor / penerima',
    editTxDescLabel: 'Uraian Keterangan Transaksi',
    editTxCategoryLabel: 'Kategori Operasional',
    editTxInvNoLabel: 'Nomor Invoice / Nota',
    editTxInvNoPlaceholder: 'Nomor nota/bon (opsional)',
    editTxPicLabel: 'Nama PIC / Penanggung Jawab',
    editTxDeptLabel: 'Departemen',
    editTxTaxTitle: 'Pajak & Biaya Bank (Opsional)',
    editTxDppTag: 'DPP:',
    editTxVatLabel: 'VAT / PPN 11%',
    editTxWhtLabel: 'WHT',
    editTxWhtDeduction: 'Potongan {rate}%:',
    editTxNoNpwpLabel: 'Tanpa NPWP (2× WHT)',
    editTxNpwpPlaceholder: 'NPWP Vendor (opsional)',
    editTxBankChargePlaceholder: 'Bank Charge (Rp)',
    editTxNetLabel: 'Nominal Bersih Voucher (Net):',
    editTxSavingBtn: 'Menyimpan & Upload...',
    editTxSaveBtn: 'Simpan Perubahan',
    editTxErrDate: 'Tanggal wajib diisi',
    editTxErrVendor: 'Vendor wajib diisi',
    editTxErrDesc: 'Deskripsi wajib diisi',
    editTxErrCategory: 'Kategori wajib diisi',
    editTxErrAmount: 'Nominal DPP harus lebih dari 0',
    // ── HeaderFormatSetupDashboard (v3.16.0 i18n: P1 full coverage) ──
    hdrAuditRefreshed: 'Audit header dan format sheet berhasil diperbarui!',
    hdrAuditFailed: 'Gagal memeriksa header sheet.',
    hdrProgress1: '1/3 Menghubungi Google Sheets API & memeriksa tab...',
    hdrProgress2: '2/3 Menyesuaikan baris 1 header (posisi kolom asli dipertahankan)...',
    hdrProgress3: '3/3 Menyetel format sel kolom (DATE dd/mm/yyyy, NUMBER, TEXT)...',
    hdrResultSuccessTitle: 'Standardisasi Berhasil Diterapkan!',
    hdrResultFailTitle: 'Gagal Menerapkan ke Spreadsheet',
    hdrEnsureAdminAccess: 'Pastikan akun Google Super Admin telah login dan memiliki akses editor ke spreadsheet.',
    hdrSystemError: 'Terjadi kesalahan sistem saat menghubungi Google Sheets.',
    hdrFailedWith: 'Gagal: {msg}',
    hdrErrorTitle: 'Terjadi Kesalahan',
    hdrCheckNetwork: 'Periksa koneksi jaringan atau coba otorisasi ulang Google Workspace.',
    hdrTextPlain: '(Plain)',
    hdrStatusMatch: 'Sesuai Standar',
    hdrStatusTitleUpdate: 'Judul Disesuaikan (Posisi Tetap)',
    hdrStatusNewColumn: 'Kolom Baru (Di Kolom Kosong/Akhir)',
    hdrStatusCustom: 'Kolom Kustom (Dipertahankan Utuh)',
    hdrAccessDeniedTitle: 'Akses Ditolak (Khusus Super Admin)',
    hdrAccessDeniedPre: 'Menu Setup Header Title & Format Kolom hanya dapat diakses dan digunakan oleh Super Admin (',
    hdrAccessDeniedPost: ').',
    hdrYourRole: 'Peran akun Anda saat ini:',
    hdrSuperAdminOnly: 'Khusus Super Admin',
    hdrGoogleConnected: 'Google OAuth Terhubung',
    hdrWebhookActive: 'Webhook Aktif (Audit Siap)',
    hdrNotConnected: 'Koneksi Belum Terhubung',
    hdrSheetId: 'Sheet ID',
    hdrPageTitle: 'Setup Header Title & Format Kolom Spreadsheet',
    hdrPageDescPre: 'Menyesuaikan nama header baris 1 dan format tipe data kolom (',
    hdrPageDescStrong: 'DATE dd/mm/yyyy, TEXT, NUMBER',
    hdrPageDescMid: ') dengan mempertahankan posisi kolom asli di Google Spreadsheet sebagai ',
    hdrPageDescEm: 'Single Source of Truth',
    hdrPageDescPost: '.',
    hdrLoginAdminTitle: 'Hubungkan akun Google Super Admin',
    hdrLoginAdminBtn: 'Login Google Super Admin',
    hdrCheckNowTitle: 'Periksa kondisi header & baris Google Sheets terkini',
    hdrChecking: 'Memeriksa...',
    hdrCheckNow: 'Periksa Sekarang',
    hdrOpenSheets: 'Buka Google Sheets',
    sheetIdMissing: 'ID spreadsheet belum dikonfigurasi',
    sessionExpired: 'Sesi berakhir (12 jam), silakan login kembali',
    hdrSafetyTitle: 'Garansi 100% Keamanan: Kolom Asli & Data Baris 2+ Utuh',
    hdrNonDestructive: 'Non-Destructive',
    hdrSafetyDescPre1: 'Sistem ',
    hdrSafetyDescEm1: 'menyesuaikan diri dengan spreadsheet yang ada',
    hdrSafetyDescMid1: ' (contoh: jika PIC di Kolom M, tetap di Kolom M). Tombol ini ',
    hdrSafetyDescEm2: 'tidak akan menimpa data baris 2 ke bawah',
    hdrSafetyDescMid2: '. Hanya teks judul di Baris 1 yang distandarkan dan format sel (DATE ',
    hdrSafetyDescPost: ', NUMBER, dsb.) yang diterapkan.',
    hdrApplyAllTitle: 'Terapkan standar header & format kolom untuk sheet db dan Users sekaligus',
    hdrApplying: 'Menerapkan...',
    hdrApplyAllBtn: 'Terapkan ke Semua Sheet (1-Klik)',
    hdrTabDb: 'Sheet \'db\' (Transaksi Kas)',
    hdrColumnsUnit: 'Kolom',
    hdrTabUsers: 'Sheet \'Users\' (Data Pengguna - Standar Tunggal)',
    hdrApplyTabBtn: 'Terapkan Khusus Sheet \'{sheet}\'',
    hdrSumTabName: 'Nama Tab di Sheet',
    hdrSumDataRows: 'Jumlah Baris Data Riil',
    hdrSumDataRowsValue: '{count} Baris (Aman)',
    hdrSumStdCols: 'Total Kolom Standar',
    hdrSumStdColsValue: '{count} Kolom',
    hdrSumCustomCols: 'Kolom Kustom Tambahan',
    hdrSumCustomColsValue: '{count} Kolom (Utuh)',
    hdrMappingTitle: 'Format & Header Mapping untuk Tab \'{tab}\'',
    hdrMappingTabDb: 'db (Transaksi)',
    hdrMappingTabUsers: 'Users (Pengguna)',
    hdrMappingSubtitle: 'Posisi kolom mengikuti posisi asli yang ditemukan di Google Sheets Anda. Kolom kustom dipertahankan utuh.',
    hdrMappingTotalCols: '{count} Total Kolom Terdaftar',
    hdrThColumn: 'Kolom',
    hdrThStdTitle: 'Judul Standar (Front-End)',
    hdrThCurrentTitle: 'Judul Saat Ini di Sheet',
    hdrThFormat: 'Format Tipe Kolom',
    hdrThStatus: 'Status',
    hdrThDescription: 'Deskripsi / Penggunaan',
    hdrMandatory: 'Wajib (Mandatory)',
    hdrNotInRow1: '(Belum ada di baris 1)',
    hdrConfirmTitle: 'Konfirmasi Terapkan Standarisasi',
    hdrConfirmTarget: 'Target:',
    hdrConfirmTargetAll: 'Sheet db & Users',
    hdrConfirmTargetDb: 'Sheet db',
    hdrConfirmTargetUsers: 'Sheet Users',
    hdrConfirmSafe: 'Data Baris 2 ke Bawah 100% Aman',
    hdrConfirmNoOverwritePre: 'Sistem ',
    hdrConfirmNoOverwriteEm: 'TIDAK AKAN menimpa atau menggeser data transaksi / pengguna',
    hdrConfirmNoOverwritePost: '.',
    hdrConfirmLi1Pre: 'Hanya menyelaraskan teks judul pada ',
    hdrConfirmLi1Em: 'Baris 1 Header',
    hdrConfirmLi1Post: '.',
    hdrConfirmLi2Pre: 'Menyetel format tipe kolom (',
    hdrConfirmLi2Sep: ', ',
    hdrConfirmLi2Post: ', dsb.).',
    hdrConfirmLi3: 'Membekukan baris 1 (freeze header) dan memberi latar styling rapi.',
    hdrConfirmApplyBtn: 'Ya, Terapkan Sekarang',
    hdrApplyingTitle: 'Sedang Menerapkan ke Google Sheets...',
    hdrProcessingApi: 'Memproses permintaan Google Sheets API...',
    hdrDontClose: 'Mohon jangan menutup halaman ini selama proses berlangsung.',
    hdrStatusOk: 'Status: Sukses',
    hdrStatusFail: 'Status: Gagal',
    hdrDetailsLabel: 'Rincian Hasil:',
    hdrCloseBtn: 'Tutup',
    // ── ReceiptScannerModal (v3.16.0 i18n: P1 full coverage) ──
    scanTitle: 'Smart Camera Scanner',
    scanSubtitle: 'FairScan 4-Dot Magnetic • Auto White Paper & True Color • Auto PDF',
    scanCloseAria: 'Tutup',
    scanStep1: '1. Sesuaikan 4 Sudut (Magnetic Snap)',
    scanStep2: '2. Hasil Otomatis & PDF',
    scanAuto4Title: 'Deteksi otomatis 4 titik sudut nota kertas dengan FairScan Magnetic',
    scanAuto4Btn: 'Auto 4-Titik',
    scanFitBtn: 'Fit 3:4',
    scanRotateBtn: 'Putar 90°',
    scanResetBtn: 'Reset',
    scanMagneticBadge: '🧲 FairScan Magnetic Snap Aktif',
    scanGalleryBtn: 'Pilih dari Galeri',
    scanEmptyTitle: 'Ambil Foto Kamera atau Pilih Nota dari Galeri',
    scanEmptyDescPre: 'Setiap foto nota wajib melalui proses ',
    scanEmptyDescEm: '4 sudut Magnetic FairScan',
    scanEmptyDescPost: ' & penjernihan otomatis (brightness & contrast kertas putih, tulisan & warna tetap tajam) sebelum disubmit.',
    scanOpenCameraBtn: 'Buka Kamera',
    scanUploadGalleryBtn: 'Upload Nota dari Galeri',
    scanAutoHintStrong: '⚡ Otomatis:',
    scanAutoHintRest: ' Setelah 4 titik pas, sistem otomatis mencerahkan kertas putih, menjaga ketajaman tulisan & warna asli, lalu membuat PDF.',
    scanPreviewBtn: 'Preview PDF',
    scanProcessAttachBtn: 'Proses & Langsung Lampirkan PDF →',
    scanDoneTitle: 'Nota Selesai Diproses (Kertas Putih, Teks & Warna Asli Tajam)',
    scanDoneDescPre: 'File ',
    scanDoneDescMid: ' (',
    scanDoneDescPost: ') siap dilampirkan.',
    scanDownloadBtn: 'Unduh PDF',
    scanDocProjectLabel: 'Proyek:',
    scanDocDateLabel: 'Tanggal:',
    scanDocPettyCashLabel: 'No. Petty Cash:',
    scanImgAlt: 'Hasil Scan Nota',
    scanDocFooterText: 'Lampiran Bukti Nota PDF ({w}×{h}px)',
    scanBackToCropBtn: '← Atur Ulang 4 Sudut',
    scanAttachBtn: 'Lampirkan File PDF Ini ke Form',
    scanStatusLocked: '4 sudut nota otomatis terkunci (FairScan Magnetic aktif) — sesuaikan titik sudut lalu proses',
    scanStatusAutoLocked: 'FairScan Magnetic: 4 sudut nota terkunci otomatis!',
    scanStatusRotated: 'Rotasi 90° diterapkan',
    scanStatusFit: 'Format nota 3:4 diterapkan dengan Magnetic Snap',
    scanStatusReset: 'Sudut di-reset ke batas penuh frame',
    scanStatusAttached: 'Lampiran {name} berhasil disematkan!',
    scanStatusProcessed: 'Otomatis diratakan, kertas diputihkan (warna & teks tetap tajam), dan PDF siap!',
    scanStatusDownloaded: 'File PDF berhasil diunduh ke perangkat.',
    scanStatusAttachedForm: 'Lampiran {name} berhasil disematkan ke form!',
    // ── DeptCashOnHandDashboard (v3.16.0 i18n: P1 full coverage) ──
    deptCashLoadFailed: 'Gagal memuat data dari spreadsheet: {msg}',
    deptCashServerUnreachable: 'Tidak dapat terhubung ke server, coba lagi.',
    deptCashCreateSheetFailed: 'Gagal membuat sheet: {msg}',
    deptCashHeadersCopied: '10 Header berhasil disalin! Silakan tempel (Paste) di sel A1 sheet CashOnHand.',
    deptCashErrAmount: 'Harap masukkan nominal transfer yang valid.',
    deptCashErrDept: 'Harap pilih atau isi departemen tujuan.',
    deptCashSaveFailed: 'Gagal mencatat distribusi: {msg}',
    deptCashTitle: 'Kas Departemen',
    deptCashDesc: 'Distribusi kas proyek per departemen & potongan pengeluaran.',
    deptCashPullTitle: 'Tarik Sheet',
    deptCashSyncing: 'Sinkron...',
    deptCashPullBtn: 'Tarik Sheet',
    deptCashCreateTabTitle: 'Buat tab CashOnHand',
    deptCashCreating: 'Membuat...',
    deptCashCreateTabBtn: '+ Tab CashOnHand',
    deptCashAddBtn: '+ Distribusi',
    deptCashKpiTransfer: 'Total Transfer',
    deptCashKpiTransferSub: '{count} departemen ',
    deptCashKpiSafetyNetSuffix: '· +{count} dari db',
    deptCashKpiExpense: 'Pengeluaran (db)',
    deptCashKpiVouchersApproved: 'Voucher disetujui',
    deptCashKpiRemaining: 'Sisa Kas',
    deptCashDeficit: 'Defisit',
    deptCashAvailable: 'Tersedia',
    deptCashKpiUtilization: 'Serapan',
    deptCashTabDepts: 'Departemen',
    deptCashTabHistory: 'Riwayat',
    deptCashTabSources: 'Sumber',
    deptCashSheetWord: 'Sheet',
    deptCashSafetyStrong1: '{count} departemen',
    deptCashSafetyMid1: ' aktif di sheet ',
    deptCashSafetyMid2: ' belum memiliki drop saldo di ',
    deptCashSafetyPost: '.',
    deptCashShowAll: 'Semua',
    deptCashFilterSafetyNet: 'Filter Safety Net',
    deptCashFilterAll: 'Semua',
    deptCashSafetyNetTerm: 'Safety Net',
    deptCashDeptsUnit: 'departemen',
    deptCashEmptyTitle: 'Belum Ada Data Departemen',
    deptCashEmptyDescPre: 'Data departemen diambil otomatis dari sheet ',
    deptCashEmptyDescMid: ' dan ',
    deptCashEmptyDescPost: '.',
    deptCashEmptyAddBtn: '+ Distribusi Kas',
    deptCashNoMatchDesc: 'Tidak ada departemen pada filter ini.',
    deptCashResetFilterBtn: 'Reset Filter',
    deptCashCardTransferCount: '{count}x Transfer',
    deptCashCardNotaCount: '{count} Nota',
    deptCashLow: 'Menipis',
    deptCashSafe: 'Aman',
    deptCashCardTransferLabel: 'Transfer:',
    deptCashCardNotaLabel: 'Nota (db):',
    deptCashCardDirectLabel: 'Pengeluaran Langsung:',
    deptCashTopUpBtn: 'Top Up',
    deptCashTxTitle: 'Buka rincian transaksi departemen di daftar transaksi',
    deptCashTxBtn: 'Transaction',
    deptCashSearchPlaceholder: 'Cari uraian, PIC, nomor order...',
    deptCashAllDeptsOption: 'Semua Departemen',
    deptCashThOrder: 'No. Order',
    deptCashThDate: 'Tanggal',
    deptCashThSource: 'Sumber Dana (SOURCE)',
    deptCashThDept: 'Departemen (DEPARTMENT)',
    deptCashThTransfer: 'Transfer Masuk',
    deptCashThDetail: 'Uraian Keperluan (DETAIL)',
    deptCashThPic: 'PIC',
    deptCashNoData: 'Belum ada data distribusi kas yang cocok.',
    deptCashSourceCount: '{count}x Transfer',
    deptCashSourceTotalLabel: 'Total Dana Ditransfer ke Finance',
    deptCashSourceDescPre: 'Sumber dana yang ditarik dari dompet ',
    deptCashSourceDescPost: ' untuk distribusi kas operasional departemen.',
    deptCashAddModalTitle: 'Catat Distribusi Dana Departemen',
    deptCashLabelDept: 'Departemen Tujuan (DEPARTMENT)',
    deptCashDeptPlaceholder: 'Pilih atau ketik departemen...',
    deptCashDeptHint: 'Sesuai nama di sheet CashOnHand & db (bebas ketik nama departemen baru).',
    deptCashLabelAmount: 'Nominal Transfer (TRANSFER)',
    deptCashAmountPlaceholder: 'Contoh: 5.000.000',
    deptCashLabelDate: 'Tanggal (Date)',
    deptCashLabelPic: 'Penanggung Jawab (PIC)',
    deptCashPicPlaceholder: 'Nama PIC penerima kas',
    deptCashLabelOrder: 'Nomor Order (NO_ORDER)',
    deptCashOrderPlaceholder: 'Nomor referensi / order transfer',
    deptCashLabelDetail: 'Uraian / Keperluan (DETAIL)',
    deptCashDetailPlaceholder: 'Keterangan alokasi belanja atau keperluan kas operasional...',
    deptCashSavingBtn: 'Menyimpan...',
    deptCashSaveBtn: 'Simpan & Sinkronkan',
    deptCashSetupTitle: 'Buat Tab Sheet \'CashOnHand\'',
    deptCashSetupDesc: 'Pilih metode termudah untuk menambahkan tab baru ke Google Spreadsheet',
    deptCashDiagTitle: 'Petunjuk Tindakan:',
    deptCashDiagScriptUpdate: 'Google Apps Script Webhook di Google Drive Anda belum memiliki kode terbaru untuk fungsi membuat sheet otomatis. Salin kode Webhook.gs terbaru (Opsi 3) lalu terapkan versi baru, atau gunakan Opsi 2 (Salin Header) untuk membuat tab secara manual.',
    deptCashOpt1Title: 'Opsi 1: Buat Otomatis via Webhook (1-Klik)',
    deptCashOpt1Badge: 'Paling Mudah',
    deptCashOpt1DescPre: 'Sistem langsung membuat tab ',
    deptCashOpt1DescPost: ' lengkap dengan 10 header dan warna resmi ke spreadsheet Anda — tanpa login Google, langsung lewat koneksi Webhook.',
    deptCashOpt1Creating: 'Sedang Membuat Sheet via Webhook...',
    deptCashOpt1Btn: 'Buat Tab CashOnHand Sekarang (1-Klik)',
    deptCashOpt2Title: 'Opsi 2: Salin Header Baris 1 (Manual 5 Detik)',
    deptCashOpt2Badge: 'Bebas Akses',
    deptCashOpt2DescPre: 'Buka Google Spreadsheet Anda, klik tanda ',
    deptCashOpt2DescMid: ' di pojok kiri bawah untuk tambah sheet, beri nama ',
    deptCashOpt2DescPost: ', lalu tempel di sel ',
    deptCashOpt2DescTail: '.',
    deptCashCopiedBadge: 'Berhasil Disalin!',
    deptCashCopyHeadersBtn: 'Salin 10 Header Kolom',
    deptCashOpenSheetBtn: 'Buka Spreadsheet Google',
    deptCashOpt3Title: 'Opsi 3: Update Kode Webhook.gs di Google Apps Script',
    deptCashOpt3Desc: 'Jika Anda menggunakan koneksi Webhook permanen, salin kode terbaru ini ke Google Apps Script editor lalu terapkan versi baru agar webhook dapat membuat sheet secara otomatis.',
    deptCashCodeFromRepo: 'v3.18.1: kode backend tidak lagi dibundel di dalam aplikasi ini. Buka file webhook.gs di repo kode site Anda, salin seluruh isinya, lalu tempel ke editor Google Apps Script.',
    deptCashRecheckBtn: 'Cek Ulang Spreadsheet',
    deptCashCloseBtn: 'Tutup',
    // ---- v3.16.4 Phase 1 MVP: project scoping ----
    allProjects: 'Semua Proyek',
    selectProject: 'Pilih Proyek',
    projectAccess: 'Akses Proyek',
    assignProjectAccess: 'Atur Akses Proyek',
    searchProjects: 'Cari proyek...',
    selectedNProjects: '{n} proyek dipilih',
    cashOnHandByProject: 'Kas per Proyek',
    unassigned: 'Belum ditentukan',
    totalNProjects: 'Total: {n} proyek',
    projects: 'Proyek',
    projCode: 'Kode',
    projectName: 'Nama',
    projSite: 'Site',
    projectStatus: 'Status',
    projectAdmin: 'Project Admin',
    active: 'Aktif',
    archived: 'Diarsipkan',
    createProject: 'Buat Proyek',
    viewOnly: 'Hanya lihat',
    addUserToProject: 'Tambah User ke {project}',
    temporaryPassword: 'Password Sementara',
    generatePassword: 'Generate',
    copyPassword: 'Salin',
    passwordCopied: 'Password disalin',
    mustChangePassword: 'User harus ganti password di login pertama.',
    emailAlreadyExists: 'User dengan email ini sudah ada',
    projectSettings: 'Proyek',
    projectDetails: 'Detail Proyek',
    usersInThisProject: 'User di Proyek Ini',
    noProjectAccess: 'Tidak ada akses proyek — hubungi admin.',
    noDataInProject: 'Belum ada data di proyek ini.',
    noProjectsYet: 'Belum ada proyek.',
    verFreshBackendRepoVersion: 'Repo webhook.gs: {version}',
    verFreshBackendLiveLabel: 'Versi Live Apps Script',
    verFreshBackendSyncBadge: 'Sinkron dengan Aplikasi',
    verFreshBackendOutdatedBadge: 'Update Apps Script ke {version}',
    verFreshBackendCopyHint: 'Salin webhook.gs ({version}) ke Apps Script untuk deteksi versi live',
    feishuPanelTitle: 'Integrasi Notifikasi Feishu & Email Internal',
    feishuPanelSub: 'Otomatisasi pesan kartu interaktif Feishu & Email saat Submit, Approve SM/PM, dan Reject',
    feishuRefreshBtn: 'Segarkan',
    feishuStatusBotCard: 'Feishu Bot (Custom App)',
    feishuStatusActive: 'Aktif',
    feishuStatusInactive: 'Nonaktif',
    feishuSecretConfigured: 'App Secret Terpasang',
    feishuSecretMissing: 'App Secret Belum Diisi',
    feishuStatusEmailCard: 'Email Internal (MailApp)',
    feishuSenderLabel: 'Pengirim:',
    feishuStatusMappingCard: 'Mapping Akun Feishu',
    feishuMappedUsersUnit: 'User Terhubung',
    feishuTotalRegisteredUnit: 'dari {count} total akun terdaftar',
    feishuStatusLogCard: 'Log Pengiriman Notifikasi',
    feishuSuccessCountUnit: 'Terkirim',
    feishuFailedTotalUnit: '{failed} gagal · {total} total log',
    feishuTabConfig: 'Konfigurasi & Tes Koneksi',
    feishuTabMappings: 'Mapping User Feishu',
    feishuTabLogs: 'Log Notifikasi',
    feishuAutoSyncTitle: 'Sinkronisasi Otomatis ke Script Properties',
    feishuAutoSyncDesc: 'Pengaturan di bawah ini disimpan langsung ke Script Properties pada Google Apps Script Anda. Link aplikasi otomatis diarahkan ke URL AI Studio saat ini agar tombol di Feishu & Email langsung membuka aplikasi ini.',
    feishuUseCurrentUrlBtn: 'Gunakan URL AI Studio Saat Ini',
    feishuEnableBotTitle: 'Aktifkan Notifikasi Feishu Bot',
    feishuEnableBotSub: 'Kirim Interactive Card ke chat personal Feishu atau Grup Proyek',
    feishuEnableEmailTitle: 'Aktifkan Notifikasi Email Internal',
    feishuEnableEmailSub: 'Kirim email HTML via Google Apps Script MailApp ke email perusahaan',
    feishuAppIdLabel: 'Feishu App ID',
    feishuAppSecretLabel: 'Feishu App Secret',
    feishuDefaultChatIdLabel: 'Default Group Chat ID (Fallback)',
    feishuDefaultChatIdHint: 'Digunakan jika user belum memiliki Open ID personal di Feishu_Mappings.',
    feishuEmailSenderLabel: 'Nama Pengirim Email Internal',
    feishuGateAppUrlLabel: 'URL Aplikasi GATE (Tujuan Klik Tombol di Feishu / Email)',
    feishuUseThisUrlBtn: 'Set URL Ini',
    feishuCallbackNote: 'Catatan Tombol Interaktif Feishu: Untuk mengaktifkan klik tombol Setujui / Tolak langsung di dalam aplikasi Feishu, pastikan di Feishu Developer Console → Features → Bot → Card Callback URL telah diisi dengan URL Webhook Apps Script Anda (/exec).',
    feishuSaveConfigBtn: 'Simpan Konfigurasi ke Apps Script',
    feishuSavingBtn: 'Menyimpan...',
    feishuTestTitle: 'Uji Koneksi Feishu & Email Internal',
    feishuTestSub: 'Kirim pesan tes ke akun Feishu atau alamat email untuk memastikan konfigurasi berjalan lancar.',
    feishuTestChannelLabel: 'Jalur Tes',
    feishuTestChannelBoth: 'Feishu + Email Sekaligus',
    feishuTestChannelFeishu: 'Hanya Feishu Bot',
    feishuTestChannelEmail: 'Hanya Email Internal',
    feishuTestEmailTargetLabel: 'Target Email / Akun User',
    feishuTestOpenIdLabel: 'Override Open ID / Chat ID (Opsional)',
    feishuTestSendBtn: 'Kirim Pesan Tes Sekarang',
    feishuTestSendingBtn: 'Mengirim Tes...',
    feishuSearchMappingPlaceholder: 'Cari nama, email, proyek, atau Open ID...',
    feishuAutoLookupAllBtn: 'Auto-Lookup Semua Email di Feishu',
    feishuManualAddBtn: 'Input / Edit Manual',
    feishuManualFormTitle: 'Input / Edit Mapping Feishu Manual',
    feishuCloseBtn: 'Tutup',
    feishuSaveMappingBtn: 'Simpan Mapping',
    feishuThUser: 'User GATE',
    feishuThRoleProject: 'Role & Proyek',
    feishuThOpenId: 'Feishu Open ID',
    feishuThChatId: 'Group Chat ID',
    feishuThNotifyStatus: 'Status Notif',
    feishuThActions: 'Aksi',
    feishuConnectedBadge: 'Terhubung',
    feishuGroupOnlyBadge: 'Hanya Grup',
    feishuUnmappedBadge: 'Belum Mapping',
    feishuLookupBtn: 'Lookup Feishu',
    feishuEditBtn: 'Edit',
    feishuLogDesc: 'Menampilkan 100 riwayat pengiriman notifikasi terakhir dari tabel Notification_Log.',
    feishuLogFilterAll: 'Semua',
    feishuLogEmpty: 'Belum ada riwayat pengiriman notifikasi di Notification_Log.',
    feishuThTime: 'Waktu',
    feishuThEvent: 'Event',
    feishuThChannel: 'Channel',
    feishuThTarget: 'Penerima / Target',
    feishuThStatus: 'Status',
    feishuThDetail: 'Keterangan',
    approvalSuperAdminAuth: 'SUPER ADMIN (Otoritas Penuh)',
    approvalFixVoucherBtn: 'Perbaiki Nomor Voucher',
    approvalFixingVoucherBtn: 'Memperbaiki...',
    approvalSmStage1Auth: 'SITE MANAGER ({dept}) — Persetujuan Tahap 1',
    approvalPmStage2Auth: 'PROJECT MANAGER — Persetujuan Tahap 2',
    approvalDemoReadOnly: 'Mode Demo (Read-Only)',
    approvalFilterMyTurn: 'Menunggu Approval Saya ({count})',
    approvalFilterAging: 'Mengendap ≥ 3 Hari ({count})',
    approvalAgeToday: 'Hari ini',
    approvalAgeStaleDays: 'Mengendap {days} hari',
    approvalAgeDaysAgo: '{days} hari lalu',
    approvalPreviewNotaBtn: 'Pratinjau Nota',
    approvalRemindSmBtn: 'Ingatkan SM',
    approvalRemindPmBtn: 'Ingatkan PM',
    approvalRemindSendingBtn: 'Mengirim...',
    feishuQuickModalBadge: 'Aksi Cepat dari Notifikasi Feishu / Email',
    feishuQuickViewNotaBtn: 'Lihat Nota & Detail Lengkap',
    feishuQuickApproveNowBtn: 'Setujui Voucher Sekarang',
    feishuQuickConfirmRejectBtn: 'Konfirmasi Tolak Voucher',
    feishuQuickAlreadyProcessed: 'Voucher ini sudah berstatus {status} dan tidak memerlukan tindakan persetujuan lagi.',
    submitConfirmTitle: 'Konfirmasi Pengajuan',
    submitConfirmCancelBtn: 'Batal (Periksa Lagi)',
    submitConfirmYesBtn: 'Ya, Submit Expense',
    submitConfirmBusyBtn: 'Menyubmit ke Spreadsheet...',
    detailModalTitle: 'Pratinjau Dokumen Transaksi',
    detailTabSplit: '2-in-1 (Voucher & Nota)',
    detailTabVoucher: 'Voucher A5',
    detailTabNota: 'Lampiran Nota',
    detailTabMeta: 'Metadata',
    pdfModalTitle: 'Dokumen Lampiran Nota PDF',
    pdfModalReady: 'File PDF Resmi Siap',
    pdfModalDownloadBtn: 'Unduh PDF',
    pdfModalOpenTabBtn: 'Buka Tab Baru',
    settingsManageUsersSub: 'Akun, role & kata sandi',
    settingsSetupHeaderSub: 'Standarisasi kolom db & Users',
    settingsMasterProjectsTitle: "Master Proyek (Google Sheets Tab 'Projects')",
    settingsDriveFolderTitle: 'Folder Drive Lampiran',
    settingsViewContentsBtn: 'Lihat Isi',
    settingsOpenDriveBtn: 'Buka Drive',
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
    loginDemoAccountBtn: 'Demo Account Login',
    loginDemoAccountSub: 'Explore dashboard & input form (figures masked)',
    loginDemoAccountBadge: 'DEMO VIEWER',
    demoViewerBannerTitle: 'Demo Viewer Mode (Read-Only)',
    demoViewerBannerDesc: 'All financial figures are masked. Descriptions, receipt attachments, and input form preview remain visible.',
    demoViewerFormNotice: 'Demo Viewer Mode: You can open and explore this form, but transaction submission is disabled.',
    demoViewerReadOnlyTag: 'Read-Only',
    demoViewerSubmitBlocked: 'Demo Viewer account can preview the form only and cannot submit transactions.',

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
    step2Title: 'Project & Date',
    step3Title: 'Receipt Attachment & Tax Options',
    projectCode: 'Project',
    txDate: 'Transaction Date',
    category: 'Category',
    vendorName: 'Vendor / Store',
    vendorPlaceholder: 'Store or payee name',
    description: 'Expense Description',
    descPlaceholder: 'Example: Purchase of generator diesel fuel...',
    quickAmountLabel: 'Quick Amount:',
    dept: 'Department',
    pic: 'PIC',
    invoiceNo: 'Invoice / Receipt No. (Optional)',
    amountIdr: 'Expense Amount / Tax Base (IDR)',
    taxSection: 'Tax & Transfer Fee (VAT / WHT / Bank Charge)',
    taxSectionSub: '',
    whtBaseLabel: 'PPh Tax Base (DPP)',
    whtBasePlaceholder: 'Leave empty = full amount',
    whtBaseExceeds: 'PPh base cannot exceed the gross amount',
    hasPpn: 'VAT',
    hasPph23: 'PPh 23',
    submitTxBtn: 'Submit',
    saveAndSubmitBtn: 'Save & Submit Expense',
    savingTxBusy: 'Saving Expense...',
    receiptAttachment: 'Receipt / Invoice Attachment',
    receiptAttachmentSub: 'Camera scan, upload receipt from gallery (4-corner FairScan), or choose document file',
    openFairScan: 'Scan Receipt',
    scanCameraBtn: 'Take Photo',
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
    smBypassNote: 'Auto-approved by PM (SM stage bypassed) — {time}',
    sm_scan_cleared: 'Approval name cleared',

    // v3.19.0 Signer Management — EN copy per spec
    sm_hdr_title: 'Signer Management',
    sm_hdr_subtitle: 'Manage names printed on the voucher signature line',
    sm_safety_title: 'All changes are recorded in the audit trail',
    sm_safety_body: '"Clear Name" can be undone within 8 seconds. "Mark as Resigned" and "Reassign" are irreversible.',
    sm_tab_signers: 'Signers',
    sm_tab_audit: 'Audit Trail',
    sm_stat_total: 'Total Signers',
    sm_stat_active: 'Active',
    sm_stat_resigned: 'Resigned',
    sm_search_placeholder: 'Search signer name...',
    sm_filter_all: 'All Roles',
    sm_filter_pm: 'PM (Project Manager)',
    sm_filter_sm: 'SM (Site Manager)',
    sm_filter_pic: 'PIC (Person in Charge)',
    sm_col_name: 'Name',
    sm_col_role: 'Role',
    sm_col_vouchers: 'Voucher Count',
    sm_col_status: 'Status',
    sm_col_projects: 'Projects',
    sm_col_actions: 'Actions',
    sm_badge_active: 'Active',
    sm_badge_resigned: 'Resigned',
    sm_badge_cleared: 'Cleared',
    sm_action_clear: 'Clear Name from Signature',
    sm_action_resign: 'Mark as Resigned',
    sm_action_reassign: 'Reassign to Successor',
    sm_empty_title: 'No signers found',
    sm_empty_body: 'Try adjusting the search keyword or role filter',
    sm_loading: 'Loading signer data...',
    sm_error_title: 'Failed to load data',
    sm_error_body: 'An error occurred while fetching data. Please try again.',
    sm_error_retry: 'Retry',
    sm_clear_title: 'Clear Name from Signature?',
    sm_clear_body1: 'The name **{name}** will be removed from the signature line on **{count} vouchers**.',
    sm_clear_body2: 'Already-printed vouchers will not change. Only reprints will show the change.',
    sm_clear_body3: 'You can undo this action within **8 seconds** after confirmation.',
    sm_clear_cancel: 'Cancel',
    sm_clear_confirm: 'Clear Name',
    sm_clear_toast: 'Name cleared from {count} vouchers.',
    sm_clear_undo: 'Undo',
    sm_clear_countdown: '{n}s left',
    sm_undone_toast: 'Clear undone. Name has been restored.',
    sm_resign_title: 'Mark as Resigned?',
    sm_resign_body1: '**{name}** will be marked as resigned on **{count} vouchers**.',
    sm_resign_body2: 'The name remains printed for audit purposes, with a "(Resign)" label.',
    sm_resign_body3: 'This action **cannot be undone**.',
    sm_resign_preview: 'Signature preview:',
    sm_resign_before: 'Before',
    sm_resign_after: 'After',
    sm_resign_cancel: 'Cancel',
    sm_resign_confirm: 'Mark as Resigned',
    sm_resign_success: '{name} marked as resigned on {count} vouchers.',
    sm_reassign_step1_title: 'Reassign to Successor',
    sm_reassign_step1_of: 'Step 1 of 3',
    sm_reassign_from: 'Current signer',
    sm_reassign_to: 'Successor',
    sm_reassign_select_placeholder: 'Select a successor...',
    sm_reassign_helper: 'Choose an active user with the same role ({role}).',
    sm_reassign_back: 'Back',
    sm_reassign_cancel: 'Cancel',
    sm_reassign_next: 'Continue',
    sm_reassign_step2_title: 'Choose Scope',
    sm_reassign_step2_of: 'Step 2 of 3',
    sm_scope_all: 'All vouchers',
    sm_scope_all_desc: 'Replace name on all vouchers ({count} total)',
    sm_scope_pending: 'Only vouchers pending approval',
    sm_scope_pending_desc: 'Only vouchers with status Pending {role} ({count} total)',
    sm_scope_project: 'By project',
    sm_scope_project_desc: 'Select which projects to reassign',
    sm_scope_project_label: 'Select projects:',
    sm_reassign_step3_title: 'Review & Confirm',
    sm_reassign_step3_of: 'Step 3 of 3',
    sm_review_from: 'From:',
    sm_review_to: 'To:',
    sm_review_scope: 'Scope:',
    sm_review_count: 'Voucher count:',
    sm_review_projects: 'Projects:',
    sm_review_warning: 'This action **cannot be undone**. All changes will be recorded in the audit trail.',
    sm_reassign_confirm: 'Reassign Now',
    sm_reassign_success_title: 'Successfully Reassigned',
    sm_reassign_success_body: '{count} vouchers have been reassigned from **{oldName}** to **{newName}**.',
    sm_reassign_success_close: 'Close',
    sm_audit_all: 'All Actions',
    sm_audit_clear: 'Clear Name',
    sm_audit_resign: 'Mark as Resigned',
    sm_audit_reassign: 'Reassign',
    sm_audit_undo: 'Undo',
    sm_audit_settings: 'Display Setting',
    sm_hide_retired_label: 'Hide Retired Signer Names:',
    sm_hide_retired_title: 'Hide or show retired signer names on all vouchers. Applies globally to every user and device.',
    sm_hide_retired_sm_label: 'Hide Retired SM Name:',
    sm_hide_retired_sm_title: 'Hide Site Manager (SM / Checked By) names marked Resign/Cleared on all vouchers & QR logs. Does not affect PM.',
    sm_hide_retired_pm_label: 'Hide Retired PM Name:',
    sm_hide_retired_pm_title: 'Hide Project Manager (PM / Approve By) names marked Resign/Cleared on all vouchers & QR logs. Does not affect SM.',
    sm_hide_global_note: 'Controlled by Super Admin and applied automatically to all users on every device.',
    sm_audit_col_time: 'Time',
    sm_audit_col_admin: 'Admin',
    sm_audit_col_action: 'Action',
    sm_audit_col_signer: 'Signer',
    sm_audit_col_old: 'Old Value',
    sm_audit_col_new: 'New Value',
    sm_audit_col_records: 'Records',
    sm_act_clear: 'Clear Name',
    sm_act_resign: 'Mark Resigned',
    sm_act_reassign: 'Reassign',
    sm_act_undo: 'Undone',
    sm_audit_empty_title: 'No audit entries yet',
    sm_audit_empty_body: 'Every change to signer names will be recorded here.',
    sm_action_failed: 'The action failed. Please try again.',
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
    navSignerManagement: 'Signer Management',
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
    makerEditLockedBadge: 'Locked (PM Stage)',
    makerEditLockedMsg: 'Transactions that have reached PM approval cannot be edited by Maker users.',
    delete: 'Delete',
    inspectVoucherReceiptBtn: 'Inspect Voucher & Receipt',
    approveBothBtn: 'Direct Approve (Site Manager & Project Manager)',
    approveFinalBtn: 'Final Approve (Project Manager)',
    approveSmBtn: 'Approve Site Manager',
    approvePmBtn: 'Approve Project Manager',
    approvePmAutoSmBtn: 'Approve (SM auto)',
    waitingSiteManager: 'Waiting Site Manager',
    waitingProjectManager: 'Waiting Project Manager',
    printPdfA5: 'Print / PDF A5',
    // v3.16.0 — Phase 2 Google Drive ADMIN connect block + error-code display (P0 i18n)
    loginConnectGoogleDriveAdmin: 'Connect Google Drive (Admin)',
    loginOpeningGoogleLogin: 'Opening Google login...',
    loginVerifyingAdmin: 'Verifying ADMIN...',
    loginNotConnectedAdminNote: 'Not connected — ADMIN only (optional; webhook login remains the primary path).',
    loginConnectedAs: 'Connected as {email}',
    loginDisconnect: 'Disconnect',
    loginFailedOpenGoogleLogin: 'Failed to open Google login.',
    loginAdminVerifyFailedWebhook: 'ADMIN verification failed (webhook).',
    loginOnlyAdminCanConnectDrive: 'Only ADMIN can connect Google Drive.',
    appGoogleDriveConnectedAs: 'Google Drive connected as {email}',
    loginErrGisLoadFailed: 'Failed to load Google Identity Services',
    loginErrGisUnavailable: 'Google Identity Services is not available in this browser.',
    loginErrLoginCancelled: 'Google login cancelled.',
    loginErrEmptyToken: 'Access token not received from Google.',
    loginErrEmailNotFound: 'Email not found from the Google session.',
    loginErrUsersUnreadable: 'Users list cannot be read via webhook (fail-closed).',
    loginErrNotAdminRole: 'Account is registered with role "{role}", not ADMIN.',
    loginErrEmailNotRegistered: 'Email is not registered in the Users tab.',
    // v3.16.0 P1 — OfflineIndicator + BrandLogos alt text
    offlineModeActive: 'Offline Mode Active — Transactions saved locally & ready to auto-sync when online.',
    offlinePendingSync: '{count} Offline Transactions Waiting to Sync to Spreadsheet',
    brandAltGateApp: 'GATE Application Logo',
    brandAltGate: 'GATE Logo',
    brandAltGeotekindoPolos: 'PT. Geotekindo Monochrome Logo',
    brandAltGeoharbourPolos: 'Geoharbour Group Monochrome Logo',
    brandAltGeotekindoColor: 'PT. Geotekindo Full Color Logo',
    brandAltGeoharbourColor: 'Geoharbour Group Full Color Logo',
    // v3.16.0 P1 — DeleteConfirmationModal + GateSplashScreen + SettingsPanel
    delTitle: 'Delete Transaction',
    delConfirmQuestion: 'Are you sure you want to delete this transaction?',
    delWarningDetail: 'This action will remove the voucher from the Cloud Firestore bookkeeping system, the sync queue, and delete the related row in the spreadsheet db tab.',
    delVoucherNoLabel: 'Voucher No.:',
    delDateLabel: 'Date:',
    delVendorLabel: 'Payee / Store:',
    delDescriptionLabel: 'Description:',
    delAmountLabel: 'Amount:',
    delConfirmBtn: 'Yes, Delete Transaction',
    splashLoading: 'LOADING',
    splashFullTitle: 'Geotekindo Approval & Tracking Expenses',
    splashPettyCashTagline: 'PETTY CASH MANAGEMENT',
    splashVerifyingAccount: 'Verifying Account...',
    settingsDeviceUnknown: 'Unknown device',
    settingsDeviceMobile: 'Mobile device',
    settingsDeviceDesktop: 'Desktop',
    settingsBrowserOther: 'Other browser',
    settingsAllSessionsRevoked: 'All sessions revoked ({count} sessions). You will be logged out.',
    settingsServerUnreachable: 'Failed to reach the server.',
    settingsActiveSessionsTitle: 'Active Sessions',
    settingsActiveSessionsSubtitle: 'Devices currently logged into this account.',
    settingsLoading: 'Loading...',
    settingsReloadBtn: 'Reload',
    settingsNoActiveSessions: 'No active sessions.',
    settingsThisDeviceBadge: 'This device',
    settingsSessionMeta: 'Logged in: {login} · Last activity: {activity}',
    settingsRevokingSessions: 'Revoking sessions...',
    settingsClickAgainToConfirm: 'Click again to confirm',
    settingsLogoutAllBtn: 'Logout All Devices',
    // v3.16.0 — VersionCheckBanner
    verBannerNewVersion: 'New version available ({version}). Refresh to update.',
    verBannerRefreshBtn: 'Refresh',
    verBannerRefreshTitle: 'Refresh application',
    verBannerDismissTitle: 'Dismiss notification',
    // v3.16.0 — VersionFreshnessPanel
    verFreshTitle: 'Version & Data Freshness',
    verFreshSubtitle: 'Make sure this device runs the latest version with the freshest data.',
    verFreshCheckNow: 'Check Now',
    verFreshChecking: 'Checking...',
    verFreshAppVersion: 'App Version',
    verFreshBuildTime: 'Build Time',
    verFreshLastSync: 'Last Sync',
    verFreshNoFullSync: 'No full sync yet in this session',
    verFreshDataSource: 'Data Source',
    verFreshSourceLocalQueue: 'Sheet + local queue',
    verFreshSourceLocalQueueDetail: '{count} local transactions queued for Sheet sync.',
    verFreshSourceSheets: 'Google Sheets',
    verFreshSourceSheetsDetail: 'Latest data pulled directly from the Sheet (source of truth).',
    verFreshSourceLocalCache: 'Local cache',
    verFreshSourceLocalCacheDetail: 'No full sync yet in this session.',
    verFreshCheckFailed: 'Failed to read the latest version — check your connection, then try again.',
    verFreshNewVersionDetected: 'New version {version} detected — update is processed automatically.',
    verFreshUpToDate: 'You are on the latest version ({version}).',
    verFreshFooterHint: 'If the version here differs from the latest release, click Check Now — the update is processed automatically.',
    // v3.16.1 — Reset Cache + confirmation dialog
    verFreshResetCacheBtn: 'Reset Cache',
    verFreshResettingCache: 'Resetting cache...',
    verFreshResetCacheTitle: 'Reset Cache',
    resetCacheConfirmText: 'This will clear local caches (cached sheet data, sync metadata) and reload the app. Your transactions (including unsynced ones) and login state are NOT affected.',
    resetCacheConfirmBtn: 'Yes, Reset Cache',
    // v3.16.0 — InstructionModal
    instrEyebrow: 'QUICK OPERATIONAL GUIDE',
    instrTitle: 'GATE System Usage Instructions',
    instrCloseAria: 'Close guide',
    instrTabInput: 'Transaction Input',
    instrTabPrint: 'Print Voucher',
    instrTabReport: 'Project Report',
    instrTabSummary: 'Dept Summary',
    instrFooterBrand: 'GATE Petty Cash Financial System · PT Geotekindo',
    instrCloseBtn: 'Close Guide',
    instrInputTitle: 'Fast Transaction Input (3 Steps)',
    instrInputSubtitle: 'Designed so daily expense input is done in seconds.',
    instrInputS1Title: 'Fill in the 4 Core Fields',
    instrInputS1Pre: 'Select ',
    instrInputS1F1: 'Project Code',
    instrInputS1Sep1: ', ',
    instrInputS1F2: 'Date',
    instrInputS1Sep2: ', ',
    instrInputS1F3: 'Amount (IDR)',
    instrInputS1Sep3: ', and ',
    instrInputS1F4: 'Expense Description',
    instrInputS1End: '.',
    instrInputS2Title: 'Tax & Admin Fees (Optional)',
    instrInputS2Pre: 'Click the ',
    instrInputS2F1: '"+ Tax & Admin Fees (Optional)"',
    instrInputS2Post: ' panel only if the transaction has VAT, income tax (23/21/4(2)), or bank admin fees.',
    instrInputS3Title: 'Upload, Scan, or Add the Receipt Later via Edit',
    instrInputS3Pre: 'Click ',
    instrInputS3F1: 'Choose File',
    instrInputS3M1: ' or ',
    instrInputS3F2: 'Open Scanner & PDF Studio',
    instrInputS3M2: ', then press ',
    instrInputS3F3: 'SUBMIT EXPENSE',
    instrInputS3M3: '. If the physical receipt only arrives later, you can attach the photo/PDF anytime via the ',
    instrInputS3F4: 'Edit',
    instrInputS3Post: ' button (even after the transaction is approved) without resetting the approval status.',
    instrInputOpenBtn: 'Open Transaction Input Form',
    instrPrintTitle: 'How to Print the Official 2-in-1 Voucher',
    instrPrintSubtitle: 'Official PT Geotekindo A5 standard format with an approval verification QR code.',
    instrPrintS1Title: 'Pick the Voucher to Print',
    instrPrintS1Pre: 'Open the ',
    instrPrintS1F1: 'Print Voucher',
    instrPrintS1Post: ' menu, then search by BKK/BKM number, vendor name, or project.',
    instrPrintS2Title: 'Choose Standard or 2-in-1 Printing',
    instrPrintS2Pre: 'Use the ',
    instrPrintS2F1: 'Print 2-in-1',
    instrPrintS2Post: ' button to merge the A5 voucher form with the physical receipt preview from Google Drive into one print document.',
    instrPrintS3Title: 'Verify the Approval Log QR Code',
    instrPrintS3Body: 'Every voucher carries an authentic QR code that can be scanned with a phone without logging in to verify the validity of the Site Manager & Project Manager signatures.',
    instrPrintOpenBtn: 'Open Print Voucher Menu',
    instrReportTitle: 'How to Filter Reports & Cost Analytics',
    instrReportSubtitle: 'Budget realization recap per project and specific time period.',
    instrReportS1Title: 'Filter by Project',
    instrReportS1Pre: 'Use the project dropdown to select ',
    instrReportS1F1: 'All Projects',
    instrReportS1M1: ' or a specific project (e.g. ',
    instrReportS1F2: '26IN04',
    instrReportS1Sep: ', ',
    instrReportS1F3: '22IN06',
    instrReportS1End: ').',
    instrReportS2Title: 'Pick a Date Range or Quick Preset',
    instrReportS2Pre: 'Pick start & end dates, or click a quick preset like ',
    instrReportS2F1: 'This Month',
    instrReportS2Sep1: ', ',
    instrReportS2F2: 'Last Month',
    instrReportS2Sep2: ', or ',
    instrReportS2F3: 'Last 30 Days',
    instrReportS2End: '.',
    instrReportS3Title: 'Monitor the 9 Cost Category Breakdown',
    instrReportS3Body: 'The system displays the percentage and real rupiah total per expense item in a structured way, with no categories mixed up.',
    instrReportOpenBtn: 'Open Project Report',
    instrSummaryTitle: 'Viewing the Department Financial Summary',
    instrSummarySubtitle: 'Spending analysis per department (SHE, Civil, Mechanical, HRD, etc.) with secure access privacy.',
    instrSummaryS1Title: 'Automatic Access Rights by Department',
    instrSummaryS1Body: 'Regular users only see their own department summary. Project Managers, Site Managers, and Finance have access to all departments.',
    instrSummaryS2Title: 'Active Project & Period Filters',
    instrSummaryS2Body: 'Use the project and date filters at the top to narrow down the financial analysis you want to evaluate.',
    instrSummaryS3Title: 'Click a Quick Question or Category Item',
    instrSummaryS3Pre: 'Click a cost item button (e.g. ',
    instrSummaryS3Em: 'Meals & Staff Welfare',
    instrSummaryS3Post: ') or a quick question to instantly get a transaction audit.',
    instrSummaryOpenBtn: 'Open Financial Summary',

    // ── EditTransactionModal (v3.16.0) ──
    editTxTitle: 'Edit Transaction & Receipt Attachments',
    editTxCloseAria: 'Close',
    editTxAttachmentTitle: 'Receipt / Proof Attachment',
    editTxAttachmentHint: 'Can be added before or after approval',
    editTxAttachedBadge: 'Receipt Attached',
    editTxNoAttachmentBadge: 'No Receipt Yet',
    editTxCurrentAttachment: 'Current Attachment:',
    editTxOpenBtn: 'Open',
    editTxScanCameraBtn: 'Camera Scan',
    editTxUploadGalleryBtn: 'Upload Receipt from Gallery',
    editTxPickFileBtn: 'Choose File',
    editTxDriveLinkBtn: 'Google Drive Link',
    editTxDriveLinkCloseBtn: 'Close Link Input',
    editTxDriveLinkLabel: 'Google Drive File Link (Optional):',
    editTxNewFilesReady: 'New Files Ready to Upload ({count}):',
    editTxNewBadge: 'NEW',
    editTxPreviewTitle: 'Preview File',
    editTxRemoveFileTitle: 'Remove file',
    editTxDateLabel: 'Transaction Date',
    editTxAmountDppLabel: 'Amount (DPP)',
    editTxAmountInLabel: 'Cash In Amount',
    editTxAmountPlaceholder: 'Example: 250000',
    editTxVendorLabel: 'Paid To / Partner / Store',
    editTxVendorPlaceholder: 'Vendor / recipient name',
    editTxDescLabel: 'Transaction Description',
    editTxCategoryLabel: 'Operational Category',
    editTxInvNoLabel: 'Invoice / Receipt Number',
    editTxInvNoPlaceholder: 'Receipt number (optional)',
    editTxPicLabel: 'PIC / Person in Charge',
    editTxDeptLabel: 'Department',
    editTxTaxTitle: 'Tax & Bank Charges (Optional)',
    editTxDppTag: 'DPP:',
    editTxVatLabel: 'VAT / PPN 11%',
    editTxWhtLabel: 'WHT',
    editTxWhtDeduction: 'Deduction {rate}%:',
    editTxNoNpwpLabel: 'Without NPWP (2× WHT)',
    editTxNpwpPlaceholder: 'Vendor NPWP (optional)',
    editTxBankChargePlaceholder: 'Bank Charge (Rp)',
    editTxNetLabel: 'Net Voucher Amount (Net):',
    editTxSavingBtn: 'Saving & Uploading...',
    editTxSaveBtn: 'Save Changes',
    editTxErrDate: 'Date is required',
    editTxErrVendor: 'Vendor is required',
    editTxErrDesc: 'Description is required',
    editTxErrCategory: 'Category is required',
    editTxErrAmount: 'DPP amount must be greater than 0',
    // ── HeaderFormatSetupDashboard (v3.16.0 i18n: P1 full coverage) ──
    hdrAuditRefreshed: 'Sheet header and format audit refreshed successfully!',
    hdrAuditFailed: 'Failed to check sheet headers.',
    hdrProgress1: '1/3 Contacting Google Sheets API & checking tabs...',
    hdrProgress2: '2/3 Adjusting row 1 headers (original column positions preserved)...',
    hdrProgress3: '3/3 Setting column cell formats (DATE dd/mm/yyyy, NUMBER, TEXT)...',
    hdrResultSuccessTitle: 'Standardization Applied Successfully!',
    hdrResultFailTitle: 'Failed to Apply to Spreadsheet',
    hdrEnsureAdminAccess: 'Make sure the Super Admin Google account is signed in and has editor access to the spreadsheet.',
    hdrSystemError: 'A system error occurred while contacting Google Sheets.',
    hdrFailedWith: 'Failed: {msg}',
    hdrErrorTitle: 'An Error Occurred',
    hdrCheckNetwork: 'Check your network connection or try re-authorizing Google Workspace.',
    hdrTextPlain: '(Plain)',
    hdrStatusMatch: 'Matches Standard',
    hdrStatusTitleUpdate: 'Title Adjusted (Position Kept)',
    hdrStatusNewColumn: 'New Column (In Empty/Last Column)',
    hdrStatusCustom: 'Custom Column (Kept Intact)',
    hdrAccessDeniedTitle: 'Access Denied (Super Admin Only)',
    hdrAccessDeniedPre: 'The Setup Header Title & Column Format menu can only be accessed and used by the Super Admin (',
    hdrAccessDeniedPost: ').',
    hdrYourRole: 'Your current account role:',
    hdrSuperAdminOnly: 'Super Admin Only',
    hdrGoogleConnected: 'Google OAuth Connected',
    hdrWebhookActive: 'Webhook Active (Audit Ready)',
    hdrNotConnected: 'Not Connected',
    hdrSheetId: 'Sheet ID',
    hdrPageTitle: 'Setup Header Title & Column Format for Spreadsheet',
    hdrPageDescPre: 'Adjusts row 1 header names and column data type formats (',
    hdrPageDescStrong: 'DATE dd/mm/yyyy, TEXT, NUMBER',
    hdrPageDescMid: ') while preserving the original column positions in the Google Spreadsheet as ',
    hdrPageDescEm: 'Single Source of Truth',
    hdrPageDescPost: '.',
    hdrLoginAdminTitle: 'Connect the Super Admin Google account',
    hdrLoginAdminBtn: 'Log in as Google Super Admin',
    hdrCheckNowTitle: 'Check the current header & row condition of Google Sheets',
    hdrChecking: 'Checking...',
    hdrCheckNow: 'Check Now',
    hdrOpenSheets: 'Open Google Sheets',
    sheetIdMissing: 'Spreadsheet ID not configured',
    sessionExpired: 'Session ended (12 hours), please log in again',
    hdrSafetyTitle: '100% Safety Guarantee: Original Columns & Row 2+ Data Intact',
    hdrNonDestructive: 'Non-Destructive',
    hdrSafetyDescPre1: 'The system ',
    hdrSafetyDescEm1: 'adapts to your existing spreadsheet',
    hdrSafetyDescMid1: ' (e.g. if PIC is in Column M, it stays in Column M). This button ',
    hdrSafetyDescEm2: 'will NOT overwrite data from row 2 down',
    hdrSafetyDescMid2: '. Only the title text in Row 1 is standardized and cell formats (DATE ',
    hdrSafetyDescPost: ', NUMBER, etc.) are applied.',
    hdrApplyAllTitle: 'Apply standard headers & column formats to both db and Users sheets at once',
    hdrApplying: 'Applying...',
    hdrApplyAllBtn: 'Apply to All Sheets (1-Click)',
    hdrTabDb: 'Sheet \'db\' (Cash Transactions)',
    hdrColumnsUnit: 'Columns',
    hdrTabUsers: 'Sheet \'Users\' (User Data - Single Standard)',
    hdrApplyTabBtn: 'Apply to Sheet \'{sheet}\' Only',
    hdrSumTabName: 'Tab Name in Sheet',
    hdrSumDataRows: 'Real Data Row Count',
    hdrSumDataRowsValue: '{count} Rows (Safe)',
    hdrSumStdCols: 'Total Standard Columns',
    hdrSumStdColsValue: '{count} Columns',
    hdrSumCustomCols: 'Additional Custom Columns',
    hdrSumCustomColsValue: '{count} Columns (Intact)',
    hdrMappingTitle: 'Format & Header Mapping for Tab \'{tab}\'',
    hdrMappingTabDb: 'db (Transactions)',
    hdrMappingTabUsers: 'Users (User Data)',
    hdrMappingSubtitle: 'Column positions follow the original positions found in your Google Sheets. Custom columns are kept intact.',
    hdrMappingTotalCols: '{count} Total Columns Registered',
    hdrThColumn: 'Column',
    hdrThStdTitle: 'Standard Title (Front-End)',
    hdrThCurrentTitle: 'Current Title in Sheet',
    hdrThFormat: 'Column Type Format',
    hdrThStatus: 'Status',
    hdrThDescription: 'Description / Usage',
    hdrMandatory: 'Mandatory',
    hdrNotInRow1: '(Not yet in row 1)',
    hdrConfirmTitle: 'Confirm Apply Standardization',
    hdrConfirmTarget: 'Target:',
    hdrConfirmTargetAll: 'Sheet db & Users',
    hdrConfirmTargetDb: 'Sheet db',
    hdrConfirmTargetUsers: 'Sheet Users',
    hdrConfirmSafe: 'Data from Row 2 Down is 100% Safe',
    hdrConfirmNoOverwritePre: 'The system ',
    hdrConfirmNoOverwriteEm: 'WILL NOT overwrite or shift transaction / user data',
    hdrConfirmNoOverwritePost: '.',
    hdrConfirmLi1Pre: 'Only aligns the title text in ',
    hdrConfirmLi1Em: 'Row 1 Header',
    hdrConfirmLi1Post: '.',
    hdrConfirmLi2Pre: 'Sets column type formats (',
    hdrConfirmLi2Sep: ', ',
    hdrConfirmLi2Post: ', etc.).',
    hdrConfirmLi3: 'Freezes row 1 (freeze header) and applies a clean background styling.',
    hdrConfirmApplyBtn: 'Yes, Apply Now',
    hdrApplyingTitle: 'Applying to Google Sheets...',
    hdrProcessingApi: 'Processing Google Sheets API request...',
    hdrDontClose: 'Please do not close this page while the process is running.',
    hdrStatusOk: 'Status: Success',
    hdrStatusFail: 'Status: Failed',
    hdrDetailsLabel: 'Result Details:',
    hdrCloseBtn: 'Close',
    // ── ReceiptScannerModal (v3.16.0 i18n: P1 full coverage) ──
    scanTitle: 'Smart Camera Scanner',
    scanSubtitle: 'FairScan 4-Dot Magnetic • Auto White Paper & True Color • Auto PDF',
    scanCloseAria: 'Close',
    scanStep1: '1. Adjust 4 Corners (Magnetic Snap)',
    scanStep2: '2. Auto Result & PDF',
    scanAuto4Title: 'Automatically detect the 4 corners of the paper receipt with FairScan Magnetic',
    scanAuto4Btn: 'Auto 4-Point',
    scanFitBtn: 'Fit 3:4',
    scanRotateBtn: 'Rotate 90°',
    scanResetBtn: 'Reset',
    scanMagneticBadge: '🧲 FairScan Magnetic Snap Active',
    scanGalleryBtn: 'Pick from Gallery',
    scanEmptyTitle: 'Take a Photo or Pick a Receipt from Gallery',
    scanEmptyDescPre: 'Every receipt photo must go through the ',
    scanEmptyDescEm: '4-corner Magnetic FairScan',
    scanEmptyDescPost: ' & automatic enhancement (white paper brightness & contrast, keeping text & colors sharp) before submission.',
    scanOpenCameraBtn: 'Open Camera',
    scanUploadGalleryBtn: 'Upload Receipt from Gallery',
    scanAutoHintStrong: '⚡ Automatic:',
    scanAutoHintRest: ' Once the 4 points are set, the system automatically brightens the white paper, keeps text & original colors sharp, then creates the PDF.',
    scanPreviewBtn: 'Preview PDF',
    scanProcessAttachBtn: 'Process & Attach PDF Directly →',
    scanDoneTitle: 'Receipt Processed (White Paper, Sharp Text & Original Colors)',
    scanDoneDescPre: 'File ',
    scanDoneDescMid: ' (',
    scanDoneDescPost: ') is ready to be attached.',
    scanDownloadBtn: 'Download PDF',
    scanDocProjectLabel: 'Project:',
    scanDocDateLabel: 'Date:',
    scanDocPettyCashLabel: 'Petty Cash No.:',
    scanImgAlt: 'Scanned receipt result',
    scanDocFooterText: 'Receipt PDF Attachment ({w}×{h}px)',
    scanBackToCropBtn: '← Re-adjust 4 Corners',
    scanAttachBtn: 'Attach This PDF File to Form',
    scanStatusLocked: 'Receipt corners auto-locked (FairScan Magnetic active) — adjust the corner points, then process',
    scanStatusAutoLocked: 'FairScan Magnetic: receipt corners auto-locked!',
    scanStatusRotated: '90° rotation applied',
    scanStatusFit: '3:4 receipt format applied with Magnetic Snap',
    scanStatusReset: 'Corners reset to full frame boundary',
    scanStatusAttached: 'Attachment {name} successfully attached!',
    scanStatusProcessed: 'Auto-flattened, paper whitened (colors & text kept sharp), and PDF ready!',
    scanStatusDownloaded: 'PDF file successfully downloaded to device.',
    scanStatusAttachedForm: 'Attachment {name} successfully attached to the form!',
    // ── DeptCashOnHandDashboard (v3.16.0 i18n: P1 full coverage) ──
    deptCashLoadFailed: 'Failed to load data from spreadsheet: {msg}',
    deptCashServerUnreachable: 'Cannot connect to server, please try again.',
    deptCashCreateSheetFailed: 'Failed to create sheet: {msg}',
    deptCashHeadersCopied: '10 headers copied! Please paste them into cell A1 of the CashOnHand sheet.',
    deptCashErrAmount: 'Please enter a valid transfer amount.',
    deptCashErrDept: 'Please select or enter the target department.',
    deptCashSaveFailed: 'Failed to record distribution: {msg}',
    deptCashTitle: 'Department Cash',
    deptCashDesc: 'Project cash distribution per department & expense deductions.',
    deptCashPullTitle: 'Pull from Sheet',
    deptCashSyncing: 'Syncing...',
    deptCashPullBtn: 'Pull Sheet',
    deptCashCreateTabTitle: 'Create CashOnHand tab',
    deptCashCreating: 'Creating...',
    deptCashCreateTabBtn: '+ CashOnHand Tab',
    deptCashAddBtn: '+ Distribution',
    deptCashKpiTransfer: 'Total Transfer',
    deptCashKpiTransferSub: '{count} departments ',
    deptCashKpiSafetyNetSuffix: '· +{count} from db',
    deptCashKpiExpense: 'Expenses (db)',
    deptCashKpiVouchersApproved: 'Approved vouchers',
    deptCashKpiRemaining: 'Cash Remaining',
    deptCashDeficit: 'Deficit',
    deptCashAvailable: 'Available',
    deptCashKpiUtilization: 'Utilization',
    deptCashTabDepts: 'Departments',
    deptCashTabHistory: 'History',
    deptCashTabSources: 'Sources',
    deptCashSheetWord: 'Sheet',
    deptCashSafetyStrong1: '{count} departments',
    deptCashSafetyMid1: ' active in sheet ',
    deptCashSafetyMid2: ' do not have a balance drop in ',
    deptCashSafetyPost: ' yet.',
    deptCashShowAll: 'All',
    deptCashFilterSafetyNet: 'Filter Safety Net',
    deptCashFilterAll: 'All',
    deptCashSafetyNetTerm: 'Safety Net',
    deptCashDeptsUnit: 'departments',
    deptCashEmptyTitle: 'No Department Data Yet',
    deptCashEmptyDescPre: 'Department data is pulled automatically from sheet ',
    deptCashEmptyDescMid: ' and ',
    deptCashEmptyDescPost: '.',
    deptCashEmptyAddBtn: '+ Cash Distribution',
    deptCashNoMatchDesc: 'No departments match this filter.',
    deptCashResetFilterBtn: 'Reset Filter',
    deptCashCardTransferCount: '{count}x Transfer',
    deptCashCardNotaCount: '{count} Receipts',
    deptCashLow: 'Running Low',
    deptCashSafe: 'Safe',
    deptCashCardTransferLabel: 'Transfer:',
    deptCashCardNotaLabel: 'Receipts (db):',
    deptCashCardDirectLabel: 'Direct Expenses:',
    deptCashTopUpBtn: 'Top Up',
    deptCashTxTitle: 'Open department transaction details in the transaction list',
    deptCashTxBtn: 'Transactions',
    deptCashSearchPlaceholder: 'Search details, PIC, order number...',
    deptCashAllDeptsOption: 'All Departments',
    deptCashThOrder: 'Order No.',
    deptCashThDate: 'Date',
    deptCashThSource: 'Fund Source (SOURCE)',
    deptCashThDept: 'Department (DEPARTMENT)',
    deptCashThTransfer: 'Transfer In',
    deptCashThDetail: 'Purpose Description (DETAIL)',
    deptCashThPic: 'PIC',
    deptCashNoData: 'No matching cash distribution data yet.',
    deptCashSourceCount: '{count}x Transfer',
    deptCashSourceTotalLabel: 'Total Funds Transferred to Finance',
    deptCashSourceDescPre: 'Funding source drawn from the ',
    deptCashSourceDescPost: ' wallet for department operational cash distribution.',
    deptCashAddModalTitle: 'Record Department Fund Distribution',
    deptCashLabelDept: 'Target Department (DEPARTMENT)',
    deptCashDeptPlaceholder: 'Select or type a department...',
    deptCashDeptHint: 'Must match names in the CashOnHand & db sheets (you can type a new department name).',
    deptCashLabelAmount: 'Transfer Amount (TRANSFER)',
    deptCashAmountPlaceholder: 'Example: 5.000.000',
    deptCashLabelDate: 'Date',
    deptCashLabelPic: 'Person in Charge (PIC)',
    deptCashPicPlaceholder: 'Name of the PIC receiving the cash',
    deptCashLabelOrder: 'Order Number (NO_ORDER)',
    deptCashOrderPlaceholder: 'Reference / transfer order number',
    deptCashLabelDetail: 'Description / Purpose (DETAIL)',
    deptCashDetailPlaceholder: 'Allocation notes or operational cash purpose...',
    deptCashSavingBtn: 'Saving...',
    deptCashSaveBtn: 'Save & Sync',
    deptCashSetupTitle: 'Create the \'CashOnHand\' Sheet Tab',
    deptCashSetupDesc: 'Pick the easiest method to add a new tab to the Google Spreadsheet',
    deptCashDiagTitle: 'Action Required:',
    deptCashDiagScriptUpdate: 'The Google Apps Script Webhook in your Google Drive does not have the latest code for the auto-create sheet function. Copy the latest Webhook.gs code (Option 3) and deploy the new version, or use Option 2 (Copy Headers) to create the tab manually.',
    deptCashOpt1Title: 'Option 1: Create Automatically via Webhook (1-Click)',
    deptCashOpt1Badge: 'Easiest',
    deptCashOpt1DescPre: 'The system directly creates the ',
    deptCashOpt1DescPost: ' tab complete with 10 headers and official colors in your spreadsheet — no Google login, straight through the Webhook connection.',
    deptCashOpt1Creating: 'Creating Sheet via Webhook...',
    deptCashOpt1Btn: 'Create CashOnHand Tab Now (1-Click)',
    deptCashOpt2Title: 'Option 2: Copy Row 1 Headers (5-Second Manual)',
    deptCashOpt2Badge: 'No Access Needed',
    deptCashOpt2DescPre: 'Open your Google Spreadsheet, click the ',
    deptCashOpt2DescMid: ' sign at the bottom-left corner to add a sheet, name it ',
    deptCashOpt2DescPost: ', then paste into cell ',
    deptCashOpt2DescTail: '.',
    deptCashCopiedBadge: 'Copied!',
    deptCashCopyHeadersBtn: 'Copy 10 Column Headers',
    deptCashOpenSheetBtn: 'Open Google Spreadsheet',
    deptCashOpt3Title: 'Option 3: Update Webhook.gs Code in Google Apps Script',
    deptCashOpt3Desc: 'If you use a permanent Webhook connection, copy this latest code into the Google Apps Script editor and deploy the new version so the webhook can create sheets automatically.',
    deptCashCodeFromRepo: 'v3.18.1: the backend code is no longer bundled inside this app. Open the webhook.gs file in your site\'s code repository, copy its full content, and paste it into the Google Apps Script editor.',
    deptCashRecheckBtn: 'Re-check Spreadsheet',
    deptCashCloseBtn: 'Close',
    // ---- v3.16.4 Phase 1 MVP: project scoping ----
    allProjects: 'All Projects',
    selectProject: 'Select Project',
    projectAccess: 'Project Access',
    assignProjectAccess: 'Assign Project Access',
    searchProjects: 'Search projects...',
    selectedNProjects: '{n} projects selected',
    cashOnHandByProject: 'Cash on Hand by Project',
    unassigned: 'Unassigned',
    totalNProjects: 'Total: {n} projects',
    projects: 'Projects',
    projCode: 'Code',
    projectName: 'Name',
    projSite: 'Site',
    projectStatus: 'Status',
    projectAdmin: 'Project Admin',
    active: 'Active',
    archived: 'Archived',
    createProject: 'Create Project',
    viewOnly: 'View only',
    addUserToProject: 'Add User to {project}',
    temporaryPassword: 'Temporary Password',
    generatePassword: 'Generate',
    copyPassword: 'Copy',
    passwordCopied: 'Password copied',
    mustChangePassword: 'User must change password on first login.',
    emailAlreadyExists: 'User with this email already exists',
    projectSettings: 'Project',
    projectDetails: 'Project Details',
    usersInThisProject: 'Users in this Project',
    noProjectAccess: 'No project access — contact your administrator.',
    noDataInProject: 'No data in this project yet.',
    noProjectsYet: 'No projects yet.',
    verFreshBackendRepoVersion: 'Repo webhook.gs: {version}',
    verFreshBackendLiveLabel: 'Live Apps Script Version',
    verFreshBackendSyncBadge: 'Synced with App',
    verFreshBackendOutdatedBadge: 'Update Apps Script to {version}',
    verFreshBackendCopyHint: 'Copy webhook.gs ({version}) to Apps Script to enable live version detection',
    feishuPanelTitle: 'Feishu & Internal Email Notification Integration',
    feishuPanelSub: 'Automated interactive Feishu cards & Email alerts on Submit, SM/PM Approval, and Reject',
    feishuRefreshBtn: 'Refresh',
    feishuStatusBotCard: 'Feishu Bot (Custom App)',
    feishuStatusActive: 'Active',
    feishuStatusInactive: 'Disabled',
    feishuSecretConfigured: 'App Secret Configured',
    feishuSecretMissing: 'App Secret Not Set',
    feishuStatusEmailCard: 'Internal Email (MailApp)',
    feishuSenderLabel: 'Sender:',
    feishuStatusMappingCard: 'Feishu Account Mappings',
    feishuMappedUsersUnit: 'Linked Users',
    feishuTotalRegisteredUnit: 'of {count} registered accounts',
    feishuStatusLogCard: 'Notification Delivery Logs',
    feishuSuccessCountUnit: 'Delivered',
    feishuFailedTotalUnit: '{failed} failed · {total} total logs',
    feishuTabConfig: 'Configuration & Connection Test',
    feishuTabMappings: 'Feishu User Mappings',
    feishuTabLogs: 'Notification Logs',
    feishuAutoSyncTitle: 'Auto-Sync to Script Properties',
    feishuAutoSyncDesc: 'Settings below are saved directly to Script Properties in your Google Apps Script. The app link automatically points to the current AI Studio URL so buttons in Feishu & Email open this app directly.',
    feishuUseCurrentUrlBtn: 'Use Current AI Studio URL',
    feishuEnableBotTitle: 'Enable Feishu Bot Notifications',
    feishuEnableBotSub: 'Send Interactive Cards to personal Feishu chat or Project Group',
    feishuEnableEmailTitle: 'Enable Internal Email Notifications',
    feishuEnableEmailSub: 'Send HTML emails via Google Apps Script MailApp to company emails',
    feishuAppIdLabel: 'Feishu App ID',
    feishuAppSecretLabel: 'Feishu App Secret',
    feishuDefaultChatIdLabel: 'Default Group Chat ID (Fallback)',
    feishuDefaultChatIdHint: 'Used when a user does not yet have a personal Open ID in Feishu_Mappings.',
    feishuEmailSenderLabel: 'Internal Email Sender Name',
    feishuGateAppUrlLabel: 'GATE App URL (Target for Feishu / Email Action Buttons)',
    feishuUseThisUrlBtn: 'Use This URL',
    feishuCallbackNote: 'Feishu Interactive Button Note: To enable 1-click Approve / Reject directly inside Feishu, ensure Card Callback URL in Feishu Developer Console → Features → Bot is set to your Apps Script Webhook URL (/exec).',
    feishuSaveConfigBtn: 'Save Configuration to Apps Script',
    feishuSavingBtn: 'Saving...',
    feishuTestTitle: 'Test Feishu & Internal Email Connection',
    feishuTestSub: 'Send a test message to a Feishu account or email address to verify your configuration.',
    feishuTestChannelLabel: 'Test Channel',
    feishuTestChannelBoth: 'Both Feishu + Email',
    feishuTestChannelFeishu: 'Feishu Bot Only',
    feishuTestChannelEmail: 'Internal Email Only',
    feishuTestEmailTargetLabel: 'Target Email / User Account',
    feishuTestOpenIdLabel: 'Override Open ID / Chat ID (Optional)',
    feishuTestSendBtn: 'Send Test Message Now',
    feishuTestSendingBtn: 'Sending Test...',
    feishuSearchMappingPlaceholder: 'Search name, email, project, or Open ID...',
    feishuAutoLookupAllBtn: 'Auto-Lookup All Emails in Feishu',
    feishuManualAddBtn: 'Manual Input / Edit',
    feishuManualFormTitle: 'Manual Feishu Mapping Input / Edit',
    feishuCloseBtn: 'Close',
    feishuSaveMappingBtn: 'Save Mapping',
    feishuThUser: 'GATE User',
    feishuThRoleProject: 'Role & Project',
    feishuThOpenId: 'Feishu Open ID',
    feishuThChatId: 'Group Chat ID',
    feishuThNotifyStatus: 'Notify Status',
    feishuThActions: 'Actions',
    feishuConnectedBadge: 'Linked',
    feishuGroupOnlyBadge: 'Group Only',
    feishuUnmappedBadge: 'Unmapped',
    feishuLookupBtn: 'Lookup Feishu',
    feishuEditBtn: 'Edit',
    feishuLogDesc: 'Showing the latest 100 notification delivery records from Notification_Log.',
    feishuLogFilterAll: 'All',
    feishuLogEmpty: 'No notification delivery history in Notification_Log yet.',
    feishuThTime: 'Time',
    feishuThEvent: 'Event',
    feishuThChannel: 'Channel',
    feishuThTarget: 'Recipient / Target',
    feishuThStatus: 'Status',
    feishuThDetail: 'Details',
    approvalSuperAdminAuth: 'SUPER ADMIN (Full Authority)',
    approvalFixVoucherBtn: 'Fix Voucher Numbers',
    approvalFixingVoucherBtn: 'Fixing...',
    approvalSmStage1Auth: 'SITE MANAGER ({dept}) — Stage 1 Approval',
    approvalPmStage2Auth: 'PROJECT MANAGER — Stage 2 Approval',
    approvalDemoReadOnly: 'Demo Mode (Read-Only)',
    approvalFilterMyTurn: 'Awaiting My Approval ({count})',
    approvalFilterAging: 'Aging ≥ 3 Days ({count})',
    approvalAgeToday: 'Today',
    approvalAgeStaleDays: 'Pending {days} days',
    approvalAgeDaysAgo: '{days} days ago',
    approvalPreviewNotaBtn: 'Preview Receipt',
    approvalRemindSmBtn: 'Remind SM',
    approvalRemindPmBtn: 'Remind PM',
    approvalRemindSendingBtn: 'Sending...',
    feishuQuickModalBadge: 'Quick Action from Feishu / Email Notification',
    feishuQuickViewNotaBtn: 'View Receipt & Full Details',
    feishuQuickApproveNowBtn: 'Approve Voucher Now',
    feishuQuickConfirmRejectBtn: 'Confirm Reject Voucher',
    feishuQuickAlreadyProcessed: 'This voucher already has status {status} and no longer requires approval.',
    submitConfirmTitle: 'Confirm Submission',
    submitConfirmCancelBtn: 'Cancel (Review Again)',
    submitConfirmYesBtn: 'Yes, Submit Expense',
    submitConfirmBusyBtn: 'Submitting to Spreadsheet...',
    detailModalTitle: 'Transaction Document Preview',
    detailTabSplit: '2-in-1 (Voucher & Receipt)',
    detailTabVoucher: 'A5 Voucher',
    detailTabNota: 'Receipt Attachment',
    detailTabMeta: 'Metadata',
    pdfModalTitle: 'PDF Receipt Attachment Document',
    pdfModalReady: 'Official PDF File Ready',
    pdfModalDownloadBtn: 'Download PDF',
    pdfModalOpenTabBtn: 'Open in New Tab',
    settingsManageUsersSub: 'Accounts, roles & passwords',
    settingsSetupHeaderSub: 'Standardize db & Users columns',
    settingsMasterProjectsTitle: "Master Projects (Google Sheets 'Projects' Tab)",
    settingsDriveFolderTitle: 'Attachment Drive Folder',
    settingsViewContentsBtn: 'View Contents',
    settingsOpenDriveBtn: 'Open Drive',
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
    loginDemoAccountBtn: '体验演示账号登录',
    loginDemoAccountSub: '预览看板与填单界面（财务金额已脱敏）',
    loginDemoAccountBadge: '演示访客',
    demoViewerBannerTitle: '演示访客模式（只读）',
    demoViewerBannerDesc: '所有财务金额均已脱敏。交易说明、票据附件及填单界面预览仍可正常查看。',
    demoViewerFormNotice: '演示访客模式：您可打开并体验填写此表单，但已禁用提交功能。',
    demoViewerReadOnlyTag: '只读模式',
    demoViewerSubmitBlocked: '演示访客账号仅可预览表单，无法提交交易。',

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
    step2Title: '项目与日期',
    step3Title: '单据附件与税费选项',
    projectCode: '项目',
    txDate: '交易日期',
    category: '类别',
    vendorName: '收款方 / 商户',
    vendorPlaceholder: '商户或收款人名称',
    description: '支出说明',
    descPlaceholder: '例如：购买发电机柴油...',
    quickAmountLabel: '快捷金额：',
    dept: '部门',
    pic: '责任人',
    invoiceNo: '单据号 / 发票号 (选填)',
    amountIdr: '支出金额 / 税前金额 (IDR)',
    taxSection: '税费与转账手续费 (VAT / WHT / Bank Charge)',
    taxSectionSub: '',
    whtBaseLabel: 'PPh 计税基数 (DPP)',
    whtBasePlaceholder: '留空 = 按全额计税',
    whtBaseExceeds: '计税基数不能超过毛额',
    hasPpn: 'PPN',
    hasPph23: 'PPh 23',
    submitTxBtn: '提交',
    saveAndSubmitBtn: '保存并提交申请',
    savingTxBusy: '正在保存...',
    receiptAttachment: '单据 / 收据附件',
    receiptAttachmentSub: '拍照扫描、从相册上传单据 (FairScan 四角矫正) 或选择文件',
    openFairScan: '扫描单据',
    scanCameraBtn: '拍照',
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
    smBypassNote: '由 PM 自动通过（SM 阶段已跳过）— {time}',
    sm_scan_cleared: '审批人姓名已清除',

    // v3.19.0 Signer Management — ZH copy per spec
    sm_hdr_title: '签名人管理',
    sm_hdr_subtitle: '管理凭证签名行上打印的姓名',
    sm_safety_title: '所有更改都会记录在审计跟踪中',
    sm_safety_body: '"清除姓名"可在8秒内撤销。"标记为离职"和"移交"不可撤销。',
    sm_tab_signers: '签名人列表',
    sm_tab_audit: '审计跟踪',
    sm_stat_total: '签名人总数',
    sm_stat_active: '在职',
    sm_stat_resigned: '已离职',
    sm_search_placeholder: '搜索签名人姓名...',
    sm_filter_all: '全部角色',
    sm_filter_pm: '项目经理',
    sm_filter_sm: '现场经理',
    sm_filter_pic: '负责人',
    sm_col_name: '姓名',
    sm_col_role: '角色',
    sm_col_vouchers: '凭证数量',
    sm_col_status: '状态',
    sm_col_projects: '项目',
    sm_col_actions: '操作',
    sm_badge_active: '在职',
    sm_badge_resigned: '已离职',
    sm_badge_cleared: '已清除',
    sm_action_clear: '从签名中清除姓名',
    sm_action_resign: '标记为离职',
    sm_action_reassign: '移交给继任者',
    sm_empty_title: '未找到签名人',
    sm_empty_body: '尝试调整搜索关键词或角色筛选',
    sm_loading: '正在加载签名人数据...',
    sm_error_title: '加载数据失败',
    sm_error_body: '获取数据时出错，请重试。',
    sm_error_retry: '重试',
    sm_clear_title: '从签名中清除姓名？',
    sm_clear_body1: '姓名 **{name}** 将从 **{count} 张凭证**的签名行中移除。',
    sm_clear_body2: '已打印的凭证不会改变，只有重新打印才会显示更改。',
    sm_clear_body3: '您可以在确认后 **8 秒内** 撤销此操作。',
    sm_clear_cancel: '取消',
    sm_clear_confirm: '清除姓名',
    sm_clear_toast: '姓名已从 {count} 张凭证中清除。',
    sm_clear_undo: '撤销',
    sm_clear_countdown: '剩余 {n} 秒',
    sm_undone_toast: '已撤销清除，姓名已恢复。',
    sm_resign_title: '标记为离职？',
    sm_resign_body1: '**{name}** 将在 **{count} 张凭证**上被标记为离职。',
    sm_resign_body2: '出于审计目的，姓名仍会打印，并带有"(已离职)"标签。',
    sm_resign_body3: '此操作**不可撤销**。',
    sm_resign_preview: '签名预览：',
    sm_resign_before: '之前',
    sm_resign_after: '之后',
    sm_resign_cancel: '取消',
    sm_resign_confirm: '标记为离职',
    sm_resign_success: '{name} 已在 {count} 张凭证上标记为离职。',
    sm_reassign_step1_title: '移交给继任者',
    sm_reassign_step1_of: '第 1 步，共 3 步',
    sm_reassign_from: '原签名人',
    sm_reassign_to: '继任者',
    sm_reassign_select_placeholder: '选择继任者...',
    sm_reassign_helper: '选择具有相同角色（{role}）的活跃用户。',
    sm_reassign_back: '返回',
    sm_reassign_cancel: '取消',
    sm_reassign_next: '继续',
    sm_reassign_step2_title: '选择范围',
    sm_reassign_step2_of: '第 2 步，共 3 步',
    sm_scope_all: '所有凭证',
    sm_scope_all_desc: '替换所有凭证上的姓名（共 {count} 张）',
    sm_scope_pending: '仅待审批凭证',
    sm_scope_pending_desc: '仅状态为"待{role}审批"的凭证（共 {count} 张）',
    sm_scope_project: '按项目',
    sm_scope_project_desc: '选择要移交的项目',
    sm_scope_project_label: '选择项目：',
    sm_reassign_step3_title: '审核并确认',
    sm_reassign_step3_of: '第 3 步，共 3 步',
    sm_review_from: '来自：',
    sm_review_to: '给：',
    sm_review_scope: '范围：',
    sm_review_count: '凭证数量：',
    sm_review_projects: '项目：',
    sm_review_warning: '此操作**不可撤销**。所有更改都将记录在审计跟踪中。',
    sm_reassign_confirm: '立即移交',
    sm_reassign_success_title: '移交成功',
    sm_reassign_success_body: '{count} 张凭证已从 **{oldName}** 移交给 **{newName}**。',
    sm_reassign_success_close: '关闭',
    sm_audit_all: '全部操作',
    sm_audit_clear: '清除姓名',
    sm_audit_resign: '标记离职',
    sm_audit_reassign: '移交',
    sm_audit_undo: '撤销',
    sm_audit_settings: '显示设置',
    sm_hide_retired_label: '隐藏已离职签署人：',
    sm_hide_retired_title: '在所有凭证上隐藏或重新显示已离职签署人的姓名。全局对所有用户和设备生效。',
    sm_hide_retired_sm_label: '隐藏已离职 SM 姓名：',
    sm_hide_retired_sm_title: '在所有凭证与二维码中隐藏已离职/已清除的现场经理 (SM / Checked By) 姓名，不影响 PM。',
    sm_hide_retired_pm_label: '隐藏已离职 PM 姓名：',
    sm_hide_retired_pm_title: '在所有凭证与二维码中隐藏已离职/已清除的项目经理 (PM / Approve By) 姓名，不影响 SM。',
    sm_hide_global_note: '由超级管理员设置，自动同步至所有用户与设备。',
    sm_audit_col_time: '时间',
    sm_audit_col_admin: '管理员',
    sm_audit_col_action: '操作',
    sm_audit_col_signer: '签名人',
    sm_audit_col_old: '旧值',
    sm_audit_col_new: '新值',
    sm_audit_col_records: '记录数',
    sm_act_clear: '清除姓名',
    sm_act_resign: '标记离职',
    sm_act_reassign: '移交',
    sm_act_undo: '已撤销',
    sm_audit_empty_title: '暂无审计记录',
    sm_audit_empty_body: '对签名人姓名的每一次更改都将记录在此处。',
    sm_action_failed: '操作失败，请重试。',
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
    navSignerManagement: '签署人管理',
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
    makerEditLockedBadge: '已锁定（PM 审批阶段）',
    makerEditLockedMsg: '已进入 PM 审批阶段的交易不可由 Maker 用户编辑。',
    delete: '删除',
    inspectVoucherReceiptBtn: '核对凭证与票据',
    approveBothBtn: '直接批准 (Site Manager & Project Manager)',
    approveFinalBtn: '最终批准 (Project Manager)',
    approveSmBtn: '批准 Site Manager',
    approvePmBtn: '批准 Project Manager',
    approvePmAutoSmBtn: '批准 (SM 自动)',
    waitingSiteManager: '等待 Site Manager',
    waitingProjectManager: '等待 Project Manager',
    printPdfA5: '打印 / PDF A5',
    // v3.16.0 — Phase 2 Google Drive ADMIN connect block + error-code display (P0 i18n)
    loginConnectGoogleDriveAdmin: '连接 Google Drive（管理员）',
    loginOpeningGoogleLogin: '正在打开 Google 登录...',
    loginVerifyingAdmin: '正在验证 ADMIN...',
    loginNotConnectedAdminNote: '尚未连接 — 仅限 ADMIN（可选；Webhook 登录仍是主要方式）。',
    loginConnectedAs: '已连接为 {email}',
    loginDisconnect: '断开连接',
    loginFailedOpenGoogleLogin: '无法打开 Google 登录。',
    loginAdminVerifyFailedWebhook: 'ADMIN 验证失败（webhook）。',
    loginOnlyAdminCanConnectDrive: '仅 ADMIN 可以连接 Google Drive。',
    appGoogleDriveConnectedAs: 'Google Drive 已连接为 {email}',
    loginErrGisLoadFailed: '加载 Google Identity Services 失败',
    loginErrGisUnavailable: '此浏览器不支持 Google Identity Services。',
    loginErrLoginCancelled: 'Google 登录已取消。',
    loginErrEmptyToken: '未从 Google 收到访问令牌。',
    loginErrEmailNotFound: '未从 Google 会话中获取到邮箱。',
    loginErrUsersUnreadable: '无法通过 webhook 读取 Users 列表（fail-closed）。',
    loginErrNotAdminRole: '该账号注册的权限为 "{role}"，不是 ADMIN。',
    loginErrEmailNotRegistered: '该邮箱未在 Users 表中注册。',
    // v3.16.0 P1 — OfflineIndicator + BrandLogos alt text
    offlineModeActive: '离线模式已启用 — 交易已保存在本地，联网后将自动同步。',
    offlinePendingSync: '{count} 笔离线交易等待同步到表格',
    brandAltGateApp: 'GATE 应用徽标',
    brandAltGate: 'GATE 徽标',
    brandAltGeotekindoPolos: 'PT. Geotekindo 单色徽标',
    brandAltGeoharbourPolos: 'Geoharbour 集团单色徽标',
    brandAltGeotekindoColor: 'PT. Geotekindo 全彩徽标',
    brandAltGeoharbourColor: 'Geoharbour 集团全彩徽标',
    // v3.16.0 P1 — DeleteConfirmationModal + GateSplashScreen + SettingsPanel
    delTitle: '删除交易',
    delConfirmQuestion: '确定要删除这笔交易吗？',
    delWarningDetail: '此操作将从 Cloud Firestore 记账系统和同步队列中移除该凭证，并删除表格 db 工作表中的对应行。',
    delVoucherNoLabel: '凭证号：',
    delDateLabel: '日期：',
    delVendorLabel: '收款方 / 商店：',
    delDescriptionLabel: '摘要：',
    delAmountLabel: '金额：',
    delConfirmBtn: '确认删除交易',
    splashLoading: '加载中',
    splashFullTitle: 'Geotekindo Approval & Tracking Expenses',
    splashPettyCashTagline: '备用金管理',
    splashVerifyingAccount: '正在验证账户...',
    settingsDeviceUnknown: '未知设备',
    settingsDeviceMobile: '移动设备',
    settingsDeviceDesktop: '桌面设备',
    settingsBrowserOther: '其他浏览器',
    settingsAllSessionsRevoked: '已吊销所有会话（{count} 个会话）。您即将退出登录。',
    settingsServerUnreachable: '无法连接服务器。',
    settingsActiveSessionsTitle: '活跃会话',
    settingsActiveSessionsSubtitle: '当前登录此账号的设备。',
    settingsLoading: '加载中...',
    settingsReloadBtn: '重新加载',
    settingsNoActiveSessions: '暂无活跃会话。',
    settingsThisDeviceBadge: '当前设备',
    settingsSessionMeta: '登录时间：{login} · 最近活动：{activity}',
    settingsRevokingSessions: '正在吊销会话...',
    settingsClickAgainToConfirm: '再次点击以确认',
    settingsLogoutAllBtn: '登出所有设备',
    // v3.16.0 — VersionCheckBanner
    verBannerNewVersion: '发现新版本（{version}），请刷新更新。',
    verBannerRefreshBtn: '刷新',
    verBannerRefreshTitle: '刷新应用',
    verBannerDismissTitle: '关闭通知',
    // v3.16.0 — VersionFreshnessPanel
    verFreshTitle: '版本与数据新鲜度',
    verFreshSubtitle: '确保本设备运行最新版本与最新数据。',
    verFreshCheckNow: '立即检查',
    verFreshChecking: '检查中...',
    verFreshAppVersion: '应用版本',
    verFreshBuildTime: '构建时间',
    verFreshLastSync: '上次同步',
    verFreshNoFullSync: '本次会话尚无完整同步',
    verFreshDataSource: '数据来源',
    verFreshSourceLocalQueue: '表格 + 本地队列',
    verFreshSourceLocalQueueDetail: '{count} 笔本地交易排队等待同步到表格。',
    verFreshSourceSheets: 'Google 表格',
    verFreshSourceSheetsDetail: '最新数据直接从表格（唯一事实来源）拉取。',
    verFreshSourceLocalCache: '本地缓存',
    verFreshSourceLocalCacheDetail: '本次会话尚无完整同步。',
    verFreshCheckFailed: '读取最新版本失败——请检查网络连接后重试。',
    verFreshNewVersionDetected: '检测到新版本 {version}——更新将自动处理。',
    verFreshUpToDate: '您已是最新版本（{version}）。',
    verFreshFooterHint: '若此处版本与最新发布不同，请点击"立即检查"——更新将自动处理。',
    // v3.16.1 — 重置缓存 + 确认弹窗
    verFreshResetCacheBtn: '重置缓存',
    verFreshResettingCache: '正在重置缓存…',
    verFreshResetCacheTitle: '重置缓存',
    resetCacheConfirmText: '此操作将清除本地缓存（缓存的表格数据、同步元数据）并重新加载应用。您的交易数据（包括未同步的）和登录状态不受影响。',
    resetCacheConfirmBtn: '确认重置缓存',
    // v3.16.0 — InstructionModal
    instrEyebrow: '快速操作指南',
    instrTitle: 'GATE 系统使用说明',
    instrCloseAria: '关闭指南',
    instrTabInput: '交易录入',
    instrTabPrint: '打印凭证',
    instrTabReport: '项目报表',
    instrTabSummary: '部门汇总',
    instrFooterBrand: 'GATE 备用金财务系统 · PT Geotekindo',
    instrCloseBtn: '关闭指南',
    instrInputTitle: '快速录入交易（3 步）',
    instrInputSubtitle: '让日常费用录入在几秒内完成。',
    instrInputS1Title: '填写 4 个核心字段',
    instrInputS1Pre: '选择',
    instrInputS1F1: '项目编码',
    instrInputS1Sep1: '、',
    instrInputS1F2: '日期',
    instrInputS1Sep2: '、',
    instrInputS1F3: '金额（IDR）',
    instrInputS1Sep3: '和',
    instrInputS1F4: '支出说明',
    instrInputS1End: '。',
    instrInputS2Title: '税费与管理费（可选）',
    instrInputS2Pre: '点击',
    instrInputS2F1: '「+ 税费与管理费（可选）」',
    instrInputS2Post: '面板，仅当交易包含增值税、所得税（23/21/4(2)）或银行管理费时。',
    instrInputS3Title: '上传、扫描，或通过编辑补交收据',
    instrInputS3Pre: '点击',
    instrInputS3F1: '选择文件',
    instrInputS3M1: '或',
    instrInputS3F2: '打开扫描仪与 PDF 工作室',
    instrInputS3M2: '，然后按',
    instrInputS3F3: 'SUBMIT EXPENSE',
    instrInputS3M3: '。如果纸质收据后来才拿到，您可以随时通过',
    instrInputS3F4: 'Edit',
    instrInputS3Post: '按钮补交照片/PDF（即使在交易获批之后），不会重置审批状态。',
    instrInputOpenBtn: '打开交易录入表单',
    instrPrintTitle: '如何打印官方二合一凭证',
    instrPrintSubtitle: 'PT Geotekindo 官方 A5 标准格式，附审批核验二维码。',
    instrPrintS1Title: '选择要打印的凭证',
    instrPrintS1Pre: '打开',
    instrPrintS1F1: '打印凭证',
    instrPrintS1Post: '菜单，按 BKK/BKM 编号、供应商名称或项目搜索。',
    instrPrintS2Title: '选择标准或二合一打印',
    instrPrintS2Pre: '使用',
    instrPrintS2F1: '二合一打印',
    instrPrintS2Post: '按钮，将 A5 凭证表单与 Google Drive 中的纸质收据预览合并为一份打印文档。',
    instrPrintS3Title: '核验审批记录二维码',
    instrPrintS3Body: '每张凭证都带有官方二维码，用手机扫描即可核验现场经理与项目经理签名的真伪，无需登录。',
    instrPrintOpenBtn: '打开打印凭证菜单',
    instrReportTitle: '如何筛选报表与成本分析',
    instrReportSubtitle: '按项目与特定时间段汇总预算执行情况。',
    instrReportS1Title: '按项目筛选',
    instrReportS1Pre: '使用项目下拉菜单选择',
    instrReportS1F1: '全部项目',
    instrReportS1M1: '或特定项目（例如',
    instrReportS1F2: '26IN04',
    instrReportS1Sep: '、',
    instrReportS1F3: '22IN06',
    instrReportS1End: '）。',
    instrReportS2Title: '选择日期范围或快速预设',
    instrReportS2Pre: '选择起止日期，或点击快速预设，例如',
    instrReportS2F1: '本月',
    instrReportS2Sep1: '、',
    instrReportS2F2: '上月',
    instrReportS2Sep2: '或',
    instrReportS2F3: '最近 30 天',
    instrReportS2End: '。',
    instrReportS3Title: '查看 9 大费用类别明细',
    instrReportS3Body: '系统按条目结构化展示各费用类别的百分比与实际金额，绝不混淆类别。',
    instrReportOpenBtn: '打开项目报表',
    instrSummaryTitle: '查看部门财务汇总',
    instrSummarySubtitle: '按部门（SHE、土建、机械、人事等）分析支出，权限隐私安全可控。',
    instrSummaryS1Title: '按部门自动分配访问权限',
    instrSummaryS1Body: '普通用户仅能看到本部门的汇总；项目经理、现场经理和财务可访问所有部门。',
    instrSummaryS2Title: '项目与期间筛选',
    instrSummaryS2Body: '使用顶部的项目和日期筛选，缩小您要评估的财务分析范围。',
    instrSummaryS3Title: '点击快速提问或费用类别',
    instrSummaryS3Pre: '点击费用项按钮（例如',
    instrSummaryS3Em: 'Meals & Staff Welfare',
    instrSummaryS3Post: '）或快速提问，立即获得交易即时审计。',
    instrSummaryOpenBtn: '打开财务汇总',

    // ── EditTransactionModal (v3.16.0) ──
    editTxTitle: '编辑交易与单据附件',
    editTxCloseAria: '关闭',
    editTxAttachmentTitle: '凭证 / 收据附件',
    editTxAttachmentHint: '可在审批前或审批后添加',
    editTxAttachedBadge: '已附单据',
    editTxNoAttachmentBadge: '暂无单据',
    editTxCurrentAttachment: '当前附件：',
    editTxOpenBtn: '打开',
    editTxScanCameraBtn: '相机扫描',
    editTxUploadGalleryBtn: '从相册上传单据',
    editTxPickFileBtn: '选择文件',
    editTxDriveLinkBtn: 'Google Drive 链接',
    editTxDriveLinkCloseBtn: '收起链接输入',
    editTxDriveLinkLabel: 'Google Drive 文件链接（可选）：',
    editTxNewFilesReady: '待上传新文件（{count}）：',
    editTxNewBadge: '新',
    editTxPreviewTitle: '预览文件',
    editTxRemoveFileTitle: '移除文件',
    editTxDateLabel: '交易日期',
    editTxAmountDppLabel: '金额（DPP）',
    editTxAmountInLabel: '现金收入金额',
    editTxAmountPlaceholder: '例如：250000',
    editTxVendorLabel: '支付给 / 合作方 / 商店',
    editTxVendorPlaceholder: '供应商 / 收款方名称',
    editTxDescLabel: '交易说明',
    editTxCategoryLabel: '运营类别',
    editTxInvNoLabel: '发票 / 单据编号',
    editTxInvNoPlaceholder: '单据编号（可选）',
    editTxPicLabel: '负责人（PIC）',
    editTxDeptLabel: '部门',
    editTxTaxTitle: '税费与银行费用（可选）',
    editTxDppTag: 'DPP：',
    editTxVatLabel: 'VAT / PPN 11%',
    editTxWhtLabel: 'WHT',
    editTxWhtDeduction: '扣除 {rate}%：',
    editTxNoNpwpLabel: '无 NPWP（2× WHT）',
    editTxNpwpPlaceholder: '供应商 NPWP（可选）',
    editTxBankChargePlaceholder: '银行手续费（Rp）',
    editTxNetLabel: '凭证净额（Net）：',
    editTxSavingBtn: '保存并上传中…',
    editTxSaveBtn: '保存更改',
    editTxErrDate: '必须填写日期',
    editTxErrVendor: '必须填写供应商',
    editTxErrDesc: '必须填写说明',
    editTxErrCategory: '必须填写类别',
    editTxErrAmount: 'DPP 金额必须大于 0',
    // ── HeaderFormatSetupDashboard (v3.16.0 i18n: P1 full coverage) ──
    hdrAuditRefreshed: 'Sheet 表头与格式审计已成功刷新！',
    hdrAuditFailed: '检查表头失败。',
    hdrProgress1: '1/3 正在连接 Google Sheets API 并检查标签页...',
    hdrProgress2: '2/3 正在调整第 1 行表头（保持原列位置）...',
    hdrProgress3: '3/3 正在设置列单元格格式（DATE dd/mm/yyyy、NUMBER、TEXT）...',
    hdrResultSuccessTitle: '标准化已成功应用！',
    hdrResultFailTitle: '应用到电子表格失败',
    hdrEnsureAdminAccess: '请确保 Super Admin Google 账号已登录并拥有该电子表格的编辑权限。',
    hdrSystemError: '连接 Google Sheets 时发生系统错误。',
    hdrFailedWith: '失败：{msg}',
    hdrErrorTitle: '发生错误',
    hdrCheckNetwork: '请检查网络连接，或重新授权 Google Workspace。',
    hdrTextPlain: '（纯文本）',
    hdrStatusMatch: '符合标准',
    hdrStatusTitleUpdate: '标题已调整（位置不变）',
    hdrStatusNewColumn: '新列（置于空列/末尾）',
    hdrStatusCustom: '自定义列（完整保留）',
    hdrAccessDeniedTitle: '拒绝访问（仅限 Super Admin）',
    hdrAccessDeniedPre: '「设置表头标题与列格式」菜单仅可由 Super Admin（',
    hdrAccessDeniedPost: '）访问。',
    hdrYourRole: '您当前的账号角色：',
    hdrSuperAdminOnly: '仅限 Super Admin',
    hdrGoogleConnected: 'Google OAuth 已连接',
    hdrWebhookActive: 'Webhook 已激活（可审计）',
    hdrNotConnected: '尚未连接',
    hdrSheetId: 'Sheet ID',
    hdrPageTitle: '设置电子表格表头标题与列格式',
    hdrPageDescPre: '调整第 1 行表头名称与列数据类型格式（',
    hdrPageDescStrong: 'DATE dd/mm/yyyy, TEXT, NUMBER',
    hdrPageDescMid: '），同时保持 Google 电子表格中的原列位置，作为',
    hdrPageDescEm: 'Single Source of Truth',
    hdrPageDescPost: '。',
    hdrLoginAdminTitle: '连接 Super Admin Google 账号',
    hdrLoginAdminBtn: '以 Google Super Admin 登录',
    hdrCheckNowTitle: '检查 Google Sheets 当前的表头与行状态',
    hdrChecking: '检查中...',
    hdrCheckNow: '立即检查',
    hdrOpenSheets: '打开 Google Sheets',
    sheetIdMissing: 'Spreadsheet ID 未配置',
    sessionExpired: '会话已结束（12 小时），请重新登录',
    hdrSafetyTitle: '100% 安全保证：原列与第 2 行以下数据完好',
    hdrNonDestructive: '非破坏性',
    hdrSafetyDescPre1: '系统',
    hdrSafetyDescEm1: '会自适应现有的电子表格',
    hdrSafetyDescMid1: '（例如 PIC 在 M 列就仍留在 M 列）。此按钮',
    hdrSafetyDescEm2: '不会覆盖第 2 行及以下的数据',
    hdrSafetyDescMid2: '。只有第 1 行的标题文字会被标准化，并应用单元格格式（DATE ',
    hdrSafetyDescPost: '、NUMBER 等）。',
    hdrApplyAllTitle: '一次性将标准表头与列格式应用到 db 和 Users 两个工作表',
    hdrApplying: '应用中...',
    hdrApplyAllBtn: '应用到所有工作表（一键）',
    hdrTabDb: 'Sheet \'db\'（现金交易）',
    hdrColumnsUnit: '列',
    hdrTabUsers: 'Sheet \'Users\'（用户数据 - 单一标准）',
    hdrApplyTabBtn: '仅应用到 Sheet \'{sheet}\'',
    hdrSumTabName: '工作表中的标签名',
    hdrSumDataRows: '实际数据行数',
    hdrSumDataRowsValue: '{count} 行（安全）',
    hdrSumStdCols: '标准列总数',
    hdrSumStdColsValue: '{count} 列',
    hdrSumCustomCols: '附加自定义列',
    hdrSumCustomColsValue: '{count} 列（完好）',
    hdrMappingTitle: '\'{tab}\' 标签的格式与表头映射',
    hdrMappingTabDb: 'db（交易）',
    hdrMappingTabUsers: 'Users（用户）',
    hdrMappingSubtitle: '列位置遵循在您的 Google Sheets 中找到的原始位置。自定义列完整保留。',
    hdrMappingTotalCols: '共登记 {count} 列',
    hdrThColumn: '列',
    hdrThStdTitle: '标准标题（前端）',
    hdrThCurrentTitle: '工作表中的当前标题',
    hdrThFormat: '列类型格式',
    hdrThStatus: '状态',
    hdrThDescription: '描述 / 用途',
    hdrMandatory: '必填（强制）',
    hdrNotInRow1: '（第 1 行尚无此项）',
    hdrConfirmTitle: '确认应用标准化',
    hdrConfirmTarget: '目标：',
    hdrConfirmTargetAll: 'Sheet db 和 Users',
    hdrConfirmTargetDb: 'Sheet db',
    hdrConfirmTargetUsers: 'Sheet Users',
    hdrConfirmSafe: '第 2 行及以下数据 100% 安全',
    hdrConfirmNoOverwritePre: '系统',
    hdrConfirmNoOverwriteEm: '不会覆盖或移动交易 / 用户数据',
    hdrConfirmNoOverwritePost: '。',
    hdrConfirmLi1Pre: '仅对齐',
    hdrConfirmLi1Em: '第 1 行表头',
    hdrConfirmLi1Post: '的标题文字。',
    hdrConfirmLi2Pre: '设置列类型格式（',
    hdrConfirmLi2Sep: '、',
    hdrConfirmLi2Post: '等）。',
    hdrConfirmLi3: '冻结第 1 行（冻结表头）并应用整洁的背景样式。',
    hdrConfirmApplyBtn: '是的，立即应用',
    hdrApplyingTitle: '正在应用到 Google Sheets...',
    hdrProcessingApi: '正在处理 Google Sheets API 请求...',
    hdrDontClose: '处理期间请勿关闭此页面。',
    hdrStatusOk: '状态：成功',
    hdrStatusFail: '状态：失败',
    hdrDetailsLabel: '结果详情：',
    hdrCloseBtn: '关闭',
    // ── ReceiptScannerModal (v3.16.0 i18n: P1 full coverage) ──
    scanTitle: '智能相机扫描',
    scanSubtitle: 'FairScan 四点磁吸 • 白纸自动增强与真实色彩 • 自动 PDF',
    scanCloseAria: '关闭',
    scanStep1: '1. 调整四角（磁性吸附）',
    scanStep2: '2. 自动处理与 PDF',
    scanAuto4Title: '使用 FairScan 磁性吸附自动检测纸张收据的四个角点',
    scanAuto4Btn: '自动四点',
    scanFitBtn: '适配 3:4',
    scanRotateBtn: '旋转 90°',
    scanResetBtn: '重置',
    scanMagneticBadge: '🧲 FairScan 磁性吸附已启用',
    scanGalleryBtn: '从相册选择',
    scanEmptyTitle: '拍照或从相册选择收据',
    scanEmptyDescPre: '每张收据照片在提交前都必须经过',
    scanEmptyDescEm: 'FairScan 四点磁性处理',
    scanEmptyDescPost: '以及自动增强（白纸亮度与对比度，文字与色彩保持清晰锐利）。',
    scanOpenCameraBtn: '打开相机',
    scanUploadGalleryBtn: '从相册上传收据',
    scanAutoHintStrong: '⚡ 全自动：',
    scanAutoHintRest: ' 四点设定完成后，系统会自动提亮白纸、保持文字与原色清晰，并生成 PDF。',
    scanPreviewBtn: '预览 PDF',
    scanProcessAttachBtn: '处理并直接附加 PDF →',
    scanDoneTitle: '收据处理完成（白纸效果，文字与原色清晰）',
    scanDoneDescPre: '文件 ',
    scanDoneDescMid: '（',
    scanDoneDescPost: '）已可附加。',
    scanDownloadBtn: '下载 PDF',
    scanDocProjectLabel: '项目：',
    scanDocDateLabel: '日期：',
    scanDocPettyCashLabel: '备用金编号：',
    scanImgAlt: '收据扫描结果',
    scanDocFooterText: '收据 PDF 附件（{w}×{h}px）',
    scanBackToCropBtn: '← 重新调整四角',
    scanAttachBtn: '将此 PDF 文件附加到表单',
    scanStatusLocked: '收据四角已自动锁定（FairScan 磁性吸附已启用）——调整角点后即可处理',
    scanStatusAutoLocked: 'FairScan 磁性吸附：收据四角已自动锁定！',
    scanStatusRotated: '已应用 90° 旋转',
    scanStatusFit: '已应用 3:4 收据格式（磁性吸附）',
    scanStatusReset: '角点已重置为整个画面边界',
    scanStatusAttached: '附件 {name} 已成功附加！',
    scanStatusProcessed: '已自动拉平、纸张美白（色彩与文字保持清晰），PDF 已就绪！',
    scanStatusDownloaded: 'PDF 文件已成功下载到设备。',
    scanStatusAttachedForm: '附件 {name} 已成功附加到表单！',
    // ── DeptCashOnHandDashboard (v3.16.0 i18n: P1 full coverage) ──
    deptCashLoadFailed: '从电子表格加载数据失败：{msg}',
    deptCashServerUnreachable: '无法连接服务器，请重试。',
    deptCashCreateSheetFailed: '创建工作表失败：{msg}',
    deptCashHeadersCopied: '10 个表头已复制！请粘贴到 CashOnHand 工作表的 A1 单元格。',
    deptCashErrAmount: '请输入有效的转账金额。',
    deptCashErrDept: '请选择或输入目标部门。',
    deptCashSaveFailed: '记录分配失败：{msg}',
    deptCashTitle: '部门现金',
    deptCashDesc: '按部门分配的项目资金与支出扣减。',
    deptCashPullTitle: '从表格拉取',
    deptCashSyncing: '同步中...',
    deptCashPullBtn: '拉取表格',
    deptCashCreateTabTitle: '创建 CashOnHand 标签页',
    deptCashCreating: '创建中...',
    deptCashCreateTabBtn: '+ CashOnHand 标签页',
    deptCashAddBtn: '+ 分配',
    deptCashKpiTransfer: '转账总额',
    deptCashKpiTransferSub: '{count} 个部门 ',
    deptCashKpiSafetyNetSuffix: '· +{count} 来自 db',
    deptCashKpiExpense: '支出（db）',
    deptCashKpiVouchersApproved: '已批准的凭证',
    deptCashKpiRemaining: '剩余现金',
    deptCashDeficit: '赤字',
    deptCashAvailable: '可用',
    deptCashKpiUtilization: '使用率',
    deptCashTabDepts: '部门',
    deptCashTabHistory: '历史',
    deptCashTabSources: '来源',
    deptCashSheetWord: '工作表',
    deptCashSafetyStrong1: '{count} 个部门',
    deptCashSafetyMid1: '在 ',
    deptCashSafetyMid2: ' 工作表中活跃但尚未在 ',
    deptCashSafetyPost: ' 中收到资金下拨。',
    deptCashShowAll: '全部',
    deptCashFilterSafetyNet: '筛选安全网',
    deptCashFilterAll: '全部',
    deptCashSafetyNetTerm: '安全网',
    deptCashDeptsUnit: '个部门',
    deptCashEmptyTitle: '暂无部门数据',
    deptCashEmptyDescPre: '部门数据自动取自 ',
    deptCashEmptyDescMid: ' 和 ',
    deptCashEmptyDescPost: ' 工作表。',
    deptCashEmptyAddBtn: '+ 资金分配',
    deptCashNoMatchDesc: '此筛选条件下没有部门。',
    deptCashResetFilterBtn: '重置筛选',
    deptCashCardTransferCount: '{count} 次转账',
    deptCashCardNotaCount: '{count} 张收据',
    deptCashLow: '偏低',
    deptCashSafe: '正常',
    deptCashCardTransferLabel: '转账：',
    deptCashCardNotaLabel: '收据（db）：',
    deptCashCardDirectLabel: '直接支出：',
    deptCashTopUpBtn: '充值',
    deptCashTxTitle: '在交易列表中打开该部门的交易明细',
    deptCashTxBtn: '交易',
    deptCashSearchPlaceholder: '搜索说明、负责人、订单号...',
    deptCashAllDeptsOption: '所有部门',
    deptCashThOrder: '订单号',
    deptCashThDate: '日期',
    deptCashThSource: '资金来源（SOURCE）',
    deptCashThDept: '部门（DEPARTMENT）',
    deptCashThTransfer: '转入',
    deptCashThDetail: '用途说明（DETAIL）',
    deptCashThPic: 'PIC',
    deptCashNoData: '暂无匹配的现金分配数据。',
    deptCashSourceCount: '{count} 次转账',
    deptCashSourceTotalLabel: '转入财务的资金总额',
    deptCashSourceDescPre: '资金取自 ',
    deptCashSourceDescPost: ' 钱包，用于部门运营现金分配。',
    deptCashAddModalTitle: '记录部门资金分配',
    deptCashLabelDept: '目标部门（DEPARTMENT）',
    deptCashDeptPlaceholder: '选择或输入部门...',
    deptCashDeptHint: '需与 CashOnHand 和 db 工作表中的名称一致（可直接输入新部门名称）。',
    deptCashLabelAmount: '转账金额（TRANSFER）',
    deptCashAmountPlaceholder: '例如：5.000.000',
    deptCashLabelDate: '日期（Date）',
    deptCashLabelPic: '负责人（PIC）',
    deptCashPicPlaceholder: '接收现金的负责人姓名',
    deptCashLabelOrder: '订单号（NO_ORDER）',
    deptCashOrderPlaceholder: '参考号 / 转账订单号',
    deptCashLabelDetail: '说明 / 用途（DETAIL）',
    deptCashDetailPlaceholder: '支出分配说明或运营现金用途...',
    deptCashSavingBtn: '保存中...',
    deptCashSaveBtn: '保存并同步',
    deptCashSetupTitle: '创建「CashOnHand」工作表标签页',
    deptCashSetupDesc: '选择最简便的方式向 Google 电子表格添加新标签页',
    deptCashDiagTitle: '处理指引：',
    deptCashDiagScriptUpdate: '您 Google Drive 中的 Google Apps Script Webhook 尚未包含自动创建工作表的最新代码。请复制最新的 Webhook.gs 代码（选项 3）并部署新版本，或使用选项 2（复制表头）手动创建标签页。',
    deptCashOpt1Title: '选项 1：通过 Webhook 自动创建（一键）',
    deptCashOpt1Badge: '最简便',
    deptCashOpt1DescPre: '系统将直接创建 ',
    deptCashOpt1DescPost: ' 标签页，包含 10 个表头和官方配色 — 无需登录 Google，直接通过 Webhook 连接完成。',
    deptCashOpt1Creating: '正在通过 Webhook 创建工作表...',
    deptCashOpt1Btn: '立即创建 CashOnHand 标签页（一键）',
    deptCashOpt2Title: '选项 2：复制第 1 行表头（5 秒手动）',
    deptCashOpt2Badge: '无需权限',
    deptCashOpt2DescPre: '打开您的 Google 电子表格，点击左下角的 ',
    deptCashOpt2DescMid: ' 号添加工作表，将其命名为 ',
    deptCashOpt2DescPost: '，然后粘贴到 ',
    deptCashOpt2DescTail: ' 单元格。',
    deptCashCopiedBadge: '已复制！',
    deptCashCopyHeadersBtn: '复制 10 个列表头',
    deptCashOpenSheetBtn: '打开 Google 电子表格',
    deptCashOpt3Title: '选项 3：在 Google Apps Script 中更新 Webhook.gs 代码',
    deptCashOpt3Desc: '如果您使用永久 Webhook 连接，请将此最新代码复制到 Google Apps Script 编辑器并部署新版本，以便 webhook 能够自动创建工作表。',
    deptCashCodeFromRepo: 'v3.18.1 起后端源码不再打包进应用内。请打开你站点代码仓库中的 webhook.gs 文件，全选复制其内容，再粘贴到 Google Apps Script 编辑器。',
    deptCashRecheckBtn: '重新检查电子表格',
    deptCashCloseBtn: '关闭',
    // ---- v3.16.4 Phase 1 MVP: project scoping ----
    allProjects: '所有项目',
    selectProject: '选择项目',
    projectAccess: '项目权限',
    assignProjectAccess: '分配项目权限',
    searchProjects: '搜索项目...',
    selectedNProjects: '已选 {n} 个项目',
    cashOnHandByProject: '各项目备用金',
    unassigned: '未分配',
    totalNProjects: '总计：{n} 个项目',
    projects: '项目',
    projCode: '编号',
    projectName: '名称',
    projSite: '地点',
    projectStatus: '状态',
    projectAdmin: '项目管理员',
    active: '活跃',
    archived: '已归档',
    createProject: '创建项目',
    viewOnly: '只读',
    addUserToProject: '向 {project} 添加用户',
    temporaryPassword: '临时密码',
    generatePassword: '生成',
    copyPassword: '复制',
    passwordCopied: '密码已复制',
    mustChangePassword: '用户首次登录时必须修改密码。',
    emailAlreadyExists: '该邮箱用户已存在',
    projectSettings: '项目',
    projectDetails: '项目详情',
    usersInThisProject: '本项目用户',
    noProjectAccess: '无项目访问权限，请联系管理员。',
    noDataInProject: '该项目暂无数据。',
    noProjectsYet: '暂无项目。',
    verFreshBackendRepoVersion: '代码库 webhook.gs: {version}',
    verFreshBackendLiveLabel: '线上 Apps Script 版本',
    verFreshBackendSyncBadge: '与前端版本同步',
    verFreshBackendOutdatedBadge: '请更新 Apps Script 至 {version}',
    verFreshBackendCopyHint: '请将 webhook.gs ({version}) 复制到 Apps Script 以启用线上版本检测',
    feishuPanelTitle: '飞书与内部邮件通知集成',
    feishuPanelSub: '提交、SM/PM 审批及驳回时自动发送飞书交互卡片与邮件通知',
    feishuRefreshBtn: '刷新',
    feishuStatusBotCard: '飞书机器人 (自建应用)',
    feishuStatusActive: '已启用',
    feishuStatusInactive: '未启用',
    feishuSecretConfigured: '已配置 App Secret',
    feishuSecretMissing: '未填写 App Secret',
    feishuStatusEmailCard: '内部邮件 (MailApp)',
    feishuSenderLabel: '发件人:',
    feishuStatusMappingCard: '飞书账号映射',
    feishuMappedUsersUnit: '已关联用户',
    feishuTotalRegisteredUnit: '共 {count} 个注册账号',
    feishuStatusLogCard: '通知发送日志',
    feishuSuccessCountUnit: '已送达',
    feishuFailedTotalUnit: '{failed} 失败 · 共 {total} 条记录',
    feishuTabConfig: '配置与连接测试',
    feishuTabMappings: '飞书用户映射',
    feishuTabLogs: '通知日志',
    feishuAutoSyncTitle: '自动同步至 Script Properties',
    feishuAutoSyncDesc: '以下设置将直接保存至 Google Apps Script 的 Script Properties。应用链接可设为当前 AI Studio 地址，以便飞书和邮件中的按钮直接打开本应用。',
    feishuUseCurrentUrlBtn: '使用当前 AI Studio 链接',
    feishuEnableBotTitle: '启用飞书机器人通知',
    feishuEnableBotSub: '向飞书个人会话或项目群发送交互式卡片',
    feishuEnableEmailTitle: '启用内部邮件通知',
    feishuEnableEmailSub: '通过 Google Apps Script MailApp 向企业邮箱发送 HTML 邮件',
    feishuAppIdLabel: '飞书 App ID',
    feishuAppSecretLabel: '飞书 App Secret',
    feishuDefaultChatIdLabel: '默认群聊 Chat ID (兜底)',
    feishuDefaultChatIdHint: '当用户在 Feishu_Mappings 中尚无个人 Open ID 时使用。',
    feishuEmailSenderLabel: '内部邮件发件人名称',
    feishuGateAppUrlLabel: 'GATE 应用链接 (飞书/邮件按钮跳转地址)',
    feishuUseThisUrlBtn: '设为当前地址',
    feishuCallbackNote: '飞书交互按钮说明：如需在飞书内直接点击“批准/驳回”按钮，请确保在飞书开发者后台 → 功能 → 机器人 → 卡片回调地址中填写您的 Apps Script Webhook URL (/exec)。',
    feishuSaveConfigBtn: '保存配置至 Apps Script',
    feishuSavingBtn: '保存中...',
    feishuTestTitle: '测试飞书与内部邮件连接',
    feishuTestSub: '向飞书账号或邮箱发送测试消息，以验证配置是否正常。',
    feishuTestChannelLabel: '测试通道',
    feishuTestChannelBoth: '飞书 + 邮件同时测试',
    feishuTestChannelFeishu: '仅飞书机器人',
    feishuTestChannelEmail: '仅内部邮件',
    feishuTestEmailTargetLabel: '目标邮箱 / 用户账号',
    feishuTestOpenIdLabel: '指定 Open ID / Chat ID (可选)',
    feishuTestSendBtn: '立即发送测试消息',
    feishuTestSendingBtn: '发送测试中...',
    feishuSearchMappingPlaceholder: '搜索姓名、邮箱、项目或 Open ID...',
    feishuAutoLookupAllBtn: '自动匹配全部飞书邮箱',
    feishuManualAddBtn: '手动添加 / 编辑',
    feishuManualFormTitle: '手动添加 / 编辑飞书映射',
    feishuCloseBtn: '关闭',
    feishuSaveMappingBtn: '保存映射',
    feishuThUser: 'GATE 用户',
    feishuThRoleProject: '角色与项目',
    feishuThOpenId: '飞书 Open ID',
    feishuThChatId: '群聊 Chat ID',
    feishuThNotifyStatus: '通知状态',
    feishuThActions: '操作',
    feishuConnectedBadge: '已关联',
    feishuGroupOnlyBadge: '仅群聊',
    feishuUnmappedBadge: '未映射',
    feishuLookupBtn: '查询飞书',
    feishuEditBtn: '编辑',
    feishuLogDesc: '显示 Notification_Log 表中最近 100 条通知发送记录。',
    feishuLogFilterAll: '全部',
    feishuLogEmpty: 'Notification_Log 中暂无通知发送记录。',
    feishuThTime: '时间',
    feishuThEvent: '事件',
    feishuThChannel: '通道',
    feishuThTarget: '接收人 / 目标',
    feishuThStatus: '状态',
    feishuThDetail: '详情',
    approvalSuperAdminAuth: '超级管理员 (完全权限)',
    approvalFixVoucherBtn: '修复凭证编号',
    approvalFixingVoucherBtn: '修复中...',
    approvalSmStage1Auth: '现场经理 ({dept}) — 第一阶段审批',
    approvalPmStage2Auth: '项目经理 — 第二阶段审批',
    approvalDemoReadOnly: '演示模式 (只读)',
    approvalFilterMyTurn: '待我审批 ({count})',
    approvalFilterAging: '滞留 ≥ 3 天 ({count})',
    approvalAgeToday: '今天',
    approvalAgeStaleDays: '已滞留 {days} 天',
    approvalAgeDaysAgo: '{days} 天前',
    approvalPreviewNotaBtn: '预览票据',
    approvalRemindSmBtn: '提醒现场经理',
    approvalRemindPmBtn: '提醒项目经理',
    approvalRemindSendingBtn: '发送中...',
    feishuQuickModalBadge: '来自飞书 / 邮件通知的快捷操作',
    feishuQuickViewNotaBtn: '查看票据与完整详情',
    feishuQuickApproveNowBtn: '立即批准凭证',
    feishuQuickConfirmRejectBtn: '确认驳回凭证',
    feishuQuickAlreadyProcessed: '该凭证当前状态为 {status}，无需再次审批。',
    submitConfirmTitle: '确认提交申请',
    submitConfirmCancelBtn: '取消 (再次检查)',
    submitConfirmYesBtn: '确认提交支出',
    submitConfirmBusyBtn: '正在提交至表格...',
    detailModalTitle: '交易单据预览',
    detailTabSplit: '二合一 (凭证与票据)',
    detailTabVoucher: 'A5 凭证',
    detailTabNota: '票据附件',
    detailTabMeta: '元数据',
    pdfModalTitle: 'PDF 票据附件文档',
    pdfModalReady: '正式 PDF 文件已就绪',
    pdfModalDownloadBtn: '下载 PDF',
    pdfModalOpenTabBtn: '在新标签页打开',
    settingsManageUsersSub: '账号、角色与密码',
    settingsSetupHeaderSub: '标准化 db 与 Users 列',
    settingsMasterProjectsTitle: "主项目表 (Google Sheets 'Projects' 标签页)",
    settingsDriveFolderTitle: '附件云盘文件夹',
    settingsViewContentsBtn: '查看内容',
    settingsOpenDriveBtn: '打开云盘',
  }
};

export type TranslationFunction = Translations & {
  (key: keyof Translations, params?: Record<string, any>): string;
};

// v3.16.0 P0 (Option A) — services return language-neutral ERROR CODES; the
// display text is produced HERE, on the caller side, via the typed dictionary.
// No service file imports i18n; fail-closed decisions never depend on text.

/** Maps a GoogleAuthError `code` (src/services/auth.ts) to UI text. Unknown
 *  codes (or non-Google errors) fall back to the generic "failed to open". */
export const googleAuthErrorText = (err: any, t: TranslationFunction): string => {
  const code = err && err.code;
  if (code === 'GIS_LOAD_FAILED') return t.loginErrGisLoadFailed;
  if (code === 'GIS_UNAVAILABLE') return t.loginErrGisUnavailable;
  if (code === 'LOGIN_CANCELLED') return t.loginErrLoginCancelled;
  if (code === 'EMPTY_TOKEN') return t.loginErrEmptyToken;
  return t.loginFailedOpenGoogleLogin;
};

/** Maps verifyGoogleEmailIsAdmin's rejection `code`
 *  (src/services/webhookReadService.ts) to UI text. Unknown/missing codes
 *  (e.g. a thrown network error caught by the caller) fall back to the
 *  generic "verification failed (webhook)". */
export const adminVerifyErrorText = (
  admin: { ok: boolean; code?: string; role?: string },
  t: TranslationFunction
): string => {
  const code = admin && admin.code;
  if (code === 'EMAIL_NOT_FOUND') return t.loginErrEmailNotFound;
  if (code === 'USERS_UNREADABLE') return t.loginErrUsersUnreadable;
  if (code === 'EMAIL_NOT_REGISTERED') return t.loginErrEmailNotRegistered;
  if (code === 'NOT_ADMIN_ROLE') return t('loginErrNotAdminRole', { role: (admin && admin.role) || '—' });
  return t.loginAdminVerifyFailedWebhook;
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
    return 'en';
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
