import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as bbs from '@digitalbazaar/bbs-signatures';
import {
  bbsProofGenWithPseudonym,
  bbsProofVerifyWithPseudonym,
} from '@solstice/security/bbs';

import { civicDomainDigest } from '../src/codec/hash.ts';
import { encodeString } from '@solstice/sunrey-chain/blocks';
import {
  BBS_CREDENTIAL_DISCLOSED_INDEXES,
  issueBbsVerifierCredential,
  weekIdInInclusiveRange,
} from '../src/verification/bbs-credentials.ts';
import { fixtureSecret } from '../src/verification/identity.ts';

const EPOCH = '2026-W33';
const ISSUER_ID = 'issuer.fixture.bbs';

async function fixtureIssuerKeys(): Promise<{ secretKey: Uint8Array; publicKey: Uint8Array }> {
  return bbs.generateKeyPair({
    ciphersuite: 'BLS12-381-SHA-256',
    seed: fixtureSecret(`bbs-issuer:${ISSUER_ID}`),
  });
}

describe('Wave 7 blind BBS verifier credentials (P7.2)', () => {
  it('issues a blind credential without placing a holder pseudonym in signed messages', async () => {
    const keys = await fixtureIssuerKeys();
    const holderSecret = fixtureSecret('holder-a');
    const holdings = await issueBbsVerifierCredential({
      holderSecret,
      issuerId: ISSUER_ID,
      tier: 'ESTABLISHED',
      validFromWeek: '2026-W01',
      validUntilWeek: '2027-W01',
      issuerSecretKey: keys.secretKey,
      issuerPublicKey: keys.publicKey,
      signerNymEntropyLabel: 'fixture-signer-entropy-1',
    });
    assert.equal(holdings.credential.issuerMode, 'BBS_BLIND_UNLINKABLE');
    assert.equal(holdings.credential.issuerId, ISSUER_ID);
    assert.equal(holdings.credential.tier, 'ESTABLISHED');
    assert.ok(weekIdInInclusiveRange(EPOCH, holdings.credential.validFromWeek, holdings.credential.validUntilWeek));
    assert.notEqual(holdings.nymSecret, 0n);
    const disclosed = holdings.messages.map((m) => new TextDecoder().decode(m).toLowerCase());
    for (const forbidden of ['holder', 'pseudonym', 'email', 'wallet']) {
      assert.ok(!disclosed.some((part) => part.includes(forbidden)));
    }
  });

  it('derives a per-context pseudonym presentation that verifies under the issuer key', async () => {
    const keys = await fixtureIssuerKeys();
    const holdings = await issueBbsVerifierCredential({
      holderSecret: fixtureSecret('holder-proof'),
      issuerId: ISSUER_ID,
      tier: 'BASIC',
      validFromWeek: '2026-W01',
      validUntilWeek: '2027-W01',
      issuerSecretKey: keys.secretKey,
      issuerPublicKey: keys.publicKey,
      signerNymEntropyLabel: 'fixture-signer-entropy-2',
    });
    const contextBytes = Buffer.from(
      civicDomainDigest(
        'sunrey/civic/epoch_context/v1',
        encodeString(EPOCH),
      ),
      'hex',
    );
    const header = Buffer.from(holdings.credential.headerHex, 'hex');
    const { proof, pseudonym } = await bbsProofGenWithPseudonym({
      PK: holdings.issuerPublicKey,
      signature: holdings.signature,
      header,
      nym_secret: holdings.nymSecret,
      context_id: contextBytes,
      messages: holdings.messages,
      disclosed_indexes: [...BBS_CREDENTIAL_DISCLOSED_INDEXES],
      committed_messages: holdings.committedMessages,
      secret_prover_blind: holdings.secretProverBlind,
    });
    const disclosedMessages = BBS_CREDENTIAL_DISCLOSED_INDEXES.map((i) => holdings.messages[i]!);
    const ok = await bbsProofVerifyWithPseudonym({
      PK: holdings.issuerPublicKey,
      proof,
      pseudonym,
      context_id: contextBytes,
      L: holdings.messages.length,
      header,
      disclosed_messages: disclosedMessages,
      disclosed_committed_messages: [],
      disclosed_indexes: [...BBS_CREDENTIAL_DISCLOSED_INDEXES],
      disclosed_committed_indexes: [],
    });
    assert.equal(ok, true);
  });

  it('gives independent pseudonyms across context ids for the same credential', async () => {
    const keys = await fixtureIssuerKeys();
    const holdings = await issueBbsVerifierCredential({
      holderSecret: fixtureSecret('holder-unlink'),
      issuerId: ISSUER_ID,
      tier: 'BASIC',
      validFromWeek: '2026-W01',
      validUntilWeek: '2027-W01',
      issuerSecretKey: keys.secretKey,
      issuerPublicKey: keys.publicKey,
      signerNymEntropyLabel: 'fixture-signer-entropy-3',
    });
    const mkContext = (epoch: string) =>
      Buffer.from(civicDomainDigest('sunrey/civic/epoch_context/v1', encodeString(epoch)), 'hex');
    const header = Buffer.from(holdings.credential.headerHex, 'hex');
    const proofArgs = {
      PK: holdings.issuerPublicKey,
      signature: holdings.signature,
      header,
      nym_secret: holdings.nymSecret,
      messages: holdings.messages,
      disclosed_indexes: [...BBS_CREDENTIAL_DISCLOSED_INDEXES] as number[],
      committed_messages: holdings.committedMessages,
      secret_prover_blind: holdings.secretProverBlind,
    };
    const a = await bbsProofGenWithPseudonym({ ...proofArgs, context_id: mkContext('2026-W33') });
    const b = await bbsProofGenWithPseudonym({ ...proofArgs, context_id: mkContext('2026-W34') });
    assert.notDeepEqual(a.pseudonym, b.pseudonym);
  });
});