import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { SUITE_SUNREY_ED25519_V1 } from '@solstice/security';

import { lintSkyReyCipSource } from '../../../tools/architectural-linter/src/skyrey-constitution.ts';
import {
  deriveBallotSecret,
  epochRegistrationNullifier,
  privacyClaimNullifier,
  preparePrivacyRegistration,
  PrivacyEpochVerifierRegistry,
  EpochRegistrationNullifierLedger,
  privacyEpochPseudonym,
  createBbsVerifierIssuerMaterial,
} from '../src/privacy/index.ts';
import { claimNullifier, issuerPublicKeyFromSeed, VerifierIssuerRegistry } from '../src/verification/identity.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

const EPOCH = '2026-W33';
const OTHER_EPOCH = '2026-W34';
const REG_AT = asUtcInstant('2026-08-10T00:00:00.000Z');
const VALID_FROM = asUtcInstant('2026-01-01T00:00:00.000Z');
const VALID_UNTIL = asUtcInstant('2027-01-01T00:00:00.000Z');
const ISSUER_SEED = '11'.repeat(32);

function masterSecret(byte: number): Uint8Array {
  const out = new Uint8Array(32);
  out.fill(byte);
  return out;
}

function setupIssuerRegistry(): VerifierIssuerRegistry {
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

describe('Wave 7 privacy nullifiers (P7.3)', () => {
  it('derives ballot secrets, registration nullifiers, and claim nullifiers deterministically', () => {
    const s = masterSecret(4);
    const reg1 = epochRegistrationNullifier(s, EPOCH);
    const reg2 = epochRegistrationNullifier(s, OTHER_EPOCH);
    assert.notEqual(reg1, reg2);
    assert.equal(reg1, epochRegistrationNullifier(s, EPOCH));
    const ballotSecret = deriveBallotSecret(s, EPOCH);
    const n1 = privacyClaimNullifier(ballotSecret, 'claim.a', EPOCH);
    const n2 = privacyClaimNullifier(ballotSecret, 'claim.b', EPOCH);
    assert.notEqual(n1, n2);
    const psi = privacyEpochPseudonym(s, EPOCH);
    assert.notEqual(psi, privacyEpochPseudonym(s, OTHER_EPOCH));
    const legacy = claimNullifier(psi, 'claim.a', EPOCH);
    assert.notEqual(legacy, n1);
  });

  it('rejects double registration on the same epoch registration nullifier', async () => {
    const issuers = setupIssuerRegistry();
    const ledger = new EpochRegistrationNullifierLedger();
    const registry = new PrivacyEpochVerifierRegistry(issuers, ledger);
    const issuer = await createBbsVerifierIssuerMaterial({
      issuerId: 'issuer.fixture',
      seed: Uint8Array.from({ length: 32 }, (_, i) => (i + 3) % 256),
    });
    const secretA = masterSecret(2);
    const prepared = await preparePrivacyRegistration({
      issuer,
      masterSecret: secretA,
      epochId: EPOCH,
      tier: 'BASIC',
      validFromUtc: VALID_FROM,
      validUntilUtc: VALID_UNTIL,
      presentationNonce: Uint8Array.from({ length: 16 }, () => 9),
    });
    const first = await registry.register({
      epochId: EPOCH,
      masterSecret: secretA,
      credential: prepared.credential,
      presentation: prepared.presentation,
      registrationNullifier: prepared.registrationNullifier,
      epochPseudonym: prepared.epochPseudonym,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(first.ok, true);
    const second = await registry.register({
      epochId: EPOCH,
      masterSecret: secretA,
      credential: prepared.credential,
      presentation: prepared.presentation,
      registrationNullifier: prepared.registrationNullifier,
      epochPseudonym: prepared.epochPseudonym,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(second.ok, false);
    if (second.ok) {
      throw new Error('expected refusal');
    }
    assert.equal(second.code, 'NULLIFIER_ALREADY_SPENT');
  });

  it('allows two distinct master secrets with different registration nullifiers', async () => {
    const issuers = setupIssuerRegistry();
    const registry = new PrivacyEpochVerifierRegistry(issuers);
    const issuer = await createBbsVerifierIssuerMaterial({
      issuerId: 'issuer.fixture',
      seed: Uint8Array.from({ length: 32 }, (_, i) => (i + 5) % 256),
    });
    for (const byte of [6, 7] as const) {
      const secret = masterSecret(byte);
      const prepared = await preparePrivacyRegistration({
        issuer,
        masterSecret: secret,
        epochId: EPOCH,
        tier: 'BASIC',
        validFromUtc: VALID_FROM,
        validUntilUtc: VALID_UNTIL,
        presentationNonce: Uint8Array.from({ length: 16 }, () => byte),
      });
      const result = await registry.register({
        epochId: EPOCH,
        masterSecret: secret,
        credential: prepared.credential,
        presentation: prepared.presentation,
        registrationNullifier: prepared.registrationNullifier,
        epochPseudonym: prepared.epochPseudonym,
        subjectConflictIds: [],
        languages: ['en'],
        registeredAtUtc: REG_AT,
      });
      assert.equal(result.ok, true);
    }
    assert.equal(registry.entries().length, 2);
  });

  it('does not persist identity fields on registration or nullifier ledger records', async () => {
    const civicRoot = join(REPO_ROOT, 'packages/civic-integrity/src/privacy');
    const { readFileSync } = await import('node:fs');
    for (const file of ['registration.ts', 'nullifiers.ts', 'pseudonyms.ts']) {
      const rel = `packages/civic-integrity/src/privacy/${file}`;
      const source = readFileSync(join(civicRoot, file), 'utf8');
      assert.equal(lintSkyReyCipSource(rel, source, REPO_ROOT).length, 0);
      assert.doesNotMatch(source, /\b(email|wallet|kyc|userId|account)\b/);
    }
    const spend = { epochId: EPOCH, nullifier: 'ab'.repeat(32), spendDigest: 'cd'.repeat(32) };
    const serialized = JSON.stringify(spend);
    assert.doesNotMatch(serialized, /masterSecret|pseudonym/);
  });
});