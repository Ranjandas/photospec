export type PrintSheetId = '6x4' | '5x7' | '6x8' | 'a4' | 'single';
export type CutGuideStyle = 'trim_marks' | 'tinted_edge' | 'none';

export interface TrimMarkSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PrintSheetPreset {
  id: PrintSheetId;
  label: string;
  subtitle: string;
  widthMm: number;
  heightMm: number;
  /** Minimum outer safety margin (mm) to protect against kiosk overscan cropping */
  safeMarginMm: number;
  isSinglePhoto?: boolean;
}

export interface SheetGridLayout {
  preset: PrintSheetPreset;
  dpi: number;
  canvasWidthPx: number;
  canvasHeightPx: number;
  photoWidthMm: number;
  photoHeightMm: number;
  photoWidthPx: number;
  photoHeightPx: number;
  gapMm: number;
  gapPx: number;
  cols: number;
  rows: number;
  totalPhotos: number;
  offsetX: number;
  offsetY: number;
  outerMarginXMm: number;
  outerMarginYMm: number;
}

export const PRINT_SHEET_PRESETS: PrintSheetPreset[] = [
  {
    id: '6x4',
    label: '6×4" Standard Print',
    subtitle: 'Most popular at Officeworks, Kmart & Big W (~$0.15)',
    widthMm: 152.4,
    heightMm: 101.6,
    safeMarginMm: 4.5,
  },
  {
    id: '5x7',
    label: '5×7" Enlargement',
    subtitle: '127 × 178 mm kiosk print',
    widthMm: 177.8,
    heightMm: 127.0,
    safeMarginMm: 5.0,
  },
  {
    id: '6x8',
    label: '6×8" Large Print',
    subtitle: '152 × 203 mm kiosk print',
    widthMm: 203.2,
    heightMm: 152.4,
    safeMarginMm: 5.0,
  },
  {
    id: 'a4',
    label: 'A4 Sheet',
    subtitle: '210 × 297 mm full sheet',
    widthMm: 210.0,
    heightMm: 297.0,
    safeMarginMm: 8.0,
  },
  {
    id: 'single',
    label: 'Single Digital Photo',
    subtitle: 'Exact 35×45 mm frame for online applications',
    widthMm: 35.0,
    heightMm: 45.0,
    safeMarginMm: 0,
    isSinglePhoto: true,
  },
];

export function mmToPx(mm: number, dpi: number): number {
  return Math.round((mm / 25.4) * dpi);
}

export function getPrintSheetPreset(id: PrintSheetId): PrintSheetPreset {
  return PRINT_SHEET_PRESETS.find((p) => p.id === id) ?? PRINT_SHEET_PRESETS[0];
}

/**
 * Computes exact pixel placement for tiling passport photos onto a physical print sheet.
 * Respects `safeMarginMm` so photo kiosk overscan (2–3% edge crop) never clips any photo.
 */
export function computeSheetGridLayout(
  presetId: PrintSheetId,
  photoWidthMm: number,
  photoHeightMm: number,
  options: {
    dpi?: number;
    gapMm?: number;
    maxCols?: number;
  } = {}
): SheetGridLayout {
  const preset = getPrintSheetPreset(presetId);
  const dpi = options.dpi ?? 300;
  const gapMm = preset.isSinglePhoto ? 0 : (options.gapMm ?? 1.0);

  if (preset.isSinglePhoto) {
    const photoWidthPx = mmToPx(photoWidthMm, dpi);
    const photoHeightPx = mmToPx(photoHeightMm, dpi);
    return {
      preset: {
        ...preset,
        widthMm: photoWidthMm,
        heightMm: photoHeightMm,
      },
      dpi,
      canvasWidthPx: photoWidthPx,
      canvasHeightPx: photoHeightPx,
      photoWidthMm,
      photoHeightMm,
      photoWidthPx,
      photoHeightPx,
      gapMm: 0,
      gapPx: 0,
      cols: 1,
      rows: 1,
      totalPhotos: 1,
      offsetX: 0,
      offsetY: 0,
      outerMarginXMm: 0,
      outerMarginYMm: 0,
    };
  }

  const usableW = Math.max(photoWidthMm, preset.widthMm - preset.safeMarginMm * 2);
  const usableH = Math.max(photoHeightMm, preset.heightMm - preset.safeMarginMm * 2);

  let cols = Math.max(1, Math.floor((usableW + gapMm) / (photoWidthMm + gapMm)));
  if (options.maxCols && options.maxCols > 0) {
    cols = Math.min(cols, options.maxCols);
  }
  const rows = Math.max(1, Math.floor((usableH + gapMm) / (photoHeightMm + gapMm)));

  const canvasWidthPx = mmToPx(preset.widthMm, dpi);
  const canvasHeightPx = mmToPx(preset.heightMm, dpi);
  const photoWidthPx = mmToPx(photoWidthMm, dpi);
  const photoHeightPx = mmToPx(photoHeightMm, dpi);
  const gapPx = mmToPx(gapMm, dpi);

  const gridWidthPx = cols * photoWidthPx + (cols - 1) * gapPx;
  const gridHeightPx = rows * photoHeightPx + (rows - 1) * gapPx;

  const offsetX = Math.round((canvasWidthPx - gridWidthPx) / 2);
  const offsetY = Math.round((canvasHeightPx - gridHeightPx) / 2);

  const gridWidthMm = cols * photoWidthMm + (cols - 1) * gapMm;
  const gridHeightMm = rows * photoHeightMm + (rows - 1) * gapMm;

  return {
    preset,
    dpi,
    canvasWidthPx,
    canvasHeightPx,
    photoWidthMm,
    photoHeightMm,
    photoWidthPx,
    photoHeightPx,
    gapMm,
    gapPx,
    cols,
    rows,
    totalPhotos: cols * rows,
    offsetX,
    offsetY,
    outerMarginXMm: (preset.widthMm - gridWidthMm) / 2,
    outerMarginYMm: (preset.heightMm - gridHeightMm) / 2,
  };
}

/**
 * Computes prepress trim-mark line segments strictly inside the outer waste margins
 * of the sheet so zero ink ever touches or enters any passport photo.
 */
export function computeOuterTrimMarks(layout: SheetGridLayout): TrimMarkSegment[] {
  if (layout.preset.isSinglePhoto) return [];

  const gridWidthPx =
    layout.cols * layout.photoWidthPx + (layout.cols - 1) * layout.gapPx;
  const gridHeightPx =
    layout.rows * layout.photoHeightPx + (layout.rows - 1) * layout.gapPx;
  const gridRight = layout.offsetX + gridWidthPx;
  const gridBottom = layout.offsetY + gridHeightPx;

  const rightMargin = layout.canvasWidthPx - gridRight;
  const bottomMargin = layout.canvasHeightPx - gridBottom;
  const minMargin = Math.min(layout.offsetX, layout.offsetY, rightMargin, bottomMargin);

  const standoffPx = Math.min(
    mmToPx(1.5, layout.dpi),
    Math.floor(minMargin * 0.45)
  );
  const edgeInsetPx = Math.min(
    mmToPx(0.8, layout.dpi),
    Math.floor(minMargin * 0.15)
  );

  const xSet = new Set<number>();
  for (let col = 0; col < layout.cols; col++) {
    const left = layout.offsetX + col * (layout.photoWidthPx + layout.gapPx);
    xSet.add(left);
    xSet.add(left + layout.photoWidthPx);
  }

  const ySet = new Set<number>();
  for (let row = 0; row < layout.rows; row++) {
    const top = layout.offsetY + row * (layout.photoHeightPx + layout.gapPx);
    ySet.add(top);
    ySet.add(top + layout.photoHeightPx);
  }

  const segments: TrimMarkSegment[] = [];

  for (const cx of xSet) {
    const topEnd = layout.offsetY - standoffPx;
    if (topEnd > edgeInsetPx + 2) {
      segments.push({ x1: cx, y1: edgeInsetPx, x2: cx, y2: topEnd });
    }
    const bottomStart = gridBottom + standoffPx;
    const bottomEnd = layout.canvasHeightPx - edgeInsetPx;
    if (bottomEnd > bottomStart + 2) {
      segments.push({ x1: cx, y1: bottomStart, x2: cx, y2: bottomEnd });
    }
  }

  for (const cy of ySet) {
    const leftEnd = layout.offsetX - standoffPx;
    if (leftEnd > edgeInsetPx + 2) {
      segments.push({ x1: edgeInsetPx, y1: cy, x2: leftEnd, y2: cy });
    }
    const rightStart = gridRight + standoffPx;
    const rightEnd = layout.canvasWidthPx - edgeInsetPx;
    if (rightEnd > rightStart + 2) {
      segments.push({ x1: rightStart, y1: cy, x2: rightEnd, y2: cy });
    }
  }

  return segments;
}
