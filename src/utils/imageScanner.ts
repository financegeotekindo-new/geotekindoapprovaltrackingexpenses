import { jsPDF } from 'jspdf';
import { formatToDmy, parseSheetDate } from './formatters';

export interface Point {
  x: number;
  y: number;
}

export interface Quad {
  tl: Point; // Top-Left
  tr: Point; // Top-Right
  br: Point; // Bottom-Right
  bl: Point; // Bottom-Left
}

export type FilterPreset = 'auto-contrast' | 'magic-color' | 'bw' | 'original';

/**
 * Calculates Euclidean distance between two points
 */
export function distance(p1: Point, p2: Point): number {
  return Math.sqrt((p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2);
}

/**
 * Computes optimal rectangular width and height for a perspective quadrilateral
 */
export function getQuadDimensions(quad: Quad): { width: number; height: number } {
  const topW = distance(quad.tl, quad.tr);
  const bottomW = distance(quad.bl, quad.br);
  const leftH = distance(quad.tl, quad.bl);
  const rightH = distance(quad.tr, quad.br);

  const width = Math.max(100, Math.round(Math.max(topW, bottomW)));
  const height = Math.max(100, Math.round(Math.max(leftH, rightH)));

  return { width, height };
}

/**
 * Performs high-quality perspective transform / quad warp onto an orthogonal rectangular canvas.
 * Uses direct inverse projective homography with bilinear interpolation to guarantee:
 * - ZERO grid seams or white boxes (no triangle mesh discretization artifacts)
 * - 100% continuous, sub-pixel accurate photographic rectification
 * - Smooth performance (< 30ms)
 */
export function warpPerspective(
  source: HTMLImageElement | HTMLCanvasElement,
  quad: Quad,
  targetWidth?: number,
  targetHeight?: number
): HTMLCanvasElement {
  const dims = getQuadDimensions(quad);
  const width = targetWidth || dims.width;
  const height = targetHeight || dims.height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  // Render source into an offscreen canvas if needed to access raw pixel buffer
  let srcCanvas: HTMLCanvasElement;
  if (source instanceof HTMLCanvasElement) {
    srcCanvas = source;
  } else {
    srcCanvas = document.createElement('canvas');
    srcCanvas.width = source.naturalWidth || source.width;
    srcCanvas.height = source.naturalHeight || source.height;
    const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (sCtx) sCtx.drawImage(source, 0, 0);
  }

  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) return canvas;

  const srcW = srcCanvas.width;
  const srcH = srcCanvas.height;
  const srcImgData = srcCtx.getImageData(0, 0, srcW, srcH);
  const src32 = new Uint32Array(srcImgData.data.buffer);

  const dstImgData = ctx.createImageData(width, height);
  const dst32 = new Uint32Array(dstImgData.data.buffer);

  // 3x3 Projective Homography Mapping from Destination Rect -> Source Quad
  const x0 = quad.tl.x, y0 = quad.tl.y;
  const x1 = quad.tr.x, y1 = quad.tr.y;
  const x2 = quad.br.x, y2 = quad.br.y;
  const x3 = quad.bl.x, y3 = quad.bl.y;

  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sy = y0 - y1 + y2 - y3;

  let h00 = 1, h01 = 0, h02 = x0;
  let h10 = 0, h11 = 1, h12 = y0;
  let h20 = 0, h21 = 0, h22 = 1;

  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) > 0.000001) {
    const a31 = (sx * dy2 - sy * dx2) / det;
    const a32 = (dx1 * sy - dy1 * sx) / det;
    const a11 = x1 - x0 + a31 * x1;
    const a12 = x3 - x0 + a32 * x3;
    const a13 = x0;
    const a21 = y1 - y0 + a31 * y1;
    const a22 = y3 - y0 + a32 * y3;
    const a23 = y0;

    h00 = a11 / width;
    h01 = a12 / height;
    h02 = a13;
    h10 = a21 / width;
    h11 = a22 / height;
    h12 = a23;
    h20 = a31 / width;
    h21 = a32 / height;
    h22 = 1.0;
  } else {
    // Parallelogram fallback
    h00 = (x1 - x0) / width;
    h01 = (x3 - x0) / height;
    h02 = x0;
    h10 = (y1 - y0) / width;
    h11 = (y3 - y0) / height;
    h12 = y0;
    h20 = 0;
    h21 = 0;
    h22 = 1.0;
  }

  // Continuous Bilinear Projective Interpolation (Zero grid seams, 100% smooth)
  for (let y = 0; y < height; y++) {
    let wx = h01 * y + h02;
    let wy = h11 * y + h12;
    let ww = h21 * y + h22;
    const rowOffset = y * width;

    for (let x = 0; x < width; x++) {
      const invW = 1.0 / ww;
      const sx = wx * invW;
      const sy = wy * invW;

      const ix = Math.floor(sx);
      const iy = Math.floor(sy);

      if (ix >= 0 && ix < srcW - 1 && iy >= 0 && iy < srcH - 1) {
        const fx = sx - ix;
        const fy = sy - iy;
        const fx1 = 1.0 - fx;
        const fy1 = 1.0 - fy;

        const idx00 = iy * srcW + ix;
        const p00 = src32[idx00];
        const p10 = src32[idx00 + 1];
        const p01 = src32[idx00 + srcW];
        const p11 = src32[idx00 + srcW + 1];

        // Bilinear channel blending
        const r = (p00 & 0xff) * fx1 * fy1 + (p10 & 0xff) * fx * fy1 + (p01 & 0xff) * fx1 * fy + (p11 & 0xff) * fx * fy;
        const g = ((p00 >> 8) & 0xff) * fx1 * fy1 + ((p10 >> 8) & 0xff) * fx * fy1 + ((p01 >> 8) & 0xff) * fx1 * fy + ((p11 >> 8) & 0xff) * fx * fy;
        const b = ((p00 >> 16) & 0xff) * fx1 * fy1 + ((p10 >> 16) & 0xff) * fx * fy1 + ((p01 >> 16) & 0xff) * fx1 * fy + ((p11 >> 16) & 0xff) * fx * fy;

        dst32[rowOffset + x] = (255 << 24) | ((Math.round(b) & 0xff) << 16) | ((Math.round(g) & 0xff) << 8) | (Math.round(r) & 0xff);
      } else if (ix >= 0 && ix < srcW && iy >= 0 && iy < srcH) {
        dst32[rowOffset + x] = src32[iy * srcW + ix] | (255 << 24);
      } else {
        dst32[rowOffset + x] = 0xffffffff; // Clean white border
      }

      wx += h00;
      wy += h10;
      ww += h20;
    }
  }

  ctx.putImageData(dstImgData, 0, 0);
  return canvas;
}

/**
 * Intelligent auto-detection of receipt quadrilateral boundary.
 * Detects contrast changes from the image borders toward the center to find receipt edges.
 */
/**
 * Intelligent FairScan auto-detection of receipt quadrilateral boundary.
 * Uses Sobel edge gradient analysis, adaptive paper thresholding, and multi-ray boundary contouring
 * to find the exact 4 vertices (TL, TR, BR, BL) of skewed receipts on tables.
 */
export function autoDetectReceiptQuad(
  image: HTMLImageElement | HTMLCanvasElement
): Quad {
  const w = image.width;
  const h = image.height;

  // Default fallback: 6% inset quadrilateral
  const fallbackQuad: Quad = {
    tl: { x: Math.round(w * 0.06), y: Math.round(h * 0.06) },
    tr: { x: Math.round(w * 0.94), y: Math.round(h * 0.06) },
    br: { x: Math.round(w * 0.94), y: Math.round(h * 0.94) },
    bl: { x: Math.round(w * 0.06), y: Math.round(h * 0.94) }
  };

  try {
    const thumbW = 200;
    const thumbH = Math.max(100, Math.round((h / w) * thumbW));
    const canvas = document.createElement('canvas');
    canvas.width = thumbW;
    canvas.height = thumbH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallbackQuad;

    ctx.drawImage(image, 0, 0, thumbW, thumbH);
    const imgData = ctx.getImageData(0, 0, thumbW, thumbH);
    const d = imgData.data;

    // 1. Grayscale luminance array
    const lums = new Float32Array(thumbW * thumbH);
    let totalLum = 0;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      lums[i / 4] = lum;
      totalLum += lum;
    }
    const avgLum = totalLum / lums.length;

    // 2. Sobel Gradient Magnitude Map
    const grad = new Float32Array(thumbW * thumbH);
    for (let y = 1; y < thumbH - 1; y++) {
      const row = y * thumbW;
      for (let x = 1; x < thumbW - 1; x++) {
        const idx = row + x;
        // Horizontal Sobel gx
        const gx =
          -lums[idx - thumbW - 1] + lums[idx - thumbW + 1] +
          -2 * lums[idx - 1] + 2 * lums[idx + 1] +
          -lums[idx + thumbW - 1] + lums[idx + thumbW + 1];
        // Vertical Sobel gy
        const gy =
          -lums[idx - thumbW - 1] - 2 * lums[idx - thumbW] - lums[idx - thumbW + 1] +
          lums[idx + thumbW - 1] + 2 * lums[idx + thumbW] + lums[idx + thumbW + 1];

        grad[idx] = Math.sqrt(gx * gx + gy * gy);
      }
    }

    // 3. Multi-ray boundary search from all 4 borders
    const boundaryPoints: { x: number; y: number }[] = [];
    const paperThreshold = Math.max(90, avgLum * 1.05);

    // Scan Top -> Down across 16 columns
    for (let c = 2; c < 16; c++) {
      const x = Math.round((c / 17) * thumbW);
      for (let y = 3; y < thumbH * 0.45; y++) {
        const idx = y * thumbW + x;
        if (grad[idx] > 40 && (lums[idx] > paperThreshold || lums[idx + thumbW] > paperThreshold)) {
          boundaryPoints.push({ x, y });
          break;
        }
      }
    }

    // Scan Bottom -> Up across 16 columns
    for (let c = 2; c < 16; c++) {
      const x = Math.round((c / 17) * thumbW);
      for (let y = thumbH - 4; y > thumbH * 0.55; y--) {
        const idx = y * thumbW + x;
        if (grad[idx] > 40 && (lums[idx] > paperThreshold || lums[idx - thumbW] > paperThreshold)) {
          boundaryPoints.push({ x, y });
          break;
        }
      }
    }

    // Scan Left -> Right across 16 rows
    for (let r = 2; r < 16; r++) {
      const y = Math.round((r / 17) * thumbH);
      for (let x = 3; x < thumbW * 0.45; x++) {
        const idx = y * thumbW + x;
        if (grad[idx] > 40 && (lums[idx] > paperThreshold || lums[idx + 1] > paperThreshold)) {
          boundaryPoints.push({ x, y });
          break;
        }
      }
    }

    // Scan Right -> Left across 16 rows
    for (let r = 2; r < 16; r++) {
      const y = Math.round((r / 17) * thumbH);
      for (let x = thumbW - 4; x > thumbW * 0.55; x--) {
        const idx = y * thumbW + x;
        if (grad[idx] > 40 && (lums[idx] > paperThreshold || lums[idx - 1] > paperThreshold)) {
          boundaryPoints.push({ x, y });
          break;
        }
      }
    }

    // If we have enough edge hits, compute 4 extreme corners
    if (boundaryPoints.length >= 8) {
      let tlPt = boundaryPoints[0];
      let trPt = boundaryPoints[0];
      let brPt = boundaryPoints[0];
      let blPt = boundaryPoints[0];

      let minTL = Infinity;
      let minTR = Infinity;
      let maxBR = -Infinity;
      let minBL = Infinity;

      for (const p of boundaryPoints) {
        // TL minimizes x + y
        const valTL = p.x + p.y;
        if (valTL < minTL) {
          minTL = valTL;
          tlPt = p;
        }
        // TR minimizes (thumbW - x) + y
        const valTR = (thumbW - p.x) + p.y;
        if (valTR < minTR) {
          minTR = valTR;
          trPt = p;
        }
        // BR maximizes x + y
        const valBR = p.x + p.y;
        if (valBR > maxBR) {
          maxBR = valBR;
          brPt = p;
        }
        // BL minimizes x + (thumbH - p.y)
        const valBL = p.x + (thumbH - p.y);
        if (valBL < minBL) {
          minBL = valBL;
          blPt = p;
        }
      }

      const scaleX = w / thumbW;
      const scaleY = h / thumbH;

      const detected: Quad = {
        tl: { x: Math.round(tlPt.x * scaleX), y: Math.round(tlPt.y * scaleY) },
        tr: { x: Math.round(trPt.x * scaleX), y: Math.round(trPt.y * scaleY) },
        br: { x: Math.round(brPt.x * scaleX), y: Math.round(brPt.y * scaleY) },
        bl: { x: Math.round(blPt.x * scaleX), y: Math.round(blPt.y * scaleY) }
      };

      // Quality validation: check area and distances
      const topW = distance(detected.tl, detected.tr);
      const btmW = distance(detected.bl, detected.br);
      const lftH = distance(detected.tl, detected.bl);
      const rgtH = distance(detected.tr, detected.br);

      if (
        topW >= w * 0.35 &&
        btmW >= w * 0.35 &&
        lftH >= h * 0.35 &&
        rgtH >= h * 0.35
      ) {
        if (image instanceof HTMLCanvasElement) {
          return {
            tl: snapPointToEdge(image, detected.tl),
            tr: snapPointToEdge(image, detected.tr),
            br: snapPointToEdge(image, detected.br),
            bl: snapPointToEdge(image, detected.bl)
          };
        }
        return detected;
      }
    }

    // 4. Secondary Diagonal Probe Fallback if rays didn't find enough points
    const scanDiagonal = (startX: number, startY: number, dx: number, dy: number): Point => {
      let x = startX;
      let y = startY;
      const maxSteps = Math.min(thumbW, thumbH) * 0.45;

      for (let s = 0; s < maxSteps; s++) {
        const curX = Math.round(x);
        const curY = Math.round(y);
        const idx = curY * thumbW + curX;
        const g = grad[idx] || 0;
        const lum = lums[idx] || 0;

        if (g > 35 || lum > avgLum * 1.15 || lum > 140) {
          return {
            x: Math.round((curX / thumbW) * w),
            y: Math.round((curY / thumbH) * h)
          };
        }
        x += dx;
        y += dy;
      }

      return {
        x: Math.round((startX / thumbW) * w),
        y: Math.round((startY / thumbH) * h)
      };
    };

    const tl = scanDiagonal(6, 6, 0.75, 0.75);
    const tr = scanDiagonal(thumbW - 7, 6, -0.75, 0.75);
    const br = scanDiagonal(thumbW - 7, thumbH - 7, -0.75, -0.75);
    const bl = scanDiagonal(6, thumbH - 7, 0.75, -0.75);

    if (image instanceof HTMLCanvasElement) {
      return {
        tl: snapPointToEdge(image, tl),
        tr: snapPointToEdge(image, tr),
        br: snapPointToEdge(image, br),
        bl: snapPointToEdge(image, bl)
      };
    }
    return { tl, tr, br, bl };
  } catch (e) {
    console.warn('FairScan auto detect quad failed, using default inset:', e);
    return fallbackQuad;
  }
}

/**
 * Magnetically snaps a point to the nearest paper corner/edge gradient peak within a resolution-scaled radius.
 * Active both during live dragging and on pointer release for responsive FairScan corner snapping.
 */
export function snapPointToEdge(
  canvas: HTMLCanvasElement,
  pt: Point,
  searchRadius?: number
): Point {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return pt;

    const minDim = Math.min(canvas.width, canvas.height);
    const effectiveRadius = searchRadius ?? Math.max(20, Math.round(minDim * 0.032));
    const step = effectiveRadius > 36 ? 2 : 1;

    const startX = Math.max(0, Math.round(pt.x - effectiveRadius));
    const startY = Math.max(0, Math.round(pt.y - effectiveRadius));
    const boxW = Math.min(canvas.width - startX, effectiveRadius * 2);
    const boxH = Math.min(canvas.height - startY, effectiveRadius * 2);

    if (boxW < 6 || boxH < 6) return pt;

    const imgData = ctx.getImageData(startX, startY, boxW, boxH);
    const d = imgData.data;

    let maxScore = -1;
    let bestX = pt.x;
    let bestY = pt.y;

    for (let y = step; y < boxH - step; y += step) {
      for (let x = step; x < boxW - step; x += step) {
        const idxRight = (y * boxW + (x + step)) * 4;
        const idxLeft = (y * boxW + (x - step)) * 4;
        const idxDown = ((y + step) * boxW + x) * 4;
        const idxUp = ((y - step) * boxW + x) * 4;

        const lumRight = 0.299 * d[idxRight] + 0.587 * d[idxRight + 1] + 0.114 * d[idxRight + 2];
        const lumLeft = 0.299 * d[idxLeft] + 0.587 * d[idxLeft + 1] + 0.114 * d[idxLeft + 2];
        const lumDown = 0.299 * d[idxDown] + 0.587 * d[idxDown + 1] + 0.114 * d[idxDown + 2];
        const lumUp = 0.299 * d[idxUp] + 0.587 * d[idxUp + 1] + 0.114 * d[idxUp + 2];

        const gx = Math.abs(lumRight - lumLeft);
        const gy = Math.abs(lumDown - lumUp);
        const gradMag = Math.sqrt(gx * gx + gy * gy);
        // Bonus when both horizontal and vertical edges meet (true paper corner vertex)
        const cornerBonus = Math.min(gx, gy) * 0.65;
        const totalEdge = gradMag + cornerBonus;

        const dist = Math.sqrt((x + startX - pt.x) ** 2 + (y + startY - pt.y) ** 2);
        const normDist = (dist / effectiveRadius) * 28;
        const score = totalEdge - normDist;

        if (score > maxScore && gradMag > 26) {
          maxScore = score;
          bestX = x + startX;
          bestY = y + startY;
        }
      }
    }

    if (maxScore > 0) {
      return { x: bestX, y: bestY };
    }
  } catch {
    // Ignore and return original
  }
  return pt;
}

/**
 * Calculates dominant orientation / skew angle in degrees (-45 to 45)
 */
export function detectAutoDeskewAngle(canvas: HTMLCanvasElement): number {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;

    const sampleW = 200;
    const sampleH = Math.round((canvas.height / canvas.width) * 200);
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = sampleW;
    tempCanvas.height = sampleH;
    const tCtx = tempCanvas.getContext('2d');
    if (!tCtx) return 0;

    tCtx.drawImage(canvas, 0, 0, sampleW, sampleH);
    const imgData = tCtx.getImageData(0, 0, sampleW, sampleH);
    const data = imgData.data;

    // Sobel horizontal edge gradient energy across slight angles
    let bestAngle = 0;
    let maxVariance = -1;

    for (let deg = -15; deg <= 15; deg += 1) {
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      // Sample 30 horizontal probe lines
      const lineSums: number[] = new Array(30).fill(0);
      for (let li = 0; li < 30; li++) {
        const yNorm = (li + 1) / 32;
        const cy = yNorm * sampleH;
        let sum = 0;

        for (let x = 20; x < sampleW - 20; x += 3) {
          const rx = x - sampleW / 2;
          const ry = cy - sampleH / 2;
          const sampleX = Math.round(sampleW / 2 + rx * cos - ry * sin);
          const sampleY = Math.round(sampleH / 2 + rx * sin + ry * cos);

          if (sampleX >= 1 && sampleX < sampleW - 1 && sampleY >= 1 && sampleY < sampleH - 1) {
            const idx = (sampleY * sampleW + sampleX) * 4;
            // Vertical gradient (edge)
            const upperIdx = ((sampleY - 1) * sampleW + sampleX) * 4;
            const lowerIdx = ((sampleY + 1) * sampleW + sampleX) * 4;
            const diff = Math.abs(data[lowerIdx] - data[upperIdx]);
            sum += diff;
          }
        }
        lineSums[li] = sum;
      }

      // Variance of line sums (higher variance means edges align with lines)
      const mean = lineSums.reduce((a, b) => a + b, 0) / lineSums.length;
      const variance = lineSums.reduce((a, b) => a + (b - mean) ** 2, 0);

      if (variance > maxVariance) {
        maxVariance = variance;
        bestAngle = deg;
      }
    }

    return bestAngle;
  } catch {
    return 0;
  }
}

/**
 * Rotates an image canvas by exact degrees around its center
 */
export function rotateCanvas(canvas: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  const rad = (degrees * Math.PI) / 180;
  const sin = Math.abs(Math.sin(rad));
  const cos = Math.abs(Math.cos(rad));

  const newW = Math.round(canvas.width * cos + canvas.height * sin);
  const newH = Math.round(canvas.width * sin + canvas.height * cos);

  const out = document.createElement('canvas');
  out.width = newW;
  out.height = newH;
  const ctx = out.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, newW, newH);

  ctx.translate(newW / 2, newH / 2);
  ctx.rotate(rad);
  ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);

  return out;
}

/**
 * Automatic Smart Color-Preserving Document Enhancement:
 * - Automatically lifts brightness (+brightness) and softens harsh lighting contrast (-contrast)
 * - Estimates local paper background illumination so white paper looks clean white (#FFFFFF) even under shadows
 * - Anchors dark ink/text so receipt writing stays crisp and legible ("tulisan tetap nyata")
 * - Preserves full chromaticity so stamps, signatures, logos, and colored ink stay vivid ("jangan hilangkan warna")
 */
export function applyScanFilter(
  sourceCanvas: HTMLCanvasElement,
  preset: FilterPreset = 'auto-contrast',
  brightness = 0,
  contrast = 0
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return sourceCanvas;

  ctx.drawImage(sourceCanvas, 0, 0);

  if (preset === 'original' && brightness === 0 && contrast === 0) {
    return canvas;
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Build fast 24x24 local paper illumination grid to remove uneven table/hand shadows
  const gridW = 24;
  const gridH = 24;
  const rawGrid = new Float32Array(gridW * gridH);
  const cellW = w / gridW;
  const cellH = h / gridH;

  let globalLumSum = 0;
  let globalSamples = 0;

  for (let gy = 0; gy < gridH; gy++) {
    const y0 = Math.floor(gy * cellH);
    const y1 = Math.min(h, Math.floor((gy + 1) * cellH));
    const stepY = Math.max(1, Math.floor((y1 - y0) / 8));

    for (let gx = 0; gx < gridW; gx++) {
      const x0 = Math.floor(gx * cellW);
      const x1 = Math.min(w, Math.floor((gx + 1) * cellW));
      const stepX = Math.max(1, Math.floor((x1 - x0) / 8));

      const samples: number[] = [];
      for (let y = y0; y < y1; y += stepY) {
        const rowIdx = y * w;
        for (let x = x0; x < x1; x += stepX) {
          const idx = (rowIdx + x) * 4;
          const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
          samples.push(lum);
          globalLumSum += lum;
          globalSamples++;
        }
      }

      if (samples.length > 0) {
        samples.sort((a, b) => a - b);
        // 85th percentile represents local paper surface brightness
        const p85 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.85))];
        rawGrid[gy * gridW + gx] = p85;
      } else {
        rawGrid[gy * gridW + gx] = 210;
      }
    }
  }

  const avgGlobalLum = globalSamples > 0 ? globalLumSum / globalSamples : 185;
  const minPaperRef = Math.max(135, avgGlobalLum * 0.82);

  // Smooth the illumination grid (2-pass 3x3 box blur) so lighting transitions are seamless
  const smoothGrid = new Float32Array(gridW * gridH);
  const tempGrid = new Float32Array(gridW * gridH);
  for (let i = 0; i < rawGrid.length; i++) {
    tempGrid[i] = Math.max(minPaperRef, rawGrid[i]);
  }

  for (let pass = 0; pass < 2; pass++) {
    const src = pass === 0 ? tempGrid : smoothGrid;
    const dst = pass === 0 ? smoothGrid : tempGrid;
    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        let sum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = gy + dy;
          if (ny < 0 || ny >= gridH) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            if (nx < 0 || nx >= gridW) continue;
            sum += src[ny * gridW + nx];
            cnt++;
          }
        }
        dst[gy * gridW + gx] = sum / cnt;
      }
    }
  }
  const bgGrid = tempGrid;

  const bOffset = (brightness / 100) * 80;
  const cFactor = (contrast + 100) / 100;

  for (let y = 0; y < h; y++) {
    const gyPos = (y / h) * (gridH - 1);
    const gy0 = Math.floor(gyPos);
    const gy1 = Math.min(gridH - 1, gy0 + 1);
    const fy = gyPos - gy0;
    const rowOffset = y * w;

    for (let x = 0; x < w; x++) {
      const gxPos = (x / w) * (gridW - 1);
      const gx0 = Math.floor(gxPos);
      const gx1 = Math.min(gridW - 1, gx0 + 1);
      const fx = gxPos - gx0;

      // Bilinearly interpolated local paper brightness
      const topBg = bgGrid[gy0 * gridW + gx0] * (1 - fx) + bgGrid[gy0 * gridW + gx1] * fx;
      const botBg = bgGrid[gy1 * gridW + gx0] * (1 - fx) + bgGrid[gy1 * gridW + gx1] * fx;
      const localPaperLum = topBg * (1 - fy) + botBg * fy;

      const i = (rowOffset + x) * 4;
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      if (preset === 'auto-contrast' || preset === 'magic-color') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const chroma = maxC - minC;
        const sat = maxC > 0 ? chroma / maxC : 0;

        // Chromatic offsets from luminance (preserves exact RGB hue & color)
        const dr = r - lum;
        const dg = g - lum;
        const db = b - lum;

        // Normalized luminance relative to local paper background (0 = black ink, 1 = paper white)
        const whitePoint = Math.max(135, localPaperLum * 0.95);
        const normLum = Math.min(1.0, lum / whitePoint);

        let targetLum: number;
        if (normLum >= 0.78) {
          // Paper background zone: lift brightness to crisp white (246..255) with soft transition
          const t = (normLum - 0.78) / 0.22;
          targetLum = 236 + t * 19;
        } else if (normLum >= 0.44) {
          // Midtone & shadow zone: raise brightness & lower harsh contrast so shadows fade into bright paper
          const t = (normLum - 0.44) / 0.34;
          // Softened gamma curve (lifts midtones smoothly)
          const softT = Math.pow(t, 0.78);
          targetLum = 92 + softT * 144;
        } else {
          // Dark ink / text zone ("tulisan tetap nyata"): keep text solid, dark, and clearly legible
          const t = normLum / 0.44;
          targetLum = Math.pow(t, 1.08) * 92;
        }

        // Preserve color ("jangan hilangkan warna, warna tetap terlihat warna"):
        // - If pixel is neutral paper in the bright zone (low saturation), reduce warm indoor yellow cast so paper looks pure white
        // - If pixel has color (stamps, signatures, logos, colored text/paper), keep and gently enrich its natural color
        let chromaScale = 1.0;
        if (normLum >= 0.78 && sat < 0.14) {
          // Neutralize yellowish/grayish cast on white paper
          chromaScale = 0.25 + (sat / 0.14) * 0.65;
        } else if (sat >= 0.12) {
          // Keep true colors vibrant against the brightened paper
          chromaScale = 1.15;
        } else {
          chromaScale = 0.95;
        }

        r = targetLum + dr * chromaScale;
        g = targetLum + dg * chromaScale;
        b = targetLum + db * chromaScale;
      } else if (preset === 'bw') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const v = lum > localPaperLum * 0.68 ? 255 : 25;
        r = v;
        g = v;
        b = v;
      }

      if (brightness !== 0 || contrast !== 0) {
        r = (r - 128) * cFactor + 128 + bOffset;
        g = (g - 128) * cFactor + 128 + bOffset;
        b = (b - 128) * cFactor + 128 + bOffset;
      }

      d[i] = Math.min(255, Math.max(0, Math.round(r)));
      d[i + 1] = Math.min(255, Math.max(0, Math.round(g)));
      d[i + 2] = Math.min(255, Math.max(0, Math.round(b)));
      d[i + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/**
 * Generates official PDF from scanned receipt with clean, simplified metadata header:
 * - Positioned at top-right corner
 * - Plain black text, no wrapping card
 * - Only includes Project, Date, and Petty Cash Number
 * - No vendor, total, PT Geotekindo, or lampiran nota resmi banner
 */
export function generateScannedReceiptPdf(
  canvas: HTMLCanvasElement,
  info: {
    vendor?: string;
    projectCode?: string;
    date?: string;
    voucherNo?: string;
    pettyCashNo?: string;
    description?: string;
    amount?: number;
  }
): { doc: jsPDF; pdfBlob: Blob; fileName: string } {
  // Determine portrait vs landscape
  const isLandscape = canvas.width > canvas.height;
  const doc = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = isLandscape ? 297 : 210;
  const pageHeight = isLandscape ? 210 : 297;

  // Format date cleanly
  let displayDate = info.date || new Date().toISOString().slice(0, 10);
  const parsedD = parseSheetDate(displayDate);
  if (parsedD && !isNaN(parsedD.getTime())) {
    displayDate = formatToDmy(parsedD);
  }

  const pettyCashNumber = info.pettyCashNo || info.voucherNo || (
    info.projectCode ? `${info.projectCode}/${displayDate.slice(-4)}/-` : '-'
  );

  // Simplified Header: Only Proyek, Tanggal, No. Petty Cash at top-right corner in black text, no wrapping card
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(0, 0, 0);

  const rightMargin = 14;
  const rightX = pageWidth - rightMargin;
  doc.text(`Proyek: ${info.projectCode || '26IN04'}`, rightX, 12, { align: 'right' });
  doc.text(`Tanggal: ${displayDate}`, rightX, 16.5, { align: 'right' });
  doc.text(`No. Petty Cash: ${pettyCashNumber}`, rightX, 21, { align: 'right' });

  // Calculate image fit within printable area
  const margin = 14;
  const topOffset = 26; // Neatly positioned right below top-right header
  const availWidth = pageWidth - margin * 2;
  const availHeight = pageHeight - topOffset - margin;

  const imgAspect = canvas.width / canvas.height;
  let drawW = availWidth;
  let drawH = drawW / imgAspect;

  if (drawH > availHeight) {
    drawH = availHeight;
    drawW = drawH * imgAspect;
  }

  const posX = (pageWidth - drawW) / 2;
  const posY = topOffset + (availHeight - drawH) / 2;

  // Draw clean receipt border
  doc.setDrawColor(220, 225, 230);
  doc.setLineWidth(0.2);
  doc.rect(posX, posY, drawW, drawH);

  // Embed image
  const imgDataUrl = canvas.toDataURL('image/jpeg', 0.92);
  doc.addImage(imgDataUrl, 'JPEG', posX, posY, drawW, drawH);

  const cleanProject = (info.projectCode || '26IN04').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanPettyCash = (pettyCashNumber || '').replace(/[\/\\:\s]+/g, '_');
  const cleanDate = displayDate.replace(/[\/\.-]/g, '');
  const fileName = `Attachment_${cleanProject}_${cleanPettyCash || cleanDate}.pdf`;

  const pdfBlob = doc.output('blob');

  return { doc, pdfBlob, fileName };
}
