import {
  computeOuterTrimMarks,
  type CutGuideStyle,
  type SheetGridLayout,
} from './layouts';

export interface RenderSheetOptions {
  cutGuides: CutGuideStyle;
  backgroundColor?: string;
}

export interface DownloadCanvasOptions {
  maxFileSizeKb?: number;
  dpi?: number;
}

/**
 * Computes progressive step-down dimensions (halving by 2x per pass) so large
 * high-resolution photos are never shrunk >2x in a single Canvas drawImage() call.
 * This avoids the bilinear/box-filter aliasing and muddiness browsers exhibit on
 * large single-pass downscales.
 */
export function computeDownscaleSteps(
  srcWidth: number,
  srcHeight: number,
  targetWidth: number,
  targetHeight: number
): Array<{ width: number; height: number }> {
  const dstW = Math.max(1, Math.round(targetWidth));
  const dstH = Math.max(1, Math.round(targetHeight));
  let curW = Math.max(1, Math.round(srcWidth));
  let curH = Math.max(1, Math.round(srcHeight));

  if (curW === dstW && curH === dstH) {
    return [];
  }

  const steps: Array<{ width: number; height: number }> = [];
  while (curW * 0.5 > dstW || curH * 0.5 > dstH) {
    const nextW = curW * 0.5 > dstW ? Math.round(curW * 0.5) : dstW;
    const nextH = curH * 0.5 > dstH ? Math.round(curH * 0.5) : dstH;
    if (nextW === curW && nextH === curH) break;
    steps.push({ width: nextW, height: nextH });
    curW = nextW;
    curH = nextH;
  }

  if (curW !== dstW || curH !== dstH) {
    steps.push({ width: dstW, height: dstH });
  }

  return steps;
}

/**
 * Downscales (or scales) a canvas using progressive 2x halving passes to preserve
 * fine detail such as hair strands, eyelashes, and eye catchlights.
 */
export function downscaleCanvasProgressive(
  source: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number
): HTMLCanvasElement {
  const steps = computeDownscaleSteps(
    source.width,
    source.height,
    targetWidth,
    targetHeight
  );
  if (steps.length === 0) return source;

  let current: HTMLCanvasElement = source;
  for (const step of steps) {
    const next = document.createElement('canvas');
    next.width = step.width;
    next.height = step.height;
    const ctx = next.getContext('2d');
    if (!ctx) throw new Error('Unable to create 2D context for image resampling');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      current,
      0,
      0,
      current.width,
      current.height,
      0,
      0,
      step.width,
      step.height
    );
    current = next;
  }

  return current;
}

/**
 * Patches (or inserts) a JFIF APP0 density header into a JPEG byte stream so print
 * software and kiosks read the exact physical DPI (e.g. 300 or 600 DPI) instead of 72 DPI.
 */
export function patchJpegDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes;
  }
  const clampedDpi = Math.max(72, Math.min(65535, Math.round(dpi)));
  const hi = (clampedDpi >> 8) & 0xff;
  const lo = clampedDpi & 0xff;

  // Check for existing JFIF APP0 segment right after SOI
  if (
    bytes.length >= 18 &&
    bytes[2] === 0xff &&
    bytes[3] === 0xe0 &&
    bytes[6] === 0x4a && // J
    bytes[7] === 0x46 && // F
    bytes[8] === 0x49 && // I
    bytes[9] === 0x46 && // F
    bytes[10] === 0x00
  ) {
    const out = new Uint8Array(bytes);
    out[13] = 1; // units = pixels per inch
    out[14] = hi;
    out[15] = lo;
    out[16] = hi;
    out[17] = lo;
    return out;
  }

  // Insert a standard 18-byte JFIF APP0 segment immediately after SOI
  const app0 = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
    0x01, 0x01, // version 1.1
    0x01, // units: dots per inch
    hi, lo, // Xdensity
    hi, lo, // Ydensity
    0x00, 0x00, // no thumbnail
  ]);

  const out = new Uint8Array(bytes.length + app0.length);
  out.set(bytes.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(bytes.subarray(2), 2 + app0.length);
  return out;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC32_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Patches (or inserts) a PNG pHYs chunk so print tools read the exact physical DPI.
 */
export function patchPngDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  // Verify 8-byte PNG signature + minimum IHDR chunk (33 bytes total)
  if (
    bytes.length < 33 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47
  ) {
    return bytes;
  }

  const ppm = Math.max(1, Math.round(dpi / 0.0254));
  const physChunk = new Uint8Array(21);
  const view = new DataView(physChunk.buffer);
  view.setUint32(0, 9); // chunk data length
  physChunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  view.setUint32(8, ppm); // X pixels per meter
  view.setUint32(12, ppm); // Y pixels per meter
  physChunk[16] = 1; // unit = meter
  view.setUint32(17, crc32(physChunk.subarray(4, 17)));

  // Scan chunks to see if pHYs already exists
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const chunkLen = new DataView(
      bytes.buffer,
      bytes.byteOffset + offset,
      4
    ).getUint32(0);
    const totalLen = 12 + chunkLen;
    if (offset + totalLen > bytes.length) break;

    if (
      bytes[offset + 4] === 0x70 &&
      bytes[offset + 5] === 0x48 &&
      bytes[offset + 6] === 0x59 &&
      bytes[offset + 7] === 0x73
    ) {
      const out = new Uint8Array(bytes.length - totalLen + physChunk.length);
      out.set(bytes.subarray(0, offset), 0);
      out.set(physChunk, offset);
      out.set(bytes.subarray(offset + totalLen), offset + physChunk.length);
      return out;
    }

    offset += totalLen;
  }

  // Insert pHYs immediately after IHDR (byte 33)
  const insertAt = 33;
  const out = new Uint8Array(bytes.length + physChunk.length);
  out.set(bytes.subarray(0, insertAt), 0);
  out.set(physChunk, insertAt);
  out.set(bytes.subarray(insertAt), insertAt + physChunk.length);
  return out;
}

/**
 * Renders the tiled passport photo print sheet onto a high-DPI offscreen canvas.
 * Pre-downscales the passport photo once with progressive 2x halving for maximum
 * sharpness, and draws cut guides strictly outside the photo rectangles so zero ink
 * ever lands on a submitted passport photo.
 */
export function renderPrintSheetCanvas(
  passportCanvas: HTMLCanvasElement,
  layout: SheetGridLayout,
  options: RenderSheetOptions
): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = layout.canvasWidthPx;
  sheet.height = layout.canvasHeightPx;

  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Unable to create 2D context for print sheet');

  const sheetBg =
    !layout.preset.isSinglePhoto && options.cutGuides === 'tinted_edge'
      ? '#e2e8f0'
      : (options.backgroundColor ?? '#ffffff');

  ctx.fillStyle = sheetBg;
  ctx.fillRect(0, 0, sheet.width, sheet.height);

  // Pre-resample once with progressive halving so every tile is razor-sharp
  const tileCanvas = downscaleCanvasProgressive(
    passportCanvas,
    layout.photoWidthPx,
    layout.photoHeightPx
  );

  ctx.imageSmoothingEnabled = false;

  for (let row = 0; row < layout.rows; row++) {
    for (let col = 0; col < layout.cols; col++) {
      const x = layout.offsetX + col * (layout.photoWidthPx + layout.gapPx);
      const y = layout.offsetY + row * (layout.photoHeightPx + layout.gapPx);
      ctx.drawImage(tileCanvas, x, y);
    }
  }

  if (
    !layout.preset.isSinglePhoto &&
    (options.cutGuides === 'trim_marks' || options.cutGuides === 'tinted_edge')
  ) {
    const marks = computeOuterTrimMarks(layout);
    ctx.save();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.9)';
    ctx.lineWidth = Math.max(1.5, (layout.dpi / 300) * 1.5);
    ctx.beginPath();
    for (const seg of marks) {
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
    }
    ctx.stroke();
    ctx.restore();
  }

  return sheet;
}

export async function downloadCanvas(
  canvas: HTMLCanvasElement,
  filename: string,
  format: 'image/jpeg' | 'image/png' = 'image/jpeg',
  options?: DownloadCanvasOptions
): Promise<void> {
  const encode = (quality?: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format, quality));

  let blob: Blob | null = null;
  if (format === 'image/jpeg' && options?.maxFileSizeKb) {
    const maxBytes = options.maxFileSizeKb * 1024;
    for (const q of [0.96, 0.92, 0.86, 0.78, 0.7, 0.62, 0.52]) {
      blob = await encode(q);
      if (blob && blob.size <= maxBytes) break;
    }
  } else {
    blob = await encode(format === 'image/jpeg' ? 0.98 : undefined);
  }
  if (!blob) throw new Error('Failed to encode image for download');

  // Embed accurate physical DPI metadata (300 or 600 DPI)
  if (options?.dpi) {
    const raw = new Uint8Array(await blob.arrayBuffer());
    const patched =
      format === 'image/jpeg'
        ? patchJpegDpi(raw, options.dpi)
        : patchPngDpi(raw, options.dpi);
    blob = new Blob([patched.buffer as ArrayBuffer], { type: format });
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
