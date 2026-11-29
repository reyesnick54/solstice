import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import { bindEscToConditionalSettlement } from '../packages/payments/src/prism-economic-settlement-capsule/index.ts';
import {
  MOONREY_DELIVERY_OBSERVATION_PORT,
  NEXUS_VERIFIED_DELIVERY_CAPABILITY,
  VDEL_PRODUCTION_ACTIVE,
  discloseCommercialPerformance,
  runGpuEnterpriseVerifiedDeliverySandbox,
  runVerifiedDeliveryAdversarialSuite,
  verifyDeliveryForEnterprise,
  createVerificationContext,
  vdelFixtureCredentials,
  vdelFixturePolicy,
  vdelFixtureSpecification,
  signDeliveryAttestation,
} from '../packages/sovereign-financial-fabric/src/nexus/verified-delivery/index.ts';

describe('SFF3-047 — NEXUS Verified Delivery and Conditional Payment Orchestration', () => {
  it('capability is simulation-only and non-authoritative', () => {
    assert.equal(NEXUS_VERIFIED_DELIVERY_CAPABILITY.reference, 'SFF3-047');
    assert.equal(NEXUS_VERIFIED_DELIVERY_CAPABILITY.mayPostJournal, false);
    assert.equal(NEXUS_VERIFIED_DELIVERY_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(VDEL_PRODUCTION_ACTIVE, false);
  });

  it('integrated GPU-hour demonstration reconciles financial effects', () => {
    const clock = new FrozenClock(asUtcInstant('2026-03-15T12:00:00.000Z'));
    const vault = new EvidenceVault(clock);
    const result = runGpuEnterpriseVerifiedDeliverySandbox(vault);
    assert.equal(result.reconciliationPass, true);
    assert.equal(result.mayNotIssueExecutionAuthority, true);
    assert.equal(result.mayNotMintMoonRey, true);
    assert.ok(vault.list().some((row) => row.kind === 'NEXUS_DELIVERY_VERIFICATION'));
    assert.ok(vault.list().some((row) => row.kind === 'NEXUS_DELIVERY_SETTLEMENT'));
  });

  it('ATLAS conditional binding does not create financial authority', () => {
    const binding = bindEscToConditionalSettlement('settle-gpu-001', 'opt:verified-delivery');
    assert.ok(binding.conditionalCapsuleCommitmentId.length >= 32);
  });

  it('MoonRey observation port never issues MR from delivery', () => {
    const observed = MOONREY_DELIVERY_OBSERVATION_PORT.submitDeliveryEvidenceObservation('vdc:test');
    assert.equal(observed.issuedMr, false);
  });

  it('enterprise verification API returns policy commitment', () => {
    const spec = vdelFixtureSpecification();
    const policy = vdelFixturePolicy();
    const credentials = vdelFixtureCredentials();
    const deviceCred = credentials.find((c) => c.credentialId === 'cred:device:gpu-meter')!;
    const att = signDeliveryAttestation(
      Object.freeze({
        schemaVersion: 'sunrey.nexus.verified-delivery.v1',
        attestationId: 'att:api:1',
        agreementRef: spec.agreementRef,
        capacityReservationRef: 'reservation:api',
        productiveAssetIdentity: spec.productiveAssetRef,
        evidenceSource: 'HARDWARE_BACKED_DEVICE_OBSERVATION',
        reportedDeliveryQuantity: '1',
        measurementUnit: 'gpu_hour',
        measurementPeriodStart: '2026-03-15T08:00:00.000Z',
        measurementPeriodEnd: '2026-03-15T09:00:00.000Z',
        reportedPerformance: Object.freeze([]),
        measurementUncertainty: '0',
        supportingEvidenceRefs: Object.freeze([]),
        attestationTimestamp: '2026-03-15T12:00:00.000Z',
        signerIdentityRef: deviceCred.principalRef,
      }),
      deviceCred,
    );
    const response = verifyDeliveryForEnterprise('req:001', {
      tenantId: 'tenant:acme',
      actorRef: 'identity:customer:acme-ai-lab',
      context: createVerificationContext({
        nowUtc: '2026-03-15T12:00:00.000Z',
        specification: spec,
        policy,
        credentials,
      }),
      attestations: [att],
    });
    assert.equal(response.policyCommitmentId, policy.policyCommitmentId);
    assert.ok(response.result.sourceAuthenticOnly);
  });

  it('selective disclosure profiles omit fields appropriately', () => {
    const clock = new FrozenClock(asUtcInstant('2026-03-15T12:00:00.000Z'));
    const vault = new EvidenceVault(clock);
    const result = runGpuEnterpriseVerifiedDeliverySandbox(vault);
    assert.equal(result.partialPaymentMinor, '12000');
    const partialOnly = discloseCommercialPerformance({
      profile: 'QUANTITY_ONLY',
      commitment: {
        schemaVersion: 'sunrey.nexus.verified-delivery.v1',
        commitmentId: 'vdc:test',
        specificationRef: 'spec:gpu-100h-usd2',
        specificationCommitmentId: 'deadbeef',
        capacityReservationRef: 'reservation:gpu-pool-100h',
        verifiedObservations: Object.freeze([]),
        assuranceClassification: 'VERIFIED',
        verificationPolicyRef: 'policy:vdel-gpu-metered-v1',
        verificationTimestamp: '2026-03-15T12:00:00.000Z',
        authorizedQuantity: '60',
        evidenceCommitmentId: 'evidence:commitment',
      },
      certificate: null,
      measurementUnit: 'gpu_hour',
    });
    assert.equal(partialOnly.authorizedQuantity, '60');
    assert.equal(partialOnly.performanceCertificateId, null);
  });

  it('adversarial tests pass', () => {
    const clock = new FrozenClock(asUtcInstant('2026-03-15T12:00:00.000Z'));
    const vault = new EvidenceVault(clock);
    const rows = runVerifiedDeliveryAdversarialSuite(vault);
    for (const row of rows) {
      assert.equal(row.passed, true, `${row.scenarioId}: ${row.detail}`);
    }
  });
});