import type { JurisdictionRuleSet } from '../types';

/**
 * Indian Overseas Citizen of India (OCI) Card Photo Standards.
 * Distinct from Indian Passport rules (which use 35×45 mm / 2×2" depending on portal).
 *
 * Official references:
 * - https://ociservices.gov.in/Photo-Spec-FINAL.pdf
 * - https://cgivancouver.gov.in/public_files/assets/pdf/OCI_Photo_Specification.pdf
 * - https://visa.vfsglobal.com/one-pager/india/united-states-of-america/passport-services/pdf/photo-specifiation.pdf
 */
export const IN_OCI_RULES: JurisdictionRuleSet = {
  id: 'in-oci',
  countryCode: 'IN',
  countryName: 'India',
  documentName: 'Indian OCI Card',
  versionLabel: 'MHA / OCI Portal Guidelines',
  referenceUrls: [
    {
      label: 'OCI Photo Specification (ociservices.gov.in PDF)',
      url: 'https://ociservices.gov.in/Photo-Spec-FINAL.pdf',
    },
    {
      label: 'Consulate General OCI Photo Spec (PDF)',
      url: 'https://cgivancouver.gov.in/public_files/assets/pdf/OCI_Photo_Specification.pdf',
    },
    {
      label: 'VFS Global Photo Specification (PDF)',
      url: 'https://visa.vfsglobal.com/one-pager/india/united-states-of-america/passport-services/pdf/photo-specifiation.pdf',
    },
  ],
  photoDimensionsMm: {
    width: { min: 50.8, max: 51 },
    height: { min: 50.8, max: 51 },
    defaultTarget: { width: 51, height: 51 },
  },
  headHeightMm: {
    measure: 'chin_to_crown',
    adult: { min: 28, max: 38 },
    child_under_3: { min: 25, max: 38 },
  },
  faceCenterToleranceRatio: 0.08,
  poseThresholdsDeg: {
    maxRoll: 5,
    maxYaw: 8,
    maxPitch: 10,
  },
  expression: {
    neutralRequired: true,
    mouthClosedRequired: true,
    eyesOpenRequired: true,
    gazeForwardRequired: true,
    childOverrides: {
      neutralRequired: false,
      mouthClosedRequired: false,
      gazeForwardRequired: false,
    },
  },
  background: {
    title: 'Plain Light-Coloured Background (Not Pure White)',
    allowedDescriptions:
      'Plain light-coloured (off-white, cream, or light grey — not pure white) with no patterns or shadows',
    minMeanLuminance: 170,
    maxMeanSaturation: 0.24,
    maxLuminanceStdDev: 28,
    warnIfPureWhite: true,
  },
  lighting: {
    maxLeftRightDiff: 28,
    maxClippedHighlightRatio: 0.06,
  },
  glassesPolicy: 'prohibited_except_medical',
  minDpi: 300,
  minSharpnessScore: 45,
  digitalUploadSpec: {
    targetPx: { width: 600, height: 600 },
    minPx: 200,
    maxPx: 1500,
    maxFileSizeKb: 200,
    portalNote: 'Exports 600×600 px JPEG ≤ 200 KB ready for ociservices.gov.in',
  },
  captureTip:
    'Have someone take the photo with your rear camera from ~1.5 m away against a plain light-coloured wall (light grey, off-white, or cream — avoid pure white walls and avoid wearing a white shirt). Keep your full head and top of shoulders centered with even, shadowless lighting.',
  printTips: {
    title: 'OCI Physical Print & Online Portal Tips',
    bullets: [
      'Physical prints must be 2×2 inches (51×51 mm) square in colour on high-quality photo paper; 5×7" fits 6 photos cleanly while 6×4" fits 2 photos with wide safe margins.',
      'Choose Fit to Page / Original Size and turn OFF Auto-Crop and Auto-Enhance at photo kiosks so prints remain exact 51×51 mm.',
      'Use Single Digital Photo (600×600 px JPEG ≤ 200 KB) for the ociservices.gov.in online upload — the uploaded image must be identical to the physical prints submitted.',
    ],
  },
  manualChecklist: [
    {
      id: 'recent_6_months',
      label: 'Photo taken within the last 6 months',
      helpText: 'Must reflect your current appearance.',
    },
    {
      id: 'light_colored_not_white',
      label: 'Plain light-coloured background (not pure white) & contrasting clothing',
      helpText:
        'Official OCI guidelines prefer an off-white, cream, or light-grey backdrop (not pure white). Avoid wearing white so your shoulders contrast clearly.',
    },
    {
      id: 'no_retouching_shadows',
      label: 'No heavy shadows, glare, or digital retouching / filters',
      helpText:
        'Natural skin tones and continuous-tone lighting with zero beauty filters or background editing.',
    },
    {
      id: 'no_glasses_edges_visible',
      label: 'Eyeglasses removed & full face edges visible',
      helpText:
        'Remove glasses to avoid reflections or automated portal rejection. Head coverings are allowed for religious reasons only without obscuring chin-to-forehead.',
    },
    {
      id: 'matching_digital_and_print',
      label: 'Same identical photo used for ociservices.gov.in & physical 2×2" prints',
      helpText:
        'The online portal JPEG and the physical 2×2" prints attached to your application must be the exact same photograph.',
    },
  ],
};
