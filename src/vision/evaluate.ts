import type {
  ApplicantProfile,
  ComplianceCheckResult,
  ComplianceReport,
  JurisdictionRuleSet,
} from '../rules/types';
import {
  getEffectiveExpressionPolicy,
  getEffectiveHeadHeightRange,
} from '../rules/registry';
import {
  estimateCrownY,
  findHeadTopYFromMask,
  LANDMARK_CHIN,
  LANDMARK_FOREHEAD,
  LANDMARK_LEFT_CHEEK,
  LANDMARK_LEFT_EYE_CENTER,
  LANDMARK_RIGHT_CHEEK,
  LANDMARK_RIGHT_EYE_CENTER,
} from './autoCrop';
import { getFaceLandmarker, getImageSegmenter } from './mediapipe';
import {
  analyzeBackground,
  analyzeEyeGlareAndRedEye,
  analyzeFaceLighting,
  computeLaplacianSharpness,
  type BackgroundAnalysis,
  type EyeAppearanceAnalysis,
  type LightingAnalysis,
} from './pixelAnalyzers';

export interface ExtractedPhotoMetrics {
  imageWidthPx: number;
  imageHeightPx: number;
  faceCount: number;
  headHeightMm?: number;
  faceCenterOffsetRatio?: number;
  poseDeg?: { roll: number; yaw: number; pitch: number };
  blendshapes?: {
    jawOpen: number;
    mouthSmile: number;
    mouthFrown: number;
    eyeBlinkLeft: number;
    eyeBlinkRight: number;
  };
  sharpnessScore?: number;
  background?: BackgroundAnalysis;
  lighting?: LightingAnalysis;
  eyeAppearance?: EyeAppearanceAnalysis;
  overlay?: ComplianceReport['overlay'];
}

/**
 * Decomposes a 4×4 column-major or row-major rotation matrix from MediaPipe
 * into approximate Euler angles (pitch, yaw, roll) in degrees.
 */
export function extractEulerAnglesDeg(matrixData: number[]): {
  roll: number;
  yaw: number;
  pitch: number;
} {
  // MediaPipe facialTransformationMatrixes.data is 4×4 row-major
  const r00 = matrixData[0];
  const r10 = matrixData[4];
  const r20 = matrixData[8];
  const r21 = matrixData[9];
  const r22 = matrixData[10];

  const sy = Math.sqrt(r00 * r00 + r10 * r10);
  const radToDeg = 180 / Math.PI;

  const pitch = Math.atan2(r21, r22) * radToDeg;
  const yaw = Math.atan2(-r20, sy) * radToDeg;
  const roll = Math.atan2(r10, r00) * radToDeg;

  return { roll, yaw, pitch };
}

/**
 * Pure, deterministic rule evaluator — fully unit-testable without WebGL/DOM.
 */
export function evaluateMetricsAgainstRules(
  metrics: ExtractedPhotoMetrics,
  rules: JurisdictionRuleSet,
  profile: ApplicantProfile
): ComplianceReport {
  const checks: ComplianceCheckResult[] = [];
  const targetW = rules.photoDimensionsMm.defaultTarget.width;
  const targetH = rules.photoDimensionsMm.defaultTarget.height;
  const targetAspect = targetW / targetH;
  const actualAspect = metrics.imageWidthPx / Math.max(1, metrics.imageHeightPx);

  // 1. Aspect Ratio & Resolution (300 DPI)
  const minWidthPx = Math.round((targetW / 25.4) * rules.minDpi);
  const minHeightPx = Math.round((targetH / 25.4) * rules.minDpi);
  const aspectDelta = Math.abs(actualAspect - targetAspect) / targetAspect;
  const meetsResolution =
    metrics.imageWidthPx >= minWidthPx && metrics.imageHeightPx >= minHeightPx;

  if (!meetsResolution) {
    checks.push({
      id: 'resolution',
      category: 'quality',
      title: 'Print Resolution (300 DPI)',
      status: 'fail',
      summary: 'Image resolution is too low for crisp 300 DPI printing.',
      measuredValue: `${metrics.imageWidthPx} × ${metrics.imageHeightPx} px`,
      expectedRange: `≥ ${minWidthPx} × ${minHeightPx} px`,
    });
  } else if (aspectDelta > 0.08) {
    checks.push({
      id: 'resolution',
      category: 'geometry',
      title: 'Frame Proportions & Resolution',
      status: 'warn',
      summary: `Photo aspect ratio differs slightly from the standard ${targetW}×${targetH} mm frame.`,
      measuredValue: `${metrics.imageWidthPx} × ${metrics.imageHeightPx} px`,
      expectedRange: `${targetW}×${targetH} mm (${minWidthPx}×${minHeightPx} px min)`,
    });
  } else {
    checks.push({
      id: 'resolution',
      category: 'quality',
      title: 'Print Resolution & Proportions',
      status: 'pass',
      summary: 'Resolution and aspect ratio meet 300 DPI print requirements.',
      measuredValue: `${metrics.imageWidthPx} × ${metrics.imageHeightPx} px`,
      expectedRange: `≥ ${minWidthPx} × ${minHeightPx} px`,
    });
  }

  // 2. Single Face Detection
  if (metrics.faceCount === 0) {
    checks.push({
      id: 'face_count',
      category: 'geometry',
      title: 'Face Detection',
      status: 'fail',
      summary: 'No face was detected in the photo.',
      detail: 'Ensure the face is well-lit, unobscured, and facing the camera.',
    });
    return finalizeReport(rules.id, profile, checks, metrics.overlay);
  }

  if (metrics.faceCount > 1) {
    checks.push({
      id: 'face_count',
      category: 'geometry',
      title: 'Single Applicant',
      status: 'fail',
      summary: `Detected ${metrics.faceCount} faces; only the applicant may appear.`,
      measuredValue: `${metrics.faceCount} faces`,
      expectedRange: '1 face',
    });
  } else {
    checks.push({
      id: 'face_count',
      category: 'geometry',
      title: 'Single Applicant',
      status: 'pass',
      summary: 'Single face clearly detected.',
      measuredValue: '1 face',
      expectedRange: '1 face',
    });
  }

  // 3. Head Size (Chin-to-Crown)
  const headRange = getEffectiveHeadHeightRange(rules, profile);
  if (metrics.headHeightMm !== undefined) {
    const h = metrics.headHeightMm;
    const inRange = h >= headRange.min && h <= headRange.max;
    const nearRange = h >= headRange.min - 1.5 && h <= headRange.max + 1.5;
    checks.push({
      id: 'head_size',
      category: 'geometry',
      title: 'Head Size (Chin to Crown)',
      status: inRange ? 'pass' : nearRange ? 'warn' : 'fail',
      summary: inRange
        ? 'Estimated chin-to-crown height is within standard limits.'
        : h < headRange.min
          ? 'Head appears too small in the frame. Zoom in slightly.'
          : 'Head appears too large in the frame. Zoom out slightly.',
      detail:
        'Because hair volume varies, verify visually that your skull crown sits inside the green guide band.',
      measuredValue: `${h.toFixed(1)} mm`,
      expectedRange: `${headRange.min}–${headRange.max} mm`,
    });
  }

  // 4. Face Centering
  if (metrics.faceCenterOffsetRatio !== undefined) {
    const offsetPct = Math.abs(metrics.faceCenterOffsetRatio) * 100;
    const maxPct = rules.faceCenterToleranceRatio * 100;
    checks.push({
      id: 'centering',
      category: 'geometry',
      title: 'Face Centering',
      status:
        offsetPct <= maxPct ? 'pass' : offsetPct <= maxPct * 1.5 ? 'warn' : 'fail',
      summary:
        offsetPct <= maxPct
          ? 'Face is horizontally centered.'
          : 'Face is off-center horizontally. Shift crop left/right.',
      measuredValue: `${offsetPct.toFixed(1)}% offset`,
      expectedRange: `≤ ${maxPct.toFixed(0)}%`,
    });
  }

  // 5. Head Pose (Roll / Yaw / Pitch)
  if (metrics.poseDeg) {
    const { roll, yaw, pitch } = metrics.poseDeg;
    const { maxRoll, maxYaw, maxPitch } = rules.poseThresholdsDeg;
    const rollOk = Math.abs(roll) <= maxRoll;
    const yawOk = Math.abs(yaw) <= maxYaw;
    const pitchOk = Math.abs(pitch) <= maxPitch;
    const allOk = rollOk && yawOk && pitchOk;
    const severe =
      Math.abs(roll) > maxRoll * 1.8 ||
      Math.abs(yaw) > maxYaw * 1.8 ||
      Math.abs(pitch) > maxPitch * 1.8;

    const issues: string[] = [];
    if (!rollOk) issues.push(`head tilted (${roll.toFixed(1)}°)`);
    if (!yawOk) issues.push(`head turned (${yaw.toFixed(1)}°)`);
    if (!pitchOk) issues.push(`chin tilted up/down (${pitch.toFixed(1)}°)`);

    checks.push({
      id: 'head_pose',
      category: 'pose',
      title: 'Head Position & Alignment',
      status: allOk ? 'pass' : severe ? 'fail' : 'warn',
      summary: allOk
        ? 'Head is straight and facing the camera.'
        : `Pose issue detected: ${issues.join(', ')}.`,
      measuredValue: `Tilt ${roll.toFixed(1)}°, Turn ${yaw.toFixed(1)}°`,
      expectedRange: `Tilt ≤ ±${maxRoll}°, Turn ≤ ±${maxYaw}°`,
    });
  }

  // 6. Expression & Eyes (Profile-aware: Adult vs Child <3)
  const exprPolicy = getEffectiveExpressionPolicy(rules, profile);
  if (metrics.blendshapes) {
    const { jawOpen, mouthSmile, mouthFrown, eyeBlinkLeft, eyeBlinkRight } =
      metrics.blendshapes;

    // Eyes open
    const maxBlink = Math.max(eyeBlinkLeft, eyeBlinkRight);
    if (exprPolicy.eyesOpenRequired) {
      checks.push({
        id: 'eyes_open',
        category: 'expression',
        title: 'Eyes Open & Visible',
        status: maxBlink < 0.35 ? 'pass' : maxBlink < 0.55 ? 'warn' : 'fail',
        summary:
          maxBlink < 0.35
            ? 'Both eyes appear open and clearly visible.'
            : 'One or both eyes appear closed or squinting.',
      });
    }

    // Neutral expression & closed mouth
    if (!exprPolicy.neutralRequired && !exprPolicy.mouthClosedRequired) {
      checks.push({
        id: 'expression',
        category: 'expression',
        title: 'Neutral Expression & Closed Mouth',
        status: 'skipped',
        summary: `Relaxed for children under 3 years old per ${rules.countryName} guidelines.`,
      });
    } else {
      const mouthOpenFail = exprPolicy.mouthClosedRequired && jawOpen > 0.18;
      const smileFail = exprPolicy.neutralRequired && mouthSmile > 0.32;
      const frownWarn = exprPolicy.neutralRequired && mouthFrown > 0.45;

      const reasons: string[] = [];
      if (mouthOpenFail) reasons.push('mouth appears open');
      if (smileFail) reasons.push('smiling detected');
      if (frownWarn) reasons.push('frowning detected');

      checks.push({
        id: 'expression',
        category: 'expression',
        title: 'Neutral Expression & Closed Mouth',
        status:
          mouthOpenFail || smileFail ? 'fail' : frownWarn ? 'warn' : 'pass',
        summary:
          reasons.length === 0
            ? 'Neutral expression with mouth closed.'
            : `Non-neutral expression: ${reasons.join(', ')}.`,
      });
    }
  }

  // 7. Sharpness / Focus
  if (metrics.sharpnessScore !== undefined) {
    const s = metrics.sharpnessScore;
    checks.push({
      id: 'sharpness',
      category: 'quality',
      title: 'Focus & Sharpness',
      status:
        s >= rules.minSharpnessScore
          ? 'pass'
          : s >= rules.minSharpnessScore * 0.6
            ? 'warn'
            : 'fail',
      summary:
        s >= rules.minSharpnessScore
          ? 'Face appears crisp and in focus.'
          : 'Photo appears slightly soft or motion-blurred.',
      measuredValue: `Score ${Math.round(s)}`,
      expectedRange: `≥ ${rules.minSharpnessScore}`,
    });
  }

  // 8. Background Color & Uniformity
  if (metrics.background && metrics.background.pixelCount > 0) {
    const { meanLuminance, meanSaturation, luminanceStdDev } = metrics.background;
    const brightEnough = meanLuminance >= rules.background.minMeanLuminance;
    const neutralColor = meanSaturation <= rules.background.maxMeanSaturation;
    const uniformEnough = luminanceStdDev <= rules.background.maxLuminanceStdDev;

    const issues: string[] = [];
    if (!brightEnough) issues.push('background too dark');
    if (!neutralColor) issues.push('coloured/tinted background');
    if (!uniformEnough) issues.push('uneven shadows or clutter');

    const pureWhiteWarn =
      Boolean(rules.background.warnIfPureWhite) &&
      brightEnough &&
      neutralColor &&
      uniformEnough &&
      meanLuminance >= 245 &&
      meanSaturation <= 0.03;

    const fail = !brightEnough || !neutralColor;
    checks.push({
      id: 'background',
      category: 'background',
      title: rules.background.title ?? 'Plain White / Light Grey Background',
      status: pureWhiteWarn
        ? 'warn'
        : issues.length === 0
          ? 'pass'
          : fail
            ? 'fail'
            : 'warn',
      summary: pureWhiteWarn
        ? 'Background appears pure white. Official OCI guidelines prefer a plain light-coloured (off-white / light grey) background.'
        : issues.length === 0
          ? 'Background is plain, light, and uniform.'
          : `Background issue: ${issues.join(', ')}.`,
      detail: rules.background.allowedDescriptions,
      measuredValue: `Brightness ${Math.round(meanLuminance)}/255, Uniformity σ=${Math.round(luminanceStdDev)}`,
    });
  }

  // 9. Lighting Evenness & Glare
  if (metrics.lighting) {
    const { leftRightDiff, clippedHighlightRatio } = metrics.lighting;
    const evenOk = leftRightDiff <= rules.lighting.maxLeftRightDiff;
    const glareOk = clippedHighlightRatio <= rules.lighting.maxClippedHighlightRatio;

    const issues: string[] = [];
    if (!evenOk) issues.push('uneven side shadows across face');
    if (!glareOk) issues.push('harsh flash highlights on skin');

    checks.push({
      id: 'lighting',
      category: 'background',
      title: 'Even Lighting & No Shadows',
      status: issues.length === 0 ? 'pass' : 'warn',
      summary:
        issues.length === 0
          ? 'Face illumination looks balanced without harsh highlights.'
          : `Lighting warning: ${issues.join(', ')}.`,
    });
  }

  // 10. Eye Glare / Red-Eye Heuristic
  if (metrics.eyeAppearance) {
    const { specularGlareRatio, redEyeRatio } = metrics.eyeAppearance;
    const glareWarn = specularGlareRatio > 0.08;
    const redEyeFail = redEyeRatio > 0.02;

    checks.push({
      id: 'eye_artifacts',
      category: 'appearance',
      title: 'No Red-Eye or Lens Glare',
      status: redEyeFail ? 'fail' : glareWarn ? 'warn' : 'pass',
      summary: redEyeFail
        ? 'Possible red-eye detected in iris region.'
        : glareWarn
          ? 'Bright specular glare detected near eyes (check for glasses reflections).'
          : 'No red-eye or heavy lens reflection detected.',
    });
  }

  return finalizeReport(rules.id, profile, checks, metrics.overlay);
}

function finalizeReport(
  jurisdictionId: string,
  profile: ApplicantProfile,
  checks: ComplianceCheckResult[],
  overlay?: ComplianceReport['overlay']
): ComplianceReport {
  const passCount = checks.filter((c) => c.status === 'pass').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const failCount = checks.filter((c) => c.status === 'fail').length;
  const overallStatus = failCount > 0 ? 'fail' : warnCount > 0 ? 'warn' : 'pass';

  return {
    jurisdictionId,
    profile,
    overallStatus,
    passCount,
    warnCount,
    failCount,
    checks,
    overlay,
  };
}

/**
 * Runs MediaPipe Face Landmarker + Image Segmenter + Canvas pixel analyzers
 * on the cropped passport canvas and evaluates against the active rule set.
 */
export async function analyzePassportCanvas(
  canvas: HTMLCanvasElement,
  rules: JurisdictionRuleSet,
  profile: ApplicantProfile,
  crownYOverrideNorm?: number
): Promise<ComplianceReport> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Unable to read canvas pixels');

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const [landmarker, segmenter] = await Promise.all([
    getFaceLandmarker(),
    getImageSegmenter().catch(() => null),
  ]);

  const faceResult = landmarker.detect(canvas);
  const faceCount = faceResult.faceLandmarks.length;

  const metrics: ExtractedPhotoMetrics = {
    imageWidthPx: canvas.width,
    imageHeightPx: canvas.height,
    faceCount,
  };

  // Background & head-top segmentation via ImageSegmenter (with border-strip fallback)
  let categoryMask: Uint8Array | null = null;
  let maskWidth = canvas.width;
  let maskHeight = canvas.height;
  if (segmenter) {
    try {
      const seg = segmenter.segment(canvas);
      if (seg.categoryMask) {
        categoryMask = new Uint8Array(seg.categoryMask.getAsUint8Array());
        maskWidth = seg.categoryMask.width || canvas.width;
        maskHeight = seg.categoryMask.height || canvas.height;
      }
      seg.close();
    } catch {
      categoryMask = null;
    }
  }

  if (faceCount >= 1) {
    const lm = faceResult.faceLandmarks[0];
    const chin = lm[LANDMARK_CHIN];
    const forehead = lm[LANDMARK_FOREHEAD];
    const leftCheek = lm[LANDMARK_LEFT_CHEEK];
    const rightCheek = lm[LANDMARK_RIGHT_CHEEK];
    const leftEye = lm[LANDMARK_LEFT_EYE_CENTER] ?? lm[159];
    const rightEye = lm[LANDMARK_RIGHT_EYE_CENTER] ?? lm[386];

    const faceCenterX = (leftCheek.x + rightCheek.x) * 0.5;
    const faceHalfW = Math.max(0.1, Math.abs(rightCheek.x - leftCheek.x) * 0.6);
    const headTopYNorm = findHeadTopYFromMask(
      categoryMask,
      maskWidth,
      maskHeight,
      faceCenterX,
      faceHalfW,
      forehead.y
    );
    const eyeCenterY = (leftEye.y + rightEye.y) * 0.5;

    const crownY =
      crownYOverrideNorm !== undefined
        ? crownYOverrideNorm
        : estimateCrownY(forehead.y, chin.y, eyeCenterY, headTopYNorm);

    const headHeightRatio = Math.max(0.05, chin.y - crownY);
    const targetHeightMm = rules.photoDimensionsMm.defaultTarget.height;
    metrics.headHeightMm = headHeightRatio * targetHeightMm;

    metrics.faceCenterOffsetRatio = faceCenterX - 0.5;

    metrics.overlay = {
      chinY: chin.y,
      crownY,
      faceCenterX,
      leftEye: { x: leftEye.x, y: leftEye.y },
      rightEye: { x: rightEye.x, y: rightEye.y },
      headHeightMm: metrics.headHeightMm,
    };

    // Pose from transformation matrix (fallback to eye-line roll if matrix missing)
    const mat = faceResult.facialTransformationMatrixes?.[0]?.data;
    if (mat && mat.length === 16) {
      metrics.poseDeg = extractEulerAnglesDeg(Array.from(mat));
    } else {
      const dx = (rightEye.x - leftEye.x) * canvas.width;
      const dy = (rightEye.y - leftEye.y) * canvas.height;
      metrics.poseDeg = {
        roll: (Math.atan2(dy, dx) * 180) / Math.PI,
        yaw: 0,
        pitch: 0,
      };
    }

    // Expression blendshapes
    const cats = faceResult.faceBlendshapes?.[0]?.categories;
    if (cats) {
      const scoreOf = (name: string) =>
        cats.find((c) => c.categoryName === name)?.score ?? 0;
      metrics.blendshapes = {
        jawOpen: scoreOf('jawOpen'),
        mouthSmile: Math.max(scoreOf('mouthSmileLeft'), scoreOf('mouthSmileRight')),
        mouthFrown: Math.max(scoreOf('mouthFrownLeft'), scoreOf('mouthFrownRight')),
        eyeBlinkLeft: scoreOf('eyeBlinkLeft'),
        eyeBlinkRight: scoreOf('eyeBlinkRight'),
      };
    }

    // Face ROI for sharpness & lighting
    const faceLeftPx = Math.min(leftCheek.x, rightCheek.x) * canvas.width;
    const faceRightPx = Math.max(leftCheek.x, rightCheek.x) * canvas.width;
    const faceTopPx = forehead.y * canvas.height;
    const faceBottomPx = chin.y * canvas.height;
    const faceW = Math.max(10, faceRightPx - faceLeftPx);
    const faceH = Math.max(10, faceBottomPx - faceTopPx);

    metrics.sharpnessScore = computeLaplacianSharpness(imageData, {
      x: faceLeftPx,
      y: faceTopPx,
      width: faceW,
      height: faceH,
    });

    const cheekBoxSize = Math.max(8, faceW * 0.18);
    metrics.lighting = analyzeFaceLighting(
      imageData,
      {
        x: faceLeftPx + faceW * 0.12,
        y: faceTopPx + faceH * 0.45,
        width: cheekBoxSize,
        height: cheekBoxSize,
      },
      {
        x: faceRightPx - faceW * 0.12 - cheekBoxSize,
        y: faceTopPx + faceH * 0.45,
        width: cheekBoxSize,
        height: cheekBoxSize,
      },
      {
        x: faceLeftPx,
        y: faceTopPx,
        width: faceW,
        height: faceH,
      }
    );

    const eyeBoxSize = Math.max(8, faceW * 0.18);
    metrics.eyeAppearance = analyzeEyeGlareAndRedEye(imageData, [
      {
        x: leftEye.x * canvas.width - eyeBoxSize / 2,
        y: leftEye.y * canvas.height - eyeBoxSize / 2,
        width: eyeBoxSize,
        height: eyeBoxSize,
      },
      {
        x: rightEye.x * canvas.width - eyeBoxSize / 2,
        y: rightEye.y * canvas.height - eyeBoxSize / 2,
        width: eyeBoxSize,
        height: eyeBoxSize,
      },
    ]);
  }

  metrics.background = analyzeBackground(imageData, categoryMask);

  return evaluateMetricsAgainstRules(metrics, rules, profile);
}
