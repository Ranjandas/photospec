import { describe, expect, it } from 'vitest';
import { computeSheetGridLayout } from './layouts';
import {
  computeDownscaleSteps,
  patchJpegDpi,
  patchPngDpi,
} from './renderSheet';

describe('Print Sheet High-Quality Resampling & DPI Metadata', () => {
  it('computes progressive 2x halving steps for large downscales', () => {
    const steps = computeDownscaleSteps(2800, 3600, 413, 531);
    expect(steps).toEqual([
      { width: 1400, height: 1800 },
      { width: 700, height: 900 },
      { width: 413, height: 531 },
    ]);
  });

  it('uses a single step when shrink ratio is <= 2x and empty steps for 1:1', () => {
    expect(computeDownscaleSteps(800, 1000, 413, 531)).toEqual([
      { width: 413, height: 531 },
    ]);
    expect(computeDownscaleSteps(827, 1063, 827, 1063)).toEqual([]);
  });

  it('computes 600 DPI 6x4" layout with 4x more pixels per photo', () => {
    const layout = computeSheetGridLayout('6x4', 35, 45, { dpi: 600, gapMm: 1.0 });
    expect(layout.canvasWidthPx).toBe(3600);
    expect(layout.canvasHeightPx).toBe(2400);
    expect(layout.photoWidthPx).toBe(827);
    expect(layout.photoHeightPx).toBe(1063);
    expect(layout.totalPhotos).toBe(8);
  });

  it('patches an existing JFIF APP0 segment with the target DPI', () => {
    const fakeJpeg = new Uint8Array([
      0xff, 0xd8, // SOI
      0xff, 0xe0, 0x00, 0x10, // APP0 length 16
      0x4a, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
      0x01, 0x01, // version
      0x01, // units (dpi)
      0x00, 0x48, // 72 dpi X
      0x00, 0x48, // 72 dpi Y
      0x00, 0x00, // no thumbnail
      0xff, 0xd9, // EOI
    ]);

    const patched = patchJpegDpi(fakeJpeg, 600);
    expect(patched.length).toBe(fakeJpeg.length);
    expect(patched[13]).toBe(1);
    const xDpi = (patched[14] << 8) | patched[15];
    const yDpi = (patched[16] << 8) | patched[17];
    expect(xDpi).toBe(600);
    expect(yDpi).toBe(600);
  });

  it('inserts a JFIF APP0 segment when none is present after SOI', () => {
    const bareJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x04, 0xff, 0xd9]);
    const patched = patchJpegDpi(bareJpeg, 300);
    expect(patched.length).toBe(bareJpeg.length + 18);
    expect(patched[2]).toBe(0xff);
    expect(patched[3]).toBe(0xe0);
    expect((patched[14] << 8) | patched[15]).toBe(300);
    expect((patched[16] << 8) | patched[17]).toBe(300);
  });

  it('inserts a PNG pHYs chunk with exact pixels-per-meter for 600 DPI', () => {
    // Minimal valid PNG header: 8-byte signature + 25-byte IHDR + 12-byte IEND
    const fakePng = new Uint8Array(8 + 25 + 12);
    fakePng.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    fakePng.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8); // IHDR
    fakePng.set([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44], 33); // IEND

    const patched = patchPngDpi(fakePng, 600);
    expect(patched.length).toBe(fakePng.length + 21);
    // pHYs chunk starts at offset 33
    const chunkType = String.fromCharCode(
      patched[37],
      patched[38],
      patched[39],
      patched[40]
    );
    expect(chunkType).toBe('pHYs');
    const view = new DataView(patched.buffer, patched.byteOffset);
    const expectedPpm = Math.round(600 / 0.0254); // 23622
    expect(view.getUint32(41)).toBe(expectedPpm);
    expect(view.getUint32(45)).toBe(expectedPpm);
    expect(patched[49]).toBe(1); // meter
  });
});
