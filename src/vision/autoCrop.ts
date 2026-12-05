import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { ApplicantProfile, JurisdictionRuleSet } from '../rules/types';
import { getEffectiveHeadHeightRange } from '../rules/registry';

export interface CropRect {
  /** All coordinates in source image pixels */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Landmark indices for MediaPipe 478-point Face Mesh:
 * - 10: top of forehead (below hairline)
 * - 152: bottom of chin (menton)
 * - 234: left cheek edge
 * - 454: right cheek edge
 * - 468 / 473: left / right iris centers (fallback 159 / 386 eyelids)
 */
export const LANDMARK_FOREHEAD = 10;
export const LANDMARK_CHIN = 152;
export const LANDMARK_LEFT_EYE_CENTER = 468;
export const LANDMARK_RIGHT_EYE_CENTER = 473;
export const LANDMARK_LEFT_CHEEK = 234;
export const LANDMARK_RIGHT_CHEEK = 454;

/**
 * Scans the segmentation mask from the top edge down to `foreheadYNorm` across
 * the horizontal face column to locate the true top of the head / hair (0..1).
 */
export function findHeadTopYFromMask(
  categoryMask: Uint8Array | null | undefined,
  width: number,
  height: number,
  faceCenterXNorm: number,
  faceHalfWidthNorm: number,
  foreheadYNorm: number
): number | null {
  if (!categoryMask || width <= 0 || height <= 0 || categoryMask.length !== width * height) {
    return null;
  }

  // Determine background class from top corners (works regardless of 0/1 or 0/255 encoding)
  const cornerSamples = [
    categoryMask[0],
    categoryMask[width - 1],
    categoryMask[Math.min(10, height - 1) * width],
    categoryMask[Math.min(10, height - 1) * width + (width - 1)],
  ];
  const counts = new Map<number, number>();
  let bgClass = cornerSamples[0];
  let bestCount = 0;
  for (const val of cornerSamples) {
    const c = (counts.get(val) ?? 0) + 1;
    counts.set(val, c);
    if (c > bestCount) {
      bestCount = c;
      bgClass = val;
    }
  }

  const startX = Math.max(0, Math.floor((faceCenterXNorm - faceHalfWidthNorm * 0.85) * width));
  const endX = Math.min(
    width - 1,
    Math.ceil((faceCenterXNorm + faceHalfWidthNorm * 0.85) * width)
  );
  const scanWidth = Math.max(1, endX - startX + 1);
  const minFgPixels = Math.max(3, Math.floor(scanWidth * 0.1));
  const maxRow = Math.min(height - 1, Math.floor(foreheadYNorm * height));

  for (let y = 0; y <= maxRow; y++) {
    let fgCount = 0;
    const rowOffset = y * width;
    for (let x = startX; x <= endX; x++) {
      if (categoryMask[rowOffset + x] !== bgClass) {
        fgCount++;
      }
    }
    if (fgCount >= minFgPixels) {
      return y / height;
    }
  }

  return null;
}

/**
 * Estimates true skull crown Y (normalized 0..1) using forehead (#10), chin (#152),
 * optional eye-line center (anthropometrically eyes sit near the vertical midpoint of the
 * full head from chin to skull vertex), and optional segmentation head-top.
 */
export function estimateCrownY(
  foreheadY: number,
  chinY: number,
  eyeCenterY?: number,
  headTopY?: number | null
): number {
  const faceSpan = Math.max(0.01, chinY - foreheadY);
  // Landmark #10 sits well below the hairline; skull vertex is ~25% of forehead-to-chin above #10
  const foreheadCrownY = foreheadY - faceSpan * 0.25;

  let biometricCrownY = foreheadCrownY;
  if (eyeCenterY !== undefined && eyeCenterY < chinY) {
    const eyeToChin = chinY - eyeCenterY;
    const eyeCrownY = eyeCenterY - eyeToChin * 0.94;
    biometricCrownY = (foreheadCrownY + eyeCrownY) * 0.5;
  }

  biometricCrownY = Math.max(0, Math.min(foreheadY, biometricCrownY));

  if (headTopY !== undefined && headTopY !== null && headTopY < foreheadY) {
    // True skull crown cannot sit above the segmented top of head/hair
    if (biometricCrownY < headTopY) {
      return Math.max(0, Math.min(foreheadY, headTopY));
    }
    // Keep crown within reasonable hair thickness below the visible top of head
    const maxHairOffset = faceSpan * 0.08;
    if (biometricCrownY > headTopY + maxHairOffset) {
      return Math.max(0, Math.min(foreheadY, headTopY + maxHairOffset));
    }
  }

  return biometricCrownY;
}

/**
 * Computes an ideal passport crop rectangle in source image pixels so that
 * chin-to-crown lands inside the jurisdiction's allowed head height range while
 * guaranteeing headroom above the detected top of head/hair.
 */
export function computeSuggestedCrop(
  imageWidth: number,
  imageHeight: number,
  landmarks: NormalizedLandmark[] | null,
  rules: JurisdictionRuleSet,
  profile: ApplicantProfile,
  headTopYNorm?: number | null
): CropRect {
  const targetAspect =
    rules.photoDimensionsMm.defaultTarget.width /
    rules.photoDimensionsMm.defaultTarget.height;

  if (!landmarks || landmarks.length <= LANDMARK_CHIN) {
    return computeCenteredAspectCrop(imageWidth, imageHeight, targetAspect);
  }

  const chin = landmarks[LANDMARK_CHIN];
  const forehead = landmarks[LANDMARK_FOREHEAD];
  const leftEye = landmarks[LANDMARK_LEFT_EYE_CENTER] ?? landmarks[159];
  const rightEye = landmarks[LANDMARK_RIGHT_EYE_CENTER] ?? landmarks[386];
  const eyeCenterY =
    leftEye && rightEye ? (leftEye.y + rightEye.y) * 0.5 : undefined;

  const crownYNorm = estimateCrownY(forehead.y, chin.y, eyeCenterY, headTopYNorm);
  const visualHeadTopNorm =
    headTopYNorm !== undefined && headTopYNorm !== null
      ? Math.min(crownYNorm, headTopYNorm)
      : crownYNorm;

  const chinPxY = chin.y * imageHeight;
  const crownPxY = crownYNorm * imageHeight;
  const visualHeadTopPxY = visualHeadTopNorm * imageHeight;
  const headPxHeight = Math.max(20, chinPxY - crownPxY);

  const headRange = getEffectiveHeadHeightRange(rules, profile);
  const idealHeadMm = (headRange.min + headRange.max) / 2;
  const targetHeightMm = rules.photoDimensionsMm.defaultTarget.height;
  const idealHeadRatio = idealHeadMm / targetHeightMm; // e.g., 34 / 45 ≈ 0.755

  const maxCropHeight = Math.min(imageHeight, imageWidth / targetAspect);
  let cropHeight = Math.min(maxCropHeight, headPxHeight / idealHeadRatio);
  let cropWidth = cropHeight * targetAspect;

  const faceCenterX =
    ((landmarks[LANDMARK_LEFT_CHEEK]?.x ?? chin.x) +
      (landmarks[LANDMARK_RIGHT_CHEEK]?.x ?? chin.x)) *
    0.5 *
    imageWidth;

  // Place crown ~11% down from top edge, but never clip the visible top of hair/head
  const desiredYFromCrown = crownPxY - cropHeight * 0.11;
  const minHairHeadroomPx = cropHeight * 0.06;
  const maxSafeY = Math.max(0, visualHeadTopPxY - minHairHeadroomPx);

  let y = Math.min(desiredYFromCrown, maxSafeY);
  y = Math.max(0, y);

  // Ensure chin also stays comfortably inside the bottom edge
  const minChinBottomMarginPx = cropHeight * 0.08;
  if (y + cropHeight < chinPxY + minChinBottomMarginPx) {
    const neededHeight = (chinPxY - y) / 0.92;
    cropHeight = Math.min(maxCropHeight, Math.max(cropHeight, neededHeight));
    cropWidth = cropHeight * targetAspect;
  }

  let x = faceCenterX - cropWidth / 2;
  x = Math.max(0, Math.min(imageWidth - cropWidth, x));
  y = Math.max(0, Math.min(imageHeight - cropHeight, Math.min(y, maxSafeY)));

  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(cropWidth),
    height: Math.round(cropHeight),
  };
}

export function computeCenteredAspectCrop(
  imageWidth: number,
  imageHeight: number,
  targetAspect: number
): CropRect {
  const srcAspect = imageWidth / imageHeight;
  if (srcAspect > targetAspect) {
    const height = imageHeight;
    const width = Math.round(height * targetAspect);
    return {
      x: Math.round((imageWidth - width) / 2),
      y: 0,
      width,
      height,
    };
  }
  const width = imageWidth;
  const height = Math.round(width / targetAspect);
  return {
    x: 0,
    y: Math.round((imageHeight - height) / 2),
    width,
    height,
  };
}

/**
 * Renders the chosen crop rectangle onto a fresh HTMLCanvasElement at native resolution
 * (without upscaling, so DPI checks remain honest).
 */
export function renderCroppedCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  crop: CropRect
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(crop.width));
  canvas.height = Math.max(1, Math.round(crop.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not acquire 2D canvas context');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    source,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    canvas.width,
    canvas.height
  );
  return canvas;
}
