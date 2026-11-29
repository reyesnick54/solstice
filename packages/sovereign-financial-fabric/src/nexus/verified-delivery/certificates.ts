import { vdelObjectCommitment } from './crypto.ts';
import { VDEL_PROTOCOL_VERSION, VDEL_SCHEMA_VERSION } from './constants.ts';
import type { DeliveryAssuranceClassification } from './taxonomy.ts';
import type { EconomicPerformanceCertificate, VerifiedDeliveryCommitment } from './types.ts';

export function issueEconomicPerformanceCertificate(input: {
  readonly commercialAgreementRef: string;
  readonly capacityReservationRef: string;
  readonly commitment: VerifiedDeliveryCommitment;
  readonly verificationPolicyRef: string;
  readonly measurementUnit: string;
  readonly financialSettlementEvidenceRef: string | null;
  readonly performanceVerifiedAt: string;
}): EconomicPerformanceCertificate {
  const body = {
    commercialAgreementRef: input.commercialAgreementRef,
    capacityReservationRef: input.capacityReservationRef,
    verifiedDeliveryCommitmentId: input.commitment.commitmentId,
    verificationPolicyRef: input.verificationPolicyRef,
    assuranceClassification: input.commitment.assuranceClassification,
    verifiedServiceQuantity: input.commitment.authorizedQuantity,
    measurementUnit: input.measurementUnit,
    financialSettlementEvidenceRef: input.financialSettlementEvidenceRef,
    performanceVerifiedAt: input.performanceVerifiedAt,
  };
  const certificateId = vdelObjectCommitment({ kind: 'ECONOMIC_PERFORMANCE_CERTIFICATE', ...body });
  return Object.freeze({
    schemaVersion: VDEL_SCHEMA_VERSION,
    certificateId,
    protocolVersion: VDEL_PROTOCOL_VERSION,
    commercialAgreementRef: input.commercialAgreementRef,
    capacityReservationRef: input.capacityReservationRef,
    verifiedDeliveryCommitmentId: input.commitment.commitmentId,
    verificationPolicyRef: input.verificationPolicyRef,
    assuranceClassification: input.commitment.assuranceClassification as DeliveryAssuranceClassification,
    verifiedServiceQuantity: input.commitment.authorizedQuantity,
    measurementUnit: input.measurementUnit,
    financialSettlementEvidenceRef: input.financialSettlementEvidenceRef,
    performanceVerifiedAt: input.performanceVerifiedAt,
    isNotFinancialSettlement: true,
    mayNotIssueNativeToken: true,
  });
}