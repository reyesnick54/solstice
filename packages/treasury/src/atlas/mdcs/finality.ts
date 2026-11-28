import type { SettlementFinalityStage } from './taxonomy.ts';
import type { SettlementLegSubmissionOutcome } from './types.ts';

const FINALITY_RANK: Record<SettlementFinalityStage, number> = {
  REQUEST_ACCEPTED: 1,
  PROVIDER_ACKNOWLEDGEMENT: 2,
  FUNDS_RESERVED: 3,
  PROVISIONAL_SETTLEMENT: 4,
  REVERSIBLE_SETTLEMENT: 5,
  IRREVERSIBLE_SETTLEMENT: 6,
  RECONCILED_SETTLEMENT: 7,
};

export function finalityAtLeast(observed: SettlementFinalityStage, required: SettlementFinalityStage): boolean {
  return FINALITY_RANK[observed] >= FINALITY_RANK[required];
}

export function finalityIsReversible(stage: SettlementFinalityStage): boolean {
  return FINALITY_RANK[stage] < FINALITY_RANK.IRREVERSIBLE_SETTLEMENT;
}

export function submissionImpliedFinality(outcome: SettlementLegSubmissionOutcome): SettlementFinalityStage | null {
  if (outcome.kind === 'REJECTED' || outcome.kind === 'LEG_UNAVAILABLE') {
    return null;
  }
  if (outcome.kind === 'SUBMISSION_UNKNOWN') {
    return 'REQUEST_ACCEPTED';
  }
  return outcome.finalityStage;
}

export const HTTP_ACCEPTANCE_IS_NOT_SETTLEMENT = true as const;