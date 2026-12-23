import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { recordPseudonymFromRecordKey, participationEpochPseudonym } from '../src/privacy/participation-tokens.ts';
import { claimNullifier } from '../src/verification/identity.ts';
import {
  ParticipationEpochRegistry,
  ParticipationTokenKeyRegistry,
  SimulatedPartnerIssuer,
  issuerRegistryWith,
  newRecordKey,
  obtainToken,
  publishTokenKey,
  registerToken,
} from './wave7-test-helpers.ts';

const E1 = 'epoch:w7:0001';
const E2 = 'epoch:w7:0002';

describe('P7.2 / P7.3 blind participation tokens and credential-bound pseudonyms', async () => {
  const issuers = issuerRegistryWith('issuer.alpha');
  const tokenKeys = new ParticipationTokenKeyRegistry();
  const issuer = new SimulatedPartnerIssuer('issuer.alpha');
  issuer.enrol('person:ada', 'ESTABLISHED');
  issuer.enrol('person:bo', 'BASIC');
  for (const e of [E1, E2]) {
    await publishTokenKey(issuer, tokenKeys, issuers, 'ESTABLISHED', e);
    await publishTokenKey(issuer, tokenKeys, issuers, 'BASIC', e);
  }

  it('registers with a blind token; the issuer transcript never contains the token, pseudonym or record key', async () => {
    const registry = new ParticipationEpochRegistry(issuers, tokenKeys);
    const recordKey = newRecordKey();
    const token = await obtainToken(issuer, tokenKeys, 'person:ada', 'ESTABLISHED', E1);
    assert.equal(typeof token, 'object');
    if (typeof token === 'string') return;
    const result = await registerToken(registry, E1, token, recordKey);
    assert.ok(result.ok);
    if (!result.ok) return;
    const transcript = JSON.stringify(issuer.transcript);
    assert.ok(!transcript.includes(token.preparedHex));
    assert.ok(!transcript.includes(token.signatureHex));
    assert.ok(!transcript.includes(result.registration.epochPseudonym));
    assert.ok(!transcript.includes(result.registration.recordPseudonym));
    assert.ok(!transcript.includes(recordKey.publicKeyHex));
    assert.equal(result.registration.recordPseudonym, recordPseudonymFromRecordKey(recordKey.publicKeyHex));
    assert.equal(result.registration.tier, 'ESTABLISHED');
  });

  it('one token per person per epoch at the issuer; a token cannot be used twice', async () => {
    const registry = new ParticipationEpochRegistry(issuers, tokenKeys);
    const token = await obtainToken(issuer, tokenKeys, 'person:bo', 'BASIC', E1);
    if (typeof token === 'string') assert.fail(token);
    assert.equal(await obtainToken(issuer, tokenKeys, 'person:bo', 'BASIC', E1), 'ALREADY_ISSUED_THIS_EPOCH');
    assert.ok((await registerToken(registry, E1, token, newRecordKey())).ok);
    const again = await registerToken(registry, E1, token, newRecordKey());
    assert.deepEqual(again, { ok: false, code: 'TOKEN_ALREADY_USED' });
  });

  it('epoch pseudonyms differ across epochs; only the record key carries a verifier between epochs', async () => {
    const registry = new ParticipationEpochRegistry(issuers, tokenKeys);
    const recordKey = newRecordKey();
    const t1 = await obtainToken(issuer, tokenKeys, 'person:ada', 'ESTABLISHED', E2);
    if (typeof t1 === 'string') assert.fail(t1);
    const r1 = await registerToken(registry, E2, t1, recordKey);
    assert.ok(r1.ok);
    if (!r1.ok) return;
    assert.notEqual(participationEpochPseudonym(t1), r1.registration.recordPseudonym);
    assert.equal(r1.registration.credentialDigest, tokenKeys.lookup('issuer.alpha', 'ESTABLISHED', E2)!.keyId, 'stored digest is the shared key id');
    // Per-claim nullifiers are bound to the epoch pseudonym, so one token gives one ballot per claim.
    assert.notEqual(claimNullifier(r1.registration.epochPseudonym, 'claim.x', E2), claimNullifier(r1.registration.epochPseudonym, 'claim.y', E2));
  });

  it('rejects forged, mis-epoched, mis-tiered and unsigned registrations', async () => {
    const registry = new ParticipationEpochRegistry(issuers, tokenKeys);
    const issuer2 = new SimulatedPartnerIssuer('issuer.alpha');
    issuer2.enrol('person:eve', 'BASIC');
    await issuer2.keyFor('BASIC', E1);
    const forgedTokenKeys = new ParticipationTokenKeyRegistry();
    await publishTokenKey(issuer2, forgedTokenKeys, issuers, 'BASIC', E1);
    const forged = await obtainToken(issuer2, forgedTokenKeys, 'person:eve', 'BASIC', E1);
    if (typeof forged === 'string') assert.fail(forged);
    assert.deepEqual(await registerToken(registry, E1, forged, newRecordKey()), { ok: false, code: 'TOKEN_SIGNATURE_INVALID' });

    issuer.enrol('person:dee', 'ESTABLISHED');
    const genuine = await obtainToken(issuer, tokenKeys, 'person:dee', 'ESTABLISHED', E1);
    if (typeof genuine === 'string') assert.fail(genuine);
    assert.deepEqual(await registerToken(registry, E2, genuine, newRecordKey()), { ok: false, code: 'TOKEN_EPOCH_MISMATCH' });
    assert.deepEqual(await registerToken(registry, E1, { ...genuine, tier: 'BASIC' }, newRecordKey()), { ok: false, code: 'TOKEN_SIGNATURE_INVALID' });
    const recordKey = newRecordKey();
    const bad = await registry.register({
      epochId: E1,
      token: genuine,
      recordPublicKeyHex: recordKey.publicKeyHex,
      recordSignatureHex: 'ab'.repeat(64),
      subjectConflictIds: [],
      languages: [],
      registeredAtUtc: '2026-07-20T00:00:00.000Z' as never,
    });
    assert.deepEqual(bad, { ok: false, code: 'RECORD_SIGNATURE_INVALID' });
  });

  it('one record key registers once per epoch', async () => {
    const registry = new ParticipationEpochRegistry(issuers, tokenKeys);
    const shared = newRecordKey();
    const issuerB = new SimulatedPartnerIssuer('issuer.alpha');
    issuerB.enrol('person:a2', 'BASIC');
    issuerB.enrol('person:b2', 'BASIC');
    const keysB = new ParticipationTokenKeyRegistry();
    await publishTokenKey(issuerB, keysB, issuers, 'BASIC', E1);
    const registryB = new ParticipationEpochRegistry(issuers, keysB);
    const ta = await obtainToken(issuerB, keysB, 'person:a2', 'BASIC', E1);
    const tb = await obtainToken(issuerB, keysB, 'person:b2', 'BASIC', E1);
    if (typeof ta === 'string' || typeof tb === 'string') assert.fail('token');
    assert.ok((await registerToken(registryB, E1, ta, shared)).ok);
    assert.deepEqual(await registerToken(registryB, E1, tb, shared), { ok: false, code: 'RECORD_ALREADY_REGISTERED_THIS_EPOCH' });
    void registry;
  });
});
