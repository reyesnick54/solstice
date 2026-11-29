import type { ReconciliationStatus } from './taxonomy.ts';
import type { CrossRailSettlementLeg, FundingFinalityEvidence } from './types.ts';

export type ReconciliationBoundary = {
  readonly boundaryId: string;
  readonly legId: string;
  readonly providerRef: string | null;
  readonly expectedMinor: bigint;
  readonly observedMinor: bigint | null;
  readonly status: ReconciliationStatus;
};

export function reconcileFundingAtBoundary(
  funding: FundingFinalityEvidence,
  observedMinor: bigint | null,
): ReconciliationStatus {
  if (observedMinor === null) {
    return 'PENDING';
  }
  if (observedMinor !== funding.confirmedAmountMinor) {
    return 'EXCEPTION';
  }
  return 'MATCHED';
}

export function reconcileSettlementLeg(
  leg: CrossRailSettlementLeg,
  observedMinor: bigint | null,
): ReconciliationBoundary {
  const status: ReconciliationStatus =
    observedMinor === null
      ? 'PENDING'
      : observedMinor === leg.amountMinor
        ? 'MATCHED'
        : 'EXCEPTION';
  return Object.freeze({
    boundaryId: `boundary:${leg.legId}`,
    legId: leg.legId,
    providerRef: leg.fundingEvidenceId,
    expectedMinor: leg.amountMinor,
    observedMinor,
    status,
  });
}