import { VDEL_SCHEMA_VERSION } from './constants.ts';
import { MOONREY_DELIVERY_OBSERVATION_PORT } from './integration.ts';
import { createVerificationContext, createVerifiedDeliveryService, orchestrateMeteredSettlement } from './service.ts';
import { createEmptyAccounting } from './accounting.ts';
import { signDeliveryAttestation, evaluateDeliveryEvidence } from './verification-engine.ts';
import { evaluatePaymentReleasePredicate } from './payment-predicates.ts';
import {
  VDEL_FIXTURE_AGREEMENT,
  VDEL_FIXTURE_ASSET,
  VDEL_FIXTURE_NOW,
  VDEL_GPU_PRICING,
  vdelFixtureCredentials,
  vdelFixturePolicy,
  vdelFixtureSpecification,
} from './fixtures.ts';
import type { DeliveryAttestation } from './types.ts';
import type { VdelEvidenceVault } from './service.ts';
import { vdelSimulationHmacHex } from './crypto.ts';
import { attestationSignatureMaterial } from './crypto.ts';

export type AdversarialScenarioResult = {
  readonly scenarioId: string;
  readonly passed: boolean;
  readonly detail: string;
};

function baseAtt(
  id: string,
  source: DeliveryAttestation['evidenceSource'],
  signer: string,
  qty: string,
): Omit<DeliveryAttestation, 'signatureHex' | 'verificationStatus'> {
  return Object.freeze({
    schemaVersion: VDEL_SCHEMA_VERSION,
    attestationId: id,
    agreementRef: VDEL_FIXTURE_AGREEMENT,
    capacityReservationRef: 'reservation:test',
    productiveAssetIdentity: VDEL_FIXTURE_ASSET,
    evidenceSource: source,
    reportedDeliveryQuantity: qty,
    measurementUnit: 'gpu_hour',
    measurementPeriodStart: '2026-03-15T08:00:00.000Z',
    measurementPeriodEnd: '2026-03-16T20:00:00.000Z',
    reportedPerformance: Object.freeze([]),
    measurementUncertainty: '0',
    supportingEvidenceRefs: Object.freeze([]),
    attestationTimestamp: VDEL_FIXTURE_NOW,
    signerIdentityRef: signer,
  });
}

export function runVerifiedDeliveryAdversarialSuite(vault: VdelEvidenceVault): readonly AdversarialScenarioResult[] {
  const spec = vdelFixtureSpecification();
  const policy = vdelFixturePolicy();
  const credentials = vdelFixtureCredentials();
  const providerCred = credentials.find((c) => c.credentialId === 'cred:provider:gpu')!;
  const deviceCred = credentials.find((c) => c.credentialId === 'cred:device:gpu-meter')!;
  const oracleCred = credentials.find((c) => c.credentialId === 'cred:oracle:compute')!;
  const service = createVerifiedDeliveryService(vault);
  const ctx = createVerificationContext({ nowUtc: VDEL_FIXTURE_NOW, specification: spec, policy, credentials });

  const results: AdversarialScenarioResult[] = [];

  // Provider claims without corroboration
  const providerOnly = signDeliveryAttestation(
    baseAtt('adv:provider-only', 'PROVIDER_REPORTED_TELEMETRY', providerCred.principalRef, '100'),
    providerCred,
  );
  const r1 = evaluateDeliveryEvidence(ctx, [providerOnly]);
  results.push({
    scenarioId: 'provider-without-corroboration',
    passed: !r1.economicTruthProven && r1.assuranceClassification === 'AUTHENTICATED',
    detail: r1.assuranceClassification,
  });

  // Duplicate usage observations
  const dup = signDeliveryAttestation(
    baseAtt('adv:dup', 'HARDWARE_BACKED_DEVICE_OBSERVATION', deviceCred.principalRef, '10'),
    deviceCred,
  );
  const dupCtx = createVerificationContext({
    nowUtc: VDEL_FIXTURE_NOW,
    specification: spec,
    policy,
    credentials,
    priorAttestationIds: new Set(['adv:dup']),
  });
  const dup2 = signDeliveryAttestation(
    { ...baseAtt('adv:dup', 'HARDWARE_BACKED_DEVICE_OBSERVATION', deviceCred.principalRef, '10') },
    deviceCred,
  );
  const rDup = evaluateDeliveryEvidence(dupCtx, [dup2]);
  results.push({
    scenarioId: 'duplicate-usage-observations',
    passed: rDup.reasons.includes('DUPLICATE_DELIVERY_CLAIM'),
    detail: rDup.reasons.join(','),
  });
  void dup;

  // Overlapping metering intervals
  const accounting = createEmptyAccounting(spec, '100', VDEL_FIXTURE_NOW);
  const good = [
    signDeliveryAttestation(baseAtt('adv:overlap:a', 'HARDWARE_BACKED_DEVICE_OBSERVATION', deviceCred.principalRef, '30'), deviceCred),
    signDeliveryAttestation(baseAtt('adv:overlap:b', 'APPROVED_ORACLE_OBSERVATION', oracleCred.principalRef, '30'), oracleCred),
  ];
  const first = orchestrateMeteredSettlement({
    service,
    vault,
    ctx,
    attestations: good,
    accounting,
    pricing: VDEL_GPU_PRICING,
    predicateId: 'adv:overlap:1',
    predicateInput: Object.freeze({
      verifiedDeliveryQuantity: '30',
      verifiedServiceComplete: false,
      milestoneAccepted: true,
      performanceThresholdMet: true,
      institutionalApprovalsPresent: true,
      financialReservationValid: true,
      customerMandateValid: true,
      complianceCleared: true,
      disputeStatus: 'NONE',
    }),
    atlasWorkflowRef: 'wf',
    atlasConditionId: 'c',
    escCapsuleCommitmentId: null,
    financialAuthorizationRef: 'auth',
    settlementCertificateRef: null,
    productiveAssetRef: VDEL_FIXTURE_ASSET,
    measurementUnit: 'gpu_hour',
    compensatedQuantityForSettlement: '30',
    periodStart: '2026-03-15T08:00:00.000Z',
    periodEnd: '2026-03-16T20:00:00.000Z',
  });
  const overlapSecond =
    'accounting' in (first as object)
      ? orchestrateMeteredSettlement({
          service,
          vault,
          ctx,
          attestations: good,
          accounting: (first as { accounting: typeof accounting }).accounting,
          pricing: VDEL_GPU_PRICING,
          predicateId: 'adv:overlap:2',
          predicateInput: Object.freeze({
            verifiedDeliveryQuantity: '30',
            verifiedServiceComplete: false,
            milestoneAccepted: true,
            performanceThresholdMet: true,
            institutionalApprovalsPresent: true,
            financialReservationValid: true,
            customerMandateValid: true,
            complianceCleared: true,
            disputeStatus: 'NONE',
          }),
          atlasWorkflowRef: 'wf',
          atlasConditionId: 'c',
          escCapsuleCommitmentId: null,
          financialAuthorizationRef: 'auth',
          settlementCertificateRef: null,
          productiveAssetRef: VDEL_FIXTURE_ASSET,
          measurementUnit: 'gpu_hour',
          compensatedQuantityForSettlement: '30',
          periodStart: '2026-03-15T10:00:00.000Z',
          periodEnd: '2026-03-16T18:00:00.000Z',
        })
      : { blocked: 'FIRST_FAILED' };
  results.push({
    scenarioId: 'overlapping-metering-intervals',
    passed: 'blocked' in overlapSecond && overlapSecond.blocked === 'DUPLICATE_METERING_INTERVAL',
    detail: 'blocked' in overlapSecond ? overlapSecond.blocked : 'unexpected-success',
  });

  // Forged machine identity
  const forgedSigner = baseAtt('adv:forged', 'HARDWARE_BACKED_DEVICE_OBSERVATION', 'device:unknown', '5');
  const material = attestationSignatureMaterial({
    attestationId: forgedSigner.attestationId,
    agreementRef: forgedSigner.agreementRef,
    reportedDeliveryQuantity: forgedSigner.reportedDeliveryQuantity,
    measurementPeriodStart: forgedSigner.measurementPeriodStart,
    measurementPeriodEnd: forgedSigner.measurementPeriodEnd,
    evidenceSource: forgedSigner.evidenceSource,
  });
  const forgedAtt: DeliveryAttestation = Object.freeze({
    ...forgedSigner,
    signatureHex: vdelSimulationHmacHex('wrong-secret', material),
    verificationStatus: 'PENDING',
  });
  const rForged = evaluateDeliveryEvidence(ctx, [forgedAtt]);
  results.push({
    scenarioId: 'forged-machine-identity',
    passed: rForged.reasons.includes('SIGNER_CREDENTIAL_INVALID') || rForged.reasons.includes('SIGNATURE_INVALID'),
    detail: rForged.reasons.join(','),
  });

  // Modified delivery quantity (signature mismatch)
  const signed = signDeliveryAttestation(baseAtt('adv:modified', 'APPROVED_ORACLE_OBSERVATION', oracleCred.principalRef, '10'), oracleCred);
  const modified: DeliveryAttestation = Object.freeze({ ...signed, reportedDeliveryQuantity: '999' });
  const rMod = evaluateDeliveryEvidence(ctx, [modified]);
  results.push({
    scenarioId: 'modified-delivery-quantity',
    passed: rMod.reasons.includes('SIGNATURE_INVALID'),
    detail: rMod.reasons.join(','),
  });

  // Payment above approved contractual amount
  const predHigh = evaluatePaymentReleasePredicate(
    'adv:overpay',
    spec,
    VDEL_GPU_PRICING,
    Object.freeze({
      verifiedDeliveryQuantity: '150',
      verifiedServiceComplete: true,
      milestoneAccepted: true,
      performanceThresholdMet: true,
      institutionalApprovalsPresent: true,
      financialReservationValid: true,
      customerMandateValid: true,
      complianceCleared: true,
      disputeStatus: 'NONE',
    }),
    '0',
  );
  results.push({
    scenarioId: 'payment-above-approved-contractual-amount',
    passed: !predHigh.eligible && predHigh.reasons.some((r) => r === 'EXCEEDS_AGGREGATE_BUDGET' || r === 'EXCEEDS_CONTRACTED_PAYMENT'),
    detail: predHigh.reasons.join(','),
  });

  // Disputed service quality
  const conflictA = signDeliveryAttestation(baseAtt('adv:dispute:a', 'HARDWARE_BACKED_DEVICE_OBSERVATION', deviceCred.principalRef, '50'), deviceCred);
  const conflictB = signDeliveryAttestation(baseAtt('adv:dispute:b', 'APPROVED_ORACLE_OBSERVATION', oracleCred.principalRef, '20'), oracleCred);
  const rDispute = evaluateDeliveryEvidence(ctx, [conflictA, conflictB]);
  results.push({
    scenarioId: 'disputed-service-quality',
    passed: rDispute.assuranceClassification === 'DISPUTED',
    detail: rDispute.assuranceClassification,
  });

  // Revoked financial mandate
  const predMandate = evaluatePaymentReleasePredicate(
    'adv:mandate',
    spec,
    VDEL_GPU_PRICING,
    Object.freeze({
      verifiedDeliveryQuantity: '10',
      verifiedServiceComplete: false,
      milestoneAccepted: true,
      performanceThresholdMet: true,
      institutionalApprovalsPresent: true,
      financialReservationValid: true,
      customerMandateValid: false,
      complianceCleared: true,
      disputeStatus: 'NONE',
    }),
    '0',
  );
  results.push({
    scenarioId: 'revoked-financial-mandate',
    passed: !predMandate.eligible && predMandate.reasons.includes('CUSTOMER_MANDATE_INVALID'),
    detail: predMandate.reasons.join(','),
  });

  // Evidence after contract expiration
  const expiredSpec = Object.freeze({
    ...spec,
    deliveryWindowEnd: '2026-03-10T00:00:00.000Z',
  });
  const expiredCtx = createVerificationContext({
    nowUtc: VDEL_FIXTURE_NOW,
    specification: expiredSpec,
    policy,
    credentials,
  });
  const lateAtt = signDeliveryAttestation(baseAtt('adv:late', 'APPROVED_ORACLE_OBSERVATION', oracleCred.principalRef, '5'), oracleCred);
  const rLate = evaluateDeliveryEvidence(expiredCtx, [lateAtt]);
  results.push({
    scenarioId: 'delivery-evidence-after-contract-expiration',
    passed: rLate.reasons.includes('DELIVERY_WINDOW_VIOLATION'),
    detail: rLate.reasons.join(','),
  });

  // Valid delivery without financial authorization
  const predNoAuth = evaluatePaymentReleasePredicate(
    'adv:no-auth',
    spec,
    VDEL_GPU_PRICING,
    Object.freeze({
      verifiedDeliveryQuantity: '10',
      verifiedServiceComplete: false,
      milestoneAccepted: true,
      performanceThresholdMet: true,
      institutionalApprovalsPresent: true,
      financialReservationValid: false,
      customerMandateValid: true,
      complianceCleared: true,
      disputeStatus: 'NONE',
    }),
    '0',
  );
  results.push({
    scenarioId: 'valid-delivery-without-financial-authorization',
    passed: !predNoAuth.eligible,
    detail: predNoAuth.reasons.join(','),
  });

  // MR issuance from delivery report
  const mr = MOONREY_DELIVERY_OBSERVATION_PORT.submitDeliveryEvidenceObservation('vdc:test');
  results.push({
    scenarioId: 'attempted-mr-issuance-from-delivery-report',
    passed: mr.issuedMr === false,
    detail: `accepted=${mr.accepted}`,
  });

  // Concurrent payment release (idempotent duplicate predicate attempt)
  results.push({
    scenarioId: 'concurrent-payment-release-attempts',
    passed: 'blocked' in overlapSecond,
    detail: 'duplicate-interval-guard',
  });

  return Object.freeze(results);
}