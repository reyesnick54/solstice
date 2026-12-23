import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { lintSkyReyCipSource } from '../../../tools/architectural-linter/src/skyrey-constitution.ts';

import {
  claimNullifier,
  createSimulationVerifierCredentialPort,
  epochPseudonym,
  EpochVerifierRegistry,
  issuerPublicKeyFromSeed,
  verifierPseudonymFromSecret,
  VerifierIssuerRegistry,
} from '../src/verification/identity.ts';
import { SKYREY_VERIFICATION_PARAMS_TESTNET_V1, verificationEpochWindowSchedule } from '../src/verification/params.ts';

const SECRET_A = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
const SECRET_B = Uint8Array.from({ length: 32 }, (_, i) => 255 - i);

const FIXTURE_NOW = asUtcInstant('2026-06-01T12:00:00.000Z');
const FIXTURE_VALID_FROM = asUtcInstant('2026-01-01T00:00:00.000Z');
const FIXTURE_VALID_UNTIL = asUtcInstant('2026-12-31T23:59:59.000Z');
const FIXTURE_EXPIRED_UNTIL = asUtcInstant('2026-05-01T00:00:00.000Z');

function seedHex(byte: number): string {
  return createHash('sha256').update(Buffer.from([byte])).digest('hex');
}

describe('Wave 6 — verifier identity (PoBV I3)', () => {
  it('derives deterministic pseudonyms, epoch pseudonyms, and nullifiers', () => {
    const psi = verifierPseudonymFromSecret(SECRET_A);
    assert.equal(psi, verifierPseudonymFromSecret(SECRET_A));
    assert.notEqual(psi, verifierPseudonymFromSecret(SECRET_B));
    const epochA = 'civic.epoch.2026w22';
    const epochB = 'civic.epoch.2026w23';
    const psiA = epochPseudonym(psi, epochA);
    const psiB = epochPseudonym(psi, epochB);
    assert.equal(psiA, epochPseudonym(psi, epochA));
    assert.notEqual(psiA, psiB);
    const claim1 = 'civic.claim.fixture.001';
    const claim2 = 'civic.claim.fixture.002';
    const n1 = claimNullifier(psiA, claim1, epochA);
    const n2 = claimNullifier(psiA, claim2, epochA);
    assert.notEqual(n1, n2);
    assert.notEqual(n1, claimNullifier(psiB, claim1, epochB));
  });

  it('rejects duplicate epoch pseudonym registration', () => {
    const port = createSimulationVerifierCredentialPort();
    const issuers = new VerifierIssuerRegistry();
    const issuerId = 'cip.issuer.simulation.fixture';
    const issuerSeed = seedHex(7);
    issuers.apply({
      op: 'ADD',
      issuer: { issuerId, suiteId: 'sunrey-ed25519-v1', publicKeyHex: issuerPublicKeyFromSeed(issuerSeed, issuerId) },
      approvers: ['gov.a', 'gov.b'],
    });
    const registry = new EpochVerifierRegistry(port, issuers);
    const pseudonym = verifierPseudonymFromSecret(SECRET_A);
    const epochId = 'civic.epoch.dup';
    const credential = port.issueCredential({
      pseudonym,
      issuerId,
      tier: 'BASIC',
      validFromUtc: FIXTURE_VALID_FROM,
      validUntilUtc: FIXTURE_VALID_UNTIL,
      issuerSeedHex: issuerSeed,
    });
    const psi = epochPseudonym(pseudonym, epochId);
    const first = registry.register({
      epochId,
      credential,
      epochPseudonym: psi,
      subjectConflictIds: ['inst.fixture.a'],
      languages: ['en'],
      registeredAtUtc: FIXTURE_NOW,
    });
    assert.equal(first.ok, true);
    const second = registry.register({
      epochId,
      credential,
      epochPseudonym: psi,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: FIXTURE_NOW,
    });
    assert.equal(second.ok, false);
    if (second.ok) {
      throw new Error('expected refusal');
    }
    assert.equal(second.code, 'DUPLICATE_EPOCH_PSEUDONYM');
  });

  it('rejects expired, unregistered-issuer, and forged credentials', () => {
    const port = createSimulationVerifierCredentialPort();
    const issuers = new VerifierIssuerRegistry();
    const issuerId = 'cip.issuer.simulation.fixture';
    const issuerSeed = seedHex(9);
    issuers.apply({
      op: 'ADD',
      issuer: { issuerId, suiteId: 'sunrey-ed25519-v1', publicKeyHex: issuerPublicKeyFromSeed(issuerSeed, issuerId) },
      approvers: ['gov.a', 'gov.b'],
    });
    const registry = new EpochVerifierRegistry(port, issuers);
    const pseudonym = verifierPseudonymFromSecret(SECRET_B);
    const epochId = 'civic.epoch.reject';
    const psi = epochPseudonym(pseudonym, epochId);

    const expired = port.issueCredential({
      pseudonym,
      issuerId,
      tier: 'BASIC',
      validFromUtc: FIXTURE_VALID_FROM,
      validUntilUtc: FIXTURE_EXPIRED_UNTIL,
      issuerSeedHex: issuerSeed,
    });
    const expiredResult = registry.register({
      epochId,
      credential: expired,
      epochPseudonym: psi,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: FIXTURE_NOW,
    });
    assert.equal(expiredResult.ok, false);
    if (!expiredResult.ok) {
      assert.equal(expiredResult.code, 'CREDENTIAL_EXPIRED');
    }

    const unknownIssuer = port.issueCredential({
      pseudonym,
      issuerId: 'cip.issuer.unregistered',
      tier: 'BASIC',
      validFromUtc: FIXTURE_VALID_FROM,
      validUntilUtc: FIXTURE_VALID_UNTIL,
      issuerSeedHex: seedHex(11),
    });
    const unknownResult = registry.register({
      epochId,
      credential: unknownIssuer,
      epochPseudonym: psi,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: FIXTURE_NOW,
    });
    assert.equal(unknownResult.ok, false);
    if (!unknownResult.ok) {
      assert.equal(unknownResult.code, 'ISSUER_NOT_REGISTERED');
    }

    const valid = port.issueCredential({
      pseudonym,
      issuerId,
      tier: 'ESTABLISHED',
      validFromUtc: FIXTURE_VALID_FROM,
      validUntilUtc: FIXTURE_VALID_UNTIL,
      issuerSeedHex: issuerSeed,
    });
    const forged = { ...valid, signatureHex: '0'.repeat(128) };
    const forgedResult = registry.register({
      epochId,
      credential: forged,
      epochPseudonym: psi,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: FIXTURE_NOW,
    });
    assert.equal(forgedResult.ok, false);
    if (!forgedResult.ok) {
      assert.equal(forgedResult.code, 'CREDENTIAL_SIGNATURE_INVALID');
    }
  });

  it('issuer registry requires two distinct approvers', () => {
    const issuers = new VerifierIssuerRegistry();
    const issuerId = 'cip.issuer.two-approver';
    const issuerSeed = seedHex(3);
    const issuer = {
      issuerId,
      suiteId: 'sunrey-ed25519-v1' as const,
      publicKeyHex: issuerPublicKeyFromSeed(issuerSeed, issuerId),
    };
    assert.throws(() => issuers.apply({ op: 'ADD', issuer, approvers: ['only-one'] }), /two distinct approvers/);
    issuers.apply({ op: 'ADD', issuer, approvers: ['gov.a', 'gov.b'] });
    assert.throws(() => issuers.apply({ op: 'ADD', issuer, approvers: ['gov.a', 'gov.c'] }), /already registered/);
  });

  it('registry replay digest is stable across reconstruction', () => {
    const port = createSimulationVerifierCredentialPort();
    const replayIssuers = () => {
      const issuers = new VerifierIssuerRegistry();
      const issuerId = 'cip.issuer.replay';
      const issuerSeed = seedHex(5);
      issuers.apply({
        op: 'ADD',
        issuer: { issuerId, suiteId: 'sunrey-ed25519-v1', publicKeyHex: issuerPublicKeyFromSeed(issuerSeed, issuerId) },
        approvers: ['gov.a', 'gov.b'],
      });
      const registry = new EpochVerifierRegistry(port, issuers);
      const pseudonym = verifierPseudonymFromSecret(SECRET_A);
      const epochId = 'civic.epoch.replay';
      const credential = port.issueCredential({
        pseudonym,
        issuerId,
        tier: 'BASIC',
        validFromUtc: FIXTURE_VALID_FROM,
        validUntilUtc: FIXTURE_VALID_UNTIL,
        issuerSeedHex: issuerSeed,
      });
      registry.register({
        epochId,
        credential,
        epochPseudonym: epochPseudonym(pseudonym, epochId),
        subjectConflictIds: ['inst.b', 'inst.a'],
        languages: ['fr', 'en'],
        registeredAtUtc: FIXTURE_NOW,
      });
      return { issuers, registry };
    };
    const a = replayIssuers();
    const b = replayIssuers();
    assert.equal(a.issuers.replayDigest(), b.issuers.replayDigest());
    assert.equal(a.registry.replayDigest(), b.registry.replayDigest());
  });

  it('verification params partition the epoch into canonical UTC windows', () => {
    const schedule = verificationEpochWindowSchedule(
      'civic.epoch.windows',
      asUtcInstant('2026-06-01T00:00:00.000Z'),
    );
    assert.equal(schedule.registrationOpenUtc, asUtcInstant('2026-06-01T00:00:00.000Z'));
    assert.equal(schedule.registrationCloseUtc, asUtcInstant('2026-06-02T00:00:00.000Z'));
    assert.equal(schedule.settlementCloseUtc, asUtcInstant('2026-06-08T00:00:00.000Z'));
    assert.equal(SKYREY_VERIFICATION_PARAMS_TESTNET_V1.epochDays, 7);
  });

  it('linter catches identity fields beside pseudonym or ballot in verification/', () => {
    const rel = 'packages/civic-integrity/src/verification/bad-link.ts';
    const source = readFileSync(
      join(import.meta.dirname, '../../../tools/architectural-linter/fixtures/skyrey-i3/bad-verification-identity-link.ts'),
      'utf8',
    );
    const hit = lintSkyReyCipSource(rel, source, join(import.meta.dirname, '../../..')).find(
      (r) => r.rule === 'cip-i3-verification-identity-field',
    );
    assert.ok(hit);
    assert.match(hit!.message, /I3/);
  });
});