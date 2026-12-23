/**
 * P7.10 linkability games. Each adversary gets exactly the records its party holds and tries to say which
 * person produced a registration or a redemption. With the protocol's ordering rules (issuance closes before
 * registration opens; clients shuffle by random delay) the best strategy is a guess among candidates, so the
 * success rate must stay near 1/N. The issuance-timing residual risk is measured too: if a client registers in
 * issuance order, the issuer's order guess succeeds, and the test records that as the documented risk.
 */

import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';

import { DetRng } from '../src/verification/fixed.ts';
import {
  InMemorySpentSerialStore,
  VoucherAuthority,
  VoucherKeyDirectory,
  finalizeVoucher,
  redeemVoucher,
  requestVoucher,
} from '../src/privacy/vouchers.ts';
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

const N = 24;
const EPOCH = 'epoch:link:7';

function shuffle<T>(items: readonly T[], rng: DetRng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Number(rng.below(BigInt(i + 1)));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function sharesAnyField(a: unknown, b: unknown): boolean {
  const strings = (v: unknown): string[] =>
    JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x)).match(/[0-9a-f]{64,}/gu) ?? [];
  const left = new Set(strings(a));
  return strings(b).some((s) => left.has(s));
}

describe('P7.10 linkability games', async () => {
  const issuers = issuerRegistryWith('issuer.alpha');
  const tokenKeys = new ParticipationTokenKeyRegistry();
  const issuer = new SimulatedPartnerIssuer('issuer.alpha');
  await publishTokenKey(issuer, tokenKeys, issuers, 'BASIC', EPOCH);
  const people = Array.from({ length: N }, (_, i) => `person:${String(i).padStart(2, '0')}`);
  for (const p of people) issuer.enrol(p, 'BASIC');

  // Issuance in person order (what the issuer sees).
  const tokens = [];
  for (const p of people) {
    const t = await obtainToken(issuer, tokenKeys, p, 'BASIC', EPOCH);
    if (typeof t === 'string') assert.fail(t);
    tokens.push({ person: p, token: t, recordKey: newRecordKey() });
  }
  // Registration in a shuffled order (protocol rule), so arrival order carries no information.
  const rng = new DetRng('test/linkability', Buffer.alloc(32, 3));
  const registry = new ParticipationEpochRegistry(issuers, tokenKeys);
  const arrival = shuffle(tokens, rng);
  const truth = new Map<string, string>();
  for (const row of arrival) {
    const r = await registerToken(registry, EPOCH, row.token, row.recordKey);
    assert.ok(r.ok);
    if (r.ok) truth.set(r.registration.epochPseudonym, row.person);
  }

  it('issuer alone: no transcript field appears in any registration, and order-matching is at chance', () => {
    assert.equal(sharesAnyField(issuer.transcript, registry.entries()), false);
    let hits = 0;
    registry.entries().forEach((reg, i) => {
      if (issuer.transcript[i]!.personRef === truth.get(reg.epochPseudonym)) hits += 1;
    });
    // Chance is 1 hit in expectation; allow a generous bound for one seeded run.
    assert.ok(hits <= 4, `order-matching hits ${hits} of ${N}`);
  });

  it('documented residual risk: if clients register in issuance order, order-matching links everyone', async () => {
    const reg2 = new ParticipationEpochRegistry(issuers, tokenKeys);
    const tk2 = new ParticipationTokenKeyRegistry();
    const issuer2 = new SimulatedPartnerIssuer('issuer.alpha');
    await publishTokenKey(issuer2, tk2, issuers, 'BASIC', EPOCH);
    const reg2b = new ParticipationEpochRegistry(issuers, tk2);
    let hits = 0;
    for (const p of people.slice(0, 6)) {
      issuer2.enrol(p, 'BASIC');
      const t = await obtainToken(issuer2, tk2, p, 'BASIC', EPOCH);
      if (typeof t === 'string') assert.fail(t);
      const r = await registerToken(reg2b, EPOCH, t, newRecordKey());
      if (r.ok && issuer2.transcript[r.registration.sequence]!.personRef === p) hits += 1;
    }
    assert.equal(hits, 6, 'without the ordering rule the timing attack works; the rule is mandatory');
    void reg2;
  });

  it('operator: registrations hold no person; voucher transcript and redemptions share no field', async () => {
    const stored = JSON.stringify(registry.entries());
    for (const p of people) assert.ok(!stored.includes(p));

    const params = Object.freeze({ parameterSetId: 'link.vouchers', minExponent: 10, maxExponent: 10, expiryEpochs: 4 });
    const directory = new VoucherKeyDirectory();
    const authority = new VoucherAuthority(directory, params);
    await authority.openEpoch(EPOCH);
    const pk = await authority.publicKey(EPOCH, 1024n);
    const vouchers = [];
    for (const reg of registry.entries()) {
      const pending = await requestVoucher({ publicKey: pk, epochId: EPOCH, denominationMinor: 1024n, serial: randomBytes(32) });
      const issued = await authority.issue({ epochId: EPOCH, epochPseudonym: reg.epochPseudonym, shareMinor: 1024n, requests: [{ denominationMinor: 1024n, blindedMsg: pending.blindedMsg }] });
      if (!issued.ok) assert.fail(issued.code);
      vouchers.push({ psi: reg.epochPseudonym, voucher: await finalizeVoucher({ publicKey: pk, pending, blindSignature: issued.blindSignatures[0]! }) });
    }
    const spent = new InMemorySpentSerialStore();
    const redemptions = [];
    for (const { voucher } of shuffle(vouchers, rng)) {
      const r = await redeemVoucher({ voucher, recipient: `addr.${randomBytes(4).toString('hex')}`, directory, spent, currentEpochIndex: 0, epochIndex: () => 0, params });
      assert.ok(r.ok);
      redemptions.push({ voucher, result: r });
    }
    // Chain observer and operator see redemptions; the operator also holds the issuance transcript.
    assert.equal(sharesAnyField(authority.transcript, redemptions), false);
    assert.equal(sharesAnyField(issuer.transcript, redemptions), false, 'issuer + chain observer');
    // Every redemption has the same epoch and denomination, so the anonymity set is all N issuances.
    const candidateSet = new Set(authority.transcript.map((row) => row.epochPseudonym));
    assert.equal(candidateSet.size, N);
  });
});
