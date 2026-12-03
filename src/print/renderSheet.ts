import type { CutGuideStyle, SheetGridLayout } from './layouts';

export interface RenderSheetOptions {
  cutGuides: CutGuideStyle;
  backgroundColor?: string;
}

/**
 * Renders the tiled passport photo print sheet onto a 300 DPI offscreen canvas.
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

  ctx.fillStyle = options.backgroundColor ?? '#ffffff';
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

      if (!layout.preset.isSinglePhoto && options.cutGuides !== 'none') {
        drawCutGuide(ctx, x, y, layout.photoWidthPx, layout.photoHeightPx, options.cutGuides);
      }
    }
  }

  return sheet;
}

function drawCutGuide(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  style: Exclude<CutGuideStyle, 'none'>
) {
  ctx.save();
  if (style === 'hairline') {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.75)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  } else if (style === 'crop_marks') {
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.85)';
    ctx.lineWidth = 1.5;
    const len = Math.max(8, Math.round(Math.min(w, h) * 0.035));

    ctx.beginPath();
    // Top-left
    ctx.moveTo(x - 2, y);
    ctx.lineTo(x + len, y);
    ctx.moveTo(x, y - 2);
    ctx.lineTo(x, y + len);
    // Top-right
    ctx.moveTo(x + w + 2, y);
    ctx.lineTo(x + w - len, y);
    ctx.moveTo(x + w, y - 2);
    ctx.lineTo(x + w, y + len);
    // Bottom-left
    ctx.moveTo(x - 2, y + h);
    ctx.lineTo(x + len, y + h);
    ctx.moveTo(x, y + h + 2);
    ctx.lineTo(x, y + h - len);
    // Bottom-right
    ctx.moveTo(x + w + 2, y + h);
    ctx.lineTo(x + w - len, y + h);
    ctx.moveTo(x + w, y + h + 2);
    ctx.lineTo(x + w, y + h - len);
    ctx.stroke();
  }
  ctx.restore();
}

export async function downloadCanvas(
  canvas: HTMLCanvasElement,
  filename: string,
  format: 'image/jpeg' | 'image/png' = 'image/jpeg'
): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, format, format === 'image/jpeg' ? 0.96 : undefined)
  );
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
