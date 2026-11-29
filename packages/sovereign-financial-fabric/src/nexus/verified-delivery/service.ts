import { applyVerifiedDelivery, createEmptyAccounting, recordSettlement } from './accounting.ts';
import { attestationBodyCommitment, buildVerifiedDeliveryCommitment } from './commitment.ts';
import { issueEconomicPerformanceCertificate } from './certificates.ts';
import { bindAscAndVerifiedReceipt, bindVerifiedDeliveryToAtlasConditional, bindVerifiedDeliveryToEsc, recordPegVerifiedActivity } from './integration.ts';
import { evaluatePaymentReleasePredicate } from './payment-predicates.ts';
import { evaluateDeliveryEvidence, type DeliveryVerificationContext } from './verification-engine.ts';
import type {
  AgreementDeliveryAccounting,
  ContractualDeliverySpecification,
  ContractualPricingRule,
  DeliveryAttestation,
  DeliveryEvidencePolicy,
  EconomicPerformanceCertificate,
  PaymentReleasePredicateInput,
  VerifiedDeliveryCommitment,
  VdelSigningCredential,
} from './types.ts';

export type VdelEvidenceVault = {
  seal(kind: string, payload: unknown): { readonly evidenceId: string };
};

export type VdelService = {
  verifyDelivery: (
    ctx: DeliveryVerificationContext,
    attestations: readonly DeliveryAttestation[],
  ) => VerifiedDeliveryCommitment | null;
  evaluatePaymentRelease: (
    predicateId: string,
    spec: ContractualDeliverySpecification,
    pricing: ContractualPricingRule,
    input: PaymentReleasePredicateInput,
    accounting: AgreementDeliveryAccounting,
  ) => ReturnType<typeof evaluatePaymentReleasePredicate>;
  initAccounting: (
    spec: ContractualDeliverySpecification,
    reservedQuantity: string,
    now: string,
  ) => AgreementDeliveryAccounting;
};

export function createVerifiedDeliveryService(vault: VdelEvidenceVault): VdelService {
  return Object.freeze({
    initAccounting: createEmptyAccounting,
    evaluatePaymentRelease: (predicateId, spec, pricing, input, accounting) =>
      evaluatePaymentReleasePredicate(predicateId, spec, pricing, input, accounting.previouslyCompensatedQuantity),
    verifyDelivery(ctx, attestations) {
      const result = evaluateDeliveryEvidence(ctx, attestations);
      vault.seal('NEXUS_DELIVERY_VERIFICATION', { assurance: result.assuranceClassification, reasons: result.reasons });
      if (!result.economicTruthProven && result.assuranceClassification !== 'PARTIALLY_VERIFIED') {
        return null;
      }
      const commitment = buildVerifiedDeliveryCommitment({
        commitmentId: `vdc:${ctx.specification.agreementRef}:${ctx.nowUtc}`,
        specification: ctx.specification,
        capacityReservationRef: attestations[0]?.capacityReservationRef ?? 'reservation:unknown',
        verifiedObservations: result.observations,
        assuranceClassification: result.assuranceClassification,
        verificationPolicyRef: ctx.policy.policyId,
        verificationTimestamp: ctx.nowUtc,
        authorizedQuantity: result.authorizedQuantity,
        attestationCommitments: attestations.map(attestationBodyCommitment),
      });
      vault.seal('NEXUS_VERIFIED_DELIVERY_COMMITMENT', commitment);
      return commitment;
    },
  });
}

export type PartialSettlementResult = {
  readonly commitment: VerifiedDeliveryCommitment;
  readonly accounting: AgreementDeliveryAccounting;
  readonly predicate: ReturnType<typeof evaluatePaymentReleasePredicate>;
  readonly performanceCertificate: EconomicPerformanceCertificate;
  readonly atlasSlot: ReturnType<typeof bindVerifiedDeliveryToAtlasConditional>;
  readonly escBinding: ReturnType<typeof bindVerifiedDeliveryToEsc> | null;
  readonly pegObservation: ReturnType<typeof recordPegVerifiedActivity>;
  readonly verifiedReceiptSlot: ReturnType<typeof bindAscAndVerifiedReceipt>;
};

export function orchestrateMeteredSettlement(input: {
  readonly service: VdelService;
  readonly vault: VdelEvidenceVault;
  readonly ctx: DeliveryVerificationContext;
  readonly attestations: readonly DeliveryAttestation[];
  readonly accounting: AgreementDeliveryAccounting;
  readonly pricing: ContractualPricingRule;
  readonly predicateId: string;
  readonly predicateInput: PaymentReleasePredicateInput;
  readonly atlasWorkflowRef: string;
  readonly atlasConditionId: string;
  readonly escCapsuleCommitmentId: string | null;
  readonly financialAuthorizationRef: string | null;
  readonly settlementCertificateRef: string | null;
  readonly productiveAssetRef: string;
  readonly measurementUnit: string;
  readonly compensatedQuantityForSettlement: string;
  readonly periodStart: string;
  readonly periodEnd: string;
}): PartialSettlementResult | { readonly blocked: string } {
  const commitment = input.service.verifyDelivery(input.ctx, input.attestations);
  if (!commitment) {
    return { blocked: 'VERIFICATION_INSUFFICIENT' };
  }

  const predicate = input.service.evaluatePaymentRelease(
    input.predicateId,
    input.ctx.specification,
    input.pricing,
    input.predicateInput,
    input.accounting,
  );
  if (!predicate.eligible) {
    return { blocked: predicate.reasons[0] ?? 'PREDICATE_FAILED' };
  }

  const applied = applyVerifiedDelivery(input.accounting, {
    authorizedQuantity: commitment.authorizedQuantity,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    pendingPaymentMinor: predicate.eligibleAmountMinor,
    now: input.ctx.nowUtc,
  });
  if (applied.duplicate) {
    return { blocked: 'DUPLICATE_METERING_INTERVAL' };
  }

  const settled = recordSettlement(applied.accounting, {
    compensatedQuantity: input.compensatedQuantityForSettlement,
    settledMinor: predicate.eligibleAmountMinor,
    now: input.ctx.nowUtc,
  });

  const certificate = issueEconomicPerformanceCertificate({
    commercialAgreementRef: input.ctx.specification.agreementRef,
    capacityReservationRef: commitment.capacityReservationRef,
    commitment,
    verificationPolicyRef: input.ctx.policy.policyId,
    measurementUnit: input.measurementUnit,
    financialSettlementEvidenceRef: input.settlementCertificateRef,
    performanceVerifiedAt: input.ctx.nowUtc,
  });

  const atlasSlot = bindVerifiedDeliveryToAtlasConditional({
    workflowRef: input.atlasWorkflowRef,
    conditionId: input.atlasConditionId,
    commitment,
    predicateSatisfied: true,
    eligibleAmountMinor: predicate.eligibleAmountMinor,
  });

  const escBinding =
    input.escCapsuleCommitmentId !== null
      ? bindVerifiedDeliveryToEsc({
          capsuleCommitmentId: input.escCapsuleCommitmentId,
          commitment,
          payableAmountMinor: predicate.eligibleAmountMinor,
          specificationCommitmentId: input.ctx.specification.specificationCommitmentId,
          financialAuthorizationRef: input.financialAuthorizationRef,
        })
      : null;

  const pegObservation = recordPegVerifiedActivity({
    agreementRef: input.ctx.specification.agreementRef,
    productiveAssetRef: input.productiveAssetRef,
    commitment,
    specificationProductiveAssetRef: input.ctx.specification.productiveAssetRef,
  });

  const verifiedReceiptSlot = bindAscAndVerifiedReceipt({
    performanceCertificate: certificate,
    settlementCertificateRef: input.settlementCertificateRef,
  });

  input.vault.seal('NEXUS_DELIVERY_SETTLEMENT', {
    atlasSlot,
    escBinding,
    pegObservation,
    verifiedReceiptSlot,
    settledPaymentMinor: predicate.eligibleAmountMinor,
  });

  return Object.freeze({
    commitment,
    accounting: settled,
    predicate,
    performanceCertificate: certificate,
    atlasSlot,
    escBinding,
    pegObservation,
    verifiedReceiptSlot,
  });
}

export type CreateVerificationContextInput = {
  readonly nowUtc: string;
  readonly specification: ContractualDeliverySpecification;
  readonly policy: DeliveryEvidencePolicy;
  readonly credentials: readonly VdelSigningCredential[];
  readonly priorAttestationIds?: ReadonlySet<string>;
};

export function createVerificationContext(input: CreateVerificationContextInput): DeliveryVerificationContext {
  return Object.freeze({
    nowUtc: input.nowUtc,
    specification: input.specification,
    policy: input.policy,
    credentials: input.credentials,
    priorAttestationIds: input.priorAttestationIds ?? new Set(),
  });
}