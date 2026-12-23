import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
  createSkyreyVerificationFixtureContext,
  handleCommitBallot,
  handleRegisterVerifier,
  handleRevealBallot,
  SKYREY_VERIFICATION_FIXTURE_EPOCH,
  skyreyWave9StateEnvelope,
  verificationRateLimitKey,
} from '../src/api/index.ts';
import { ballotCommitmentSubmission, BALLOT_RATINGS } from '../src/verification/ballots.ts';
import { q } from '../src/verification/fixed.ts';
import { claimNullifier } from '../src/verification/identity.ts';
import { issuerPublicKeyFromSeed } from '../src/verification/identity.ts';
import {
  PARTICIPATION_TOKEN_SCHEMA,
  participationEpochPseudonym,
  SimulatedPartnerIssuer,
  recordBindingMessage,
  type ParticipationTokenV1,
} from '../src/privacy/participation-tokens.ts';
import { newRecordKey, obtainToken, publishTokenKey } from './wave7-test-helpers.ts';
import { asUtcInstant } from '@solstice/domain';
import { SUITE_SUNREY_ED25519_V1 } from '@solstice/security';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const OPENAPI_REL = 'api/sunrey-civic-verification-v1.openapi.yaml';

function extractOpenApiOperations(text: string): { method: string; path: string; operationId: string }[] {
  const operations: { method: string; path: string; operationId: string }[] = [];
  let currentPath: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const pathMatch = /^  (\/\S+):\s*$/.exec(line);
    if (pathMatch) {
      currentPath = pathMatch[1]!.replace(/\{epochId\}/g, ':epochId');
      continue;
    }
    const methodMatch = /^    (get|post|put|patch|delete):\s*$/i.exec(line);
    if (methodMatch && currentPath) {
      operations.push({ method: methodMatch[1]!.toUpperCase(), path: currentPath, operationId: '' });
      continue;
    }
    const idMatch = /^      operationId:\s*(\S+)\s*$/.exec(line);
    if (idMatch && operations.length > 0) {
      operations[operations.length - 1]!.operationId = idMatch[1]!;
    }
  }
  return operations;
}

describe('P9.5 wave9 verification API', () => {
  it('OpenAPI operations match platform route specs', () => {
    const spec = readFileSync(join(ROOT, OPENAPI_REL), 'utf8');
    const ops = extractOpenApiOperations(spec);
    const expected = [
      'POST /api/v1/skyrey/verification/epochs/:epochId/register',
      'POST /api/v1/skyrey/verification/epochs/:epochId/ballots/commit',
      'POST /api/v1/skyrey/verification/epochs/:epochId/ballots/reveal',
    ];
    for (const row of expected) {
      const [method, path] = row.split(' ');
      const hit = ops.find((o) => o.method === method && o.path === path);
      assert.ok(hit, `missing OpenAPI operation ${row}`);
      assert.ok(hit.operationId.length > 0, `operationId for ${row}`);
    }
  });

  it('Wave 9 envelope uses testnet label on testnet network id', () => {
    const env = skyreyWave9StateEnvelope('net_sunrey_testnet_1');
    assert.equal(env.dataState, 'TESTNET');
    assert.equal(env.networkState, 'testnet');
    assert.equal(env.testCoinLabel, 'NON_PRODUCTION_TEST_COINS');
  });

  it('verification rate-limit keys use epoch pseudonym, not IP', () => {
    const token: ParticipationTokenV1 = {
      schemaVersion: PARTICIPATION_TOKEN_SCHEMA,
      issuerId: 'issuer.a',
      tier: 'BASIC',
      epochId: SKYREY_VERIFICATION_FIXTURE_EPOCH,
      preparedHex: 'aa'.repeat(32),
      signatureHex: 'bb'.repeat(256),
    };
    const key = verificationRateLimitKey(SKYREY_VERIFICATION_FIXTURE_EPOCH, {
      epochId: SKYREY_VERIFICATION_FIXTURE_EPOCH,
      token,
      recordPublicKeyHex: 'cc',
      recordSignatureHex: 'dd',
      subjectConflictIds: [],
      languages: ['en'],
    });
    assert.match(key, /^skyrey-verification:2026-W20:/);
    assert.doesNotMatch(key, /\b\d{1,3}(?:\.\d{1,3}){3}\b/);
  });

  it('register → commit → reveal happy path on fixture context', async () => {
    const ctx = createSkyreyVerificationFixtureContext();
    const issuerId = 'issuer.wave9';
    ctx.issuerRegistry.apply({
      op: 'ADD',
      issuer: {
        issuerId,
        suiteId: SUITE_SUNREY_ED25519_V1,
        publicKeyHex: issuerPublicKeyFromSeed('0d'.repeat(32), issuerId),
      },
      approvers: ['approver.a', 'approver.b'],
    });
    const issuer = new SimulatedPartnerIssuer(issuerId);
    await publishTokenKey(issuer, ctx.tokenKeys, ctx.issuerRegistry, 'BASIC', SKYREY_VERIFICATION_FIXTURE_EPOCH);

    const personRef = 'person.wave9.fixture';
    issuer.enrol(personRef, 'BASIC');
    const token = await obtainToken(issuer, ctx.tokenKeys, personRef, 'BASIC', SKYREY_VERIFICATION_FIXTURE_EPOCH);
    if (typeof token === 'string') {
      assert.fail(`token issuance failed: ${token}`);
    }
    const recordKey = newRecordKey();
    const psi = participationEpochPseudonym(token);
    const binding = recordBindingMessage(SKYREY_VERIFICATION_FIXTURE_EPOCH, psi);
    const reg = await handleRegisterVerifier(ctx, {
      epochId: SKYREY_VERIFICATION_FIXTURE_EPOCH,
      token,
      recordPublicKeyHex: recordKey.publicKeyHex,
      recordSignatureHex: recordKey.sign(binding),
      subjectConflictIds: [],
      languages: ['en'],
    });
    assert.equal(reg.ok, true);
    if (!reg.ok) return;
    assert.equal(reg.body.testCoinLabel, 'NON_PRODUCTION_TEST_COINS');
    ctx.refreshAssignments();

    const nullifier = claimNullifier(psi, 'claim.wave9.fixture', SKYREY_VERIFICATION_FIXTURE_EPOCH);
    const plain = Object.freeze({
      claimId: 'claim.wave9.fixture',
      epoch: SKYREY_VERIFICATION_FIXTURE_EPOCH,
      epochPseudonym: psi,
      nullifier,
      rating: BALLOT_RATINGS.HELPFUL,
      p: q(50n, 100n),
      salt: 'salt.wave9',
    });
    const committed = await handleCommitBallot(ctx, {
      epochId: SKYREY_VERIFICATION_FIXTURE_EPOCH,
      submission: ballotCommitmentSubmission(plain),
    });
    assert.equal(committed.ok, true);
    ctx.setClock(asUtcInstant('2026-05-06T00:00:00.000Z'));
    const revealed = await handleRevealBallot(ctx, {
      epochId: SKYREY_VERIFICATION_FIXTURE_EPOCH,
      ballot: plain,
    });
    assert.equal(revealed.ok, true);
    if (revealed.ok) {
      assert.equal(revealed.body.outcome, 'REVEALED');
      assert.equal('epochPseudonym' in (revealed.body as object), false);
    }
  });
});