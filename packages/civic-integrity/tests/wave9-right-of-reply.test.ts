import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS } from '../src/claim-engine/params.ts';
import { CIP_MIN_CHALLENGE_BOND_MINOR } from '../src/claim-engine/challenge.ts';
import { CivicIntegrityApiService, fixtureRepresentativeHeaders } from '../src/api/service.ts';
import { CIP_API_MAX_STATEMENT_UTF8_BYTES } from '../src/api/limits.ts';

const CLAIM = 'civic.claim.api.fixture.001';
const SUBJECT = 'inst.fixture.alpina.finance';
const REP_KEY = 'cip.rep.fixture.001';
const T0 = asUtcInstant('2026-06-02T12:00:00.000Z');
const T_BEFORE = asUtcInstant('2026-06-02T11:59:59.000Z');

const SOURCE = Object.freeze({
  kind: 'URL' as const,
  url: 'https://fixtures.solstice/cip/source-a',
});

describe('Wave 9 right of reply and bonded challenge (P9.4)', () => {
  it('documents bonded challenge minimum against challenge.ts export', () => {
    assert.equal(CIP_MIN_CHALLENGE_BOND_MINOR, 1_000_000n);
    assert.equal(CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS, 50_000n);
  });

  it('files a signed rebuttal, anchors it, and exposes it only after filing', () => {
    const api = new CivicIntegrityApiService({ nowUtc: T0 });
    const body = Object.freeze({
      reasonCode: 'FACTUALLY_INCORRECT',
      statement: 'Institutional correction on the public record.',
      sources: [SOURCE],
    });
    const bodyUtf8 = JSON.stringify(body);
    const path = `/v1/integrity/claims/${CLAIM}/rebuttals`;
    const headers = fixtureRepresentativeHeaders({
      subjectId: SUBJECT,
      representativeKeyId: REP_KEY,
      method: 'POST',
      path,
      bodyUtf8,
      signedAtUtc: T0,
    });
    const filed = api.postRebuttal({
      claimId: CLAIM,
      path,
      method: 'POST',
      bodyUtf8,
      body,
      idempotencyKey: 'idem-rebuttal-001',
      representative: headers,
    });
    assert.equal(filed.ok, true);
    if (!filed.ok) return;
    assert.equal(filed.body.data.anchorReference.status, 'NOT_ANCHORED_YET');
    const rebuttalId = filed.body.data.id;

    const before = api.getRebuttals(CLAIM, T_BEFORE);
    assert.equal(before.ok, true);
    if (!before.ok) return;
    assert.equal(before.body.data.items.length, 0);

    api.markRebuttalAnchored(rebuttalId, 'tx.anchor.fixture.001', 'batch.fixture.001');
    const after = api.getRebuttals(CLAIM, T0);
    assert.equal(after.ok, true);
    if (!after.ok) return;
    assert.equal(after.body.data.items.length, 1);
    assert.equal(after.body.data.items[0]?.anchorReference.status, 'ANCHORED');
  });

  it('refuses unsigned or wrong-subject rebuttals', () => {
    const api = new CivicIntegrityApiService({ nowUtc: T0 });
    const body = { reasonCode: 'OTHER', statement: 'x', sources: [SOURCE] };
    const path = `/v1/integrity/claims/${CLAIM}/rebuttals`;
    const bodyUtf8 = JSON.stringify(body);
    const bad = api.postRebuttal({
      claimId: CLAIM,
      path,
      method: 'POST',
      bodyUtf8,
      body,
      idempotencyKey: 'idem-bad-sig',
      representative: Object.freeze({
        subjectId: 'inst.other.subject',
        representativeKeyId: REP_KEY,
        signedAtUtc: T0,
        signatureHex: '00'.repeat(32),
      }),
    });
    assert.equal(bad.ok, false);
    if (bad.ok) return;
    assert.equal(bad.status, 401);
  });

  it('does not require a bond for rebuttals', () => {
    const api = new CivicIntegrityApiService({ nowUtc: T0 });
    const body = { reasonCode: 'OUT_OF_SCOPE', statement: 'No bond path.', sources: [SOURCE] };
    const path = `/v1/integrity/claims/${CLAIM}/rebuttals`;
    const bodyUtf8 = JSON.stringify(body);
    const headers = fixtureRepresentativeHeaders({
      subjectId: SUBJECT,
      representativeKeyId: REP_KEY,
      method: 'POST',
      path,
      bodyUtf8,
      signedAtUtc: T0,
    });
    const filed = api.postRebuttal({
      claimId: CLAIM,
      path,
      method: 'POST',
      bodyUtf8,
      body,
      idempotencyKey: 'idem-free-rebuttal',
      representative: headers,
    });
    assert.equal(filed.ok, true);
  });

  it('refuses a challenge without a valid bond', () => {
    const api = new CivicIntegrityApiService({ nowUtc: T0 });
    const body = {
      bond: { transferId: 'tx.bond.missing', lockId: 'lock.missing' },
      sources: [SOURCE],
    };
    const denied = api.postChallenge({
      claimId: CLAIM,
      bodyUtf8: JSON.stringify(body),
      body,
      idempotencyKey: 'idem-challenge-no-bond',
      developerApiKey: 'cip_dev_challenge_fixture_key',
    });
    assert.equal(denied.ok, false);
    if (denied.ok) return;
    assert.equal(denied.body.error, 'MISSING_BOND');
  });

  it('leaves gate-visible claim status unchanged until a gate decision', () => {
    const api = new CivicIntegrityApiService({ nowUtc: T0 });
    const before = api.getClaim(CLAIM, T0);
    assert.equal(before.ok, true);
    if (!before.ok) return;
    assert.equal(before.body.data.gateStatus, 'CORROBORATED');

    const body = { reasonCode: 'MISSING_CONTEXT', statement: 'Context omitted.', sources: [SOURCE] };
    const path = `/v1/integrity/claims/${CLAIM}/rebuttals`;
    const bodyUtf8 = JSON.stringify(body);
    const headers = fixtureRepresentativeHeaders({
      subjectId: SUBJECT,
      representativeKeyId: REP_KEY,
      method: 'POST',
      path,
      bodyUtf8,
      signedAtUtc: T0,
    });
    api.postRebuttal({
      claimId: CLAIM,
      path,
      method: 'POST',
      bodyUtf8,
      body,
      idempotencyKey: 'idem-gate-status',
      representative: headers,
    });
    const after = api.getClaim(CLAIM, T0);
    assert.equal(after.ok, true);
    if (!after.ok) return;
    assert.equal(after.body.data.gateStatus, 'CORROBORATED');
    assert.equal(after.body.data.intakeStatus, 'CHALLENGED');
  });

  it('returns 409 when an idempotency key is reused with a different body', () => {
    const api = new CivicIntegrityApiService({ nowUtc: T0 });
    const path = `/v1/integrity/claims/${CLAIM}/rebuttals`;
    const firstBody = { reasonCode: 'OTHER', statement: 'First.', sources: [SOURCE] };
    const secondBody = { reasonCode: 'OTHER', statement: 'Second.', sources: [SOURCE] };
    const headers = (bodyUtf8: string) =>
      fixtureRepresentativeHeaders({
        subjectId: SUBJECT,
        representativeKeyId: REP_KEY,
        method: 'POST',
        path,
        bodyUtf8,
        signedAtUtc: T0,
      });
    const firstUtf8 = JSON.stringify(firstBody);
    const secondUtf8 = JSON.stringify(secondBody);
    const filed = api.postRebuttal({
      claimId: CLAIM,
      path,
      method: 'POST',
      bodyUtf8: firstUtf8,
      body: firstBody,
      idempotencyKey: 'idem-conflict-001',
      representative: headers(firstUtf8),
    });
    assert.equal(filed.ok, true);
    const conflict = api.postRebuttal({
      claimId: CLAIM,
      path,
      method: 'POST',
      bodyUtf8: secondUtf8,
      body: secondBody,
      idempotencyKey: 'idem-conflict-001',
      representative: headers(secondUtf8),
    });
    assert.equal(conflict.ok, false);
    if (conflict.ok) return;
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.error, 'IDEMPOTENCY_CONFLICT');
  });

  it('replays idempotent rebuttal requests with the same receipt', () => {
    const api = new CivicIntegrityApiService({ nowUtc: T0 });
    const body = { reasonCode: 'OTHER', statement: 'Idempotent.', sources: [SOURCE] };
    const path = `/v1/integrity/claims/${CLAIM}/rebuttals`;
    const bodyUtf8 = JSON.stringify(body);
    const headers = fixtureRepresentativeHeaders({
      subjectId: SUBJECT,
      representativeKeyId: REP_KEY,
      method: 'POST',
      path,
      bodyUtf8,
      signedAtUtc: T0,
    });
    const first = api.postRebuttal({
      claimId: CLAIM,
      path,
      method: 'POST',
      bodyUtf8,
      body,
      idempotencyKey: 'idem-replay-001',
      representative: headers,
    });
    const second = api.postRebuttal({
      claimId: CLAIM,
      path,
      method: 'POST',
      bodyUtf8,
      body,
      idempotencyKey: 'idem-replay-001',
      representative: headers,
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!first.ok || !second.ok) return;
    assert.deepEqual(second.body.data, first.body.data);
    assert.equal(second.status, 200);
  });

  it('refuses oversize statements', () => {
    const api = new CivicIntegrityApiService({ nowUtc: T0 });
    const statement = 'x'.repeat(CIP_API_MAX_STATEMENT_UTF8_BYTES + 1);
    const body = { reasonCode: 'OTHER', statement, sources: [SOURCE] };
    const path = `/v1/integrity/claims/${CLAIM}/rebuttals`;
    const bodyUtf8 = JSON.stringify(body);
    const headers = fixtureRepresentativeHeaders({
      subjectId: SUBJECT,
      representativeKeyId: REP_KEY,
      method: 'POST',
      path,
      bodyUtf8,
      signedAtUtc: T0,
    });
    const denied = api.postRebuttal({
      claimId: CLAIM,
      path,
      method: 'POST',
      bodyUtf8,
      body,
      idempotencyKey: 'idem-oversize',
      representative: headers,
    });
    assert.equal(denied.ok, false);
    if (denied.ok) return;
    assert.equal(denied.status, 400);
  });
});