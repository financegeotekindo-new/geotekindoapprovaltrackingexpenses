import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  Crop,
  RotateCw,
  FileText,
  Download,
  CheckCircle,
  X,
  RefreshCw,
  Sparkles,
  FileCheck,
  Image as ImageIcon
} from 'lucide-react';
import {
  Quad,
  warpPerspective,
  autoDetectReceiptQuad,
  snapPointToEdge,
  detectAutoDeskewAngle,
  rotateCanvas,
  applyScanFilter,
  generateScannedReceiptPdf,
  distance
} from '../utils/imageScanner';
import { formatToDmy, parseSheetDate } from '../utils/formatters';

interface ReceiptScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAttachFile: (file: { name: string; size: string; blob: Blob; previewUrl: string }) => void;
  initialFile?: File | null;
  transactionContext?: {
    vendor?: string;
    projectCode?: string;
    date?: string;
    voucherNo?: string;
    pettyCashNo?: string;
    description?: string;
    amount?: number;
  };
}

export const ReceiptScannerModal: React.FC<ReceiptScannerModalProps> = ({
  isOpen,
  onClose,
  onAttachFile,
  initialFile = null,
  transactionContext = {}
}) => {
  // Streamlined 2-Step Workflow:
  // 'crop' (4-Dot FairScan Magnetic Corner Snapping) -> 'export' (Auto Color-Preserving Enhancement + Auto PDF)
  const [activeStep, setActiveStep] = useState<'crop' | 'export'>('crop');

  // Images state
  const [rawImageCanvas, setRawImageCanvas] = useState<HTMLCanvasElement | null>(null);
  const [filteredCanvas, setFilteredCanvas] = useState<HTMLCanvasElement | null>(null);

  // 4 Corner Control Points for Manual Perspective Deskew
  const [quad, setQuad] = useState<Quad>({
    tl: { x: 30, y: 30 },
    tr: { x: 500, y: 30 },
    br: { x: 500, y: 700 },
    bl: { x: 30, y: 700 }
  });

  // Dragging corner & midpoint state
  type DragTarget = keyof Quad | 'mid_top' | 'mid_right' | 'mid_bottom' | 'mid_left';
  const [activeDragTarget, setActiveDragTarget] = useState<DragTarget | null>(null);
  const [isMagneticSnapped, setIsMagneticSnapped] = useState(false);
  const [lastPointerCoord, setLastPointerCoord] = useState<{ x: number; y: number } | null>(null);
  const [loupeScreenPos, setLoupeScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [isScanningBeam, setIsScanningBeam] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const imageCanvasRef = useRef<HTMLCanvasElement>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null);
  const [displayScale, setDisplayScale] = useState(1);

  const [isProcessing, setIsProcessing] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');

  // PDF Preview State
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfFileName, setPdfFileName] = useState('');

  // Toast status inside modal
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const showStatus = useCallback((text: string, ok = true) => {
    setStatusMsg({ text, ok });
    setTimeout(() => setStatusMsg(null), 3000);
  }, []);

  const loadFileToCanvas = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = event => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || img.width;
        c.height = img.naturalHeight || img.height;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0);

        setRawImageCanvas(c);
        setFilteredCanvas(null);
        setPdfBlob(null);
        setPdfUrl(null);
        setPreviewDataUrl('');
        const detected = autoDetectReceiptQuad(c);
        setQuad(detected);
        setActiveStep('crop');
        showStatus('4 sudut nota otomatis terkunci (FairScan Magnetic aktif) — sesuaikan titik sudut lalu proses');
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  }, [showStatus]);

  // Automatically load initialFile captured from native Camera app or selected from Gallery when modal opens
  useEffect(() => {
    if (isOpen && initialFile) {
      loadFileToCanvas(initialFile);
    }
  }, [isOpen, initialFile, loadFileToCanvas]);

  // Handle uploaded/captured image file
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadFileToCanvas(file);
    e.target.value = '';
  };

  // Draw raw image on display canvas
  useEffect(() => {
    if (!rawImageCanvas || !imageCanvasRef.current || activeStep !== 'crop') return;
    const canvas = imageCanvasRef.current;
    canvas.width = rawImageCanvas.width;
    canvas.height = rawImageCanvas.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(rawImageCanvas, 0, 0);
    }

    // Calculate scale ratio between real canvas and displayed size
    if (containerRef.current && rawImageCanvas.width > 0) {
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width > 0) {
        const scale = rect.width / rawImageCanvas.width;
        setDisplayScale(scale > 0 ? scale : 1);
      }
    }
  }, [rawImageCanvas, activeStep]);

  // Adjust display scale on window resize and container layout change
  useEffect(() => {
    if (!rawImageCanvas) return;
    const updateScale = () => {
      if (containerRef.current && rawImageCanvas.width > 0) {
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width > 0) {
          const scale = rect.width / rawImageCanvas.width;
          setDisplayScale(scale > 0 ? scale : 1);
        }
      }
    };

    updateScale();
    const ro = new ResizeObserver(() => updateScale());
    if (containerRef.current) {
      ro.observe(containerRef.current);
    }
    window.addEventListener('resize', updateScale);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [rawImageCanvas, activeStep]);

  // Handle Corner & Midpoint Dragging with Live FairScan Magnetic Corner Snapping & Loupe
  const handlePointerDown = (target: DragTarget) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setActiveDragTarget(target);
    setIsMagneticSnapped(false);

    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      setLastPointerCoord({ x: cx, y: cy });
      setLoupeScreenPos({ x: cx, y: cy });
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!activeDragTarget || !containerRef.current || !rawImageCanvas) return;
    const rect = containerRef.current.getBoundingClientRect();

    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;
    setLoupeScreenPos({ x: clientX, y: clientY });

    // Real canvas pixel coordinates
    const realX = Math.round(Math.max(0, Math.min(rawImageCanvas.width, clientX / displayScale)));
    const realY = Math.round(Math.max(0, Math.min(rawImageCanvas.height, clientY / displayScale)));

    let targetX = realX;
    let targetY = realY;

    if (activeDragTarget === 'tl' || activeDragTarget === 'tr' || activeDragTarget === 'br' || activeDragTarget === 'bl') {
      // Active Live FairScan Magnetic Corner Snapping while dragging
      const rawPt = { x: realX, y: realY };
      const snappedPt = snapPointToEdge(rawImageCanvas, rawPt);
      const snapDist = distance(rawPt, snappedPt);
      setIsMagneticSnapped(snapDist >= 1.5);
      targetX = snappedPt.x;
      targetY = snappedPt.y;

      setQuad(prev => ({
        ...prev,
        [activeDragTarget]: { x: targetX, y: targetY }
      }));
    } else if (lastPointerCoord) {
      setIsMagneticSnapped(false);
      // Midpoint dragging: moves entire edge parallelly
      const deltaX = Math.round((clientX - lastPointerCoord.x) / displayScale);
      const deltaY = Math.round((clientY - lastPointerCoord.y) / displayScale);

      if (activeDragTarget === 'mid_top') {
        setQuad(prev => ({
          ...prev,
          tl: { ...prev.tl, y: Math.max(0, Math.min(rawImageCanvas.height, prev.tl.y + deltaY)) },
          tr: { ...prev.tr, y: Math.max(0, Math.min(rawImageCanvas.height, prev.tr.y + deltaY)) }
        }));
      } else if (activeDragTarget === 'mid_bottom') {
        setQuad(prev => ({
          ...prev,
          bl: { ...prev.bl, y: Math.max(0, Math.min(rawImageCanvas.height, prev.bl.y + deltaY)) },
          br: { ...prev.br, y: Math.max(0, Math.min(rawImageCanvas.height, prev.br.y + deltaY)) }
        }));
      } else if (activeDragTarget === 'mid_left') {
        setQuad(prev => ({
          ...prev,
          tl: { ...prev.tl, x: Math.max(0, Math.min(rawImageCanvas.width, prev.tl.x + deltaX)) },
          bl: { ...prev.bl, x: Math.max(0, Math.min(rawImageCanvas.width, prev.bl.x + deltaX)) }
        }));
      } else if (activeDragTarget === 'mid_right') {
        setQuad(prev => ({
          ...prev,
          tr: { ...prev.tr, x: Math.max(0, Math.min(rawImageCanvas.width, prev.tr.x + deltaX)) },
          br: { ...prev.br, x: Math.max(0, Math.min(rawImageCanvas.width, prev.br.x + deltaX)) }
        }));
      }
      setLastPointerCoord({ x: clientX, y: clientY });
    }

    // Update FairScan Zoom Loupe Canvas (2.5x magnification centered on snapped point)
    if (loupeCanvasRef.current) {
      const lCtx = loupeCanvasRef.current.getContext('2d');
      if (lCtx) {
        lCtx.imageSmoothingEnabled = false;
        lCtx.clearRect(0, 0, 96, 96);
        const sampleRadius = Math.round(96 / (2.5 * 2));
        lCtx.drawImage(
          rawImageCanvas,
          targetX - sampleRadius,
          targetY - sampleRadius,
          sampleRadius * 2,
          sampleRadius * 2,
          0,
          0,
          96,
          96
        );
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (activeDragTarget) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Safe ignore
      }

      // Final FairScan Magnetic Edge Snap on release
      if (
        rawImageCanvas &&
        (activeDragTarget === 'tl' ||
          activeDragTarget === 'tr' ||
          activeDragTarget === 'br' ||
          activeDragTarget === 'bl')
      ) {
        const corner = activeDragTarget;
        setQuad(prev => {
          const snapped = snapPointToEdge(rawImageCanvas, prev[corner]);
          return {
            ...prev,
            [corner]: snapped
          };
        });
      }

      setActiveDragTarget(null);
      setIsMagneticSnapped(false);
      setLastPointerCoord(null);
      setLoupeScreenPos(null);
    }
  };

  // FEATURE 1: FAIRSCAN AUTO PAPER EDGE DETECTION + MAGNETIC SNAP
  const handleAutoDeskew = () => {
    if (!rawImageCanvas) return;
    setIsProcessing(true);
    setIsScanningBeam(true);

    setTimeout(() => {
      const angle = detectAutoDeskewAngle(rawImageCanvas);
      let workingCanvas = rawImageCanvas;
      if (Math.abs(angle) > 1) {
        workingCanvas = rotateCanvas(rawImageCanvas, -angle);
        setRawImageCanvas(workingCanvas);
      }

      const detectedQuad = autoDetectReceiptQuad(workingCanvas);
      setQuad(detectedQuad);
      setIsProcessing(false);
      setIsScanningBeam(false);
      showStatus(`FairScan Magnetic: 4 sudut nota terkunci otomatis!`);
    }, 300);
  };

  // Rotate 90 degrees
  const handleRotate90 = () => {
    if (!rawImageCanvas) return;
    const rotated = rotateCanvas(rawImageCanvas, 90);
    setRawImageCanvas(rotated);
    setQuad(autoDetectReceiptQuad(rotated));
    showStatus('Rotasi 90° diterapkan');
  };

  // Fit standard Receipt / Nota aspect ratio (3:4)
  const handleFitNota = () => {
    if (!rawImageCanvas) return;
    const w = rawImageCanvas.width;
    const h = rawImageCanvas.height;
    const padX = Math.round(w * 0.12);
    const padY = Math.round(h * 0.08);
    setQuad({
      tl: snapPointToEdge(rawImageCanvas, { x: padX, y: padY }),
      tr: snapPointToEdge(rawImageCanvas, { x: w - padX, y: padY }),
      br: snapPointToEdge(rawImageCanvas, { x: w - padX, y: h - padY }),
      bl: snapPointToEdge(rawImageCanvas, { x: padX, y: h - padY })
    });
    showStatus('Format nota 3:4 diterapkan dengan Magnetic Snap');
  };

  // Reset corners to whole boundary (100% full frame)
  const handleResetCorners = () => {
    if (!rawImageCanvas) return;
    const w = rawImageCanvas.width;
    const h = rawImageCanvas.height;
    setQuad({
      tl: { x: Math.round(w * 0.02), y: Math.round(h * 0.02) },
      tr: { x: Math.round(w * 0.98), y: Math.round(h * 0.02) },
      br: { x: Math.round(w * 0.98), y: Math.round(h * 0.98) },
      bl: { x: Math.round(w * 0.02), y: Math.round(h * 0.98) }
    });
    showStatus('Sudut di-reset ke batas penuh frame');
  };

  // AUTOMATIC ONE-STEP PIPELINE:
  // 4-Corner Perspective Warp -> Auto Brightness Up & Soft Contrast (White Paper, Sharp Text, True Color) -> Auto PDF
  const runAutoProcessPipeline = (autoAttach = false) => {
    if (!rawImageCanvas) return;
    setIsProcessing(true);

    setTimeout(() => {
      // 1. Warp 4-corner perspective to flat orthogonal rectangle
      const warped = warpPerspective(rawImageCanvas, quad);

      // 2. Automatically apply Color-Preserving Document Enhancement
      // (Lifts brightness, lowers harsh shadow contrast, whitens paper, keeps text solid, preserves full color)
      const enhanced = applyScanFilter(warped, 'auto-contrast', 0, 0);
      setFilteredCanvas(enhanced);
      setPreviewDataUrl(enhanced.toDataURL('image/jpeg', 0.95));

      // 3. Automatically generate official A4 PDF attachment
      const rawDate = transactionContext.date || new Date().toISOString().slice(0, 10);
      const parsedD = parseSheetDate(rawDate);
      const ymStr = parsedD ? (String(parsedD.getMonth() + 1).padStart(2, '0') + String(parsedD.getFullYear()).slice(-2)) : '1026';
      const pettyCashNo = transactionContext.pettyCashNo || transactionContext.voucherNo || (
        transactionContext.projectCode ? `${transactionContext.projectCode}/${ymStr}/-` : '-'
      );

      const { pdfBlob: blob, fileName } = generateScannedReceiptPdf(enhanced, {
        vendor: transactionContext.vendor || '',
        projectCode: transactionContext.projectCode || '26IN04',
        date: rawDate,
        voucherNo: pettyCashNo,
        pettyCashNo: pettyCashNo,
        description: transactionContext.description || '',
        amount: transactionContext.amount || 0
      });

      const url = URL.createObjectURL(blob);
      setPdfBlob(blob);
      setPdfUrl(url);
      setPdfFileName(fileName);
      setIsProcessing(false);

      if (autoAttach) {
        const sizeKb = (blob.size / 1024).toFixed(1) + ' KB';
        onAttachFile({
          name: fileName,
          size: sizeKb,
          blob,
          previewUrl: url
        });
        showStatus(`Lampiran ${fileName} berhasil disematkan!`);
        setTimeout(() => {
          onClose();
        }, 350);
      } else {
        setActiveStep('export');
        showStatus('Otomatis diratakan, kertas diputihkan (warna & teks tetap tajam), dan PDF siap!');
      }
    }, 80);
  };

  // Download PDF file
  const handleDownloadPdf = () => {
    if (!pdfUrl || !pdfFileName) return;
    const a = document.createElement('a');
    a.href = pdfUrl;
    a.download = pdfFileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showStatus('File PDF berhasil diunduh ke perangkat.');
  };

  // Final Action: Attach PDF file to Transaction Form
  const handleConfirmAttachment = () => {
    if (!pdfBlob || !pdfFileName) return;
    const sizeKb = (pdfBlob.size / 1024).toFixed(1) + ' KB';
    onAttachFile({
      name: pdfFileName,
      size: sizeKb,
      blob: pdfBlob,
      previewUrl: pdfUrl || ''
    });
    showStatus(`Lampiran ${pdfFileName} berhasil disematkan ke form!`);
    setTimeout(() => {
      onClose();
    }, 400);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fadeIn font-sans">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[95vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        
        {/* Header Bar */}
        <div className="bg-[#00204A] text-white px-4 sm:px-6 py-3 flex items-center justify-between border-b border-blue-950">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center font-bold">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base tracking-tight">Smart Camera Scanner</h3>
              <p className="text-[10px] text-teal-300 font-medium">
                FairScan 4-Dot Magnetic • Auto White Paper &amp; True Color • Auto PDF
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Streamlined 2-Step Progress Tracker */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-2 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto">
            <button
              onClick={() => setActiveStep('crop')}
              className={`flex items-center gap-1.5 font-bold px-3 py-1 rounded-lg transition whitespace-nowrap ${
                activeStep === 'crop'
                  ? 'bg-[#00204A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Crop className="w-3.5 h-3.5" />
              <span>1. Sesuaikan 4 Sudut (Magnetic Snap)</span>
            </button>

            <button
              onClick={() => rawImageCanvas && runAutoProcessPipeline(false)}
              disabled={!rawImageCanvas}
              className={`flex items-center gap-1.5 font-bold px-3 py-1 rounded-lg transition whitespace-nowrap ${
                activeStep === 'export'
                  ? 'bg-[#00204A] text-white shadow-xs'
                  : rawImageCanvas ? 'text-slate-600 hover:bg-slate-200' : 'text-slate-300 cursor-not-allowed'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>2. Hasil Otomatis &amp; PDF</span>
            </button>
          </div>

          {/* Status badge */}
          {statusMsg && (
            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${statusMsg.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'} animate-fadeIn`}>
              {statusMsg.text}
            </span>
          )}
        </div>

        {/* Modal Main Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">

          {/* STEP 1: 4-CORNER FAIRSCAN MAGNETIC CROP */}
          {activeStep === 'crop' && (
            <div className="space-y-4">
              {/* Action Toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-2.5 bg-slate-100 rounded-xl border border-slate-200 text-xs">
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleAutoDeskew}
                    disabled={isProcessing || !rawImageCanvas}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold transition shadow-xs flex items-center justify-center gap-1.5 text-center disabled:opacity-50"
                    title="Deteksi otomatis 4 titik sudut nota kertas dengan FairScan Magnetic"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-teal-200 animate-pulse" />
                    <span>Auto 4-Titik</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleFitNota}
                    disabled={!rawImageCanvas}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition flex items-center justify-center gap-1 text-center disabled:opacity-50"
                  >
                    <span>Fit 3:4</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRotate90}
                    disabled={!rawImageCanvas}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition flex items-center justify-center gap-1 text-center disabled:opacity-50"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Putar 90°</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetCorners}
                    disabled={!rawImageCanvas}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition flex items-center justify-center gap-1 text-center disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap sm:flex-nowrap">
                  <span className="hidden lg:inline text-[11px] text-teal-800 font-semibold bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-200">
                    🧲 FairScan Magnetic Snap Aktif
                  </span>
                  <label className="cursor-pointer flex-1 sm:flex-initial px-3 py-1.5 rounded-lg bg-[#00204A] text-white font-bold hover:bg-[#002B7F] transition flex items-center justify-center gap-1.5 text-center shadow-2xs">
                    <Camera className="w-3.5 h-3.5 text-teal-300" />
                    <span>Foto Kamera</span>
                    <input type="file" accept="image/*" capture="environment" onChange={handleFileUpload} className="hidden" />
                  </label>
                  <label className="cursor-pointer flex-1 sm:flex-initial px-3 py-1.5 rounded-lg bg-[#0F9E8E] text-white font-bold hover:bg-[#0C8678] transition flex items-center justify-center gap-1.5 text-center shadow-2xs">
                    <ImageIcon className="w-3.5 h-3.5 text-white" />
                    <span>Pilih dari Galeri</span>
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
              </div>

              {/* Interactive Canvas & 4-Corner Mesh SVG */}
              {!rawImageCanvas ? (
                <div className="border-2 border-dashed border-slate-300 bg-slate-50/70 hover:bg-slate-50 rounded-2xl p-8 sm:p-10 flex flex-col items-center justify-center text-center transition min-h-[340px]">
                  <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 mb-4 shadow-xs">
                    <Camera className="w-8 h-8" />
                  </div>
                  <h4 className="text-base font-bold text-slate-800 mb-1">Ambil Foto Kamera atau Pilih Nota dari Galeri</h4>
                  <p className="text-xs text-slate-500 max-w-md mb-6 leading-relaxed">
                    Setiap foto nota wajib melalui proses <strong>4 sudut Magnetic FairScan</strong> &amp; penjernihan otomatis (brightness &amp; contrast kertas putih, tulisan &amp; warna tetap tajam) sebelum disubmit.
                  </p>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 w-full max-w-md">
                    <label className="cursor-pointer flex-1 px-4 py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition">
                      <Camera className="w-4 h-4 text-teal-300" />
                      <span>Buka Kamera</span>
                      <input type="file" accept="image/*" capture="environment" onChange={handleFileUpload} className="hidden" />
                    </label>
                    <label className="cursor-pointer flex-1 px-4 py-2.5 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition">
                      <ImageIcon className="w-4 h-4 text-white" />
                      <span>Upload Nota dari Galeri</span>
                      <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="relative border-2 border-dashed border-slate-300 bg-slate-900 rounded-2xl overflow-hidden flex items-center justify-center p-2 select-none touch-none min-h-[380px]">
                  <div
                    ref={containerRef}
                    className="relative inline-block"
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                  >
                    {/* Background raw receipt canvas */}
                    <canvas
                      ref={imageCanvasRef}
                      className="max-h-[480px] w-auto max-w-full block rounded-lg shadow-lg pointer-events-none"
                    />

                    {/* FairScan Green Laser Beam Sweep Animation */}
                    {isScanningBeam && (
                      <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
                        <div className="w-full h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_15px_#10B981] animate-bounce" />
                      </div>
                    )}

                    {/* SVG Overlay with 4 Corner Dots, Midpoint Handles, & Connecting Neon Lines */}
                    <svg
                      className="absolute inset-0 w-full h-full pointer-events-auto"
                      viewBox={`0 0 ${rawImageCanvas.width} ${rawImageCanvas.height}`}
                      preserveAspectRatio="none"
                    >
                      <defs>
                        <filter id="neonGlow" x="-20%" y="-20%" width="140%" height="140%">
                          <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#0F9E8E" />
                        </filter>
                      </defs>

                      {/* Translucent Polygon Mask outside receipt */}
                      <path
                        d={`M 0 0 L ${rawImageCanvas.width} 0 L ${rawImageCanvas.width} ${rawImageCanvas.height} L 0 ${rawImageCanvas.height} Z M ${quad.tl.x} ${quad.tl.y} L ${quad.bl.x} ${quad.bl.y} L ${quad.br.x} ${quad.br.y} L ${quad.tr.x} ${quad.tr.y} Z`}
                        fill="rgba(15, 23, 42, 0.5)"
                        fillRule="evenodd"
                      />

                      {/* Quad Connecting Lines */}
                      <polygon
                        points={`${quad.tl.x},${quad.tl.y} ${quad.tr.x},${quad.tr.y} ${quad.br.x},${quad.br.y} ${quad.bl.x},${quad.bl.y}`}
                        fill="rgba(15, 158, 142, 0.14)"
                        stroke="#0F9E8E"
                        strokeWidth="3.5"
                        strokeDasharray="6 3"
                        filter="url(#neonGlow)"
                      />

                      {/* 4 Midpoint Edge Drag Handles */}
                      {[
                        {
                          key: 'mid_top' as const,
                          x: (quad.tl.x + quad.tr.x) / 2,
                          y: (quad.tl.y + quad.tr.y) / 2
                        },
                        {
                          key: 'mid_right' as const,
                          x: (quad.tr.x + quad.br.x) / 2,
                          y: (quad.tr.y + quad.br.y) / 2
                        },
                        {
                          key: 'mid_bottom' as const,
                          x: (quad.bl.x + quad.br.x) / 2,
                          y: (quad.bl.y + quad.br.y) / 2
                        },
                        {
                          key: 'mid_left' as const,
                          x: (quad.tl.x + quad.bl.x) / 2,
                          y: (quad.tl.y + quad.bl.y) / 2
                        }
                      ].map(mid => {
                        const effScale = displayScale > 0.001 ? displayScale : 1;
                        const midHit = Math.max(36, Math.round(30 / effScale));
                        const handleW = Math.max(22, Math.round(20 / effScale));
                        const handleH = Math.max(12, Math.round(11 / effScale));
                        const handleRx = Math.max(5, Math.round(4.5 / effScale));
                        const strokeW = Math.max(2, Math.round(2 / effScale));

                        return (
                          <g key={mid.key} className="cursor-move select-none touch-none" style={{ touchAction: 'none' }}>
                            <circle
                              cx={mid.x}
                              cy={mid.y}
                              r={midHit}
                              fill="transparent"
                              style={{ touchAction: 'none' }}
                              onPointerDown={handlePointerDown(mid.key)}
                            />
                            <rect
                              x={mid.x - handleW / 2}
                              y={mid.y - handleH / 2}
                              width={handleW}
                              height={handleH}
                              rx={handleRx}
                              fill="#FFFFFF"
                              stroke="#0F9E8E"
                              strokeWidth={strokeW}
                              style={{ touchAction: 'none' }}
                              onPointerDown={handlePointerDown(mid.key)}
                            />
                          </g>
                        );
                      })}

                      {/* 4 Interactive Corner Control Dots with Magnetic Snap Feedback */}
                      {(
                        [
                          { key: 'tl', pt: quad.tl, label: 'TL' },
                          { key: 'tr', pt: quad.tr, label: 'TR' },
                          { key: 'br', pt: quad.br, label: 'BR' },
                          { key: 'bl', pt: quad.bl, label: 'BL' }
                        ] as const
                      ).map(c => {
                        const isSelected = activeDragTarget === c.key;
                        const effScale = displayScale > 0.001 ? displayScale : 1;

                        const hitRadius = Math.max(52, Math.round(46 / effScale));
                        const baseOuterRadius = Math.max(26, Math.round(24 / effScale));
                        const baseInnerRadius = Math.max(14, Math.round(13 / effScale));
                        const outerRadius = isSelected ? baseOuterRadius * 1.35 : baseOuterRadius;
                        const innerRadius = isSelected ? baseInnerRadius * 1.25 : baseInnerRadius;
                        const centerRadius = Math.max(4, Math.round(3.8 / effScale));
                        const strokeWidth = Math.max(2.5, Math.round(2.5 / effScale));
                        const innerStrokeWidth = Math.max(3.5, Math.round(3.5 / effScale));
                        const activeColor = isSelected && isMagneticSnapped ? '#10B981' : '#0F9E8E';

                        return (
                          <g key={c.key} className="cursor-crosshair select-none touch-none group" style={{ touchAction: 'none' }}>
                            <circle
                              cx={c.pt.x}
                              cy={c.pt.y}
                              r={hitRadius}
                              fill="transparent"
                              style={{ touchAction: 'none' }}
                              onPointerDown={handlePointerDown(c.key)}
                            />

                            <circle
                              cx={c.pt.x}
                              cy={c.pt.y}
                              r={outerRadius}
                              fill={isSelected ? 'rgba(16, 185, 129, 0.55)' : 'rgba(15, 158, 142, 0.25)'}
                              stroke={activeColor}
                              strokeWidth={strokeWidth}
                              style={{ touchAction: 'none' }}
                              onPointerDown={handlePointerDown(c.key)}
                            />

                            <circle
                              cx={c.pt.x}
                              cy={c.pt.y}
                              r={innerRadius}
                              fill="#FFFFFF"
                              stroke={activeColor}
                              strokeWidth={innerStrokeWidth}
                              style={{ touchAction: 'none' }}
                              onPointerDown={handlePointerDown(c.key)}
                            />

                            <circle
                              cx={c.pt.x}
                              cy={c.pt.y}
                              r={centerRadius}
                              fill={activeColor}
                              style={{ touchAction: 'none' }}
                              onPointerDown={handlePointerDown(c.key)}
                            />

                            <g
                              transform={`translate(${c.pt.x + (c.key.includes('r') ? 14 : -14) / effScale}, ${c.pt.y + (c.key.includes('b') ? 16 : -16) / effScale})`}
                              className="pointer-events-none select-none"
                            >
                              <rect
                                x={c.key.includes('r') ? 0 : -28 / effScale}
                                y={-8 / effScale}
                                width={28 / effScale}
                                height={16 / effScale}
                                rx={4 / effScale}
                                fill="#00204A"
                                fillOpacity="0.85"
                              />
                              <text
                                x={c.key.includes('r') ? 14 / effScale : -14 / effScale}
                                y={3.5 / effScale}
                                textAnchor="middle"
                                fontSize={9 / effScale}
                                fontWeight="bold"
                                fill="#FFFFFF"
                              >
                                {c.label}
                              </text>
                            </g>
                          </g>
                        );
                      })}
                    </svg>

                    {/* FairScan Mobile Floating Loupe / Magnifier (Kaca Pembesar 2.5x + Magnetic Indicator) */}
                    {activeDragTarget && loupeScreenPos && (
                      <div
                        className="absolute pointer-events-none z-50 transform -translate-x-1/2 -translate-y-[120%]"
                        style={{
                          left: `${loupeScreenPos.x}px`,
                          top: `${loupeScreenPos.y}px`
                        }}
                      >
                        <div className={`relative w-24 h-24 rounded-full border-4 ${isMagneticSnapped ? 'border-emerald-400 ring-4 ring-emerald-500/50' : 'border-teal-500 ring-4 ring-black/40'} bg-slate-900 shadow-2xl overflow-hidden transition-colors`}>
                          <canvas
                            ref={loupeCanvasRef}
                            width={96}
                            height={96}
                            className="w-full h-full block"
                          />
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className={`w-full h-[1px] ${isMagneticSnapped ? 'bg-emerald-400' : 'bg-red-500/90'} absolute`} />
                            <div className={`h-full w-[1px] ${isMagneticSnapped ? 'bg-emerald-400' : 'bg-red-500/90'} absolute`} />
                            <div className={`w-3 h-3 rounded-full border ${isMagneticSnapped ? 'border-emerald-400' : 'border-red-500'} absolute`} />
                          </div>
                          <div className="absolute bottom-1 inset-x-0 text-center">
                            <span className={`text-[8px] font-mono font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider ${isMagneticSnapped ? 'bg-emerald-600 text-white' : 'bg-black/80 text-emerald-300'}`}>
                              {isMagneticSnapped ? '🧲 SNAP' : '2.5X'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Fast Action Bar: 1-Click Process & Preview OR Direct Attach */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                <div className="text-[11px] text-slate-500">
                  <span className="font-bold text-slate-700">⚡ Otomatis:</span> Setelah 4 titik pas, sistem otomatis mencerahkan kertas putih, menjaga ketajaman tulisan &amp; warna asli, lalu membuat PDF.
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => runAutoProcessPipeline(false)}
                    disabled={isProcessing || !rawImageCanvas}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <FileText className="w-4 h-4 text-teal-700" />
                    <span>Preview PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => runAutoProcessPipeline(true)}
                    disabled={isProcessing || !rawImageCanvas}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <FileCheck className="w-4 h-4" />
                    <span>Proses &amp; Langsung Lampirkan PDF →</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: AUTO PDF PREVIEW & ATTACH */}
          {activeStep === 'export' && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 text-emerald-900">
                  <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <div>
                    <h4 className="font-bold text-sm">Nota Selesai Diproses (Kertas Putih, Teks &amp; Warna Asli Tajam)</h4>
                    <p className="text-[11px] text-emerald-800">
                      File <strong>{pdfFileName}</strong> ({pdfBlob ? (pdfBlob.size / 1024).toFixed(1) + ' KB' : '-'}) siap dilampirkan.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="w-full sm:w-auto px-3.5 py-2 bg-white border border-emerald-300 text-emerald-800 font-bold rounded-xl shadow-xs hover:bg-emerald-100 transition flex items-center justify-center gap-1.5 flex-shrink-0 text-center"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh PDF</span>
                </button>
              </div>

              {/* Native Document Layout Preview */}
              <div className="border border-slate-200 bg-slate-100 rounded-xl p-3 sm:p-5 flex flex-col items-center justify-center min-h-[400px] overflow-auto">
                <div className="bg-white rounded-xl shadow-xl border border-slate-300 w-full max-w-[520px] p-5 sm:p-6 text-xs font-sans space-y-4">
                  <div className="flex justify-end text-right text-black pb-1">
                    <div className="text-xs font-normal space-y-0.5 text-black">
                      <div>Proyek: <span className="font-semibold text-black">{transactionContext.projectCode || '26IN04'}</span></div>
                      <div>Tanggal: <span className="font-semibold text-black">{formatToDmy(transactionContext.date || new Date())}</span></div>
                      <div>
                        No. Petty Cash:{' '}
                        <span className="font-semibold font-mono text-black">
                          {transactionContext.pettyCashNo || transactionContext.voucherNo || (
                            transactionContext.projectCode
                              ? `${transactionContext.projectCode}/${(() => {
                                  const d = parseSheetDate(transactionContext.date || new Date());
                                  return d ? (String(d.getMonth() + 1).padStart(2, '0') + String(d.getFullYear()).slice(-2)) : '1026';
                                })()}/-`
                              : '-'
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Enhanced Scanned Receipt Image */}
                  <div className="border border-slate-200 rounded-lg p-2 bg-white flex items-center justify-center shadow-xs">
                    {previewDataUrl ? (
                      <img
                        src={previewDataUrl}
                        alt="Hasil Scan Nota"
                        className="max-h-[360px] w-auto max-w-full rounded border border-slate-200 shadow-xs"
                      />
                    ) : null}
                  </div>

                  {/* Footer Stamp & Verification */}
                  <div className="border-t border-slate-100 pt-2 flex items-center justify-between text-[10px] text-slate-400">
                    <span className="flex items-center gap-1 text-slate-600 font-medium">
                      <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Lampiran Bukti Nota PDF ({filteredCanvas?.width}×{filteredCanvas?.height}px)</span>
                    </span>
                    <span className="font-mono text-slate-500">{pdfFileName}</span>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveStep('crop')}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition text-center"
                >
                  ← Atur Ulang 4 Sudut
                </button>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-xs hover:bg-slate-100 transition text-center"
                  >
                    Batal
                  </button>

                  <button
                    type="button"
                    onClick={handleConfirmAttachment}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 text-center"
                  >
                    <FileCheck className="w-4 h-4" />
                    <span>Lampirkan File PDF Ini ke Form</span>
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};

