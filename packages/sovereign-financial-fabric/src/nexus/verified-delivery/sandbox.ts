/**
 * Simulated enterprise GPU-hour procurement (100 GPU-hours @ USD 2.00).
 * Does not issue Execution Authority or post journals.
 */

import { createEmptyAccounting } from './accounting.ts';
import { VDEL_SCHEMA_VERSION } from './constants.ts';
import { signDeliveryAttestation } from './verification-engine.ts';
import {
  VDEL_FIXTURE_AGREEMENT,
  VDEL_FIXTURE_ASSET,
  VDEL_FIXTURE_CUSTOMER,
  VDEL_FIXTURE_NOW,
  VDEL_FIXTURE_PROVIDER,
  VDEL_FIXTURE_RESERVATION,
  VDEL_FIXTURE_WINDOW_END,
  VDEL_FIXTURE_WINDOW_START,
  VDEL_GPU_PRICING,
  vdelFixtureCredentials,
  vdelFixturePolicy,
  vdelFixtureSpecification,
} from './fixtures.ts';
import {
  createVerificationContext,
  createVerifiedDeliveryService,
  orchestrateMeteredSettlement,
  type VdelEvidenceVault,
} from './service.ts';
import type { DeliveryAttestation } from './types.ts';

export type GpuEnterpriseSandboxResult = {
  readonly agreementRef: string;
  readonly reservedQuantity: string;
  readonly maxPaymentMinor: string;
  readonly partialDeliveryQuantity: string;
  readonly partialPaymentMinor: string;
  readonly finalDeliveryQuantity: string;
  readonly finalPaymentMinor: string;
  readonly totalSettledMinor: string;
  readonly remainingObligationQuantity: string;
  readonly performanceCertificates: readonly string[];
  readonly reconciliationPass: boolean;
  readonly mayNotIssueExecutionAuthority: true;
  readonly mayNotMintMoonRey: true;
};

function attestationBase(
  id: string,
  source: DeliveryAttestation['evidenceSource'],
  signer: string,
  qty: string,
  periodStart: string,
  periodEnd: string,
  timestamp: string,
): Omit<DeliveryAttestation, 'signatureHex' | 'verificationStatus'> {
  return Object.freeze({
    schemaVersion: VDEL_SCHEMA_VERSION,
    attestationId: id,
    agreementRef: VDEL_FIXTURE_AGREEMENT,
    capacityReservationRef: VDEL_FIXTURE_RESERVATION,
    productiveAssetIdentity: VDEL_FIXTURE_ASSET,
    evidenceSource: source,
    reportedDeliveryQuantity: qty,
    measurementUnit: 'gpu_hour',
    measurementPeriodStart: periodStart,
    measurementPeriodEnd: periodEnd,
    reportedPerformance: Object.freeze([
      Object.freeze({ metricId: 'utilization_ratio', minimumValue: '0.90', maximumValue: null, unit: 'ratio' }),
    ]),
    measurementUncertainty: '0.01',
    supportingEvidenceRefs: Object.freeze([`evidence:${id}`]),
    attestationTimestamp: timestamp,
    signerIdentityRef: signer,
  });
}

export function runGpuEnterpriseVerifiedDeliverySandbox(vault: VdelEvidenceVault): GpuEnterpriseSandboxResult {
  const credentials = vdelFixtureCredentials();
  const spec = vdelFixtureSpecification();
  const policy = vdelFixturePolicy();
  const service = createVerifiedDeliveryService(vault);

  vault.seal('NEXUS_COMMERCIAL_AGREEMENT', { agreementRef: spec.agreementRef, commitment: spec.specificationCommitmentId });
  vault.seal('CAPACITY_RESERVATION', { reservationRef: VDEL_FIXTURE_RESERVATION, units: '100' });
  vault.seal('FINANCIAL_RESERVATION', { maxMinor: '20000', currency: 'USD' });

  let accounting = createEmptyAccounting(spec, '100', VDEL_FIXTURE_NOW);
  const priorIds = new Set<string>();

  const deviceCred = credentials.find((c) => c.credentialId === 'cred:device:gpu-meter')!;
  const oracleCred = credentials.find((c) => c.credentialId === 'cred:oracle:compute')!;

  const partialAttestations = Object.freeze([
    signDeliveryAttestation(
      attestationBase(
        'att:gpu:device:60',
        'HARDWARE_BACKED_DEVICE_OBSERVATION',
        deviceCred.principalRef,
        '60',
        '2026-03-15T08:00:00.000Z',
        '2026-03-16T20:00:00.000Z',
        VDEL_FIXTURE_NOW,
      ),
      deviceCred,
    ),
    signDeliveryAttestation(
      attestationBase(
        'att:gpu:oracle:60',
        'APPROVED_ORACLE_OBSERVATION',
        oracleCred.principalRef,
        '60',
        '2026-03-15T08:00:00.000Z',
        '2026-03-16T20:00:00.000Z',
        VDEL_FIXTURE_NOW,
      ),
      oracleCred,
    ),
  ]);

  for (const att of partialAttestations) {
    priorIds.add(att.attestationId);
  }

  const partialCtx = createVerificationContext({
    nowUtc: VDEL_FIXTURE_NOW,
    specification: spec,
    policy,
    credentials,
    priorAttestationIds: new Set(),
  });

  const partial = orchestrateMeteredSettlement({
    service,
    vault,
    ctx: partialCtx,
    attestations: partialAttestations,
    accounting,
    pricing: VDEL_GPU_PRICING,
    predicateId: 'pred:gpu:partial-60',
    predicateInput: Object.freeze({
      verifiedDeliveryQuantity: '60',
      verifiedServiceComplete: false,
      milestoneAccepted: true,
      performanceThresholdMet: true,
      institutionalApprovalsPresent: true,
      financialReservationValid: true,
      customerMandateValid: true,
      complianceCleared: true,
      disputeStatus: 'NONE',
    }),
    atlasWorkflowRef: 'atlas:wf:gpu-payment',
    atlasConditionId: 'cond:verified-60h',
    escCapsuleCommitmentId: 'esc:capsule:gpu-200',
    financialAuthorizationRef: 'auth:customer:acme:gpu-200',
    settlementCertificateRef: 'asc:partial-60',
    productiveAssetRef: VDEL_FIXTURE_ASSET,
    measurementUnit: 'gpu_hour',
    compensatedQuantityForSettlement: '60',
    periodStart: '2026-03-15T08:00:00.000Z',
    periodEnd: '2026-03-16T20:00:00.000Z',
  });

  if ('blocked' in partial) {
    throw new Error(`partial settlement blocked: ${partial.blocked}`);
  }

  accounting = partial.accounting;

  const finalAttestations = Object.freeze([
    signDeliveryAttestation(
      attestationBase(
        'att:gpu:device:40',
        'HARDWARE_BACKED_DEVICE_OBSERVATION',
        deviceCred.principalRef,
        '40',
        '2026-03-17T08:00:00.000Z',
        '2026-03-18T20:00:00.000Z',
        '2026-03-17T12:00:00.000Z',
      ),
      deviceCred,
    ),
    signDeliveryAttestation(
      attestationBase(
        'att:gpu:oracle:40',
        'APPROVED_ORACLE_OBSERVATION',
        oracleCred.principalRef,
        '40',
        '2026-03-17T08:00:00.000Z',
        '2026-03-18T20:00:00.000Z',
        '2026-03-17T12:00:00.000Z',
      ),
      oracleCred,
    ),
  ]);

  const finalCtx = createVerificationContext({
    nowUtc: '2026-03-17T12:00:00.000Z',
    specification: spec,
    policy,
    credentials,
    priorAttestationIds: priorIds,
  });

  const finalSettlement = orchestrateMeteredSettlement({
    service,
    vault,
    ctx: finalCtx,
    attestations: finalAttestations,
    accounting,
    pricing: VDEL_GPU_PRICING,
    predicateId: 'pred:gpu:final-40',
    predicateInput: Object.freeze({
      verifiedDeliveryQuantity: '100',
      verifiedServiceComplete: true,
      milestoneAccepted: true,
      performanceThresholdMet: true,
      institutionalApprovalsPresent: true,
      financialReservationValid: true,
      customerMandateValid: true,
      complianceCleared: true,
      disputeStatus: 'NONE',
    }),
    atlasWorkflowRef: 'atlas:wf:gpu-payment',
    atlasConditionId: 'cond:verified-40h',
    escCapsuleCommitmentId: 'esc:capsule:gpu-200',
    financialAuthorizationRef: 'auth:customer:acme:gpu-200',
    settlementCertificateRef: 'asc:final-40',
    productiveAssetRef: VDEL_FIXTURE_ASSET,
    measurementUnit: 'gpu_hour',
    compensatedQuantityForSettlement: '40',
    periodStart: '2026-03-17T08:00:00.000Z',
    periodEnd: '2026-03-18T20:00:00.000Z',
  });

  if ('blocked' in finalSettlement) {
    throw new Error(`final settlement blocked: ${finalSettlement.blocked}`);
  }

  accounting = finalSettlement.accounting;

  const totalSettled = BigInt(partial.predicate.eligibleAmountMinor) + BigInt(finalSettlement.predicate.eligibleAmountMinor);
  const reconciliationPass =
    totalSettled === 20000n &&
    partial.predicate.eligibleAmountMinor === '12000' &&
    finalSettlement.predicate.eligibleAmountMinor === '8000' &&
    accounting.remainingEligibleQuantity === '0';

  void VDEL_FIXTURE_CUSTOMER;
  void VDEL_FIXTURE_PROVIDER;
  void VDEL_FIXTURE_WINDOW_START;
  void VDEL_FIXTURE_WINDOW_END;

  return Object.freeze({
    agreementRef: VDEL_FIXTURE_AGREEMENT,
    reservedQuantity: '100',
    maxPaymentMinor: '20000',
    partialDeliveryQuantity: '60',
    partialPaymentMinor: partial.predicate.eligibleAmountMinor,
    finalDeliveryQuantity: '40',
    finalPaymentMinor: finalSettlement.predicate.eligibleAmountMinor,
    totalSettledMinor: totalSettled.toString(),
    remainingObligationQuantity: accounting.remainingEligibleQuantity,
    performanceCertificates: Object.freeze([
      partial.performanceCertificate.certificateId,
      finalSettlement.performanceCertificate.certificateId,
    ]),
    reconciliationPass,
    mayNotIssueExecutionAuthority: true,
    mayNotMintMoonRey: true,
  });
}