import QRCode from 'qrcode';
import { Transaction } from '../types';
import { extractCleanUrl } from './formatters';
import { isSignerHiddenFromDisplay } from './signerRegistry';

export const PUBLIC_SHARED_APP_URL = 'https://gate-app.ai.studio';

/**
 * Returns the public app origin accessible to external mobile phone cameras.
 *
 * v3.12.11: Always uses the permanent production domain (`PUBLIC_SHARED_APP_URL`,
 * i.e. `https://gate-app.ai.studio`) by default, so the QR codes generated
 * on any environment (preview, staging, production) point at the same stable
 * URL and survive every redeploy. The `localStorage.GTK_PUBLIC_APP_URL` key
 * is still honored for one-off tests.
 */
export function getPublicAppOrigin(): string {
  if (typeof window !== 'undefined' && window.localStorage) {
    const custom = window.localStorage.getItem('GTK_PUBLIC_APP_URL');
    if (custom && custom.trim().startsWith('http')) {
      return custom.trim().replace(/\/$/, '');
    }
  }
  return PUBLIC_SHARED_APP_URL;
}

/**
 * Builds the verification URL encoded into the QR code.
 * Encodes core audit metadata into ultra-compact URL query parameters so that
 * the QR code has low matrix density (very large, chunky readable pixels) and scans
 * instantly on any smartphone camera without needing login.
 */
export function buildApprovalLogQrUrl(tx: Transaction): string {
  const origin = getPublicAppOrigin();

  // v3.19.0 (REQ 6) — global hide switch: a registry RESIGNED/CLEARED signer
  // hidden on the printed voucher must ALSO be absent from the QR payload.
  const smHidden = isSignerHiddenFromDisplay(tx.approvalSm, 'SM');
  const pmHidden = isSignerHiddenFromDisplay(tx.approvalPm, 'PM');

  const params = new URLSearchParams();
  params.set('verify', 'true');
  if (tx.voucherNo) params.set('v', tx.voucherNo);
  if (tx.txId) params.set('id', tx.txId);
  const amt = tx.paidIdr || tx.receivedIdr || 0;
  if (amt) params.set('a', String(amt));
  if (tx.projectCode) params.set('p', tx.projectCode);
  if (tx.txDate) params.set('d', tx.txDate);
  if (tx.vendor) params.set('vdr', tx.vendor.slice(0, 20));
  if (tx.description) params.set('desc', tx.description.slice(0, 30));
  if (tx.approvalSm && !smHidden) params.set('sm', tx.approvalSm.slice(0, 18));
  if (tx.approvalPm && !pmHidden) params.set('pm', tx.approvalPm.slice(0, 18));
  if (tx.pic) params.set('pic', tx.pic.slice(0, 18));
  if (tx.smApproveTime) params.set('smt', tx.smApproveTime.replace('T', ' ').slice(0, 16));
  if (tx.pmApproveTime) params.set('pmt', tx.pmApproveTime.replace('T', ' ').slice(0, 16));
  // v3.17.15: PM direct-approve dari PENDING_SM -> SM stage auto-approved.
  // Derived detection (no schema change): same approver name + identical timestamp
  // on both stages => encode a short `bp=1` flag so the scan log can show the
  // bypass note. The paper voucher keeps a clean name (no marker words).
  if (tx.approvalSm && tx.approvalPm && tx.smApproveTime && tx.pmApproveTime &&
      tx.approvalSm === tx.approvalPm && tx.smApproveTime === tx.pmApproveTime) {
    params.set('bp', '1');
  }
  if (tx.attachmentUrls) params.set('att', tx.attachmentUrls);
  // att= encodes a single Drive URL string. The ApprovalLogModal parses
  // it back via getEmbedPreviewUrl() / extractDriveFileId() in formatters.ts
  // to render a thumbnail preview alongside the log metadata.

  // v3.19.0 (REQ 2): a QR generated after an approval name was cleared must
  // encode the cleared state EXPLICITLY — the sm/pm param is omitted and a
  // compact marker (`smc=1` / `pmc=1`) is carried instead, so the logged-out
  // scan page can never read an absent approval as an implied approver.
  // v3.19.0 (REQ 6) — GLOBAL hide switch: a name hidden by the switch is
  // omitted here too and replaced by the same cleared marker, so a scan can
  // NEVER reveal a name that the printed voucher hides (print/QR consistency).
  if ((!String(tx.approvalSm || '').trim() || smHidden) && !params.get('sm')) params.set('smc', '1');
  if ((!String(tx.approvalPm || '').trim() || pmHidden) && !params.get('pm')) params.set('pmc', '1');

  return `${origin}/?${params.toString()}`;
}

/**
 * Generates a high-contrast, sharp PNG data URL for the approval log QR code.
 * Uses solid black on white with optimal module sizing for instant phone camera decoding.
 */
export async function generateQrDataUrl(text: string): Promise<string> {
  try {
    return await QRCode.toDataURL(text, {
      margin: 1,
      width: 480,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      }
    });
  } catch (err) {
    console.error('Failed to generate QR data URL:', err);
    return '';
  }
}

/**
 * Parses query parameters from window.location.search to see if a user
 * scanned a voucher QR code to view its approval log.
 * Supports both short and legacy long keys.
 */
export function parseApprovalLogFromUrl(): {
  isVerifying: boolean;
  voucherNo: string;
  txId: string;
  amount: number;
  projectCode: string;
  vendor: string;
  date: string;
  description: string;
  approvalSm: string;
  approvalPm: string;
  pic: string;
  smApproveTime?: string;
  pmApproveTime?: string;
  attachmentUrls?: string;
  /** v3.17.15: true when the PM directly approved at stage 1 (SM auto-approved). */
  smBypassed?: boolean;
  /** v3.19.0 (REQ 2): true when the QR explicitly encodes a cleared SM slot (`smc=1`). */
  smCleared?: boolean;
  /** v3.19.0 (REQ 2): true when the QR explicitly encodes a cleared PM slot (`pmc=1`). */
  pmCleared?: boolean;
} | null {
  if (typeof window === 'undefined' || !window.location.search) return null;

  const params = new URLSearchParams(window.location.search);
  const verify = params.get('verify') || params.get('txId') || params.get('txid') || params.get('id');
  if (!verify) return null;

  return {
    isVerifying: true,
    voucherNo: params.get('v') || params.get('vchr') || params.get('verify') || '',
    txId: params.get('id') || params.get('txid') || params.get('txId') || '',
    amount: Number(params.get('a') || params.get('amt')) || 0,
    projectCode: params.get('p') || params.get('prj') || '26IN04',
    vendor: params.get('vdr') || '-',
    date: params.get('d') || params.get('dt') || '',
    description: params.get('desc') || '',
    approvalSm: params.get('sm') || '',
    approvalPm: params.get('pm') || '',
    pic: params.get('pic') || 'Site Team',
    smApproveTime: params.get('smt') || undefined,
    pmApproveTime: params.get('pmt') || undefined,
    attachmentUrls: extractCleanUrl(params.get('att')) || undefined,
    smBypassed: params.get('bp') === '1',
    // v3.19.0 (REQ 2): an absent sm/pm param NEVER falls back to a hardcoded
    // person name. The cleared markers `smc=1` / `pmc=1` are parsed here so
    // the scan page can render the explicit cleared state.
    smCleared: params.get('smc') === '1',
    pmCleared: params.get('pmc') === '1'
  };
}
