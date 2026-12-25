import type { TestimonyCustodianSet } from '../custody/custodian-set.ts';
import { custodianSetCoversJurisdictions } from '../custody/custodian-set.ts';

export type TestimonyCustodianPolicyRefusal =
  | 'JURISDICTION_COVERAGE_INSUFFICIENT'
  | 'THRESHOLD_NOT_MET'
  | 'CUSTODIAN_SET_VERSION_MISMATCH';

export type TestimonyCustodianPolicyEvaluation =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: TestimonyCustodianPolicyRefusal };

export function evaluateTestimonyCustodianPolicy(input: {
  readonly custodianSet: TestimonyCustodianSet;
  readonly expectedCustodianSetId: string;
  readonly requiredJurisdictions: readonly string[];
  readonly sharesPresent: number;
}): TestimonyCustodianPolicyEvaluation {
  if (input.custodianSet.custodianSetId !== input.expectedCustodianSetId) {
    return { ok: false, reason: 'CUSTODIAN_SET_VERSION_MISMATCH' };
  }
  if (input.sharesPresent < input.custodianSet.threshold) {
    return { ok: false, reason: 'THRESHOLD_NOT_MET' };
  }
  if (!custodianSetCoversJurisdictions(input.custodianSet, input.requiredJurisdictions)) {
    return { ok: false, reason: 'JURISDICTION_COVERAGE_INSUFFICIENT' };
  }
  return { ok: true };
}