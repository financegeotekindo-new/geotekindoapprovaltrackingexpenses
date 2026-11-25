import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { Transaction } from '../types';
import { GEOTEKINDO_WARNA_LOGO_BASE64 } from '../constants/logoData';
import { formatRupiah, formatVoucherDateEn } from '../utils/formatters';
import { buildApprovalLogQrUrl } from '../utils/approvalLogHelper';
import { getSettings, detectWhtArticleName, resolveTaxPercentage, findTaxChildRow } from './transactionService';

/**
 * Draws a sharp vector QR code directly onto a jsPDF document.
 */
export function drawQrCodeOnPdf(
  doc: jsPDF,
  text: string,
  startX: number,
  startY: number,
  sizeMm: number
) {
  try {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const moduleCount = qr.modules.size;
    const cellSize = sizeMm / moduleCount;

    doc.setFillColor(0, 0, 0);
    for (let row = 0; row < moduleCount; row++) {
      for (let col = 0; col < moduleCount; col++) {
        if (qr.modules.get(row, col)) {
          doc.rect(startX + col * cellSize, startY + row * cellSize, cellSize, cellSize, 'F');
        }
      }
    }
  } catch (err) {
    console.warn('drawQrCodeOnPdf error:', err);
  }
}

/**
 * Generates the standardized official A5 Landscape Petty Cash Expense Voucher.
 * Matches 100% to PT. Geotekindo's fixed template (Form No. FI-FIN-0213-04-RO).
 * Absolutely no extra clutter, status labels, or unnecessary boxes.
 */
export function renderVoucherPage(doc: jsPDF, tx: Transaction, preparedByName = 'DJOLLY.P') {
  // 1. Outer Border Box removed per user request (menghemat tinta saat dicetak)

  // 2. Logo PT. GEOTEKINDO (Top Left) - Official geotekindowarna.png Image (50% scale)
  try {
    doc.addImage(GEOTEKINDO_WARNA_LOGO_BASE64, 'PNG', 16, 13, 22.5, 6.7);
  } catch (err) {
    // If addImage fails, load from static /geotekindowarna.png
    console.error('Error adding geotekindowarna.png logo to PDF:', err);
    try {
      doc.addImage('/geotekindowarna.png', 'PNG', 16, 13, 22.5, 6.7);
    } catch {
      // noop
    }
  }

  // 3. Form Number Box (Top Right)
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.rect(142, 13, 50, 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 0, 0);
  doc.text('Form No. FI-FIN-0213-04-RO', 144.5, 17.8);

  // 4. Center Title: PETTY CASH EXPENSE or RECEIPT VOUCHER (Bold & Underlined)
  const docTitle = tx.flow === 'IN' ? 'RECEIPT VOUCHER' : 'PETTY CASH EXPENSE';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(0, 0, 0);
  doc.text(docTitle, 105, 31, { align: 'center' });

  // Straight underline directly below title
  doc.setLineWidth(0.5);
  const titleUnderlineWidth = docTitle === 'RECEIPT VOUCHER' ? 50 : 54;
  doc.line(105 - titleUnderlineWidth / 2, 32.8, 105 + titleUnderlineWidth / 2, 32.8);

  // Format date to English long form: e.g. "Sunday, September 6, 2026"
  const formattedDate = formatVoucherDateEn(tx.txDate);

  // Format amount: e.g. "Rp 800.000"
  // v3.12.6: For OUT (expense) transactions, the Amount now reflects the net
  // cash impact: DPP + PPN - PPh. For IN (receipt) vouchers, the gross received
  // is shown unchanged. Previously the Amount was strictly the parent voucher
  // amount with tax as a description-only note.
  const baseAmount = tx.paidIdr || tx.receivedIdr || 0;
  const isOutflow = tx.flow === 'OUT';

  // 5. Body Metadata: Left Column & Right Column
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);

  // Left Column
  const leftLabelX = 22;
  const leftColonX = 48;
  const leftValX = 51;

  doc.text('To', leftLabelX, 48);
  doc.text(':', leftColonX, 48);
  doc.text(tx.vendor || '-', leftValX, 48);
  // v3.12.9: NPWP of the payee — only when present and a tax transaction
  // is in scope (PPN or WHT). Smaller font (6.5pt) so it doesn't crowd
  // the vendor line.
  if (tx.vendorNpwp && (tx.ppn || tx.wht)) {
    doc.setFontSize(6.5);
    doc.text('NPWP', leftLabelX, 51.5);
    doc.text(':', leftColonX, 51.5);
    doc.text(tx.vendorNpwp, leftValX, 51.5);
    doc.setFontSize(8); // restore default
  }

  doc.text('Amount', leftLabelX, 55);
  doc.text(':', leftColonX, 55);
  // amountStr is set after the tax block below; placeholder for now.
  doc.text('Descriptions', leftLabelX, 62);
  doc.text(':', leftColonX, 62);

  // Description text below label with safe wrapping to prevent colliding with QR code
  doc.text(tx.description || '-', leftLabelX, 69, { maxWidth: 125 });

  // Tax Details note (VAT/PPN & WHT/PPh)
  // v3.12.6: tax now rolls up into the Amount line above for OUT transactions.
  let effectivePpn = tx.ppn || 0;
  let effectiveWht = tx.wht || 0;
  let effectiveWhtName = tx.whtTaxName || '';
  let effectiveBc = tx.bankCharge || 0;
  let ppnChild: any = null;
  let whtChild: any = null;
  let bcChild: any = null;

  // Always resolve exact tax/BC child rows via findTaxChildRow (matching PettyCashVoucherCard.tsx)
  // so PDF download/print and Modal Preview use identical child row metadata and never collide on voucherNo.
  try {
    const stored = localStorage.getItem('gate_petty_cash_transactions_v40_clean');
    if (stored) {
      const list = JSON.parse(stored);
      if (Array.isArray(list)) {
        const storedParent = list.find((c: any) => c && c.txId === tx.txId);
        if (!effectiveWhtName && storedParent?.whtTaxName) {
          effectiveWhtName = storedParent.whtTaxName;
        }
        ppnChild = findTaxChildRow(list, tx, 'PPN') || null;
        if (ppnChild && !effectivePpn) {
          effectivePpn = ppnChild.paidIdr || ppnChild.receivedIdr || ppnChild.ppn || 0;
        }
        whtChild = findTaxChildRow(list, tx, 'WHT') || null;
        if (whtChild && !effectiveWht) {
          effectiveWht = whtChild.receivedIdr || whtChild.paidIdr || whtChild.wht || 0;
        }
        bcChild = findTaxChildRow(list, tx, 'BC') || null;
        if (bcChild && !effectiveBc) {
          effectiveBc = bcChild.paidIdr || bcChild.receivedIdr || bcChild.bankCharge || 0;
        }
      }
    }
  } catch {}

  // v3.12.15: Total cash impact for OUT = (DPP + PPN - PPh) + Bank Charge. IN vouchers are unchanged.
  const totalAmount = isOutflow
    ? Math.max(0, (baseAmount + (effectivePpn || 0) - (effectiveWht || 0)) + (effectiveBc || 0))
    : baseAmount;
  const amountStr = formatRupiah(totalAmount);

  // Now write the Amount value at Y=55 (same Y as the 'Amount' label).
  doc.text(amountStr, leftValX, 55);

  const hasTaxOrCost = Boolean((effectivePpn && effectivePpn > 0) || (effectiveWht && effectiveWht > 0) || (effectiveBc && effectiveBc > 0));
  if (hasTaxOrCost) {
    // v3.13.2+: Each component on its own line (Tax Base / VAT / WHT / Bank Charge) in
    // italic, with a non-italic "(amount on voucher is net)" note for OUT.
    // v3.17.16: PPh base for the voucher print — parent tx.whtBase, else the
    // _WHT child row's same-named field, else the full amount. Used ONLY for
    // PPh article/percentage resolution; the 'Tax Base (DPP)' line below stays
    // the FULL amount and PPN keeps resolving on the full amount.
    const whtBasePdf = (tx.whtBase && tx.whtBase > 0)
      ? tx.whtBase
      : ((whtChild?.whtBase && whtChild.whtBase > 0) ? whtChild.whtBase : baseAmount);

    const cleanWhtArticlePdf = detectWhtArticleName({
      whtTaxName: effectiveWhtName,
      childWhtTaxName: whtChild?.whtTaxName,
      childCostCode: whtChild?.costCode,
      childDescription: whtChild?.description,
      childCategory: whtChild?.simplifiedCategory,
      parentDescription: tx.description,
      whtAmount: effectiveWht,
      dppAmount: whtBasePdf
    });

    const ppnPctPdf = resolveTaxPercentage(effectivePpn, baseAmount, ppnChild?.description, [11, 12, 1.1, 1.2], '11');
    const whtPctPdf = resolveTaxPercentage(effectiveWht, whtBasePdf, whtChild?.description, [2, 2.5, 4, 5, 10, 20], '2');

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(80, 80, 80);

    const taxLines: string[] = ['*Additional Tax & Fee Information:'];
    if (isOutflow) {
      taxLines.push(`Tax Base (DPP) : ${formatRupiah(baseAmount)}`);
    }
    if (effectivePpn > 0) {
      taxLines.push(`VAT ${ppnPctPdf}% : ${formatRupiah(effectivePpn)}`);
    }
    if (effectiveWht > 0) {
      if (whtBasePdf > 0 && whtBasePdf !== baseAmount) {
        taxLines.push(`PPh Base : ${formatRupiah(whtBasePdf)}`);
      }
      taxLines.push(`WHT (${cleanWhtArticlePdf}) ${whtPctPdf}% : ${formatRupiah(effectiveWht)}`);
    }
    if (effectiveBc > 0) {
      taxLines.push(`Bank Charge : ${formatRupiah(effectiveBc)}`);
    }
    let yCursor = 80;
    for (const ln of taxLines) {
      doc.text(ln, leftLabelX, yCursor, { maxWidth: 125 });
      yCursor += 4;
    }
    if (isOutflow) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 100, 100);
      doc.text('(amount on voucher is net)', leftLabelX, yCursor, { maxWidth: 125 });
    }
    // Reset to defaults for any later text in the document.
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
  }

  // Right Column (No & Date)
  const rightLabelX = 135;
  const rightColonX = 148;
  const rightValX = 151;

  doc.text('No', rightLabelX, 48);
  doc.text(':', rightColonX, 48);
  doc.text(tx.voucherNo || '-', rightValX, 48);

  doc.text('Date', rightLabelX, 55);
  doc.text(':', rightColonX, 55);
  doc.text(formattedDate, rightValX, 55);

  // QR Code Approval Log: Rata kanan (flush right sampai margin 192), ukuran lebih besar (37mm)
  // Berada di bawah Date dan turun sampai garis pembatas di atas blok tanda tangan
  // v3.12.14: skip QR entirely if Super Admin disabled SHOW_QR_ON_VOUCHER
  if (tx.status === 'APPROVED' && getSettings().SHOW_QR_ON_VOUCHER !== 'FALSE') {
    const qrUrl = buildApprovalLogQrUrl(tx);
    const qrSize = 37; // Ukuran diperbesar maksimal
    const qrX = 192 - qrSize; // Rata kanan ke margin 192 (X = 155)
    const qrY = 60.5; // Tepat di bawah Date (Y=55), berakhir di Y=97.5
    drawQrCodeOnPdf(doc, qrUrl, qrX, qrY, qrSize);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(3.2);
    doc.setTextColor(80, 80, 80);
    doc.text('SCAN AUDIT LOG', 192 - qrSize / 2, 100.5, { align: 'center' });
  }

  // 6. Horizontal Separator Line spanning across above signatures (Turun 1 enter ke Y=102.5)
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.line(16, 102.5, 192, 102.5);

  // 7. Signatures Grid (4 columns across: Approve By, Checked By, Prepared By, Received By)
  // Blok tanda tangan disempitkan / dipadatkan agar QR di atasnya bisa jauh lebih besar
  const sigHeadersY = 107.5;
  const sigNamesY = 131.5;

  // Column X coordinates (Center-aligned for each column across the full voucher width)
  const colCenters = [38, 82, 126, 170];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(0, 0, 0);

  // Headers
  doc.text('Approve By,', colCenters[0], sigHeadersY, { align: 'center' });
  doc.text('Checked By,', colCenters[1], sigHeadersY, { align: 'center' });
  doc.text('Prepared By,', colCenters[2], sigHeadersY, { align: 'center' });
  doc.text('Received By,', colCenters[3], sigHeadersY, { align: 'center' });

  // Names at bottom
  const pmName = tx.approvalPm || 'Sun Songkang';
  const smName = tx.approvalSm || 'Adhitya Mahaputera';
  const prepName = 'DJOLLY. P';
  const recName = tx.pic || '-';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(0, 0, 0);

  doc.text(pmName, colCenters[0], sigNamesY, { align: 'center' });
  doc.text(smName, colCenters[1], sigNamesY, { align: 'center' });
  doc.text(prepName, colCenters[2], sigNamesY, { align: 'center' });
  doc.text(recName, colCenters[3], sigNamesY, { align: 'center' });
}

/**
 * Generates the standardized official A5 Landscape Petty Cash Expense Voucher.
 * Matches 100% to PT. Geotekindo's fixed template (Form No. FI-FIN-0213-04-RO).
 */
export function generateVoucherPdfDoc(tx: Transaction, preparedByName = 'DJOLLY.P'): jsPDF {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a5' // 210 x 148 mm
  });

  renderVoucherPage(doc, tx, preparedByName);
  return doc;
}

/**
 * Generates a multi-page A5 Landscape PDF containing multiple vouchers in a single file.
 */
export function generateBulkVoucherPdfDoc(transactions: Transaction[], preparedByName = 'DJOLLY.P'): jsPDF {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a5'
  });

  transactions.forEach((tx, idx) => {
    if (idx > 0) {
      doc.addPage('a5', 'landscape');
    }
    renderVoucherPage(doc, tx, preparedByName);
  });

  return doc;
}

/**
 * Triggers standard browser download or print dialog for the voucher PDF.
 */
export function printVoucherNative(tx: Transaction, preparedByName = 'DJOLLY.P') {
  const doc = generateVoucherPdfDoc(tx, preparedByName);
  const cleanVoucher = (tx.voucherNo || tx.txId).replace(/[\/\\:\s]+/g, '-');
  doc.save(`Voucher_A5_${cleanVoucher}.pdf`);
}

/**
 * Generates and downloads a single batch PDF containing all selected vouchers.
 */
export function printBulkVouchersNative(transactions: Transaction[], preparedByName = 'DJOLLY.P') {
  if (!transactions.length) return;
  const doc = generateBulkVoucherPdfDoc(transactions, preparedByName);
  const dateStr = new Date().toISOString().slice(0, 10);
  doc.save(`Batch_Vouchers_A5_${transactions.length}_Dokumen_${dateStr}.pdf`);
}
