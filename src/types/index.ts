// Types strictly mapped to 01_Core.gs and 02_Transaksi.gs

export interface Transaction {
  txId: string;
  voucherNo: string;
  txDate: string; // YYYY-MM-DD
  vendor: string;
  costCode: string;
  description: string;
  receivedIdr: number;
  paidIdr: number;
  balance: number;
  invNo: string;
  pic: string;
  dept: string;
  type: string;
  noUrut: number;
  approvalSm: string;
  approvalPm: string;
  status: 'PENDING_SM' | 'PENDING_PM' | 'APPROVED' | 'REJECT_SM' | 'REJECT_PM' | 'DELETED' | 'REIMBURSED';
  simplifiedCategory: string;
  createdBy: string;
  rejectReason?: string;
  projectCode: string;
  pmEmail?: string;
  smEmail?: string;
  pmApproveTime?: string;
  /** v3.17.15: true when PM directly approved at stage 1 (SM auto-approved). Scan-log only. */
  smBypassed?: boolean;
  /**
   * v3.19.0 Signer Management: signer status is a SEPARATE field on the
   * transaction — never baked into the approvalSm name string (the QR
   * payload slices names to 18 chars, so a "(ex-SM)" suffix would be cut
   * off). Values mirror the Signer_Registry STATUS vocabulary:
   * 'RESIGNED' | 'CLEARED' (absent = ACTIVE / unmanaged).
   */
  smSignerStatus?: 'RESIGNED' | 'CLEARED';
  pmSignerStatus?: 'RESIGNED' | 'CLEARED';
  smApproveTime?: string;
  flow: 'IN' | 'OUT';
  wht?: number;
  whtTaxName?: string;
  ppn?: number;
  // v3.12.15: Bank charge / transfer fee. Not subject to PPh withholding.
  // When present, child row is created in db with voucher suffix _BC.
  bankCharge?: number;
  attachmentIds?: string;
  // v3.12.9: NPWP of the payee (vendor), persisted on the parent row for
  // retrieval on the voucher and any downstream tax reporting.
  vendorNpwp?: string;
  // v3.12.7 / v3.12.12: flag indicating vendor does not have NPWP (doubles WHT rate)
  tanpaNpwp?: boolean;
  // v3.17.16: optional smaller PPh taxable base (e.g. only ongkos kerja).
  // Absent/0 -> PPh is computed on the full DPP (legacy behaviour).
  // PPN is ALWAYS computed on the full DPP, never on this base.
  whtBase?: number;
  attachmentUrls?: string;
  createdAt?: string;
  updatedAt?: string;
  printedAt?: string;
  printedBy?: string;
  printCount?: number;
  reimbursedAt?: string;
  reimbursedBy?: string;
  source: 'webapp' | 'spreadsheet' | 'system_migration';
  isMigrated?: boolean;
  syncStatus?: 'synced' | 'pending_sync' | 'sync_error';
  idempotencyKey?: string;
}

export type AppRole = 'ADMIN' | 'SITE_MANAGER' | 'PROJECT_MANAGER' | 'MAKER' | 'APPROVER_L1' | 'APPROVER_L2' | 'VIEWER' | 'OPERATOR';

export interface UserProfile {
  email: string;
  name: string;
  role: AppRole;
  department: string;
  assignedProject: string; // e.g. "26IN04" or "ALL"
  initials: string;
  preferredLanguage?: 'id' | 'en' | 'zh';
  profilePicture?: string; // photo URL or base64 data URL
  position?: string;
  phone?: string;
  status?: string;
  lastUpdated?: string;
  customFields?: Record<string, string>;
  mustChangePassword?: boolean;
}

export interface SystemSettings {
  ACTIVE_PROJECTS: string;
  PRINT_LOGO_URL: string;
  PRINT_FORM_NO: string;
  TAX_PPN_PCT: string;
  TAX_PPH23_PCT: string;
  TAX_PPH21_PCT: string;
  TAX_PPH42_PCT: string;
  COA_PPN_IN: string;
  COA_PPH23: string;
  COA_PPH21: string;
  COA_PPH42: string;
  ATTACHMENT_FOLDER_ID: string;
  FOLDER_EXPORT_ID: string;
  COMPANY_LOGO_URL: string;
  APP_LOGO_URL: string;
  PARENT_LOGO_URL: string;
  EMAIL_ENABLED: string;
  PRINT_PREPARED_BY_NAME?: string;
  // v3.12.14: 'TRUE' to render the approval-log QR on voucher modal & print;
  // 'FALSE' to hide it everywhere (Super Admin toggle, applied to all users).
  SHOW_QR_ON_VOUCHER?: string;
}

export interface NewTransactionPayload {
  PROJECT_CODE: string;
  TX_DATE: string;
  SIMPLIFIED_CATEGORY: string;
  VENDOR: string;
  DESCRIPTION: string;
  DEPT: string;
  PIC: string;
  INV_NO: string;
  AMOUNT: number;
  HAS_PPN: boolean;
  PPN_PCT: number;
  HAS_PPH23: boolean;
  PPH23_PCT: number;
  HAS_PPH21: boolean;
  PPH21_PCT: number;
  HAS_PPH42: boolean;
  PPH42_PCT: number;
  // v3.12.7: Indonesian tax law (KMK No. 164/KMK.03/2002 et al.) raises the
  // WHT rate by 100% when the payee cannot present an NPWP. When true, the
  // PPH23_PCT / PPH21_PCT / PPH42_PCT values sent in the payload should
  // already be doubled (the doubling is done in App.tsx before submit) and
  // the transactionService uses this flag only to label the child row
  // description with " - Tanpa NPWP".
  TANPA_NPWP?: boolean;
  // v3.12.9: NPWP (Indonesian 15-digit taxpayer ID) of the payee. Optional
  // — only meaningful when a tax flag is on. Empty string is fine.
  VENDOR_NPWP?: string;
  // v3.12.15: Bank charge / biaya admin bank (nominal rupiah). Not subject to PPh withholding.
  // Added to net voucher amount and creates a _BC child row.
  BANK_CHARGE?: number;
  // v3.17.16: optional PPh taxable base, raw text (e.g. '788.000'). Empty/0/absent
  // -> PPh is computed on the full DPP exactly like before. PPN never uses it.
  WHT_BASE?: string;
  ATTACHMENT_IDS?: string;
  idempotencyKey?: string;
}
