/** Threshold Testimony Vault — switched off in Wave 10 (SIMULATION only). */

import type { CipLegalReviewState } from '../legal-review.ts';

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
  thresholdShares: 3,
  totalShares: 5,
  retentionYearsFromMonthBucket: 10,
  witnessWithdrawalDeadlineDays: 30,
  retentionHoldMaxDays: 365,
  aggregateSuppressionK: 5,
});