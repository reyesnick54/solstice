import type { FundingReleasePolicy } from './taxonomy.ts';
import type { ObservedFinalityClassification, ReconciliationStatus } from './taxonomy.ts';
import type { FundingFinalityEvidence } from './types.ts';

export type ReleasePolicyInput = {
  readonly observedFinality: ObservedFinalityClassification;
  readonly reconciliationStatus: ReconciliationStatus;
  readonly institutionPrefundApproved: boolean;
  readonly providerGuaranteeEvidenceRef: string | null;
  readonly collateralCoverageMinor: bigint;
  readonly exposureMinor: bigint;
};

export function deriveFundingReleasePolicy(input: ReleasePolicyInput): FundingReleasePolicy {
  if (input.providerGuaranteeEvidenceRef) {
    return 'EXPLICITLY_GUARANTEED_PROVIDER';
  }
  if (input.institutionPrefundApproved) {
    return 'INSTITUTION_APPROVED_PREFUNDED';
  }
  if (input.collateralCoverageMinor >= input.exposureMinor && input.exposureMinor > 0n) {
    return 'COLLATERALIZED_COVERED';
  }
  if (
    input.observedFinality === 'ACCOUNTING_RECONCILIATION' ||
    (input.observedFinality === 'CONTRACTUAL_SETTLEMENT_FINALITY' &&
      input.reconciliationStatus === 'MATCHED')
  ) {
    return 'FULLY_SETTLED';
  }
  if (
    input.observedFinality === 'PROVISIONAL_CREDIT' ||
    input.observedFinality === 'OPERATIONAL_AVAILABILITY' ||
    input.observedFinality === 'PROVIDER_CONFIRMATION'
  ) {
    return 'RESTRICTED_PROVISIONAL';
  }
  return 'RESTRICTED_PROVISIONAL';
}

export function assertProviderGuaranteeNotAssumed(evidence: FundingFinalityEvidence): void {
  if (
    evidence.releasePolicy === 'EXPLICITLY_GUARANTEED_PROVIDER' &&
    !evidence.providerGuaranteeEvidenceRef
  ) {
    throw new Error('provider_guarantee_without_contract_evidence');
  }
}