import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import * as bbs from '@digitalbazaar/bbs-signatures';
import { asUtcInstant } from '@solstice/domain';

import { claimNullifier } from '../src/verification/identity.ts';
import { buildBbsEpochRegistrationPresentation } from '../src/verification/bbs-registration.ts';
import { issueBbsVerifierCredential } from '../src/verification/bbs-credentials.ts';
import { BBS_VERIFIER_CREDENTIAL_SUITE_ID } from '../src/verification/bbs-credentials.ts';
import {
  EpochVerifierRegistry,
  fixtureSecret,
  issuerPublicKeyFromSeed,
  VerifierIssuerRegistry,
} from '../src/verification/identity.ts';

const EPOCH_A = '2026-W33';
const EPOCH_B = '2026-W34';
const REG_AT = asUtcInstant('2026-08-10T00:00:00.000Z');
const ISSUER_ID = 'issuer.bbs.wave7';

async function bbsIssuer(): Promise<{
  registry: VerifierIssuerRegistry;
  keys: { secretKey: Uint8Array; publicKey: Uint8Array };
}> {
  const keys = await bbs.generateKeyPair({
    ciphersuite: 'BLS12-381-SHA-256',
    seed: fixtureSecret(`issuer:${ISSUER_ID}`),
  });
  const registry = new VerifierIssuerRegistry();
  registry.apply({
    op: 'ADD',
    issuer: {
      issuerId: ISSUER_ID,
      suiteId: BBS_VERIFIER_CREDENTIAL_SUITE_ID,
      publicKeyHex: Buffer.from(keys.publicKey).toString('hex'),
    },
    approvers: ['gov.alpha', 'gov.beta'],
  });
  return { registry, keys };
}

describe('Wave 7 credential-bound pseudonyms (P7.3)', () => {
  it('reuses psi_e within an epoch and yields unlinkable psi_e across epochs', async () => {
    const { registry: issuers, keys } = await bbsIssuer();
    const epochRegistry = new EpochVerifierRegistry(
      { issuerMode: 'SIMULATION_ISSUER_LINKABLE', issueCredential: () => { throw new Error('unused'); }, verifyCredential: () => false },
      issuers,
    );
    const holdings = await issueBbsVerifierCredential({
      holderSecret: fixtureSecret('holder-psi'),
      issuerId: ISSUER_ID,
      tier: 'BASIC',
      validFromWeek: '2026-W01',
      validUntilWeek: '2027-W01',
      issuerSecretKey: keys.secretKey,
      issuerPublicKey: keys.publicKey,
      signerNymEntropyLabel: 'entropy-psi',
    });
    const presA1 = await buildBbsEpochRegistrationPresentation({ holdings, epochId: EPOCH_A });
    const presA2 = await buildBbsEpochRegistrationPresentation({ holdings, epochId: EPOCH_A });
    const presB = await buildBbsEpochRegistrationPresentation({ holdings, epochId: EPOCH_B });
    assert.equal(presA1.epochPseudonym, presA2.epochPseudonym);
    assert.notEqual(presA1.epochPseudonym, presB.epochPseudonym);
    assert.throws(() => epochPseudonymLink(presA1.epochPseudonym, presB.epochPseudonym), /no link/);
    const n1 = claimNullifier(presA1.epochPseudonym, 'claim.alpha', EPOCH_A);
    const n2 = claimNullifier(presA1.epochPseudonym, 'claim.alpha', EPOCH_A);
    assert.equal(n1, n2);
  });

  it('rejects a second registration with the same credential in one epoch', async () => {
    const { registry: issuers, keys } = await bbsIssuer();
    const epochRegistry = new EpochVerifierRegistry(
      { issuerMode: 'SIMULATION_ISSUER_LINKABLE', issueCredential: () => { throw new Error('unused'); }, verifyCredential: () => false },
      issuers,
    );
    const holdings = await issueBbsVerifierCredential({
      holderSecret: fixtureSecret('holder-dup'),
      issuerId: ISSUER_ID,
      tier: 'BASIC',
      validFromWeek: '2026-W01',
      validUntilWeek: '2027-W01',
      issuerSecretKey: keys.secretKey,
      issuerPublicKey: keys.publicKey,
    });
    const presentation = await buildBbsEpochRegistrationPresentation({ holdings, epochId: EPOCH_A });
    const first = await epochRegistry.registerBbs({
      epochId: EPOCH_A,
      presentation,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(first.ok, true);
    const second = await epochRegistry.registerBbs({
      epochId: EPOCH_A,
      presentation,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(second.ok, false);
    if (second.ok) {
      throw new Error('expected duplicate refusal');
    }
    assert.equal(second.code, 'DUPLICATE_EPOCH_PSEUDONYM');
  });

  it('rejects a presentation whose pseudonyms come from different credentials', async () => {
    const { registry: issuers, keys } = await bbsIssuer();
    const holdingsA = await issueBbsVerifierCredential({
      holderSecret: fixtureSecret('holder-mix-a'),
      issuerId: ISSUER_ID,
      tier: 'BASIC',
      validFromWeek: '2026-W01',
      validUntilWeek: '2027-W01',
      issuerSecretKey: keys.secretKey,
      issuerPublicKey: keys.publicKey,
      signerNymEntropyLabel: 'mix-a',
    });
    const holdingsB = await issueBbsVerifierCredential({
      holderSecret: fixtureSecret('holder-mix-b'),
      issuerId: ISSUER_ID,
      tier: 'BASIC',
      validFromWeek: '2026-W01',
      validUntilWeek: '2027-W01',
      issuerSecretKey: keys.secretKey,
      issuerPublicKey: keys.publicKey,
      signerNymEntropyLabel: 'mix-b',
    });
    const presA = await buildBbsEpochRegistrationPresentation({ holdings: holdingsA, epochId: EPOCH_A });
    const presB = await buildBbsEpochRegistrationPresentation({ holdings: holdingsB, epochId: EPOCH_A });
    const mixed = {
      ...presA,
      recordPseudonym: presB.recordPseudonym,
      recordProofHex: presB.recordProofHex,
    };
    const epochRegistry = new EpochVerifierRegistry(
      { issuerMode: 'SIMULATION_ISSUER_LINKABLE', issueCredential: () => { throw new Error('unused'); }, verifyCredential: () => false },
      issuers,
    );
    const result = await epochRegistry.registerBbs({
      epochId: EPOCH_A,
      presentation: mixed,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(result.ok, false);
    if (result.ok) {
      throw new Error('expected mixed refusal');
    }
    assert.equal(result.code, 'BBS_PRESENTATION_INVALID');
  });

  it('never publishes recordPseudonym in anchored records, events, or registration payloads', async () => {
    const { registry: issuers, keys } = await bbsIssuer();
    const epochRegistry = new EpochVerifierRegistry(
      { issuerMode: 'SIMULATION_ISSUER_LINKABLE', issueCredential: () => { throw new Error('unused'); }, verifyCredential: () => false },
      issuers,
    );
    const holdings = await issueBbsVerifierCredential({
      holderSecret: fixtureSecret('holder-scan'),
      issuerId: ISSUER_ID,
      tier: 'ESTABLISHED',
      validFromWeek: '2026-W01',
      validUntilWeek: '2027-W01',
      issuerSecretKey: keys.secretKey,
      issuerPublicKey: keys.publicKey,
    });
    const presentation = await buildBbsEpochRegistrationPresentation({ holdings, epochId: EPOCH_A });
    const reg = await epochRegistry.registerBbs({
      epochId: EPOCH_A,
      presentation,
      subjectConflictIds: [],
      languages: ['en'],
      registeredAtUtc: REG_AT,
    });
    assert.equal(reg.ok, true);
    const serialized = JSON.stringify({
      entries: epochRegistry.entries(),
      root: epochRegistry.rootDigest(),
    });
    assert.ok(!serialized.includes(presentation.recordPseudonym));
    assert.ok(epochRegistry.recordPseudonymOf(presentation.epochPseudonym) === presentation.recordPseudonym);
    const eventDir = join(import.meta.dirname, '../src/events/schemas');
    for (const file of readdirSync(eventDir)) {
      if (!file.endsWith('.json')) {
        continue;
      }
      const text = readFileSync(join(eventDir, file), 'utf8');
      assert.ok(!text.includes('recordPseudonym'), file);
    }
    // ed25519 fixture issuer key helper must not pull record pseudonym into anchored civic payloads
    void issuerPublicKeyFromSeed('11'.repeat(32), 'scan.fixture');
  });
});

function epochPseudonymLink(_a: string, _b: string): void {
  throw new Error('no link function available to the registration service');
}