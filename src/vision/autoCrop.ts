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
 * - 10: top of forehead (trichion approx)
 * - 152: bottom of chin (menton)
 * - 234: left cheek edge
 * - 454: right cheek edge
 */
export const LANDMARK_FOREHEAD = 10;
export const LANDMARK_CHIN = 152;
export const LANDMARK_LEFT_EYE_CENTER = 468;
export const LANDMARK_RIGHT_EYE_CENTER = 473;
export const LANDMARK_LEFT_CHEEK = 234;
export const LANDMARK_RIGHT_CHEEK = 454;

/**
 * Estimates true skull crown Y (normalized 0..1) from forehead (#10) and chin (#152).
 * Anthropometrically, the distance from forehead hairline (#10) to true skull crown
 * is roughly 12% of the chin-to-forehead span.
 */
export function estimateCrownY(foreheadY: number, chinY: number): number {
  const faceSpan = Math.max(0.01, chinY - foreheadY);
  return Math.max(0, foreheadY - faceSpan * 0.14);
}

/**
 * Computes an ideal passport crop rectangle in source image pixels so that
 * chin-to-crown lands right in the middle of the jurisdiction's allowed head height range.
 */
export function computeSuggestedCrop(
  imageWidth: number,
  imageHeight: number,
  landmarks: NormalizedLandmark[] | null,
  rules: JurisdictionRuleSet,
  profile: ApplicantProfile
): CropRect {
  const targetAspect =
    rules.photoDimensionsMm.defaultTarget.width /
    rules.photoDimensionsMm.defaultTarget.height;

  if (!landmarks || landmarks.length <= LANDMARK_CHIN) {
    return computeCenteredAspectCrop(imageWidth, imageHeight, targetAspect);
  }

  const chin = landmarks[LANDMARK_CHIN];
  const forehead = landmarks[LANDMARK_FOREHEAD];
  const crownYNorm = estimateCrownY(forehead.y, chin.y);

  const chinPxY = chin.y * imageHeight;
  const crownPxY = crownYNorm * imageHeight;
  const headPxHeight = Math.max(20, chinPxY - crownPxY);

  const headRange = getEffectiveHeadHeightRange(rules, profile);
  const idealHeadMm = (headRange.min + headRange.max) / 2;
  const targetHeightMm = rules.photoDimensionsMm.defaultTarget.height;
  const idealHeadRatio = idealHeadMm / targetHeightMm; // e.g., 34 / 45 ≈ 0.755

  let cropHeight = headPxHeight / idealHeadRatio;
  let cropWidth = cropHeight * targetAspect;

  // Clamp if the suggested crop exceeds source image bounds
  if (cropWidth > imageWidth) {
    cropWidth = imageWidth;
    cropHeight = cropWidth / targetAspect;
  }
  if (cropHeight > imageHeight) {
    cropHeight = imageHeight;
    cropWidth = cropHeight * targetAspect;
  }

  const faceCenterX =
    ((landmarks[LANDMARK_LEFT_CHEEK]?.x ?? chin.x) +
      (landmarks[LANDMARK_RIGHT_CHEEK]?.x ?? chin.x)) *
    0.5 *
    imageWidth;

  // Place crown ~11% down from top edge (leaves balanced headroom & shoulders)
  const desiredCrownOffsetY = cropHeight * 0.11;
  let x = faceCenterX - cropWidth / 2;
  let y = crownPxY - desiredCrownOffsetY;

  x = Math.max(0, Math.min(imageWidth - cropWidth, x));
  y = Math.max(0, Math.min(imageHeight - cropHeight, y));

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
