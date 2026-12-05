import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { ApplicantProfile, JurisdictionRuleSet } from '../rules/types';
import {
  getEffectiveExpressionPolicy,
  getEffectiveHeadHeightRange,
} from '../rules/registry';
import {
  LANDMARK_CHIN,
  LANDMARK_FOREHEAD,
  LANDMARK_LEFT_CHEEK,
  LANDMARK_LEFT_EYE_CENTER,
  LANDMARK_RIGHT_CHEEK,
  LANDMARK_RIGHT_EYE_CENTER,
} from './autoCrop';

export interface GuideBoxResult {
  /** Guide cutout box in container CSS pixels */
  screenBox: { left: number; top: number; width: number; height: number };
  /** Same cutout mapped into normalized 0..1 video texture coordinates */
  videoNormBox: { x: number; y: number; width: number; height: number };
}

export interface QuickLightingSample {
  meanFaceLuminance: number;
  leftRightDiff: number;
  borderMeanLuminance: number;
  bgMeanLuminance?: number;
  bgMeanSaturation?: number;
  bgLuminanceStdDev?: number;
  bgEdgeEnergy?: number;
}

export type LivePillStatus = 'idle' | 'ok' | 'warn' | 'bad';

export interface LiveGuidanceState {
  isReady: boolean;
  headline: string;
  headHeightMm: number | null;
  pills: {
    size: LivePillStatus;
    pose: LivePillStatus;
    expression: LivePillStatus;
    light: LivePillStatus;
    background: LivePillStatus;
  };
}

export interface EvaluateLiveFrameInput {
  faceCount: number;
  landmarks: NormalizedLandmark[] | null;
  poseDeg?: { roll: number; yaw: number; pitch: number };
  blendshapes?: {
    jawOpen: number;
    mouthSmile: number;
    eyeBlinkLeft: number;
    eyeBlinkRight: number;
  };
  lighting?: QuickLightingSample | null;
  guideBoxNorm: { x: number; y: number; width: number; height: number };
  rules: JurisdictionRuleSet;
  profile: ApplicantProfile;
  isMirrored: boolean;
}

/**
 * Computes the centered passport aspect cutout in both screen pixels and
 * normalized 0..1 video texture coordinates, accounting for CSS `object-cover`.
 */
export function computeGuideBoxInVideoNorm(
  videoW: number,
  videoH: number,
  containerW: number,
  containerH: number,
  targetAspect: number,
  maxHeightFrac = 0.66,
  maxWidthFrac = 0.84
): GuideBoxResult {
  const safeCW = Math.max(1, containerW);
  const safeCH = Math.max(1, containerH);
  const safeVW = Math.max(1, videoW);
  const safeVH = Math.max(1, videoH);

  let boxW = safeCW * maxWidthFrac;
  let boxH = boxW / targetAspect;
  if (boxH > safeCH * maxHeightFrac) {
    boxH = safeCH * maxHeightFrac;
    boxW = boxH * targetAspect;
  }

  const left = (safeCW - boxW) / 2;
  const top = (safeCH - boxH) / 2;

  const coverScale = Math.max(safeCW / safeVW, safeCH / safeVH);
  const renderedW = safeVW * coverScale;
  const renderedH = safeVH * coverScale;
  const offsetX = (safeCW - renderedW) / 2;
  const offsetY = (safeCH - renderedH) / 2;

  return {
    screenBox: { left, top, width: boxW, height: boxH },
    videoNormBox: {
      x: (left - offsetX) / renderedW,
      y: (top - offsetY) / renderedH,
      width: boxW / renderedW,
      height: boxH / renderedH,
    },
  };
}

/**
 * Samples face brightness/balance AND background clutter/uniformity inside `guideBoxNorm`
 * using a tiny offscreen canvas (~0.5 ms).
 */
export function sampleQuickLighting(
  video: HTMLVideoElement,
  sampleCanvas: HTMLCanvasElement,
  guideBoxNorm: { x: number; y: number; width: number; height: number },
  faceBoxInVideoNorm?: { x: number; y: number; width: number; height: number } | null
): QuickLightingSample | null {
  const w = 160;
  const h = 120;
  if (sampleCanvas.width !== w) sampleCanvas.width = w;
  if (sampleCanvas.height !== h) sampleCanvas.height = h;

  const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const lumAt = (px: number, py: number) => {
    const idx = (py * w + px) * 4;
    return 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  };

  const faceSampleBox = faceBoxInVideoNorm ?? guideBoxNorm;
  const fx0 = Math.max(0, Math.min(w - 1, Math.floor(faceSampleBox.x * w)));
  const fx1 = Math.max(fx0 + 1, Math.min(w, Math.ceil((faceSampleBox.x + faceSampleBox.width) * w)));
  const fy0 = Math.max(0, Math.min(h - 1, Math.floor(faceSampleBox.y * h)));
  const fy1 = Math.max(fy0 + 1, Math.min(h, Math.ceil((faceSampleBox.y + faceSampleBox.height) * h)));
  const midX = Math.floor((fx0 + fx1) / 2);

  let leftSum = 0;
  let leftCount = 0;
  let rightSum = 0;
  let rightCount = 0;

  for (let y = fy0; y < fy1; y++) {
    for (let x = fx0; x < fx1; x++) {
      const lum = lumAt(x, y);
      if (x < midX) {
        leftSum += lum;
        leftCount++;
      } else {
        rightSum += lum;
        rightCount++;
      }
    }
  }

  const leftMean = leftCount > 0 ? leftSum / leftCount : 128;
  const rightMean = rightCount > 0 ? rightSum / rightCount : 128;
  const totalCount = leftCount + rightCount;
  const meanFaceLuminance = totalCount > 0 ? (leftSum + rightSum) / totalCount : 128;

  // Expanded head exclusion box in normalized 0..1 video coords
  const exclLeft = faceBoxInVideoNorm ? faceBoxInVideoNorm.x - 0.04 : 1;
  const exclRight = faceBoxInVideoNorm
    ? faceBoxInVideoNorm.x + faceBoxInVideoNorm.width + 0.04
    : -1;
  const exclTop = faceBoxInVideoNorm ? faceBoxInVideoNorm.y - 0.05 : 1;

  // Sample 3 background regions inside the guide cutout: top strip + upper-left & upper-right flanks
  const bgRegions = [
    { gx0: 0.04, gx1: 0.96, gy0: 0.02, gy1: 0.1 },
    { gx0: 0.03, gx1: 0.21, gy0: 0.08, gy1: 0.62 },
    { gx0: 0.79, gx1: 0.97, gy0: 0.08, gy1: 0.62 },
  ];

  let bgLumSum = 0;
  let bgLumSqSum = 0;
  let bgSatSum = 0;
  let bgEdgeSum = 0;
  let bgEdgeCount = 0;
  let bgCount = 0;

  for (const reg of bgRegions) {
    const rx0 = Math.max(2, Math.floor((guideBoxNorm.x + reg.gx0 * guideBoxNorm.width) * w));
    const rx1 = Math.min(w - 1, Math.ceil((guideBoxNorm.x + reg.gx1 * guideBoxNorm.width) * w));
    const ry0 = Math.max(2, Math.floor((guideBoxNorm.y + reg.gy0 * guideBoxNorm.height) * h));
    const ry1 = Math.min(h - 1, Math.ceil((guideBoxNorm.y + reg.gy1 * guideBoxNorm.height) * h));

    for (let y = ry0; y < ry1; y += 2) {
      const ny = y / h;
      for (let x = rx0; x < rx1; x += 2) {
        const nx = x / w;
        if (
          faceBoxInVideoNorm &&
          nx >= exclLeft &&
          nx <= exclRight &&
          ny >= exclTop
        ) {
          continue;
        }

        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;

        bgLumSum += lum;
        bgLumSqSum += lum * lum;
        bgSatSum += sat;
        bgCount++;

        const grad =
          Math.abs(lum - lumAt(x - 2, y)) + Math.abs(lum - lumAt(x, y - 2));
        bgEdgeSum += grad;
        bgEdgeCount++;
      }
    }
  }

  const bgMeanLuminance = bgCount > 0 ? bgLumSum / bgCount : undefined;
  const bgLuminanceStdDev =
    bgCount > 0 && bgMeanLuminance !== undefined
      ? Math.sqrt(Math.max(0, bgLumSqSum / bgCount - bgMeanLuminance * bgMeanLuminance))
      : undefined;

  return {
    meanFaceLuminance,
    leftRightDiff: Math.abs(leftMean - rightMean),
    borderMeanLuminance: bgMeanLuminance ?? 200,
    bgMeanLuminance,
    bgMeanSaturation: bgCount > 0 ? bgSatSum / bgCount : undefined,
    bgLuminanceStdDev,
    bgEdgeEnergy: bgEdgeCount > 0 ? bgEdgeSum / bgEdgeCount : undefined,
  };
}

/**
 * Pure real-time coaching evaluator for the Smart Camera viewfinder.
 */
export function evaluateLiveFrame(input: EvaluateLiveFrameInput): LiveGuidanceState {
  const {
    faceCount,
    landmarks,
    poseDeg,
    blendshapes,
    lighting,
    guideBoxNorm,
    rules,
    profile,
    isMirrored,
  } = input;

  if (faceCount === 0 || !landmarks || landmarks.length <= LANDMARK_CHIN) {
    return {
      isReady: false,
      headline: 'Position your face inside the frame',
      headHeightMm: null,
      pills: {
        size: 'idle',
        pose: 'idle',
        expression: 'idle',
        light: 'idle',
        background: 'idle',
      },
    };
  }

  if (faceCount > 1) {
    return {
      isReady: false,
      headline: 'Only one person in frame',
      headHeightMm: null,
      pills: {
        size: 'bad',
        pose: 'bad',
        expression: 'bad',
        light: 'idle',
        background: 'idle',
      },
    };
  }

  const chin = landmarks[LANDMARK_CHIN];
  const forehead = landmarks[LANDMARK_FOREHEAD];
  const leftCheek = landmarks[LANDMARK_LEFT_CHEEK] ?? chin;
  const rightCheek = landmarks[LANDMARK_RIGHT_CHEEK] ?? chin;
  const leftEye = landmarks[LANDMARK_LEFT_EYE_CENTER] ?? landmarks[159];
  const rightEye = landmarks[LANDMARK_RIGHT_EYE_CENTER] ?? landmarks[386];

  const boxW = Math.max(0.05, guideBoxNorm.width);
  const boxH = Math.max(0.05, guideBoxNorm.height);
  const toGx = (vx: number) => (vx - guideBoxNorm.x) / boxW;
  const toGy = (vy: number) => (vy - guideBoxNorm.y) / boxH;

  const chinGy = toGy(chin.y);
  const foreheadGy = toGy(forehead.y);
  const eyeGy = leftEye && rightEye ? (toGy(leftEye.y) + toGy(rightEye.y)) * 0.5 : undefined;

  // Compute unclamped crown in guide-box space so faces partially above y=0 still measure accurately
  const faceSpanGy = Math.max(0.01, chinGy - foreheadGy);
  const foreheadCrownGy = foreheadGy - faceSpanGy * 0.25;
  const crownGy =
    eyeGy !== undefined && eyeGy < chinGy
      ? (foreheadCrownGy + (eyeGy - (chinGy - eyeGy) * 0.94)) * 0.5
      : foreheadCrownGy;

  const faceCenterGx = (toGx(leftCheek.x) + toGx(rightCheek.x)) * 0.5;
  const targetHeightMm = rules.photoDimensionsMm.defaultTarget.height;
  const headHeightMm = Math.max(1, (chinGy - crownGy) * targetHeightMm);
  const headRange = getEffectiveHeadHeightRange(rules, profile);

  // 1. Size & Framing status
  const sizeTooSmall = headHeightMm < headRange.min - 1.0;
  const sizeTooLarge = headHeightMm > headRange.max + 1.0;
  const sizeExact = headHeightMm >= headRange.min && headHeightMm <= headRange.max;
  const horizontalOffset = Math.abs(faceCenterGx - 0.5);
  const centeredX = horizontalOffset <= 0.1;
  const centeredY = crownGy >= 0.03 && chinGy <= 0.96;
  const faceClipped = crownGy < 0 || chinGy > 1.0 || faceCenterGx < 0.1 || faceCenterGx > 0.9;

  const sizePill: LivePillStatus =
    sizeExact && centeredX && centeredY
      ? 'ok'
      : !sizeTooSmall && !sizeTooLarge && horizontalOffset <= 0.16 && crownGy >= 0 && chinGy <= 1.0
        ? 'warn'
        : 'bad';

  // 2. Pose status
  const { maxRoll, maxYaw, maxPitch } = rules.poseThresholdsDeg;
  let posePill: LivePillStatus = 'ok';
  let poseBadTilt = false;
  let poseBadTurn = false;

  if (poseDeg) {
    const absRoll = Math.abs(poseDeg.roll);
    const absYaw = Math.abs(poseDeg.yaw);
    const absPitch = Math.abs(poseDeg.pitch);
    poseBadTilt = absRoll > maxRoll + 1.5;
    poseBadTurn = absYaw > maxYaw + 2 || absPitch > maxPitch + 2;
    if (poseBadTilt || poseBadTurn) {
      posePill = 'bad';
    } else if (absRoll > maxRoll || absYaw > maxYaw || absPitch > maxPitch) {
      posePill = 'warn';
    }
  }

  // 3. Expression & Eyes status
  const exprPolicy = getEffectiveExpressionPolicy(rules, profile);
  let exprPill: LivePillStatus = 'ok';
  let eyesClosed = false;
  let expressionNonNeutral = false;

  if (blendshapes) {
    const maxBlink = Math.max(blendshapes.eyeBlinkLeft, blendshapes.eyeBlinkRight);
    eyesClosed = exprPolicy.eyesOpenRequired && maxBlink >= 0.4;
    if (exprPolicy.neutralRequired || exprPolicy.mouthClosedRequired) {
      const mouthOpen = exprPolicy.mouthClosedRequired && blendshapes.jawOpen > 0.2;
      const smiling = exprPolicy.neutralRequired && blendshapes.mouthSmile > 0.35;
      expressionNonNeutral = mouthOpen || smiling;
    }
    if (eyesClosed || expressionNonNeutral) {
      exprPill = 'bad';
    }
  }

  // 4. Lighting status
  let lightPill: LivePillStatus = 'ok';
  let tooDark = false;
  if (lighting) {
    tooDark = lighting.meanFaceLuminance < 70;
    if (tooDark) {
      lightPill = 'bad';
    } else if (lighting.leftRightDiff > rules.lighting.maxLeftRightDiff) {
      lightPill = 'warn';
    }
  }

  // 5. Background clutter, brightness & color neutrality
  let bgPill: LivePillStatus = lighting?.bgMeanLuminance !== undefined ? 'ok' : 'idle';
  let bgTooDark = false;
  let bgTooColoured = false;
  let bgCluttered = false;

  if (lighting && lighting.bgMeanLuminance !== undefined) {
    const bgLum = lighting.bgMeanLuminance;
    const bgSat = lighting.bgMeanSaturation ?? 0;
    const bgStd = lighting.bgLuminanceStdDev ?? 0;
    const bgEdge = lighting.bgEdgeEnergy ?? 0;

    bgTooDark = bgLum < rules.background.minMeanLuminance - 15;
    bgTooColoured = bgSat > rules.background.maxMeanSaturation + 0.06;
    bgCluttered = bgStd > rules.background.maxLuminanceStdDev + 6 || bgEdge > 14;

    if (bgTooDark || bgTooColoured || bgCluttered) {
      bgPill = 'bad';
    } else if (
      bgStd > rules.background.maxLuminanceStdDev ||
      bgLum < rules.background.minMeanLuminance
    ) {
      bgPill = 'warn';
    }
  }

  // Priority coaching headline (handle oversized/clipped faces before distance coaching)
  let headline = 'Perfect — hold still!';
  if (sizeTooLarge) {
    headline = 'Move slightly further back';
  } else if (faceClipped && (!centeredX || !centeredY)) {
    if (!centeredY) {
      headline = crownGy < 0.03 ? 'Lower face into the frame' : 'Raise face into the frame';
    } else if (isMirrored) {
      const screenDx = -(faceCenterGx - 0.5);
      headline = screenDx < 0 ? 'Move slightly right' : 'Move slightly left';
    } else {
      headline = 'Center your face inside the guide';
    }
  } else if (sizeTooSmall) {
    headline = 'Move closer to the camera';
  } else if (!centeredX) {
    if (isMirrored) {
      const screenDx = -(faceCenterGx - 0.5);
      headline = screenDx < 0 ? 'Move slightly right' : 'Move slightly left';
    } else {
      headline = 'Center your face inside the guide';
    }
  } else if (!centeredY) {
    headline = crownGy < 0.03 ? 'Lower face slightly into frame' : 'Raise face slightly into frame';
  } else if (poseBadTilt) {
    headline = 'Level your head straight';
  } else if (poseBadTurn) {
    headline = 'Look straight at the camera';
  } else if (eyesClosed) {
    headline = 'Keep both eyes open';
  } else if (expressionNonNeutral) {
    headline = 'Relax expression & close mouth';
  } else if (tooDark) {
    headline = 'Move to brighter, even lighting';
  } else if (bgCluttered) {
    headline = 'Move to a plain, uncluttered background';
  } else if (bgTooDark || bgTooColoured) {
    headline = 'Move in front of a plain light wall';
  }

  const isReady =
    !sizeTooSmall &&
    !sizeTooLarge &&
    centeredX &&
    centeredY &&
    !poseBadTilt &&
    !poseBadTurn &&
    !eyesClosed &&
    !expressionNonNeutral &&
    !tooDark &&
    !bgCluttered &&
    !bgTooDark &&
    !bgTooColoured;

  return {
    isReady,
    headline,
    headHeightMm,
    pills: {
      size: sizePill,
      pose: posePill,
      expression: exprPill,
      light: lightPill,
      background: bgPill,
    },
  };
}
