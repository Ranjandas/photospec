import { AU_PASSPORT_RULES } from './presets/au-passport';
import { IN_OCI_RULES } from './presets/in-oci';
import type { ApplicantProfile, ExpressionPolicy, JurisdictionRuleSet } from './types';

const REGISTRY: Record<string, JurisdictionRuleSet> = {
  [AU_PASSPORT_RULES.id]: AU_PASSPORT_RULES,
  [IN_OCI_RULES.id]: IN_OCI_RULES,
};

export const DEFAULT_JURISDICTION_ID = AU_PASSPORT_RULES.id;

export function getJurisdiction(id: string): JurisdictionRuleSet {
  return REGISTRY[id] ?? AU_PASSPORT_RULES;
}

export function listJurisdictions(): JurisdictionRuleSet[] {
  return Object.values(REGISTRY);
}

export function getEffectiveExpressionPolicy(
  rules: JurisdictionRuleSet,
  profile: ApplicantProfile
): ExpressionPolicy {
  if (profile === 'child_under_3' && rules.expression.childOverrides) {
    return {
      ...rules.expression,
      ...rules.expression.childOverrides,
    };
  }
  return {
    neutralRequired: rules.expression.neutralRequired,
    mouthClosedRequired: rules.expression.mouthClosedRequired,
    eyesOpenRequired: rules.expression.eyesOpenRequired,
    gazeForwardRequired: rules.expression.gazeForwardRequired,
  };
}

export function getEffectiveHeadHeightRange(
  rules: JurisdictionRuleSet,
  profile: ApplicantProfile
) {
  if (profile === 'child_under_3' && rules.headHeightMm.child_under_3) {
    return rules.headHeightMm.child_under_3;
  }
  return rules.headHeightMm.adult;
}
