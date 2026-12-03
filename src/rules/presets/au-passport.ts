import type { JurisdictionRuleSet } from '../types';

/**
 * Australian Passport Photo Standards (Department of Foreign Affairs and Trade / APO).
 *
 * Official references:
 * - https://www.passports.gov.au/help/passport-photos
 * - https://www.passports.gov.au/news/understanding-passport-photo-guidelines
 * - Camera operator guidelines (2026)
 */
export const AU_PASSPORT_RULES: JurisdictionRuleSet = {
  id: 'au-passport',
  countryCode: 'AU',
  countryName: 'Australia',
  documentName: 'Australian Passport',
  versionLabel: 'APO 2026 Guidelines',
  referenceUrls: [
    {
      label: 'Passport photo guidelines (passports.gov.au)',
      url: 'https://www.passports.gov.au/help/passport-photos',
    },
    {
      label: 'Understanding passport photo guidelines',
      url: 'https://www.passports.gov.au/news/understanding-passport-photo-guidelines',
    },
    {
      label: 'Camera operator guidelines (PDF)',
      url: 'https://www.passports.gov.au/sites/default/files/documents/2026-06/Camera%20operator%20guidelines_0.pdf',
    },
  ],
  photoDimensionsMm: {
    width: { min: 35, max: 40 },
    height: { min: 45, max: 50 },
    defaultTarget: { width: 35, height: 45 },
  },
  headHeightMm: {
    measure: 'chin_to_crown',
    adult: { min: 32, max: 36 },
    child_under_3: { min: 30, max: 36 },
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
    allowedDescriptions: 'Plain white or light grey with good contrast against face and hair',
    minMeanLuminance: 185,
    maxMeanSaturation: 0.14,
    maxLuminanceStdDev: 28,
  },
  lighting: {
    maxLeftRightDiff: 28,
    maxClippedHighlightRatio: 0.06,
  },
  glassesPolicy: 'prohibited_except_medical',
  minDpi: 300,
  minSharpnessScore: 45,
  captureTip:
    'Have someone take the photo with your phone’s rear camera from about 1.5 m away against a plain white or light-grey wall, facing even natural light. Avoid close-up selfies and digital filters.',
  printTips: {
    title: 'Officeworks / Kmart / Big W Kiosk Printing Tips',
    bullets: [
      'Select Glossy photo paper (Australian photo kiosks use dye-sublimation on ≥200 gsm paper, which meets APO rules).',
      'Turn OFF Auto-Crop / Auto-Enhance / Red-Eye Correction on the kiosk screen, and choose Fit to Page / Original Size so each photo prints at exact 35×45 mm.',
      'Do not print on a home inkjet printer—the Australian Passport Office requires dye-sublimation prints.',
    ],
  },
  manualChecklist: [
    {
      id: 'recent_6_months',
      label: 'Photo taken within the last 6 months',
      helpText: 'Must be a recent likeness of the applicant.',
    },
    {
      id: 'no_retouching',
      label: 'No digital retouching or background editing',
      helpText:
        'APO strictly prohibits altering the background, removing moles/scars/wrinkles, or applying beauty filters.',
    },
    {
      id: 'no_glasses',
      label: 'No glasses worn (unless medically required)',
      helpText:
        'Glasses are not permitted for Australian passports unless worn for strict medical reasons with a medical certificate and zero lens glare.',
    },
    {
      id: 'face_edges_visible',
      label: 'Hair and headwear do not obscure edges of the face',
      helpText:
        'Hair should be tucked behind ears/pulled back so face edges from chin to forehead are clear. Head coverings are permitted for religious reasons only.',
    },
    {
      id: 'dye_sub_print',
      label: 'Will be printed via dye-sublimation on ≥200 gsm glossy paper',
      helpText:
        'Officeworks, Kmart, Big W, and pharmacy photo kiosks use dye-sublimation. Home inkjet prints are rejected.',
    },
  ],
};
