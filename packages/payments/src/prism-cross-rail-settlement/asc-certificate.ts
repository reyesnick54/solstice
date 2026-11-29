import { bindDomainCommitments } from '../../../sunrey-chain/src/atlas/settlement-certificate/commitment.ts';
import type { SettlementFinalityClassification } from '../../../sunrey-chain/src/atlas/settlement-lifecycle/constants.ts';
import type { FundingFinalityEvidence } from './types.ts';
import type { CrossRailSettlementLeg } from './types.ts';
import type { ObservedFinalityClassification } from './taxonomy.ts';

const OBSERVED_TO_ASC: Readonly<Record<ObservedFinalityClassification, SettlementFinalityClassification>> =
  Object.freeze({
    UNKNOWN: 'UNKNOWN',
    TECHNICAL_TRANSACTION_ACCEPTANCE: 'PROVIDER_ACKNOWLEDGED',
    PROVIDER_CONFIRMATION: 'PROVIDER_ACKNOWLEDGED',
    PROVISIONAL_CREDIT: 'PROVISIONAL',
    OPERATIONAL_AVAILABILITY: 'PROVISIONAL',
    BLOCKCHAIN_FINALITY: 'PROVIDER_ACKNOWLEDGED',
    CONTRACTUAL_SETTLEMENT_FINALITY: 'INSTITUTIONALLY_FINAL',
    LEGAL_FINALITY: 'INSTITUTIONALLY_FINAL',
    ACCOUNTING_RECONCILIATION: 'RECONCILED_FINAL',
  });

export type CrossRailAscLegBinding = {
  readonly leg: CrossRailSettlementLeg;
  readonly fundingEvidence: FundingFinalityEvidence | null;
  readonly ascFinalityClassification: SettlementFinalityClassification;
  readonly settlementFinalityCommitment: ReturnType<typeof bindDomainCommitments>['settlementFinalityCommitment'];
  readonly legComplete: boolean;
};

export function bindAscLegWithVerifiedFinality(input: {
  readonly leg: CrossRailSettlementLeg;
  readonly fundingEvidence: FundingFinalityEvidence | null;
  readonly economicIntentCommitment: string;
  readonly authorizationEvidenceCommitment: string;
  readonly authorizedPrincipalCommitment: string;
  readonly policyCommitment: string;
  readonly reservationCommitment: string;
  readonly executionEvidenceRoot: string;
  readonly reconciliationEvidenceCommitment: string;
}): CrossRailAscLegBinding {
  const observed: ObservedFinalityClassification =
    input.fundingEvidence?.observedFinalityClassification ?? 'UNKNOWN';
  const ascFinality = OBSERVED_TO_ASC[observed];
  const bindings = bindDomainCommitments({
    economicIntentCommitment: input.economicIntentCommitment,
    authorizationEvidenceCommitment: input.authorizationEvidenceCommitment,
    authorizedPrincipalCommitment: input.authorizedPrincipalCommitment,
    policyCommitment: input.policyCommitment,
    reservationCommitment: input.reservationCommitment,
    executionEvidenceRoot: input.executionEvidenceRoot,
    finalityClassification: ascFinality,
    reconciliationEvidenceCommitment: input.reconciliationEvidenceCommitment,
  });

  const legComplete =
    input.leg.state === 'RECONCILED' ||
    (input.leg.state === 'FINALITY_OBSERVED' && ascFinality !== 'PROVISIONAL' && ascFinality !== 'UNKNOWN');

  return Object.freeze({
    leg: input.leg,
    fundingEvidence: input.fundingEvidence,
    ascFinalityClassification: ascFinality,
    settlementFinalityCommitment: bindings.settlementFinalityCommitment,
    legComplete,
  });
}