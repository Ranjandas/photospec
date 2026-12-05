import { describe, expect, it } from 'vitest';
import { computeOuterTrimMarks, computeSheetGridLayout, mmToPx } from './layouts';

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

  it('places all outer trim marks strictly outside the photo grid on 6x4"', () => {
    const layout = computeSheetGridLayout('6x4', 35, 45, { dpi: 300, gapMm: 1.0 });
    const marks = computeOuterTrimMarks(layout);
    expect(marks.length).toBeGreaterThan(0);

    const gridRight =
      layout.offsetX + layout.cols * layout.photoWidthPx + (layout.cols - 1) * layout.gapPx;
    const gridBottom =
      layout.offsetY + layout.rows * layout.photoHeightPx + (layout.rows - 1) * layout.gapPx;

    for (const seg of marks) {
      const isVertical = seg.x1 === seg.x2;
      const isHorizontal = seg.y1 === seg.y2;
      expect(isVertical || isHorizontal).toBe(true);

      if (isVertical) {
        const minY = Math.min(seg.y1, seg.y2);
        const maxY = Math.max(seg.y1, seg.y2);
        expect(maxY < layout.offsetY || minY > gridBottom).toBe(true);
      } else {
        const minX = Math.min(seg.x1, seg.x2);
        const maxX = Math.max(seg.x1, seg.x2);
        expect(maxX < layout.offsetX || minX > gridRight).toBe(true);
      }
    }
  });

  it('deduplicates shared cut edges when gapMm is 0', () => {
    const layout = computeSheetGridLayout('6x4', 35, 45, { dpi: 300, gapMm: 0 });
    const marks = computeOuterTrimMarks(layout);
    // 4 cols -> 5 unique X lines (top+bottom = 10), 2 rows -> 3 unique Y lines (left+right = 6)
    expect(marks.length).toBe(16);
  });

  it('produces zero trim marks for single digital photo export', () => {
    const layout = computeSheetGridLayout('single', 35, 45, { dpi: 300 });
    expect(computeOuterTrimMarks(layout)).toEqual([]);
  });
});
