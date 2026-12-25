/** Threshold Testimony Vault — switched off in Wave 10 (SIMULATION only). */

import type { CipLegalReviewState } from '../legal-review.ts';

export const TESTIMONY_VAULT_SIMULATION_ENABLED = false as const;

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

export function assertTestimonyVaultDisabledForProduction(): void {
  if (TESTIMONY_VAULT_SIMULATION_ENABLED) {
    throw new Error('testimony vault cannot be enabled in Wave 10 committed code paths');
  }
}