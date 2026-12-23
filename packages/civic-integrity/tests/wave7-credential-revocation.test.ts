import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { SUITE_SUNREY_ED25519_V1 } from '@solstice/security';

import {
  generateBbsIssuerKeyPair,
  issueBbsVerifierCredential,
  presentBbsVerifierCredential,
  verifyBbsVerifierPresentation,
  CredentialRevocationLedger,
  fixtureRevocationSecret,
  revocationHandle,
} from '../src/privacy/index.ts';
import {
  createSimulationVerifierCredentialPort,
  epochPseudonym,
  EpochVerifierRegistry,
  issuerPublicKeyFromSeed,
  verifierPseudonymFromSecret,
  VerifierIssuerRegistry,
} from '../src/verification/identity.ts';

const EPOCH = '2026-W40';
const REG_AT = asUtcInstant('2026-10-01T00:00:00.000Z');
const VALID_FROM = asUtcInstant('2026-01-01T00:00:00.000Z');
const VALID_UNTIL = asUtcInstant('2027-01-01T00:00:00.000Z');
const ISSUER_ID = 'issuer.wave7';
const ISSUER_SEED = '22'.repeat(32);

function verifierSecret(byte: number): Uint8Array {
  const out = new Uint8Array(32);
  out.fill(byte);
  return out;
}

function setupIssuerRegistry(): VerifierIssuerRegistry {
  const registry = new VerifierIssuerRegistry();
  registry.apply({
    op: 'ADD',
    issuer: {
      issuerId: ISSUER_ID,
      suiteId: SUITE_SUNREY_ED25519_V1,
      publicKeyHex: issuerPublicKeyFromSeed(ISSUER_SEED, ISSUER_ID),
    },
    approvers: ['gov.alpha', 'gov.beta'],
  });
  return registry;
}

describe('P7.7 credential revocation (privacy plane)', () => {
  it('derives revocation handles deterministically without embedding pseudonyms', () => {
    const secret = fixtureRevocationSecret('holder-a');
    const handle = revocationHandle(ISSUER_ID, secret);
    assert.equal(handle, revocationHandle(ISSUER_ID, secret));
    assert.match(handle, /^[0-9a-f]{64}$/u);
    const psi = verifierPseudonymFromSecret(verifierSecret(9));
    assert.equal(handle.includes(psi), false);
  });

  it('appends hash-chained revocation events that omit identity fields', () => {
    const ledger = new CredentialRevocationLedger();
    const secret = fixtureRevocationSecret('rev-1');
    const handle = revocationHandle(ISSUER_ID, secret);
    const first = ledger.append({
      issuerId: ISSUER_ID,
      revocationHandle: handle,
      reasonCode: 'ISSUER_INITIATED',
      effectiveAtUtc: REG_AT,
    });
    const second = ledger.append({
      issuerId: ISSUER_ID,
      revocationHandle: revocationHandle(ISSUER_ID, fixtureRevocationSecret('rev-2')),
      reasonCode: 'MISCONDUCT',
      effectiveAtUtc: REG_AT,
    });
    assert.equal(first.sequence, 0);
    assert.equal(second.prevEventDigest, first.eventDigest);
    assert.notEqual(first.eventDigest, second.eventDigest);
    const serialized = JSON.stringify(ledger.events());
    assert.equal(serialized.includes('pseudonym'), false);
    assert.equal(serialized.includes('recordPseudonym'), false);
    assert.equal(serialized.includes('credentialDigest'), false);
  });

  it('refuses epoch registration when a simulation credential handle is revoked', () => {
    const issuers = setupIssuerRegistry();
    const ledger = new CredentialRevocationLedger();
    const port = createSimulationVerifierCredentialPort();
    const registry = new EpochVerifierRegistry(port, issuers, ledger);
    const psi = verifierPseudonymFromSecret(verifierSecret(4));
    const psiE = epochPseudonym(psi, EPOCH);
    const revSecret = fixtureRevocationSecret('sim-cred');
    const handle = revocationHandle(ISSUER_ID, revSecret);
    const credential = port.issueCredential({
      pseudonym: psi,
      issuerId: ISSUER_ID,
      tier: 'BASIC',
      validFromUtc: VALID_FROM,
      validUntilUtc: VALID_UNTIL,
      issuerSeedHex: ISSUER_SEED,
      revocationHandle: handle,
    });
    ledger.append({
      issuerId: ISSUER_ID,
      revocationHandle: handle,
      reasonCode: 'COMPROMISED',
      effectiveAtUtc: REG_AT,
    });
    const result = registry.register({
      epochId: EPOCH,
      credential,
      epochPseudonym: psiE,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(result.ok, false);
    if (result.ok) {
      throw new Error('expected refusal');
    }
    assert.equal(result.code, 'CREDENTIAL_REVOKED');
  });

  it('rejects revoked blind BBS presentations without revealing the pseudonym', async () => {
    const ledger = new CredentialRevocationLedger();
    const issuerSeed = fixtureRevocationSecret('bbs-issuer-key');
    const issuerKeys = await generateBbsIssuerKeyPair(issuerSeed);
    const psi = verifierPseudonymFromSecret(verifierSecret(2));
    const revSecret = fixtureRevocationSecret('bbs-holder');
    const handle = revocationHandle(ISSUER_ID, revSecret);
    const bundle = await issueBbsVerifierCredential({
      issuerId: ISSUER_ID,
      issuerKeys,
      tier: 'ESTABLISHED',
      validFromUtc: VALID_FROM,
      validUntilUtc: VALID_UNTIL,
      revocationHandle: handle,
      pseudonym: psi,
    });
    const presentation = await presentBbsVerifierCredential({
      bundle,
      issuerPublicKey: issuerKeys.publicKey,
    });
    const operatorView = JSON.stringify(presentation);
    assert.equal(operatorView.includes(psi), false);
    assert.equal(operatorView.includes('pseudonym'), false);

    const valid = await verifyBbsVerifierPresentation(presentation, REG_AT, ledger);
    assert.equal(valid.ok, true);

    ledger.append({
      issuerId: ISSUER_ID,
      revocationHandle: handle,
      reasonCode: 'ISSUER_INITIATED',
      effectiveAtUtc: REG_AT,
    });
    const revoked = await verifyBbsVerifierPresentation(presentation, REG_AT, ledger);
    assert.equal(revoked.ok, false);
    if (revoked.ok) {
      throw new Error('expected revocation refusal');
    }
    assert.equal(revoked.code, 'CREDENTIAL_REVOKED');
  });
});
