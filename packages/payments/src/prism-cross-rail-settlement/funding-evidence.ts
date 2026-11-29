import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';
import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import { FUNDING_FINALITY_EVIDENCE_SCHEMA } from './constants.ts';
import { findRailFinalityProfile } from './rail-finality-registry.ts';
import type {
  FundingAvailabilitySemantics,
  FundingReleasePolicy,
  ObservedFinalityClassification,
  ReconciliationStatus,
  ReversalExposureClassification,
} from './taxonomy.ts';
import type { FundingFinalityEvidence } from './types.ts';

export type BuildFundingEvidenceInput = {
  readonly fundingTransactionId: string;
  readonly railId: string;
  readonly sourceEvidenceRefs: readonly string[];
  readonly providerTransactionRef: string | null;
  readonly externalBlockchainRef?: string | null;
  readonly confirmedAmountMinor: bigint;
  readonly currency: CurrencyCode;
  readonly observedFinalityClassification: ObservedFinalityClassification;
  readonly verificationTimestamp: UtcInstant;
  readonly reversalExposureClassification: ReversalExposureClassification;
  readonly evidenceFreshnessSeconds: number;
  readonly reconciliationStatus: ReconciliationStatus;
  readonly releasePolicy: FundingReleasePolicy;
  readonly providerGuaranteeEvidenceRef?: string | null;
};

export function buildFundingFinalityEvidence(input: BuildFundingEvidenceInput): FundingFinalityEvidence {
  const profile = findRailFinalityProfile(input.railId);
  if (!profile) {
    throw new Error(`unknown_rail:${input.railId}`);
  }
  if (input.releasePolicy === 'EXPLICITLY_GUARANTEED_PROVIDER' && !input.providerGuaranteeEvidenceRef) {
    throw new Error('GUARANTEE_REQUIRES_AUTHENTICATED_CONTRACT_EVIDENCE');
  }
  const evidenceId = commitCanonical({
    domain: FUNDING_FINALITY_EVIDENCE_SCHEMA,
    fundingTransactionId: input.fundingTransactionId,
    railId: input.railId,
    amount: input.confirmedAmountMinor.toString(),
    currency: input.currency,
    finality: input.observedFinalityClassification,
    verifiedAt: input.verificationTimestamp,
  });
  return Object.freeze({
    schemaVersion: FUNDING_FINALITY_EVIDENCE_SCHEMA,
    evidenceId,
    fundingTransactionId: input.fundingTransactionId,
    railProfileId: profile.railId,
    sourceEvidenceRefs: Object.freeze([...input.sourceEvidenceRefs]),
    providerTransactionRef: input.providerTransactionRef,
    externalBlockchainRef: input.externalBlockchainRef ?? null,
    confirmedAmountMinor: input.confirmedAmountMinor,
    currency: input.currency,
    observedFinalityClassification: input.observedFinalityClassification,
    verificationTimestamp: input.verificationTimestamp,
    reversalExposureClassification: input.reversalExposureClassification,
    evidenceFreshnessSeconds: input.evidenceFreshnessSeconds,
    reconciliationStatus: input.reconciliationStatus,
    releasePolicy: input.releasePolicy,
    providerGuaranteeEvidenceRef: input.providerGuaranteeEvidenceRef ?? null,
  });
}

export function mapAvailabilityToObservedMinimum(
  availability: FundingAvailabilitySemantics,
): ObservedFinalityClassification {
  switch (availability) {
    case 'NOT_AVAILABLE':
      return 'UNKNOWN';
    case 'PROVISIONAL_CREDIT':
      return 'PROVISIONAL_CREDIT';
    case 'OPERATIONAL_AVAILABILITY':
      return 'OPERATIONAL_AVAILABILITY';
    case 'SETTLED_AVAILABLE':
      return 'CONTRACTUAL_SETTLEMENT_FINALITY';
    case 'INSTITUTION_PREFUNDED':
      return 'LEGAL_FINALITY';
    case 'GUARANTEED_WITH_CONTRACT':
      return 'CONTRACTUAL_SETTLEMENT_FINALITY';
    default:
      return 'UNKNOWN';
  }
}