/**
 * ATLAS conditional settlement, PRISM ESC, ASC, Verified Economic Receipt, and PEG observation slots.
 * Verification and predicates only — no Execution Authority minting.
 */

import { vdelDomainHash } from './crypto.ts';
import type { EconomicPerformanceCertificate, VerifiedDeliveryCommitment } from './types.ts';

export type AtlasConditionalPaymentSlot = {
  readonly workflowRef: string;
  readonly conditionId: string;
  readonly deliveryPredicateSatisfied: boolean;
  readonly verifiedDeliveryCommitmentId: string;
  readonly eligibleAmountMinor: string;
  readonly doesNotCreateFinancialAuthority: true;
};

export function bindVerifiedDeliveryToAtlasConditional(input: {
  readonly workflowRef: string;
  readonly conditionId: string;
  readonly commitment: VerifiedDeliveryCommitment;
  readonly predicateSatisfied: boolean;
  readonly eligibleAmountMinor: string;
}): AtlasConditionalPaymentSlot {
  return Object.freeze({
    workflowRef: input.workflowRef,
    conditionId: input.conditionId,
    deliveryPredicateSatisfied: input.predicateSatisfied,
    verifiedDeliveryCommitmentId: input.commitment.commitmentId,
    eligibleAmountMinor: input.eligibleAmountMinor,
    doesNotCreateFinancialAuthority: true,
  });
}

export type PrismEscDeliveryBinding = {
  readonly capsuleCommitmentId: string;
  readonly verifiedDeliveryEvidenceCommitmentId: string;
  readonly payableAmountMinor: string;
  readonly contractualConditionsDigest: string;
  readonly financialAuthorizationRef: string | null;
};

export function bindVerifiedDeliveryToEsc(input: {
  readonly capsuleCommitmentId: string;
  readonly commitment: VerifiedDeliveryCommitment;
  readonly payableAmountMinor: string;
  readonly specificationCommitmentId: string;
  readonly financialAuthorizationRef: string | null;
}): PrismEscDeliveryBinding {
  const contractualConditionsDigest = vdelDomainHash({
    kind: 'ESC_DELIVERY_BINDING',
    specificationCommitmentId: input.specificationCommitmentId,
    assurance: input.commitment.assuranceClassification,
    authorizedQuantity: input.commitment.authorizedQuantity,
  });
  return Object.freeze({
    capsuleCommitmentId: input.capsuleCommitmentId,
    verifiedDeliveryEvidenceCommitmentId: input.commitment.evidenceCommitmentId,
    payableAmountMinor: input.payableAmountMinor,
    contractualConditionsDigest,
    financialAuthorizationRef: input.financialAuthorizationRef,
  });
}

export type PegVerifiedActivityObservation = {
  readonly schema: 'sunrey.peg.verified-delivery-observation.v1';
  readonly agreementRef: string;
  readonly productiveAssetRef: string;
  readonly verifiedQuantity: string;
  readonly measurementUnit: string;
  readonly commitmentId: string;
  readonly assuranceClassification: string;
  readonly mayNotMintMoonRey: true;
  readonly mayNotSetExchangePrice: true;
};

export function recordPegVerifiedActivity(input: {
  readonly agreementRef: string;
  readonly productiveAssetRef: string;
  readonly commitment: VerifiedDeliveryCommitment;
  readonly specificationProductiveAssetRef: string;
}): PegVerifiedActivityObservation {
  return Object.freeze({
    schema: 'sunrey.peg.verified-delivery-observation.v1',
    agreementRef: input.agreementRef,
    productiveAssetRef: input.specificationProductiveAssetRef,
    verifiedQuantity: input.commitment.authorizedQuantity,
    measurementUnit: 'canonical',
    commitmentId: input.commitment.commitmentId,
    assuranceClassification: input.commitment.assuranceClassification,
    mayNotMintMoonRey: true,
    mayNotSetExchangePrice: true,
  });
}

export type NexusVerifiedEconomicReceiptSlot = {
  readonly receiptRef: string;
  readonly performanceCertificateId: string;
  readonly deliveryEvidenceCommitmentId: string;
  readonly settlementCertificateRef: string | null;
};

export function bindAscAndVerifiedReceipt(input: {
  readonly performanceCertificate: EconomicPerformanceCertificate;
  readonly settlementCertificateRef: string | null;
}): NexusVerifiedEconomicReceiptSlot {
  return Object.freeze({
    receiptRef: `ver:${input.performanceCertificate.certificateId}`,
    performanceCertificateId: input.performanceCertificate.certificateId,
    deliveryEvidenceCommitmentId: input.performanceCertificate.verifiedDeliveryCommitmentId,
    settlementCertificateRef: input.settlementCertificateRef,
  });
}

export type MoonReyObservationPort = {
  readonly submitDeliveryEvidenceObservation: (commitmentId: string) => { readonly accepted: boolean; readonly issuedMr: false };
};

export const MOONREY_DELIVERY_OBSERVATION_PORT: MoonReyObservationPort = Object.freeze({
  submitDeliveryEvidenceObservation() {
    return Object.freeze({ accepted: true, issuedMr: false });
  },
});