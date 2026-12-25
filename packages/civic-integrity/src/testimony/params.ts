/** Threshold Testimony Vault — switched off in Wave 10 (SIMULATION only). */

import type { CipLegalReviewState } from '../legal-review.ts';

export const TESTIMONY_VAULT_CAPABILITY_ID = 'skyrey-testimony-vault' as const;

export const TESTIMONY_SHAMIR_THRESHOLD = 3 as const;
export const TESTIMONY_SHAMIR_SHARE_COUNT = 5 as const;
export const TESTIMONY_MIN_CUSTODIAN_JURISDICTIONS = 3 as const;

export const TESTIMONY_LEGAL_REVIEW_STATE: CipLegalReviewState = 'RESEARCH_REQUIRED';

export type TestimonyRetentionParameterSet = Readonly<{
  readonly parameterSetId: string;
  readonly legalReviewState: CipLegalReviewState;
  readonly thresholdShares: number;
  readonly totalShares: number;
  readonly retentionYearsFromMonthBucket: number;
  readonly witnessWithdrawalDeadlineDays: number;
  readonly retentionHoldMaxDays: number;
  readonly aggregateSuppressionK: number;
}>;

/** Defaults from ADR-0058 addendum; all parameters RESEARCH_REQUIRED. */
export const SKYREY_TESTIMONY_PARAMS_SIMULATION_V1: TestimonyRetentionParameterSet = Object.freeze({
  parameterSetId: 'skyrey.testimony.params.simulation.v1',
  legalReviewState: 'RESEARCH_REQUIRED',
  thresholdShares: TESTIMONY_SHAMIR_THRESHOLD,
  totalShares: TESTIMONY_SHAMIR_SHARE_COUNT,
  retentionYearsFromMonthBucket: 10,
  witnessWithdrawalDeadlineDays: 30,
  retentionHoldMaxDays: 365,
  aggregateSuppressionK: 5,
});