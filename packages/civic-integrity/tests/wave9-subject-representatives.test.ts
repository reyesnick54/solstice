import assert from 'node:assert/strict';
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  SubjectRepresentativeRegistry,
  SubjectRepresentativeReplayCache,
  canonicalSubjectRepresentativePayload,
  simulatedDnsTxtProofPort,
  verifySubjectRepresentativeRequest,
} from '../src/api/subject-representative-signing.ts';

const T0 = asUtcInstant('2026-07-01T00:00:00.000Z');
const SUBJECT = 'fict.authority.alpina.finance';
const KEY_ID = 'cip.rep.alpina.press-office';

function keyPair() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const raw = Buffer.from(publicKey.export({ format: 'der', type: 'spki' })).subarray(12).toString('hex');
  return { privateKey, publicKeyHex: raw };
}

function registry() {
  return new SubjectRepresentativeRegistry(
    simulatedDnsTxtProofPort(new Map([['alpina.gov.example', ['sunrey-verify=challenge-123']]])),
  );
}

function signed(privateKey: ReturnType<typeof keyPair>['privateKey'], at = T0, body = '{"x":1}') {
  const message = canonicalSubjectRepresentativePayload({
    method: 'POST',
    path: '/v1/integrity/claims/c1/rebuttals',
    bodyUtf8: body,
    signedAtUtc: at,
    subjectId: SUBJECT,
    representativeKeyId: KEY_ID,
  });
  return {
    headers: { subjectId: SUBJECT, representativeKeyId: KEY_ID, signedAtUtc: at, signatureHex: sign(null, message, privateKey).toString('hex') },
    body,
  };
}

describe('P9.2 subject representative registry (Ed25519, two approvals, domain proof)', () => {
  it('needs two distinct operator approvals and proof of domain control', () => {
    const reg = registry();
    const { publicKeyHex } = keyPair();
    const base = {
      subjectId: SUBJECT,
      representativeKeyId: KEY_ID,
      publicKeyHex,
      proof: { domain: 'alpina.gov.example', challengeToken: 'sunrey-verify=challenge-123' },
      expectedChallengeToken: 'sunrey-verify=challenge-123',
      recordedAtUtc: T0,
    };
    assert.deepEqual(reg.add({ ...base, approvals: ['op.a', 'op.a'] }), { ok: false, code: 'TWO_DISTINCT_APPROVALS_REQUIRED' });
    assert.deepEqual(
      reg.add({ ...base, approvals: ['op.a', 'op.b'], proof: { domain: 'alpina.gov.example', challengeToken: 'wrong' } }),
      { ok: false, code: 'DOMAIN_CONTROL_NOT_PROVEN' },
    );
    assert.equal(reg.add({ ...base, approvals: ['op.a', 'op.b'] }).ok, true);
  });

  it('accepts a valid signature once and refuses expired, replayed, wrong-key and revoked requests', () => {
    const reg = registry();
    const kp = keyPair();
    reg.add({
      subjectId: SUBJECT,
      representativeKeyId: KEY_ID,
      publicKeyHex: kp.publicKeyHex,
      proof: { domain: 'alpina.gov.example', challengeToken: 'sunrey-verify=challenge-123' },
      expectedChallengeToken: 'sunrey-verify=challenge-123',
      approvals: ['op.a', 'op.b'],
      recordedAtUtc: T0,
    });
    const cache = new SubjectRepresentativeReplayCache();
    const req = signed(kp.privateKey);
    const verify = (r: typeof req, now = T0) =>
      verifySubjectRepresentativeRequest({
        method: 'POST',
        path: '/v1/integrity/claims/c1/rebuttals',
        bodyUtf8: r.body,
        headers: r.headers,
        registry: reg,
        replayCache: cache,
        nowUtc: now,
      });
    assert.equal(verify(req), true);
    assert.equal(verify(req), false, 'replay');
    assert.equal(verify(signed(kp.privateKey, asUtcInstant('2026-06-30T23:50:00.000Z'))), false, 'outside ±300 s');
    assert.equal(verify(signed(keyPair().privateKey, T0, '{"x":2}')), false, 'wrong key');
    assert.equal(verify({ ...signed(kp.privateKey, T0, '{"x":3}'), body: '{"x":4}' }), false, 'body tampered');
    reg.revoke({ subjectId: SUBJECT, representativeKeyId: KEY_ID, approvals: ['op.a', 'op.c'], recordedAtUtc: T0 });
    assert.equal(verify(signed(kp.privateKey, T0, '{"x":5}')), false, 'revoked');
    assert.equal(reg.history().length, 2);
  });

  it('stores public keys only (no secret material on the verifying side)', () => {
    const reg = registry();
    const kp = keyPair();
    reg.add({
      subjectId: SUBJECT,
      representativeKeyId: KEY_ID,
      publicKeyHex: kp.publicKeyHex,
      proof: { domain: 'alpina.gov.example', challengeToken: 'sunrey-verify=challenge-123' },
      expectedChallengeToken: 'sunrey-verify=challenge-123',
      approvals: ['op.a', 'op.b'],
      recordedAtUtc: T0,
    });
    const json = JSON.stringify(reg.history());
    assert.equal(/private|secret/i.test(json), false);
    void createPrivateKey;
    void createPublicKey;
  });
});
