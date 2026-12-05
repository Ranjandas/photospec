import { describe, expect, it } from 'vitest';
import { AU_PASSPORT_RULES } from '../rules/presets/au-passport';
import { IN_OCI_RULES } from '../rules/presets/in-oci';
import { evaluateMetricsAgainstRules, type ExtractedPhotoMetrics } from './evaluate';

const COMPLIANT_METRICS: ExtractedPhotoMetrics = {
  imageWidthPx: 700,
  imageHeightPx: 900,
  faceCount: 1,
  headHeightMm: 34.0,
  faceCenterOffsetRatio: 0.01,
  poseDeg: { roll: 0.5, yaw: 1.0, pitch: 0.5 },
  blendshapes: {
    jawOpen: 0.02,
    mouthSmile: 0.05,
    mouthFrown: 0.04,
    eyeBlinkLeft: 0.05,
    eyeBlinkRight: 0.04,
  },
  sharpnessScore: 120,
  background: {
    meanLuminance: 235,
    meanSaturation: 0.03,
    luminanceStdDev: 8,
    pixelCount: 50000,
  },
  lighting: {
    leftCheekLuminance: 175,
    rightCheekLuminance: 172,
    leftRightDiff: 3,
    clippedHighlightRatio: 0.005,
  },
  eyeAppearance: {
    specularGlareRatio: 0.01,
    redEyeRatio: 0,
  },
};

describe('Australian Passport Compliance Evaluator', () => {
  it('passes a fully compliant adult photo', () => {
    const report = evaluateMetricsAgainstRules(
      COMPLIANT_METRICS,
      AU_PASSPORT_RULES,
      'adult'
    );
    expect(report.overallStatus).toBe('pass');
    expect(report.failCount).toBe(0);
    expect(report.warnCount).toBe(0);
  });

  it('fails when head height is outside 32-36 mm range', () => {
    const report = evaluateMetricsAgainstRules(
      { ...COMPLIANT_METRICS, headHeightMm: 27.5 },
      AU_PASSPORT_RULES,
      'adult'
    );
    const headCheck = report.checks.find((c) => c.id === 'head_size');
    expect(headCheck?.status).toBe('fail');
    expect(report.overallStatus).toBe('fail');
  });

  it('fails smiling / open mouth for adult, but relaxes expression for child_under_3', () => {
    const smilingMetrics: ExtractedPhotoMetrics = {
      ...COMPLIANT_METRICS,
      blendshapes: {
        ...COMPLIANT_METRICS.blendshapes!,
        jawOpen: 0.45,
        mouthSmile: 0.65,
      },
    };

    const adultReport = evaluateMetricsAgainstRules(
      smilingMetrics,
      AU_PASSPORT_RULES,
      'adult'
    );
    expect(adultReport.checks.find((c) => c.id === 'expression')?.status).toBe('fail');

    const childReport = evaluateMetricsAgainstRules(
      smilingMetrics,
      AU_PASSPORT_RULES,
      'child_under_3'
    );
    expect(childReport.checks.find((c) => c.id === 'expression')?.status).toBe('skipped');
    expect(childReport.overallStatus).toBe('pass');
  });

  it('fails dark or coloured backgrounds', () => {
    const report = evaluateMetricsAgainstRules(
      {
        ...COMPLIANT_METRICS,
        background: {
          meanLuminance: 110,
          meanSaturation: 0.45,
          luminanceStdDev: 35,
          pixelCount: 40000,
        },
      },
      AU_PASSPORT_RULES,
      'adult'
    );
    expect(report.checks.find((c) => c.id === 'background')?.status).toBe('fail');
  });

  it('fails when resolution is below 300 DPI minimum', () => {
    const report = evaluateMetricsAgainstRules(
      { ...COMPLIANT_METRICS, imageWidthPx: 250, imageHeightPx: 320 },
      AU_PASSPORT_RULES,
      'adult'
    );
    expect(report.checks.find((c) => c.id === 'resolution')?.status).toBe('fail');
  });

  it('fails when multiple faces are present', () => {
    const report = evaluateMetricsAgainstRules(
      { ...COMPLIANT_METRICS, faceCount: 2 },
      AU_PASSPORT_RULES,
      'adult'
    );
    expect(report.checks.find((c) => c.id === 'face_count')?.status).toBe('fail');
  });
});

describe('Indian OCI Card Compliance Evaluator', () => {
  const OCI_COMPLIANT: ExtractedPhotoMetrics = {
    ...COMPLIANT_METRICS,
    imageWidthPx: 650,
    imageHeightPx: 650,
    headHeightMm: 33.0,
    background: {
      meanLuminance: 215,
      meanSaturation: 0.08,
      luminanceStdDev: 10,
      pixelCount: 50000,
    },
  };

  it('passes a compliant square light-coloured OCI photo', () => {
    const report = evaluateMetricsAgainstRules(OCI_COMPLIANT, IN_OCI_RULES, 'adult');
    expect(report.overallStatus).toBe('pass');
    expect(report.failCount).toBe(0);
    expect(report.warnCount).toBe(0);
  });

  it('warns when OCI background is pure white', () => {
    const report = evaluateMetricsAgainstRules(
      {
        ...OCI_COMPLIANT,
        background: {
          meanLuminance: 251,
          meanSaturation: 0.01,
          luminanceStdDev: 5,
          pixelCount: 50000,
        },
      },
      IN_OCI_RULES,
      'adult'
    );
    const bgCheck = report.checks.find((c) => c.id === 'background');
    expect(bgCheck?.status).toBe('warn');
    expect(bgCheck?.summary).toContain('pure white');
  });

  it('warns when OCI aspect ratio is rectangular instead of 1:1 square', () => {
    const report = evaluateMetricsAgainstRules(
      { ...OCI_COMPLIANT, imageWidthPx: 620, imageHeightPx: 800 },
      IN_OCI_RULES,
      'adult'
    );
    expect(report.checks.find((c) => c.id === 'resolution')?.status).toBe('warn');
  });

  it('relaxes expression checks for child_under_3 under Indian OCI guidelines', () => {
    const report = evaluateMetricsAgainstRules(
      {
        ...OCI_COMPLIANT,
        blendshapes: {
          ...OCI_COMPLIANT.blendshapes!,
          jawOpen: 0.42,
          mouthSmile: 0.6,
        },
      },
      IN_OCI_RULES,
      'child_under_3'
    );
    const exprCheck = report.checks.find((c) => c.id === 'expression');
    expect(exprCheck?.status).toBe('skipped');
    expect(exprCheck?.summary).toContain('India guidelines');
    expect(report.overallStatus).toBe('pass');
  });
});
