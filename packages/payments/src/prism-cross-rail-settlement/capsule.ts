import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';
import type { FundingFinalityEvidence } from './types.ts';
import type { CrossRailSettlementGraph } from './types.ts';
import { CROSS_RAIL_ORCHESTRATION_SCHEMA } from './constants.ts';

export type SettlementLegCommitment = {
  readonly legId: string;
  readonly kind: string;
  readonly ascLegCommitment: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly assetRail: 'FIAT_LEDGER' | 'CHAIN_NATIVE' | 'SIMULATED_PROVIDER';
};

export type CapsuleWithFinalityBinding = {
  readonly capsuleCommitmentId: string;
  readonly settlementMode: 'SEQUENTIAL';
  readonly legs: readonly SettlementLegCommitment[];
  readonly finalityEvidenceCommitments: readonly string[];
  readonly exposureCommitment: string;
};

function assetRailForKind(kind: string): SettlementLegCommitment['assetRail'] {
  if (kind === 'CHAIN_SETTLEMENT' || kind === 'CUSTODY_NATIVE') {
    return 'CHAIN_NATIVE';
  }
  if (kind === 'EXTERNAL_FUNDING' || kind === 'EXTERNAL_PAYOUT') {
    return 'SIMULATED_PROVIDER';
  }
  return 'FIAT_LEDGER';
}

/** Binds an Economic Settlement Capsule commitment to verified funding finality and exposure state. */
export function bindCapsuleWithFinalityEvidence(input: {
  readonly graph: CrossRailSettlementGraph;
  readonly fundingEvidence: readonly FundingFinalityEvidence[];
  readonly nowIso: string;
}): CapsuleWithFinalityBinding {
  const legs: SettlementLegCommitment[] = input.graph.legs.map((leg) =>
    Object.freeze({
      legId: leg.legId,
      kind: leg.kind,
      ascLegCommitment: leg.ascLegCommitment ?? leg.legId,
      amountMinor: leg.amountMinor.toString(),
      currency: leg.currency,
      assetRail: assetRailForKind(leg.kind),
    }),
  );

  const finalityEvidenceCommitments = input.fundingEvidence.map((row) => row.evidenceId);
  const exposureCommitment = commitCanonical({
    domain: 'prism.cross-rail.capsule-exposure.v1',
    orchestrationId: input.graph.orchestrationId,
    fundingEvidence: finalityEvidenceCommitments,
    sealedAt: input.nowIso,
  });

  const capsuleCommitmentId = commitCanonical({
    domain: CROSS_RAIL_ORCHESTRATION_SCHEMA,
    label: input.graph.capsuleCommitmentId,
    orchestrationId: input.graph.orchestrationId,
    legs: legs.map((l) => l.ascLegCommitment),
    finalityEvidence: finalityEvidenceCommitments,
    exposureCommitment,
    settlementMode: 'SEQUENTIAL',
  });

  return Object.freeze({
    capsuleCommitmentId,
    settlementMode: 'SEQUENTIAL',
    legs: Object.freeze(legs),
    finalityEvidenceCommitments,
    exposureCommitment,
  });
}