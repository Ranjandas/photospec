export type ApplicantProfile = 'adult' | 'child_under_3';

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'skipped';

export interface RangeMm {
  min: number;
  max: number;
}

export interface ManualCheckItem {
  id: string;
  label: string;
  helpText: string;
  appliesTo?: ApplicantProfile[];
}

export interface ExpressionPolicy {
  neutralRequired: boolean;
  mouthClosedRequired: boolean;
  eyesOpenRequired: boolean;
  gazeForwardRequired: boolean;
}

export interface JurisdictionRuleSet {
  id: string;
  countryCode: string;
  countryName: string;
  documentName: string;
  versionLabel: string;
  referenceUrls: { label: string; url: string }[];
  photoDimensionsMm: {
    width: RangeMm;
    height: RangeMm;
    defaultTarget: { width: number; height: number };
  };
  headHeightMm: {
    measure: 'chin_to_crown';
    adult: RangeMm;
    child_under_3?: RangeMm;
  };
  faceCenterToleranceRatio: number; // Max horizontal center offset as fraction of photo width
  poseThresholdsDeg: {
    maxRoll: number;
    maxYaw: number;
    maxPitch: number;
  };
  expression: ExpressionPolicy & {
    childOverrides?: Partial<ExpressionPolicy>;
  };
  background: {
    title?: string;
    allowedDescriptions: string;
    minMeanLuminance: number; // 0..255
    maxMeanSaturation: number; // 0..1
    maxLuminanceStdDev: number; // uniformity / shadow check
    warnIfPureWhite?: boolean;
  };
  lighting: {
    maxLeftRightDiff: number; // luminance delta between cheeks
    maxClippedHighlightRatio: number; // fraction of blown-out face pixels
  };
  glassesPolicy: 'prohibited_except_medical' | 'allowed_no_glare';
  minDpi: number;
  minSharpnessScore: number; // Laplacian variance threshold
  digitalUploadSpec?: {
    targetPx: { width: number; height: number };
    minPx: number;
    maxPx: number;
    maxFileSizeKb: number;
    portalNote: string;
  };
  captureTip: string;
  printTips: {
    title: string;
    bullets: string[];
  };
  manualChecklist: ManualCheckItem[];
}

export interface ComplianceCheckResult {
  id: string;
  category: 'geometry' | 'pose' | 'expression' | 'quality' | 'background' | 'appearance';
  title: string;
  status: CheckStatus;
  summary: string;
  detail?: string;
  measuredValue?: string;
  expectedRange?: string;
}

export interface ComplianceReport {
  jurisdictionId: string;
  profile: ApplicantProfile;
  overallStatus: 'pass' | 'warn' | 'fail';
  passCount: number;
  warnCount: number;
  failCount: number;
  checks: ComplianceCheckResult[];
  /** Normalized 0..1 coordinates inside the evaluated photo for overlay rendering */
  overlay?: {
    chinY: number;
    crownY: number;
    faceCenterX: number;
    leftEye: { x: number; y: number };
    rightEye: { x: number; y: number };
    headHeightMm: number;
  };
}
