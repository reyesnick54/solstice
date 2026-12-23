import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { RecordPseudonymSanctionStore } from '../src/privacy/sanctions.ts';
import { recordIssuerEmergencyRevocation } from '../src/privacy/participation-tokens.ts';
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
const E3 = 'epoch:w7:0003';

describe('P7.7 revocation, tiers and pseudonymous sanctions', async () => {
  const issuers = issuerRegistryWith('issuer.alpha', 'issuer.beta');
  const tokenKeys = new ParticipationTokenKeyRegistry();
  const alpha = new SimulatedPartnerIssuer('issuer.alpha');
  const beta = new SimulatedPartnerIssuer('issuer.beta');
  for (const e of [E1, E2, E3]) {
    await publishTokenKey(alpha, tokenKeys, issuers, 'BASIC', e);
    await publishTokenKey(alpha, tokenKeys, issuers, 'ESTABLISHED', e);
    await publishTokenKey(beta, tokenKeys, issuers, 'BASIC', e);
  }

  it('revocation is a refusal to issue: the revoked person cannot get the next epoch token', async () => {
    alpha.enrol('person:mallory', 'BASIC');
    assert.equal(typeof (await obtainToken(alpha, tokenKeys, 'person:mallory', 'BASIC', E1)), 'object');
    alpha.revoke('person:mallory');
    assert.equal(await obtainToken(alpha, tokenKeys, 'person:mallory', 'BASIC', E2), 'REVOKED');
  });

  it('the record key carries a track record across epochs; the issuer is never involved', async () => {
    alpha.enrol('person:ada', 'ESTABLISHED');
    const registry = new ParticipationEpochRegistry(issuers, tokenKeys);
    const recordKey = newRecordKey();
    const recs: string[] = [];
    for (const e of [E1, E2]) {
      const token = await obtainToken(alpha, tokenKeys, 'person:ada', 'ESTABLISHED', e);
      if (typeof token === 'string') assert.fail(token);
      const result = await registerToken(registry, e, token, recordKey);
      assert.ok(result.ok);
      if (result.ok) recs.push(result.registration.recordPseudonym);
    }
    assert.equal(recs[0], recs[1]);
    assert.ok(!JSON.stringify(alpha.transcript).includes(recs[0]!));
  });

  it('an emergency-revoked issuer is refused from its effective epoch, with two approvers', async () => {
    assert.throws(() => recordIssuerEmergencyRevocation({ issuerId: 'issuer.beta', effectiveFromEpochId: E2, approvers: ['one'] }));
    beta.enrol('person:bo', 'BASIC');
    const registry = new ParticipationEpochRegistry(issuers, tokenKeys);
    registry.applyEmergencyRevocation(recordIssuerEmergencyRevocation({ issuerId: 'issuer.beta', effectiveFromEpochId: E2, approvers: ['a', 'b'] }));
    const t1 = await obtainToken(beta, tokenKeys, 'person:bo', 'BASIC', E1);
    const t2 = await obtainToken(beta, tokenKeys, 'person:bo', 'BASIC', E2);
    if (typeof t1 === 'string' || typeof t2 === 'string') assert.fail('token');
    assert.ok((await registerToken(registry, E1, t1, newRecordKey())).ok);
    assert.deepEqual(await registerToken(registry, E2, t2, newRecordKey()), { ok: false, code: 'ISSUER_EMERGENCY_REVOKED' });
  });

  it('sanctions follow recordPseudonym for a bounded number of epochs, without any issuer call', () => {
    const store = new RecordPseudonymSanctionStore();
    store.apply({ recordPseudonym: 'rec.x', kind: 'EXCLUDE_ASSIGNMENT', excludeEpochs: 2, effectiveFromEpochIndex: 5, reasonCode: 'COLLUSION_REVIEW_UPHELD' });
    assert.equal(store.excludedFromAssignment('rec.x', 4), false);
    assert.equal(store.excludedFromAssignment('rec.x', 5), true);
    assert.equal(store.excludedFromAssignment('rec.x', 6), true);
    assert.equal(store.excludedFromAssignment('rec.x', 7), false);
    store.apply({ recordPseudonym: 'rec.x', kind: 'LEVEL_RESET', excludeEpochs: 0, effectiveFromEpochIndex: 8, reasonCode: 'GOLD_FAILURE' });
    assert.equal(store.levelResetAt('rec.x', 8)?.kind, 'LEVEL_RESET');
    assert.equal(store.levelResetAt('rec.y', 8), undefined);
  });

  it('nothing SunRey stores lets an issuer test whether a registration is one of its holders', async () => {
    alpha.enrol('person:cy', 'BASIC');
    const registry = new ParticipationEpochRegistry(issuers, tokenKeys);
    const token = await obtainToken(alpha, tokenKeys, 'person:cy', 'BASIC', E3);
    if (typeof token === 'string') assert.fail(token);
    const result = await registerToken(registry, E3, token, newRecordKey());
    assert.ok(result.ok);
    const stored = JSON.stringify(registry.entries());
    for (const row of alpha.transcript) {
      assert.ok(!stored.includes(row.blindedMsgHex));
      assert.ok(!stored.includes(row.blindSignatureHex));
      assert.ok(!stored.includes(row.personRef));
    }
  });
});
