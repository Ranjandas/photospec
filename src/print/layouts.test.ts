import { describe, expect, it } from 'vitest';
import { computeSheetGridLayout, mmToPx } from './layouts';

describe('Print Sheet 300 DPI Layout Math', () => {
  it('converts millimetres to 300 DPI pixels accurately', () => {
    // 35 mm @ 300 DPI = 413.38 -> 413 px
    expect(mmToPx(35, 300)).toBe(413);
    // 45 mm @ 300 DPI = 531.49 -> 531 px
    expect(mmToPx(45, 300)).toBe(531);
    // 6x4 inches = 152.4 x 101.6 mm -> 1800 x 1200 px
    expect(mmToPx(152.4, 300)).toBe(1800);
    expect(mmToPx(101.6, 300)).toBe(1200);
  });

  it('tiles 8 AU 35x45mm photos (4x2) onto a 6x4" sheet with safe kiosk margins', () => {
    const layout = computeSheetGridLayout('6x4', 35, 45, { dpi: 300, gapMm: 1.0 });
    expect(layout.canvasWidthPx).toBe(1800);
    expect(layout.canvasHeightPx).toBe(1200);
    expect(layout.cols).toBe(4);
    expect(layout.rows).toBe(2);
    expect(layout.totalPhotos).toBe(8);
    // Must leave at least 4.5 mm safe outer margin for Officeworks/Kmart overscan
    expect(layout.outerMarginXMm).toBeGreaterThanOrEqual(4.5);
    expect(layout.outerMarginYMm).toBeGreaterThanOrEqual(4.5);
  });

  it('supports 6 photos (3x2) on 6x4" when maxCols=3', () => {
    const layout = computeSheetGridLayout('6x4', 35, 45, {
      dpi: 300,
      gapMm: 1.0,
      maxCols: 3,
    });
    expect(layout.cols).toBe(3);
    expect(layout.rows).toBe(2);
    expect(layout.totalPhotos).toBe(6);
    expect(layout.outerMarginXMm).toBeGreaterThan(20);
  });

  it('tiles multiple photos on 5x7", 6x8", and A4', () => {
    expect(computeSheetGridLayout('5x7', 35, 45).totalPhotos).toBeGreaterThanOrEqual(8);
    expect(computeSheetGridLayout('6x8', 35, 45).totalPhotos).toBeGreaterThanOrEqual(12);
    expect(computeSheetGridLayout('a4', 35, 45).totalPhotos).toBeGreaterThanOrEqual(25);
  });

  it('produces an exact single 35x45mm digital photo with zero margins', () => {
    const layout = computeSheetGridLayout('single', 35, 45, { dpi: 300 });
    expect(layout.totalPhotos).toBe(1);
    expect(layout.canvasWidthPx).toBe(413);
    expect(layout.canvasHeightPx).toBe(531);
    expect(layout.outerMarginXMm).toBe(0);
    expect(layout.outerMarginYMm).toBe(0);
  });
});
