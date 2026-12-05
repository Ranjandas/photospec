import { describe, expect, it } from 'vitest';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { AU_PASSPORT_RULES } from '../rules/presets/au-passport';
import { IN_OCI_RULES } from '../rules/presets/in-oci';
import {
  computeSuggestedCrop,
  estimateCrownY,
  findHeadTopYFromMask,
  LANDMARK_CHIN,
  LANDMARK_FOREHEAD,
  LANDMARK_LEFT_CHEEK,
  LANDMARK_LEFT_EYE_CENTER,
  LANDMARK_RIGHT_CHEEK,
  LANDMARK_RIGHT_EYE_CENTER,
} from './autoCrop';

function makeLandmarks(opts: {
  foreheadY: number;
  eyeY: number;
  chinY: number;
  centerX?: number;
  halfWidth?: number;
}): NormalizedLandmark[] {
  const arr: NormalizedLandmark[] = Array.from({ length: 478 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 1,
  }));
  const cx = opts.centerX ?? 0.5;
  const hw = opts.halfWidth ?? 0.2;
  arr[LANDMARK_FOREHEAD] = { x: cx, y: opts.foreheadY, z: 0, visibility: 1 };
  arr[LANDMARK_CHIN] = { x: cx, y: opts.chinY, z: 0, visibility: 1 };
  arr[LANDMARK_LEFT_EYE_CENTER] = { x: cx - hw * 0.45, y: opts.eyeY, z: 0, visibility: 1 };
  arr[LANDMARK_RIGHT_EYE_CENTER] = { x: cx + hw * 0.45, y: opts.eyeY, z: 0, visibility: 1 };
  arr[LANDMARK_LEFT_CHEEK] = { x: cx - hw, y: (opts.eyeY + opts.chinY) * 0.5, z: 0, visibility: 1 };
  arr[LANDMARK_RIGHT_CHEEK] = { x: cx + hw, y: (opts.eyeY + opts.chinY) * 0.5, z: 0, visibility: 1 };
  return arr;
}

describe('Auto-Crop & Crown Estimation', () => {
  it('preserves full headroom on a tightly framed 1024x1024 portrait', () => {
    const headTopY = 0.04;
    const foreheadY = 0.19;
    const eyeY = 0.43;
    const chinY = 0.80;

    const lm = makeLandmarks({ foreheadY, eyeY, chinY, halfWidth: 0.24 });
    const crownY = estimateCrownY(foreheadY, chinY, eyeY, headTopY);

    expect(crownY).toBeGreaterThanOrEqual(headTopY);
    expect(crownY).toBeLessThan(foreheadY - 0.08);

    const crop = computeSuggestedCrop(1024, 1024, lm, AU_PASSPORT_RULES, 'adult', headTopY);

    // Must not chop off the top of the head
    expect(crop.y).toBe(0);
    expect(crop.y).toBeLessThanOrEqual(headTopY * 1024);
    expect(crop.y + crop.height).toBeGreaterThanOrEqual(chinY * 1024);

    // Resulting crown-to-chin height in 45mm target frame must fall inside 32-36mm
    const headMm = (((chinY - crownY) * 1024) / crop.height) * 45;
    expect(headMm).toBeGreaterThanOrEqual(32);
    expect(headMm).toBeLessThanOrEqual(36);
  });

  it('frames a wide 3000x4000 smartphone portrait with >=5% headroom and ~34mm head height', () => {
    const headTopY = 0.25;
    const foreheadY = 0.32;
    const eyeY = 0.41;
    const chinY = 0.55;

    const lm = makeLandmarks({ foreheadY, eyeY, chinY, halfWidth: 0.14 });
    const crownY = estimateCrownY(foreheadY, chinY, eyeY, headTopY);
    const crop = computeSuggestedCrop(3000, 4000, lm, AU_PASSPORT_RULES, 'adult', headTopY);

    const headroomAboveHair = headTopY * 4000 - crop.y;
    expect(headroomAboveHair).toBeGreaterThanOrEqual(crop.height * 0.05);
    expect(crop.y + crop.height).toBeGreaterThan(chinY * 4000 + crop.height * 0.05);

    const headMm = (((chinY - crownY) * 4000) / crop.height) * 45;
    expect(headMm).toBeCloseTo(34, 0.8);
  });

  it('locates true head top from segmentation mask while ignoring single-pixel top noise', () => {
    const width = 100;
    const height = 100;
    const mask = new Uint8Array(width * height); // 0 = background

    // Single stray foreground pixel at row 2
    mask[2 * width + 50] = 1;

    // True head starts at row 12 across columns 40..60
    for (let y = 12; y < 80; y++) {
      for (let x = 40; x <= 60; x++) {
        mask[y * width + x] = 1;
      }
    }

    const headTop = findHeadTopYFromMask(mask, width, height, 0.5, 0.2, 0.3);
    expect(headTop).toBeCloseTo(0.12, 2);
  });

  it('produces a 1:1 square crop with full headroom for Indian OCI 51x51mm', () => {
    const headTopY = 0.08;
    const foreheadY = 0.20;
    const eyeY = 0.40;
    const chinY = 0.68;

    const lm = makeLandmarks({ foreheadY, eyeY, chinY, halfWidth: 0.2 });
    const crop = computeSuggestedCrop(1200, 1200, lm, IN_OCI_RULES, 'adult', headTopY);

    expect(crop.width).toBe(crop.height);
    expect(crop.y).toBeLessThanOrEqual(headTopY * 1200);
    expect(crop.y + crop.height).toBeGreaterThan(chinY * 1200);
  });
});
