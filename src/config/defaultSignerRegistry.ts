/**
 * Bundled default signer registry (v3.19.0, REQ 2).
 *
 * The public QR scan page (https://gate-app.ai.studio/?verify=true...) renders
 * from the parsed URL params ONLY and runs with NO login session, so it cannot
 * call an authenticated webhook action. To let that logged-out page resolve
 * whether an embedded signer name has been retired or cleared, this static
 * registry snapshot ships inside the frontend bundle.
 *
 * Trade-off (documented in change-report.md): this snapshot only changes when
 * the app is rebuilt and redeployed. The live source of truth is the
 * Signer_Registry tab maintained by the Super Admin "Signer Management"
 * screen; at runtime the scan page FIRST tries a live public read of the
 * registry (action `public_signer_registry`) and falls back to this bundled
 * copy when the fetch fails. Between a registry change and the next deploy,
 * old QR codes rely on the live fetch; if that fetch also fails, the bundled
 * copy is used.
 */
export interface BundledSignerEntry {
  /** Exact signer name as it appears in APPROVAL_SM / APPROVAL_PM cells. */
  name: string;
  /** Signer role: 'SM' (Site Manager / Checked By) or 'PM' (Project Manager / Approve By). */
  role: 'SM' | 'PM';
  /**
   * Signer status — MUST match the backend Signer_Registry STATUS values:
   * 'ACTIVE' | 'RESIGNED' | 'CLEARED'.
   */
  status: 'ACTIVE' | 'RESIGNED' | 'CLEARED';
}

/**
 * Snapshot at v3.19.0 ship time. The resigned Site Manager is marked RESIGNED
 * so no display path can present him as a live approver even before the first
 * live registry fetch succeeds.
 */
export const DEFAULT_SIGNER_REGISTRY: BundledSignerEntry[] = [
  { name: 'Sun Songkang', role: 'PM', status: 'ACTIVE' },
  { name: 'Adhitya Mahaputera', role: 'SM', status: 'RESIGNED' }
];
