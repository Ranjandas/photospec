import { describe, expect, it } from 'vitest';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { AU_PASSPORT_RULES } from '../rules/presets/au-passport';
import { IN_OCI_RULES } from '../rules/presets/in-oci';
import {
  LANDMARK_CHIN,
  LANDMARK_FOREHEAD,
  LANDMARK_LEFT_CHEEK,
  LANDMARK_LEFT_EYE_CENTER,
  LANDMARK_RIGHT_CHEEK,
  LANDMARK_RIGHT_EYE_CENTER,
} from './autoCrop';
import { computeGuideBoxInVideoNorm, evaluateLiveFrame } from './liveGuidance';

function makeGuideLandmarks(opts: {
  guideBox: { x: number; y: number; width: number; height: number };
  foreheadGy: number;
  eyeGy: number;
  chinGy: number;
  centerGx?: number;
}): NormalizedLandmark[] {
  const arr: NormalizedLandmark[] = Array.from({ length: 478 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 1,
  }));
  const gx = opts.centerGx ?? 0.5;
  const toVx = (x: number) => opts.guideBox.x + x * opts.guideBox.width;
  const toVy = (y: number) => opts.guideBox.y + y * opts.guideBox.height;

  arr[LANDMARK_FOREHEAD] = { x: toVx(gx), y: toVy(opts.foreheadGy), z: 0, visibility: 1 };
  arr[LANDMARK_CHIN] = { x: toVx(gx), y: toVy(opts.chinGy), z: 0, visibility: 1 };
  arr[LANDMARK_LEFT_EYE_CENTER] = { x: toVx(gx - 0.14), y: toVy(opts.eyeGy), z: 0, visibility: 1 };
  arr[LANDMARK_RIGHT_EYE_CENTER] = { x: toVx(gx + 0.14), y: toVy(opts.eyeGy), z: 0, visibility: 1 };
  arr[LANDMARK_LEFT_CHEEK] = { x: toVx(gx - 0.25), y: toVy(0.55), z: 0, visibility: 1 };
  arr[LANDMARK_RIGHT_CHEEK] = { x: toVx(gx + 0.25), y: toVy(0.55), z: 0, visibility: 1 };
  return arr;
}

describe('Smart Camera Live Guidance & Viewfinder Geometry', () => {
  it('maps 35:45 mobile and 16:9 laptop object-cover guide boxes accurately', () => {
    // 9:16 mobile portrait container (390x600) with 16:9 landscape video (1920x1080)
    const mobileRes = computeGuideBoxInVideoNorm(1920, 1080, 390, 600, 35 / 45);
    expect(mobileRes.screenBox.width / mobileRes.screenBox.height).toBeCloseTo(35 / 45, 2);
    expect(mobileRes.videoNormBox.x).toBeGreaterThan(0.2);
    expect(mobileRes.videoNormBox.x + mobileRes.videoNormBox.width).toBeLessThan(0.8);

    // 16:9 desktop container (900x560) with 1:1 OCI square guide
    const desktopSquare = computeGuideBoxInVideoNorm(1280, 720, 900, 560, 1.0);
    expect(desktopSquare.screenBox.width).toBeCloseTo(desktopSquare.screenBox.height, 1);
    expect(desktopSquare.videoNormBox.x).toBeGreaterThan(0);
    expect(desktopSquare.videoNormBox.y).toBeGreaterThan(0);
  });

  const guideBox = { x: 0.25, y: 0.15, width: 0.5, height: 0.7 };
  const readyLandmarks = makeGuideLandmarks({
    guideBox,
    foreheadGy: 0.23,
    eyeGy: 0.48,
    chinGy: 0.86,
  });

  it('marks frame ready when size, pose, expression, and light meet AU standards', () => {
    const res = evaluateLiveFrame({
      faceCount: 1,
      landmarks: readyLandmarks,
      poseDeg: { roll: 0.8, yaw: -1.2, pitch: 0.5 },
      blendshapes: { jawOpen: 0.02, mouthSmile: 0.05, eyeBlinkLeft: 0.04, eyeBlinkRight: 0.05 },
      lighting: { meanFaceLuminance: 165, leftRightDiff: 6, borderMeanLuminance: 220 },
      guideBoxNorm: guideBox,
      rules: AU_PASSPORT_RULES,
      profile: 'adult',
      isMirrored: false,
    });
    expect(res.isReady).toBe(true);
    expect(res.headline).toBe('Perfect — hold still!');
    expect(res.pills.size).toBe('ok');
    expect(res.pills.pose).toBe('ok');
    expect(res.pills.expression).toBe('ok');
    expect(res.pills.light).toBe('ok');
    expect(res.pills.background).toBe('idle');
  });

  it('coaches missing face, multi-face, distance, tilt, turn, eyes, smile, and low light in priority order', () => {
    const base = {
      faceCount: 1,
      landmarks: readyLandmarks,
      poseDeg: { roll: 0, yaw: 0, pitch: 0 },
      blendshapes: { jawOpen: 0.01, mouthSmile: 0.02, eyeBlinkLeft: 0.02, eyeBlinkRight: 0.02 },
      lighting: { meanFaceLuminance: 160, leftRightDiff: 5, borderMeanLuminance: 210 },
      guideBoxNorm: guideBox,
      rules: AU_PASSPORT_RULES,
      profile: 'adult' as const,
      isMirrored: true,
    };

    expect(evaluateLiveFrame({ ...base, faceCount: 0, landmarks: null }).headline).toContain(
      'Position your face'
    );
    expect(evaluateLiveFrame({ ...base, faceCount: 2 }).headline).toContain('Only one person');

    const smallFace = makeGuideLandmarks({
      guideBox,
      foreheadGy: 0.35,
      eyeGy: 0.48,
      chinGy: 0.65,
    });
    expect(evaluateLiveFrame({ ...base, landmarks: smallFace }).headline).toContain('Move closer');

    const hugeFace = makeGuideLandmarks({
      guideBox,
      foreheadGy: 0.14,
      eyeGy: 0.46,
      chinGy: 0.94,
    });
    expect(evaluateLiveFrame({ ...base, landmarks: hugeFace }).headline).toContain(
      'Move slightly further back'
    );

    expect(evaluateLiveFrame({ ...base, poseDeg: { roll: 11, yaw: 0, pitch: 0 } }).headline).toContain(
      'Level your head'
    );
    expect(evaluateLiveFrame({ ...base, poseDeg: { roll: 0, yaw: 16, pitch: 0 } }).headline).toContain(
      'Look straight'
    );
    expect(
      evaluateLiveFrame({
        ...base,
        blendshapes: { ...base.blendshapes, eyeBlinkLeft: 0.72 },
      }).headline
    ).toContain('eyes open');

    const smilingInput = {
      ...base,
      blendshapes: { ...base.blendshapes, mouthSmile: 0.65 },
    };
    expect(evaluateLiveFrame(smilingInput).headline).toContain('Relax expression');
    expect(evaluateLiveFrame({ ...smilingInput, profile: 'child_under_3' }).isReady).toBe(true);

    expect(
      evaluateLiveFrame({
        ...base,
        lighting: { meanFaceLuminance: 42, leftRightDiff: 4, borderMeanLuminance: 80 },
      }).headline
    ).toContain('brighter');

    // Top-clipped face (head near top edge of viewfinder) should coach lowering face, not moving closer
    const topClipped = makeGuideLandmarks({
      guideBox,
      foreheadGy: -0.22,
      eyeGy: -0.05,
      chinGy: 0.12,
    });
    const topRes = evaluateLiveFrame({ ...base, landmarks: topClipped });
    expect(topRes.headline).toContain('Lower face');
    expect(topRes.headHeightMm).toBeGreaterThan(15);
  });

  it('validates Indian OCI 51x51mm framing cleanly', () => {
    const ociLandmarks = makeGuideLandmarks({
      guideBox,
      foreheadGy: 0.25,
      eyeGy: 0.46,
      chinGy: 0.77,
    });
    const res = evaluateLiveFrame({
      faceCount: 1,
      landmarks: ociLandmarks,
      poseDeg: { roll: 0, yaw: 1, pitch: 0 },
      blendshapes: { jawOpen: 0.02, mouthSmile: 0.02, eyeBlinkLeft: 0.03, eyeBlinkRight: 0.03 },
      lighting: { meanFaceLuminance: 170, leftRightDiff: 5, borderMeanLuminance: 215 },
      guideBoxNorm: guideBox,
      rules: IN_OCI_RULES,
      profile: 'adult',
      isMirrored: false,
    });
    expect(res.isReady).toBe(true);
    expect(res.headHeightMm).toBeGreaterThanOrEqual(28);
    expect(res.headHeightMm).toBeLessThanOrEqual(38);
  });

  it('coaches users away from cluttered or dark/coloured backgrounds before capture', () => {
    const base = {
      faceCount: 1,
      landmarks: readyLandmarks,
      poseDeg: { roll: 0, yaw: 0, pitch: 0 },
      blendshapes: { jawOpen: 0.01, mouthSmile: 0.02, eyeBlinkLeft: 0.02, eyeBlinkRight: 0.02 },
      guideBoxNorm: guideBox,
      rules: AU_PASSPORT_RULES,
      profile: 'adult' as const,
      isMirrored: false,
    };

    const cluttered = evaluateLiveFrame({
      ...base,
      lighting: {
        meanFaceLuminance: 165,
        leftRightDiff: 5,
        borderMeanLuminance: 205,
        bgMeanLuminance: 205,
        bgMeanSaturation: 0.05,
        bgLuminanceStdDev: 48,
        bgEdgeEnergy: 22,
      },
    });
    expect(cluttered.pills.background).toBe('bad');
    expect(cluttered.isReady).toBe(false);
    expect(cluttered.headline).toBe('Move to a plain, uncluttered background');

    const darkBg = evaluateLiveFrame({
      ...base,
      lighting: {
        meanFaceLuminance: 165,
        leftRightDiff: 5,
        borderMeanLuminance: 95,
        bgMeanLuminance: 95,
        bgMeanSaturation: 0.35,
        bgLuminanceStdDev: 12,
        bgEdgeEnergy: 4,
      },
    });
    expect(darkBg.pills.background).toBe('bad');
    expect(darkBg.isReady).toBe(false);
    expect(darkBg.headline).toBe('Move in front of a plain light wall');

    const cleanBg = evaluateLiveFrame({
      ...base,
      lighting: {
        meanFaceLuminance: 165,
        leftRightDiff: 5,
        borderMeanLuminance: 225,
        bgMeanLuminance: 225,
        bgMeanSaturation: 0.04,
        bgLuminanceStdDev: 9,
        bgEdgeEnergy: 3,
      },
    });
    expect(cleanBg.pills.background).toBe('ok');
    expect(cleanBg.isReady).toBe(true);
    expect(cleanBg.headline).toBe('Perfect — hold still!');
  });
});
