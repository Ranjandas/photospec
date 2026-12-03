export type PrintSheetId = '6x4' | '5x7' | '6x8' | 'a4' | 'single';
export type CutGuideStyle = 'crop_marks' | 'hairline' | 'none';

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
