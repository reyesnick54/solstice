import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { SUITE_SUNREY_ED25519_V1 } from '@solstice/security';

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
import { verificationEpochWindowSchedule } from '../src/verification/params.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

const EPOCH = '2026-W33';
const REG_AT = asUtcInstant('2026-08-10T00:00:00.000Z');
const ISSUER_SEED = '11'.repeat(32);
const VALID_FROM = asUtcInstant('2026-01-01T00:00:00.000Z');
const VALID_UNTIL = asUtcInstant('2027-01-01T00:00:00.000Z');

function secret(byte: number): Uint8Array {
  const out = new Uint8Array(32);
  out.fill(byte);
  return out;
}

function setupIssuer(): VerifierIssuerRegistry {
  const registry = new VerifierIssuerRegistry();
  registry.apply({
    op: 'ADD',
    issuer: {
      issuerId: 'issuer.fixture',
      suiteId: SUITE_SUNREY_ED25519_V1,
      publicKeyHex: issuerPublicKeyFromSeed(ISSUER_SEED, 'issuer.fixture'),
    },
    approvers: ['gov.alpha', 'gov.beta'],
  });
  return registry;
}

describe('Wave 6 verifier identity (P6.1)', () => {
  it('derives stable pseudonyms, epoch pseudonyms, and nullifiers deterministically', () => {
    const psi = verifierPseudonymFromSecret(secret(7));
    const psiE1 = epochPseudonym(psi, EPOCH);
    const psiE2 = epochPseudonym(psi, '2026-W34');
    assert.notEqual(psiE1, psiE2);
    assert.equal(psiE1, epochPseudonym(psi, EPOCH));
    const n1 = claimNullifier(psiE1, 'claim.a', EPOCH);
    const n2 = claimNullifier(psiE1, 'claim.b', EPOCH);
    assert.notEqual(n1, n2);
    assert.equal(n1, claimNullifier(psiE1, 'claim.a', EPOCH));
  });

  it('rejects duplicate epoch pseudonym registration', () => {
    const issuers = setupIssuer();
    const port = createSimulationVerifierCredentialPort();
    const registry = new EpochVerifierRegistry(port, issuers);
    const psi = verifierPseudonymFromSecret(secret(3));
    const psiE = epochPseudonym(psi, EPOCH);
    const credential = port.issueCredential({
      pseudonym: psi,
      issuerId: 'issuer.fixture',
      tier: 'BASIC',
      validFromUtc: VALID_FROM,
      validUntilUtc: VALID_UNTIL,
      issuerSeedHex: ISSUER_SEED,
    });
    const first = registry.register({
      epochId: EPOCH,
      credential,
      epochPseudonym: psiE,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(first.ok, true);
    const duplicate = registry.register({
      epochId: EPOCH,
      credential,
      epochPseudonym: psiE,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(duplicate.ok, false);
    if (duplicate.ok) {
      throw new Error('expected refusal');
    }
    assert.equal(duplicate.code, 'DUPLICATE_EPOCH_PSEUDONYM');
  });

  it('rejects expired, forged, and unregistered-issuer credentials', () => {
    const issuers = setupIssuer();
    const port = createSimulationVerifierCredentialPort();
    const registry = new EpochVerifierRegistry(port, issuers);
    const psi = verifierPseudonymFromSecret(secret(9));
    const psiE = epochPseudonym(psi, EPOCH);
    const expired = port.issueCredential({
      pseudonym: psi,
      issuerId: 'issuer.fixture',
      tier: 'BASIC',
      validFromUtc: asUtcInstant('2025-01-01T00:00:00.000Z'),
      validUntilUtc: asUtcInstant('2025-12-31T23:59:59.999Z'),
      issuerSeedHex: ISSUER_SEED,
    });
    const expiredResult = registry.register({
      epochId: EPOCH,
      credential: expired,
      epochPseudonym: psiE,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(expiredResult.ok, false);
    if (expiredResult.ok) {
      throw new Error('expected refusal');
    }
    assert.equal(expiredResult.code, 'CREDENTIAL_EXPIRED');

    const unknownIssuer = port.issueCredential({
      pseudonym: psi,
      issuerId: 'issuer.unknown',
      tier: 'BASIC',
      validFromUtc: VALID_FROM,
      validUntilUtc: VALID_UNTIL,
      issuerSeedHex: ISSUER_SEED,
    });
    const unknownResult = registry.register({
      epochId: EPOCH,
      credential: unknownIssuer,
      epochPseudonym: psiE,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(unknownResult.ok, false);
    if (unknownResult.ok) {
      throw new Error('expected refusal');
    }
    assert.equal(unknownResult.code, 'ISSUER_NOT_REGISTERED');

    const signed = port.issueCredential({
      pseudonym: psi,
      issuerId: 'issuer.fixture',
      tier: 'BASIC',
      validFromUtc: VALID_FROM,
      validUntilUtc: VALID_UNTIL,
      issuerSeedHex: ISSUER_SEED,
    });
    const forged = { ...signed, signatureHex: 'f'.repeat(128) };
    const forgedResult = registry.register({
      epochId: EPOCH,
      credential: forged,
      epochPseudonym: psiE,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(forgedResult.ok, false);
    if (forgedResult.ok) {
      throw new Error('expected refusal');
    }
    assert.equal(forgedResult.code, 'CREDENTIAL_SIGNATURE_INVALID');
  });

  it('requires two distinct approvers on the issuer registry', () => {
    const registry = new VerifierIssuerRegistry();
    assert.throws(
      () =>
        registry.apply({
          op: 'ADD',
          issuer: {
            issuerId: 'issuer.lonely',
            suiteId: SUITE_SUNREY_ED25519_V1,
            publicKeyHex: issuerPublicKeyFromSeed('22'.repeat(32), 'issuer.lonely'),
          },
          approvers: ['only.one'],
        }),
      /two distinct approvers/,
    );
  });

  it('cip-i3-verification-identity-field catches identity beside pseudonym types', () => {
    const rel = 'packages/civic-integrity/src/verification/bad-i3-identity-field.fixture.ts';
    const source = `export type BadVerifierRow = Readonly<{
  readonly email: string;
  readonly epochPseudonym: string;
}>;
`;
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find(
      (r) => r.rule === 'cip-i3-verification-identity-field',
    );
    assert.ok(hit);
  });

  it('epoch registry replay digest is stable across replay', () => {
    const build = (): EpochVerifierRegistry => {
      const issuers = setupIssuer();
      const port = createSimulationVerifierCredentialPort();
      const registry = new EpochVerifierRegistry(port, issuers);
      for (const byte of [1, 2, 3]) {
        const psi = verifierPseudonymFromSecret(secret(byte));
        const credential = port.issueCredential({
          pseudonym: psi,
          issuerId: 'issuer.fixture',
          tier: 'ESTABLISHED',
          validFromUtc: VALID_FROM,
          validUntilUtc: VALID_UNTIL,
          issuerSeedHex: ISSUER_SEED,
        });
        registry.register({
          epochId: EPOCH,
          credential,
          epochPseudonym: epochPseudonym(psi, EPOCH),
          subjectConflictIds: ['subj.fixture'],
          languages: ['en', 'es'],
          registeredAtUtc: REG_AT,
        });
      }
      return registry;
    };
    assert.equal(build().replayDigest(), build().replayDigest());
  });

  it('verification epoch windows sum to seven days', () => {
    const schedule = verificationEpochWindowSchedule(EPOCH, REG_AT);
    assert.equal(Date.parse(schedule.settlementCloseUtc) - Date.parse(schedule.epochStartUtc), 7 * 86_400_000);
  });
});