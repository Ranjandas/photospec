import {
  computeOuterTrimMarks,
  type CutGuideStyle,
  type SheetGridLayout,
} from './layouts';

export interface RenderSheetOptions {
  cutGuides: CutGuideStyle;
  backgroundColor?: string;
}

/**
 * Renders the tiled passport photo print sheet onto a 300 DPI offscreen canvas.
 * Cut guides are always drawn strictly outside the photo rectangles so zero ink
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

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  for (let row = 0; row < layout.rows; row++) {
    for (let col = 0; col < layout.cols; col++) {
      const x = layout.offsetX + col * (layout.photoWidthPx + layout.gapPx);
      const y = layout.offsetY + row * (layout.photoHeightPx + layout.gapPx);

      ctx.drawImage(
        passportCanvas,
        0,
        0,
        passportCanvas.width,
        passportCanvas.height,
        x,
        y,
        layout.photoWidthPx,
        layout.photoHeightPx
      );
    }
  }

  if (
    !layout.preset.isSinglePhoto &&
    (options.cutGuides === 'trim_marks' || options.cutGuides === 'tinted_edge')
  ) {
    const marks = computeOuterTrimMarks(layout);
    ctx.save();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.9)';
    ctx.lineWidth = 1.5;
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
  maxFileSizeKb?: number
): Promise<void> {
  const encode = (quality?: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format, quality));

  let blob: Blob | null = null;
  if (format === 'image/jpeg' && maxFileSizeKb) {
    const maxBytes = maxFileSizeKb * 1024;
    for (const q of [0.94, 0.88, 0.8, 0.72, 0.62, 0.52]) {
      blob = await encode(q);
      if (blob && blob.size <= maxBytes) break;
    }
  } else {
    blob = await encode(format === 'image/jpeg' ? 0.96 : undefined);
  }
  if (!blob) throw new Error('Failed to encode image for download');

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
