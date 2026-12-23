import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it, beforeEach } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  VerifierIssuerRegistry,
  epochPseudonym,
  issuerPublicKeyFromSeed,
  recordPseudonym,
  verifierPseudonymFromSecret,
} from '../src/verification/identity.ts';
import { generateCivicBbsIssuerKeys } from '../src/privacy/credentials/bbs.ts';
import { issueBlindVerifierCredential } from '../src/privacy/credentials/issue.ts';
import { fullDisclosurePresentation } from '../src/privacy/credentials/presentation.ts';
import { createBlindEpochVerifierRegistry } from '../src/privacy/credentials/registration.ts';
import { renewBlindVerifierCredential } from '../src/privacy/credentials/renewal.ts';
import { issuerAcceptsEpoch, recordIssuerEmergencyRevocation } from '../src/privacy/credentials/revocation-policy.ts';
import { verifierEligibleForAssignment } from '../src/privacy/assignment.ts';
import {
  ISSUER_OBSERVABLE_STORE_FIELDS,
  applyRecordPseudonymSanction,
  resetSanctionsForTest,
  sanctionsForTest,
} from '../src/privacy/sanctions/store.ts';
import { utcWeekIndex } from '../src/privacy/week.ts';

const ISSUER = 'issuer.fixture.w7';
const EPOCH_A = 'epoch.w7.a';
const EPOCH_B = 'epoch.w7.b';

function secret(label: string): Uint8Array {
  return createHash('sha256').update(`w7-secret:${label}`).digest();
}

async function fixtureSetup() {
  const issuerSeed = 'ab'.repeat(32);
  const issuerRegistry = new VerifierIssuerRegistry();
  issuerRegistry.apply({
    op: 'ADD',
    issuer: {
      issuerId: ISSUER,
      suiteId: 'sunrey-ed25519-v1',
      publicKeyHex: issuerPublicKeyFromSeed(issuerSeed, ISSUER),
    },
    approvers: ['gov.alpha', 'gov.beta'],
  });
  const issuerKeys = await generateCivicBbsIssuerKeys(ISSUER, createHash('sha256').update(issuerSeed).digest());
  return { issuerRegistry, issuerKeys };
}

describe('P7.7 credential revocation and pseudonymous sanctions', () => {
  beforeEach(() => resetSanctionsForTest());

  it('rejects a lapsed credential at registration', async () => {
    const { issuerRegistry, issuerKeys } = await fixtureSetup();
    const prover = secret('lapsed');
    const validFrom = '2026-01-06T00:00:00.000Z';
    const validUntil = '2026-01-13T00:00:00.000Z';
    const { credential } = await issueBlindVerifierCredential({
      issuerKeys,
      tier: 'BASIC',
      validFromUtc: asUtcInstant(validFrom),
      validUntilUtc: asUtcInstant(validUntil),
      proverSecret: prover,
    });
    const reg = createBlindEpochVerifierRegistry();
    const psi = epochPseudonym(verifierPseudonymFromSecret(prover), EPOCH_A);
    const atWeekLater = '2026-02-10T00:00:00.000Z';
    assert.ok(utcWeekIndex(asUtcInstant(atWeekLater)) > credential.validUntilWeek);
    const result = await reg.register({
      epochId: EPOCH_A,
      credential,
      presentation: fullDisclosurePresentation(credential),
      proverSecret: prover,
      epochPseudonym: psi,
      issuerPublicKey: issuerKeys.publicKey,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: asUtcInstant(atWeekLater),
      emergencyRevokedFromEpochId: null,
      issuerRegistry,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, 'CREDENTIAL_EXPIRED');
  });

  it('renewal keeps recordPseudonym when the prover secret is unchanged', async () => {
    const { issuerKeys } = await fixtureSetup();
    const prover = secret('renew');
    const from = '2026-03-03T00:00:00.000Z';
    const until = '2026-03-24T00:00:00.000Z';
    const first = await issueBlindVerifierCredential({
      issuerKeys,
      tier: 'ESTABLISHED',
      validFromUtc: asUtcInstant(from),
      validUntilUtc: asUtcInstant(until),
      proverSecret: prover,
    });
    const renewed = await renewBlindVerifierCredential({
      issuerKeys,
      tier: 'ESTABLISHED',
      validFromUtc: asUtcInstant('2026-03-24T00:00:00.000Z'),
      validUntilUtc: asUtcInstant('2026-04-14T00:00:00.000Z'),
      proverSecret: prover,
    });
    const expected = recordPseudonym(verifierPseudonymFromSecret(prover));
    assert.equal(first.credential.proverCommitmentHex, renewed.credential.proverCommitmentHex);
    assert.equal(renewed.recordPseudonym, expected);
    assert.equal(renewed.priorRecordPseudonym, expected);
  });

  it('emergency-revoked issuer credentials fail from the next epoch', async () => {
    const { issuerRegistry, issuerKeys } = await fixtureSetup();
    const prover = secret('emergency');
    const { credential } = await issueBlindVerifierCredential({
      issuerKeys,
      tier: 'BASIC',
      validFromUtc: asUtcInstant('2026-04-01T00:00:00.000Z'),
      validUntilUtc: asUtcInstant('2026-04-22T00:00:00.000Z'),
      proverSecret: prover,
    });
    const revoked = recordIssuerEmergencyRevocation({
      issuerId: ISSUER,
      effectiveFromEpochId: EPOCH_B,
      approvers: ['gov.alpha', 'gov.beta'],
    });
    assert.equal(issuerAcceptsEpoch(ISSUER, EPOCH_A, revoked.effectiveFromEpochId, issuerRegistry), true);
    issuerRegistry.apply({ op: 'REMOVE', issuer: issuerRegistry.get(ISSUER)!, approvers: ['gov.alpha', 'gov.beta'] });
    assert.equal(issuerAcceptsEpoch(ISSUER, EPOCH_B, revoked.effectiveFromEpochId, issuerRegistry), false);
    const reg = createBlindEpochVerifierRegistry();
    const result = await reg.register({
      epochId: EPOCH_B,
      credential,
      presentation: fullDisclosurePresentation(credential),
      proverSecret: prover,
      epochPseudonym: epochPseudonym(verifierPseudonymFromSecret(prover), EPOCH_B),
      issuerPublicKey: issuerKeys.publicKey,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: asUtcInstant('2026-04-05T00:00:00.000Z'),
      emergencyRevokedFromEpochId: revoked.effectiveFromEpochId,
      issuerRegistry,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, 'ISSUER_EMERGENCY_REVOKED');
  });

  it('applies sanctions to recordPseudonym without issuer interaction', async () => {
    const prover = secret('sanctioned');
    const rp = recordPseudonym(verifierPseudonymFromSecret(prover));
    applyRecordPseudonymSanction({
      recordPseudonym: rp,
      kind: 'EXCLUDE_ASSIGNMENT',
      excludeEpochs: 3,
      effectiveFromEpochId: EPOCH_A,
    });
    assert.equal(sanctionsForTest().length, 1);
    assert.equal(verifierEligibleForAssignment(rp, EPOCH_A), false);
    assert.equal(verifierEligibleForAssignment(rp, 'epoch.before'), true);
  });

  it('stores no issuer-testable pseudonym lookup field on credential bodies or sanctions', async () => {
    const { issuerKeys } = await fixtureSetup();
    const { credential } = await issueBlindVerifierCredential({
      issuerKeys,
      tier: 'BASIC',
      validFromUtc: asUtcInstant('2026-05-01T00:00:00.000Z'),
      validUntilUtc: asUtcInstant('2026-05-22T00:00:00.000Z'),
      proverSecret: secret('scan'),
    });
    const serialized = JSON.stringify(credential);
    for (const forbidden of ['pseudonym', 'recordPseudonym', 'revocation', 'nullifier', 'holderId']) {
      assert.equal(serialized.toLowerCase().includes(forbidden.toLowerCase()), false);
    }
    for (const key of ISSUER_OBSERVABLE_STORE_FIELDS) {
      assert.ok(!key.toLowerCase().includes('revocation'));
      assert.ok(!key.toLowerCase().includes('pseudonym'));
    }
    applyRecordPseudonymSanction({
      recordPseudonym: 'rp.fixture',
      kind: 'LEVEL_RESET',
      excludeEpochs: 0,
      effectiveFromEpochId: EPOCH_A,
    });
    const sanctionJson = JSON.stringify(sanctionsForTest());
    assert.equal(/issuer/i.test(sanctionJson), false);
    assert.equal(sanctionJson.includes('revocationHandle'), false);
  });
});