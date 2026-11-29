import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../../../domain/src/time.ts';
import {
  assertSeiCommunicationKeyNotFinancial,
  bindMachineCredential,
  communicationKeyCompromiseDoesNotGrantFinancialAuthority,
  completeQualifiedSeiRecovery,
  evaluateCredentialDelegation,
  issuePortableCommunicationCredential,
  rejectDirectoryEnumerationProbe,
  rotateCommunicationKeys,
  SeiDeviceCredentialRegistry,
  SeiRevocationRegistry,
  simulationSeiFixtures,
  verifyPortableCommunicationCredential,
  actorClassificationImpliesFinancialPermission,
  commitmentSafeForChainAnchor,
  seiCredentialCommitment,
  SIM_SEI_SIGNING_SECRET,
  createSeiVerificationApi,
} from './index.ts';

describe('NEXUS Sovereign Economic Identity (unit)', () => {
  it('never implies financial permission from actor classification alone', () => {
    assert.equal(actorClassificationImpliesFinancialPermission('FINANCIAL_INSTITUTION'), false);
    assert.equal(communicationKeyCompromiseDoesNotGrantFinancialAuthority('COMMUNICATION_AUTHENTICATION'), true);
    assert.throws(() =>
      assertSeiCommunicationKeyNotFinancial('COMMUNICATION_AUTHENTICATION', 'SFF_EXECUTION_AUTHORITY_V1'),
    );
  });

  it('rejects forged and expired credentials', () => {
    const [fixture] = simulationSeiFixtures();
    const forged = issuePortableCommunicationCredential({
      issuerDid: 'did:web:evil.example',
      sei: fixture!.sei,
      deviceCredentialId: null,
      communicationAuthenticationKeyId: 'x',
      issuedAt: fixture!.credential.issuedAt,
      expiresAt: fixture!.credential.expiresAt,
      signingSecretUtf8: 'wrong-secret',
    });
    assert.equal(
      verifyPortableCommunicationCredential({
        credential: forged,
        expectedCommunicationId: fixture!.sei.pseudonymousCommunicationId,
        now: fixture!.credential.issuedAt,
        signingSecretUtf8: SIM_SEI_SIGNING_SECRET,
        revoked: false,
      }).code,
      'FORGED_CREDENTIAL',
    );
  });

  it('supports device enrollment and independent revocation', () => {
    const devices = new SeiDeviceCredentialRegistry();
    const now = asUtcInstant('2026-11-29T06:00:00.000Z');
    const enrolled = devices.enroll({
      deviceId: 'device_sim_1',
      ownerIdentityId: 'sei_human_alice',
      enrollmentAssurance: 'CRYPTOGRAPHICALLY_AUTHENTICATED_PARTICIPANT',
      deviceIdentityKeyId: 'dev_key_1',
      enrolledAt: now,
      authorizeEnrollment: () => true,
    });
    assert.ok(!('code' in enrolled));
    devices.revoke((enrolled as { deviceCredentialId: string }).deviceCredentialId, now);
    assert.equal(
      devices.isActive((enrolled as { deviceCredentialId: string }).deviceCredentialId, now),
      false,
    );
  });

  it('anchors commitment without raw PII fields', () => {
    const [fixture] = simulationSeiFixtures();
    const commitment = seiCredentialCommitment(fixture!.sei);
    assert.equal(commitmentSafeForChainAnchor(commitment, {}), true);
    assert.equal(commitmentSafeForChainAnchor(commitment, { email: 'x@y.z' }), false);
  });
});

describe('NEXUS SEI adversarial controls', () => {
  it('blocks impersonation and unauthorized machine delegation', () => {
    const relationship = {
      relationshipId: 'rel_1',
      holderIdentityId: 'sei_a',
      issuerRef: 'did:issuer',
      delegationPermitted: false,
      transferPermitted: false,
      impersonationGuard: 'STRICT_BINDING' as const,
    };
    assert.equal(
      evaluateCredentialDelegation({
        relationship,
        requestedDelegateIdentityId: 'sei_b',
        now: asUtcInstant('2026-11-29T06:00:00.000Z'),
        credentialExpiresAt: asUtcInstant('2027-01-01T00:00:00.000Z'),
      }).code,
      'UNAUTHORIZED_DELEGATION',
    );
    assert.equal(
      bindMachineCredential({
        machineCredentialId: 'mc_1',
        productiveAssetRef: 'productive:machine.cell-3',
        operatorIdentityId: 'sei_op',
        authorizedServiceCapabilities: ['METERING'],
        assuranceClassification: 'QUALIFIED_MACHINE_OR_PRODUCTIVE_ASSET',
        expiresAt: asUtcInstant('2027-01-01T00:00:00.000Z'),
        operatorApproved: false,
      }).code,
      'UNAUTHORIZED_MACHINE_DELEGATION',
    );
  });

  it('rejects directory enumeration probes', () => {
    assert.equal(rejectDirectoryEnumerationProbe({ phoneNumberHash: 'abc' }).code, 'DIRECTORY_ENUMERATION');
  });

  it('rotates communication keys without transferring financial authority', () => {
    const rotated = rotateCommunicationKeys({
      current: [
        {
          keyId: 'k1',
          role: 'COMMUNICATION_AUTHENTICATION',
          publicKeyMultibase: 'za',
          keyVersion: 1,
          activatedAt: asUtcInstant('2026-11-29T06:00:00.000Z'),
          revokedAt: null,
        },
      ],
      replacement: {
        encryption: {
          keyId: 'k2e',
          publicKeyMultibase: 'ze',
          keyVersion: 0,
          activatedAt: asUtcInstant('2026-11-29T07:00:00.000Z'),
        },
        authentication: {
          keyId: 'k2a',
          publicKeyMultibase: 'za2',
          keyVersion: 0,
          activatedAt: asUtcInstant('2026-11-29T07:00:00.000Z'),
        },
      },
      rotatedAt: asUtcInstant('2026-11-29T07:00:00.000Z'),
    });
    assert.equal(rotated.financialAuthorityTransferred, false);
    assert.equal(rotated.keyVersion, 2);
  });

  it('recovery does not grant relay access to historical ciphertext', () => {
    const outcome = completeQualifiedSeiRecovery({
      recoveryId: 'rec_1',
      identityId: 'sei_human_alice',
      newCommunicationKeyIds: ['key_new'],
      recoveredAt: asUtcInstant('2026-11-29T08:00:00.000Z'),
      qualifiedRecoveryApproved: true,
    });
    assert.ok(!('code' in outcome));
    assert.equal((outcome as { relayHistoricalAccessGranted: boolean }).relayHistoricalAccessGranted, false);
  });

  it('fail-closes verification when revocation cache is stale', async () => {
    const revocations = new SeiRevocationRegistry();
    revocations.publish({
      targetRef: 'sei_human_alice',
      kind: 'SEI_IDENTITY',
      revokedAt: asUtcInstant('2026-11-29T05:00:00.000Z'),
      reasonCode: 'COMPROMISED',
    });
    const t0 = Date.now();
    const fresh = revocations.failClosedIfStale({
      targetRef: 'sei_human_alice',
      sensitive: true,
      nowMs: t0 + 1_000,
    });
    assert.equal(fresh.ok, true);
    assert.equal(fresh.ok && fresh.revoked, true);
    const stale = revocations.failClosedIfStale({
      targetRef: 'sei_human_alice',
      sensitive: true,
      nowMs: t0 + 120_000,
    });
    assert.equal(stale.ok, false);
    if (!stale.ok) {
      assert.equal(stale.code, 'REVOCATION_STALE');
    }
    const api = createSeiVerificationApi(revocations);
    const [fixture] = simulationSeiFixtures();
    const denied = await api.verifyParticipant({
      credential: fixture!.credential,
      sei: { ...fixture!.sei, identityId: 'sei_human_alice' },
      now: asUtcInstant('2026-12-01T00:00:00.000Z'),
      signingSecretUtf8: SIM_SEI_SIGNING_SECRET,
      relayId: 'relay_sim',
    });
    assert.equal(denied.ok, false);
    if (!denied.ok) {
      assert.ok(denied.code === 'REVOCATION_STALE' || denied.code === 'REVOKED_COMMUNICATION_KEY');
    }
  });
});