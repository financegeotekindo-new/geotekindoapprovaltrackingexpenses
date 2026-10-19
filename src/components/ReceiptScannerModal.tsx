import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  Crop,
  RotateCw,
  Sliders,
  FileText,
  Download,
  CheckCircle,
  X,
  RefreshCw,
  Sparkles,
  Sun,
  Eye,
  Maximize2,
  AlertCircle,
  FileCheck
} from 'lucide-react';
import {
  Quad,
  Point,
  FilterPreset,
  getQuadDimensions,
  warpPerspective,
  autoDetectReceiptQuad,
  snapPointToEdge,
  detectAutoDeskewAngle,
  rotateCanvas,
  applyScanFilter,
  generateScannedReceiptPdf
} from '../utils/imageScanner';
import { formatToDmy, parseSheetDate } from '../utils/formatters';

interface ReceiptScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAttachFile: (file: { name: string; size: string; blob: Blob; previewUrl: string }) => void;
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
  transactionContext = {}
}) => {
  // Steps: 'crop' (Deskew with 4 corner dot line) -> 'enhance' (Auto Contrast) -> 'export' (Auto PDF)
  const [activeStep, setActiveStep] = useState<'crop' | 'enhance' | 'export'>('crop');

  // Images state
  const [rawImageCanvas, setRawImageCanvas] = useState<HTMLCanvasElement | null>(null);
  const [warpedCanvas, setWarpedCanvas] = useState<HTMLCanvasElement | null>(null);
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
  const [lastPointerCoord, setLastPointerCoord] = useState<{ x: number; y: number } | null>(null);
  const [loupeScreenPos, setLoupeScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [isScanningBeam, setIsScanningBeam] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const imageCanvasRef = useRef<HTMLCanvasElement>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null);
  const [displayScale, setDisplayScale] = useState(1);

  // Enhancement controls
  const [filterPreset, setFilterPreset] = useState<FilterPreset>('auto-contrast');
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');

  // PDF Preview State
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfFileName, setPdfFileName] = useState('');

  // Toast status inside modal
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const showStatus = (text: string, ok = true) => {
    setStatusMsg({ text, ok });
    setTimeout(() => setStatusMsg(null), 3000);
  };

  // Handle uploaded image file
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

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
        const detected = autoDetectReceiptQuad(c);
        setQuad(detected);
        setActiveStep('crop');
        showStatus('Foto nota berhasil dimuat. Siap di-deskew!');
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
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

  // Handle Corner & Midpoint Dragging with FairScan Mobile Loupe
  const handlePointerDown = (target: DragTarget) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setActiveDragTarget(target);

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

    // Update FairScan Zoom Loupe Canvas (2.5x magnification with crosshairs)
    if (loupeCanvasRef.current) {
      const lCtx = loupeCanvasRef.current.getContext('2d');
      if (lCtx) {
        lCtx.imageSmoothingEnabled = false; // Crisp sub-pixels
        lCtx.clearRect(0, 0, 96, 96);
        const sampleRadius = Math.round(96 / (2.5 * 2));
        lCtx.drawImage(
          rawImageCanvas,
          realX - sampleRadius,
          realY - sampleRadius,
          sampleRadius * 2,
          sampleRadius * 2,
          0,
          0,
          96,
          96
        );
      }
    }

    if (activeDragTarget === 'tl' || activeDragTarget === 'tr' || activeDragTarget === 'br' || activeDragTarget === 'bl') {
      setQuad(prev => ({
        ...prev,
        [activeDragTarget]: { x: realX, y: realY }
      }));
    } else if (lastPointerCoord) {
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
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (activeDragTarget) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Safe ignore
      }

      // FairScan Magnetic Edge Snap on release
      if (
        rawImageCanvas &&
        (activeDragTarget === 'tl' ||
          activeDragTarget === 'tr' ||
          activeDragTarget === 'br' ||
          activeDragTarget === 'bl')
      ) {
        const corner = activeDragTarget;
        setQuad(prev => {
          const snapped = snapPointToEdge(rawImageCanvas, prev[corner], 20);
          return {
            ...prev,
            [corner]: snapped
          };
        });
      }

      setActiveDragTarget(null);
      setLastPointerCoord(null);
      setLoupeScreenPos(null);
    }
  };

  // FEATURE 1: FAIRSCAN AUTO PAPER EDGE DETECTION
  const handleAutoDeskew = () => {
    if (!rawImageCanvas) return;
    setIsProcessing(true);
    setIsScanningBeam(true);

    setTimeout(() => {
      // 1. Detect rotation skew angle
      const angle = detectAutoDeskewAngle(rawImageCanvas);
      let workingCanvas = rawImageCanvas;
      if (Math.abs(angle) > 1) {
        workingCanvas = rotateCanvas(rawImageCanvas, -angle);
        setRawImageCanvas(workingCanvas);
      }

      // 2. Intelligent FairScan boundary edge detection
      const detectedQuad = autoDetectReceiptQuad(workingCanvas);
      setQuad(detectedQuad);
      setIsProcessing(false);
      setIsScanningBeam(false);
      showStatus(`FairScan: 4 sudut nota terkunci otomatis! (Rotasi ${angle.toFixed(1)}°)`);
    }, 450);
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
      tl: { x: padX, y: padY },
      tr: { x: w - padX, y: padY },
      br: { x: w - padX, y: h - padY },
      bl: { x: padX, y: h - padY }
    });
    showStatus('Format nota kasir (proporsional 3:4) diterapkan');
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

  // FEATURE 2: EXECUTE MANUAL DESKEW (PERSPECTIVE QUAD WARP)
  const handleApplyPerspectiveWarp = () => {
    if (!rawImageCanvas) return;
    setIsProcessing(true);

    setTimeout(() => {
      // Warp quad to flat orthogonal rectangle
      const warped = warpPerspective(rawImageCanvas, quad);
      setWarpedCanvas(warped);

      // Immediately compute default Auto-Contrast filter
      const filtered = applyScanFilter(warped, filterPreset, brightness, contrast);
      setFilteredCanvas(filtered);
      setPreviewDataUrl(filtered.toDataURL('image/jpeg', 0.95));

      setIsProcessing(false);
      setActiveStep('enhance');
      showStatus('Manual Deskew berhasil! Gambar nota telah diratakan secara ortogonal.');
    }, 100);
  };

  // FEATURE 3: AUTO CONTRAST & ENHANCEMENT
  const handleFilterChange = (preset: FilterPreset, b = brightness, c = contrast) => {
    if (!warpedCanvas) return;
    setFilterPreset(preset);
    const filtered = applyScanFilter(warpedCanvas, preset, b, c);
    setFilteredCanvas(filtered);
    setPreviewDataUrl(filtered.toDataURL('image/jpeg', 0.95));
  };

  // Step 2 -> Step 3: AUTO PDF
  const handleProceedToExport = () => {
    if (!filteredCanvas) return;
    setIsProcessing(true);

    setTimeout(() => {
      const rawDate = transactionContext.date || new Date().toISOString().slice(0, 10);
      const parsedD = parseSheetDate(rawDate);
      const ymStr = parsedD ? (String(parsedD.getMonth() + 1).padStart(2, '0') + String(parsedD.getFullYear()).slice(-2)) : '1026';
      const pettyCashNo = transactionContext.pettyCashNo || transactionContext.voucherNo || (
        transactionContext.projectCode ? `${transactionContext.projectCode}/${ymStr}/-` : '-'
      );

      const { pdfBlob: blob, fileName } = generateScannedReceiptPdf(filteredCanvas, {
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
      setActiveStep('export');
      showStatus('Dokumen PDF Lampiran Nota berhasil dibuat!');
    }, 150);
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
    }, 500);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fadeIn font-sans">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[95vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        
        {/* Header Bar */}
        <div className="bg-[#00204A] text-white px-4 sm:px-6 py-3.5 flex items-center justify-between border-b border-blue-950">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center font-bold">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base tracking-tight">Receipt Scanner &amp; Auto-PDF Studio</h3>
              <p className="text-[10px] text-teal-300 font-medium">
                Auto Deskew • Manual 4-Corner Mesh • Auto Contrast • Auto PDF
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

        {/* Step Progress Tracker */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-2.5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto">
            <button
              onClick={() => setActiveStep('crop')}
              className={`flex items-center gap-1.5 font-bold px-3 py-1 rounded-lg transition whitespace-nowrap ${
                activeStep === 'crop'
                  ? 'bg-[#00204A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Crop className="w-3.5 h-3.5" />
              <span>1. Deskew (4 Corner Dot)</span>
            </button>

            <button
              onClick={() => warpedCanvas && setActiveStep('enhance')}
              disabled={!warpedCanvas}
              className={`flex items-center gap-1.5 font-bold px-3 py-1 rounded-lg transition whitespace-nowrap ${
                activeStep === 'enhance'
                  ? 'bg-[#00204A] text-white shadow-xs'
                  : warpedCanvas ? 'text-slate-600 hover:bg-slate-200' : 'text-slate-300 cursor-not-allowed'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>2. Auto Contrast</span>
            </button>

            <button
              onClick={() => filteredCanvas && handleProceedToExport()}
              disabled={!filteredCanvas}
              className={`flex items-center gap-1.5 font-bold px-3 py-1 rounded-lg transition whitespace-nowrap ${
                activeStep === 'export'
                  ? 'bg-[#00204A] text-white shadow-xs'
                  : filteredCanvas ? 'text-slate-600 hover:bg-slate-200' : 'text-slate-300 cursor-not-allowed'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>3. Auto PDF</span>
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

          {/* STEP 1: AUTO DESKEW & MANUAL 4-CORNER PERSPECTIVE CROP */}
          {activeStep === 'crop' && (
            <div className="space-y-4">
              {/* Action Toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-3 bg-slate-100 rounded-xl border border-slate-200 text-xs">
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 flex-wrap">
                  {/* FEATURE 1: FAIRSCAN AUTO PAPER DETECT BUTTON */}
                  <button
                    type="button"
                    onClick={handleAutoDeskew}
                    disabled={isProcessing}
                    className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold transition shadow-xs flex items-center justify-center gap-1.5 text-center"
                    title="Deteksi otomatis 4 titik sudut nota kertas ala FairScan"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-teal-200 animate-pulse" />
                    <span>Auto 4-Titik</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleFitNota}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition flex items-center justify-center gap-1 text-center"
                    title="Sesuaikan ke rasio nota kasir vertikal standar (3:4)"
                  >
                    <span>Fit Nota 3:4</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRotate90}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition flex items-center justify-center gap-1 text-center"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Putar 90°</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetCorners}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition flex items-center justify-center gap-1 text-center"
                    title="Rentangkan 4 sudut ke seluruh bingkai foto"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Batas Penuh</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <span className="hidden lg:inline text-[11px] text-teal-800 font-medium bg-teal-50 px-2 py-1 rounded border border-teal-200">
                    🔍 FairScan Loupe &amp; Magnetic Snapping Aktif
                  </span>
                  <label className="cursor-pointer w-full sm:w-auto px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-bold hover:bg-blue-100 transition flex items-center justify-center gap-1.5 text-center">
                    <Camera className="w-3.5 h-3.5" />
                    <span>Unggah Foto Nota</span>
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
              </div>

              {/* Interactive Canvas & 4-Corner Mesh SVG */}
              {!rawImageCanvas ? (
                <div className="border-2 border-dashed border-slate-300 bg-slate-50/70 hover:bg-slate-50 rounded-2xl p-10 flex flex-col items-center justify-center text-center transition min-h-[380px]">
                  <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 mb-4 shadow-xs">
                    <Camera className="w-8 h-8" />
                  </div>
                  <h4 className="text-base font-bold text-slate-800 mb-1">Unggah Foto Nota atau Kwitansi</h4>
                  <p className="text-xs text-slate-500 max-w-md mb-6 leading-relaxed">
                    Pilih file foto nota dari komputer atau ambil langsung menggunakan kamera ponsel untuk meluruskan dokumen, meningkatkan kontras, dan menyimpan sebagai lampiran PDF resmi.
                  </p>
                  <label className="cursor-pointer px-5 py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold text-xs flex items-center gap-2 shadow-sm transition">
                    <Camera className="w-4 h-4 text-teal-300" />
                    <span>Pilih Foto Nota / Kamera</span>
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </label>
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
                      className="max-h-[500px] w-auto max-w-full block rounded-lg shadow-lg pointer-events-none"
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

                      {/* 4 Midpoint Edge Drag Handles (FairScan Edge Adjusters) */}
                      {[
                        {
                          key: 'mid_top' as const,
                          x: (quad.tl.x + quad.tr.x) / 2,
                          y: (quad.tl.y + quad.tr.y) / 2,
                          title: 'Tarik Sisi Atas'
                        },
                        {
                          key: 'mid_right' as const,
                          x: (quad.tr.x + quad.br.x) / 2,
                          y: (quad.tr.y + quad.br.y) / 2,
                          title: 'Tarik Sisi Kanan'
                        },
                        {
                          key: 'mid_bottom' as const,
                          x: (quad.bl.x + quad.br.x) / 2,
                          y: (quad.bl.y + quad.br.y) / 2,
                          title: 'Tarik Sisi Bawah'
                        },
                        {
                          key: 'mid_left' as const,
                          x: (quad.tl.x + quad.bl.x) / 2,
                          y: (quad.tl.y + quad.bl.y) / 2,
                          title: 'Tarik Sisi Kiri'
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

                      {/* 4 Interactive Corner Control Dots - Substantially enlarged for easy mobile touch & desktop dragging */}
                      {(
                        [
                          { key: 'tl', pt: quad.tl, label: 'TL', fullLabel: 'Atas Kiri' },
                          { key: 'tr', pt: quad.tr, label: 'TR', fullLabel: 'Atas Kanan' },
                          { key: 'br', pt: quad.br, label: 'BR', fullLabel: 'Bawah Kanan' },
                          { key: 'bl', pt: quad.bl, label: 'BL', fullLabel: 'Bawah Kiri' }
                        ] as const
                      ).map(c => {
                        const isSelected = activeDragTarget === c.key;
                        const effScale = displayScale > 0.001 ? displayScale : 1;

                        // Substantially enlarged sizing for both mobile (touch thumb/finger) and desktop (mouse)
                        // Guaranteed to stay comfortable even on high-res camera photos
                        const hitRadius = Math.max(52, Math.round(46 / effScale));
                        const baseOuterRadius = Math.max(26, Math.round(24 / effScale));
                        const baseInnerRadius = Math.max(14, Math.round(13 / effScale));
                        const outerRadius = isSelected ? baseOuterRadius * 1.35 : baseOuterRadius;
                        const innerRadius = isSelected ? baseInnerRadius * 1.25 : baseInnerRadius;
                        const centerRadius = Math.max(4, Math.round(3.8 / effScale));
                        const strokeWidth = Math.max(2.5, Math.round(2.5 / effScale));
                        const innerStrokeWidth = Math.max(3.5, Math.round(3.5 / effScale));

                        return (
                          <g key={c.key} className="cursor-crosshair select-none touch-none group" style={{ touchAction: 'none' }}>
                            {/* Invisible massive touch/click hit-target for effortless mobile dragging */}
                            <circle
                              cx={c.pt.x}
                              cy={c.pt.y}
                              r={hitRadius}
                              fill="transparent"
                              style={{ touchAction: 'none' }}
                              onPointerDown={handlePointerDown(c.key)}
                            />

                            {/* Outer pulsing glowing touch ring */}
                            <circle
                              cx={c.pt.x}
                              cy={c.pt.y}
                              r={outerRadius}
                              fill={isSelected ? 'rgba(15, 158, 142, 0.55)' : 'rgba(15, 158, 142, 0.25)'}
                              stroke="#0F9E8E"
                              strokeWidth={strokeWidth}
                              style={{ touchAction: 'none' }}
                              onPointerDown={handlePointerDown(c.key)}
                            />

                            {/* Inner solid high-contrast draggable handle */}
                            <circle
                              cx={c.pt.x}
                              cy={c.pt.y}
                              r={innerRadius}
                              fill="#FFFFFF"
                              stroke="#0F9E8E"
                              strokeWidth={innerStrokeWidth}
                              style={{ touchAction: 'none' }}
                              onPointerDown={handlePointerDown(c.key)}
                            />

                            {/* Center precision target point */}
                            <circle
                              cx={c.pt.x}
                              cy={c.pt.y}
                              r={centerRadius}
                              fill="#0F9E8E"
                              style={{ touchAction: 'none' }}
                              onPointerDown={handlePointerDown(c.key)}
                            />

                            {/* High-visibility corner badge pill (TL, TR, BR, BL) */}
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

                  {/* FairScan Mobile Floating Loupe / Magnifier (Kaca Pembesar 2.5x) */}
                  {activeDragTarget && loupeScreenPos && (
                    <div
                      className="absolute pointer-events-none z-50 transform -translate-x-1/2 -translate-y-[120%]"
                      style={{
                        left: `${loupeScreenPos.x}px`,
                        top: `${loupeScreenPos.y}px`
                      }}
                    >
                      <div className="relative w-24 h-24 rounded-full border-4 border-emerald-500 bg-slate-900 shadow-2xl overflow-hidden ring-4 ring-black/40">
                        <canvas
                          ref={loupeCanvasRef}
                          width={96}
                          height={96}
                          className="w-full h-full block"
                        />
                        {/* Precision Crosshair (+) */}
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div className="w-full h-[1px] bg-red-500/90 absolute" />
                          <div className="h-full w-[1px] bg-red-500/90 absolute" />
                          <div className="w-3 h-3 rounded-full border border-red-500 absolute" />
                        </div>
                        <div className="absolute bottom-1 inset-x-0 text-center">
                          <span className="text-[9px] font-mono font-bold bg-black/80 text-emerald-300 px-1.5 py-0.5 rounded-full uppercase tracking-widest">
                            2.5X ZOOM
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

              {/* Instructions & Next Button */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                <div className="text-xs text-slate-500">
                  <span className="font-bold text-slate-700 block">💡 Petunjuk 4-Corner Mesh:</span>
                  Tarik 4 titik bulat hijau pada setiap sudut nota untuk meratakan orientasi foto yang miring atau terdistorsi perspektif.
                </div>

                <button
                  type="button"
                  onClick={handleApplyPerspectiveWarp}
                  disabled={isProcessing}
                  className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#0F9E8E] hover:bg-[#0C8678] text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 flex-shrink-0 text-center"
                >
                  <Crop className="w-4 h-4" />
                  <span>Ratakan &amp; Lanjut ke Auto Contrast →</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: AUTO CONTRAST & ENHANCEMENT */}
          {activeStep === 'enhance' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                
                {/* Left: Controls & Preset Buttons */}
                <div className="space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 block mb-2">Preset Filter Pembersih:</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleFilterChange('auto-contrast')}
                        className={`p-2.5 rounded-xl border text-left font-bold transition flex flex-col gap-1 ${
                          filterPreset === 'auto-contrast'
                            ? 'bg-teal-50 border-teal-500 text-teal-900 shadow-xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-teal-700">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Auto Contrast</span>
                        </div>
                        <span className="text-[10px] text-slate-500 font-normal">CamScanner dokumen bersih &amp; tajam</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleFilterChange('magic-color')}
                        className={`p-2.5 rounded-xl border text-left font-bold transition flex flex-col gap-1 ${
                          filterPreset === 'magic-color'
                            ? 'bg-blue-50 border-blue-500 text-blue-900 shadow-xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-blue-700">
                          <Sun className="w-3.5 h-3.5" />
                          <span>Magic Color</span>
                        </div>
                        <span className="text-[10px] text-slate-500 font-normal">Cap stempel &amp; tanda tangan tajam</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleFilterChange('bw')}
                        className={`p-2.5 rounded-xl border text-left font-bold transition flex flex-col gap-1 ${
                          filterPreset === 'bw'
                            ? 'bg-slate-800 border-slate-900 text-white shadow-xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span>Hitam Putih</span>
                        <span className="text-[10px] opacity-80 font-normal">Monokrom kontras tinggi</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleFilterChange('original')}
                        className={`p-2.5 rounded-xl border text-left font-bold transition flex flex-col gap-1 ${
                          filterPreset === 'original'
                            ? 'bg-amber-50 border-amber-500 text-amber-900 shadow-xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span>Foto Asli</span>
                        <span className="text-[10px] text-slate-500 font-normal">Warna natural tanpa filter</span>
                      </button>
                    </div>
                  </div>

                  {/* Manual Sliders */}
                  <div className="space-y-3 pt-3 border-t border-slate-200">
                    <div>
                      <div className="flex justify-between font-semibold text-slate-600 mb-1">
                        <span>Kecerahan (Brightness)</span>
                        <span className="font-mono">{brightness}</span>
                      </div>
                      <input
                        type="range"
                        min="-50"
                        max="50"
                        value={brightness}
                        onChange={e => {
                          const val = Number(e.target.value);
                          setBrightness(val);
                          handleFilterChange(filterPreset, val, contrast);
                        }}
                        className="w-full accent-teal-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between font-semibold text-slate-600 mb-1">
                        <span>Kontras (Contrast)</span>
                        <span className="font-mono">{contrast}</span>
                      </div>
                      <input
                        type="range"
                        min="-20"
                        max="80"
                        value={contrast}
                        onChange={e => {
                          const val = Number(e.target.value);
                          setContrast(val);
                          handleFilterChange(filterPreset, brightness, val);
                        }}
                        className="w-full accent-teal-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="pt-2 text-[11px] text-slate-500">
                    Kertas struk akan dibersihkan dari bayangan meja, dan tinta struk thermal diperjelas agar siap arsip audit.
                  </div>
                </div>

                {/* Right: Flattened & Filtered Canvas Result */}
                <div className="md:col-span-2 bg-slate-100 rounded-xl p-3 border border-slate-200 flex flex-col items-center justify-center min-h-[380px]">
                  {previewDataUrl ? (
                    <img
                      src={previewDataUrl}
                      alt="Hasil Deskew & Filter"
                      className="max-h-[440px] w-auto max-w-full rounded shadow-md border border-white"
                    />
                  ) : (
                    <div className="text-slate-400 text-xs">Memproses gambar...</div>
                  )}
                  <p className="text-[11px] text-slate-400 mt-2 font-mono">
                    Resolusi Hasil: {filteredCanvas?.width} × {filteredCanvas?.height} px
                  </p>
                </div>
              </div>

              {/* Navigation */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveStep('crop')}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition text-center"
                >
                  ← Atur Ulang Sudut (Crop)
                </button>

                <button
                  type="button"
                  onClick={handleProceedToExport}
                  disabled={isProcessing}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 text-center"
                >
                  <FileText className="w-4 h-4 text-teal-400" />
                  <span>Buat Dokumen PDF (Auto PDF) →</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: AUTO PDF PREVIEW & ATTACH */}
          {activeStep === 'export' && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-emerald-900">
                  <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <div>
                    <h4 className="font-bold text-sm">Dokumen Nota Siap Dilampirkan</h4>
                    <p className="text-[11px] text-emerald-800">
                      File <strong>{pdfFileName}</strong> (Ukuran: {pdfBlob ? (pdfBlob.size / 1024).toFixed(1) + ' KB' : '-'}) siap disimpan sebagai lampiran.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="w-full sm:w-auto px-4 py-2 bg-white border border-emerald-300 text-emerald-800 font-bold rounded-xl shadow-xs hover:bg-emerald-100 transition flex items-center justify-center gap-1.5 flex-shrink-0 text-center"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh PDF</span>
                </button>
              </div>

              {/* Native Document Layout Preview (100% Chrome Safe - No Iframe Blocking) */}
              <div className="border border-slate-200 bg-slate-100 rounded-xl p-3 sm:p-5 flex flex-col items-center justify-center min-h-[420px] overflow-auto">
                <div className="bg-white rounded-xl shadow-xl border border-slate-300 w-full max-w-[520px] p-5 sm:p-6 text-xs font-sans space-y-4">
                  {/* Simplified Header: Proyek, Tanggal, No. Petty Cash di pojok kanan atas - tulisan hitam, tanpa wrapping card */}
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
                      <span>Lampiran Bukti Nota PDF</span>
                    </span>
                    <span className="font-mono text-slate-500">{pdfFileName}</span>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveStep('enhance')}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition text-center"
                >
                  ← Koreksi Warna / Kontras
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
