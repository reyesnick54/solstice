import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { assertI3Clean } from '../src/api/i3-scan.ts';
import {
  createCivicVerificationApiRuntime,
  handleCommitBallot,
  handleGetAssignments,
  handleRedeemParticipationToken,
  handleRevealBallot,
  handleVoucherRequest,
  ballotCommitmentSubmission,
  requestVoucher,
} from '../src/api/verification/handlers.ts';
import { BALLOT_RATINGS } from '../src/verification/ballots.ts';
import { q } from '../src/verification/fixed.ts';
import { claimNullifier } from '../src/verification/identity.ts';
import { decomposeShare } from '../src/privacy/vouchers.ts';
import { padCivicWave9JsonBody, CIVIC_WAVE9_RESPONSE_PAD_BUCKETS } from '../src/api/padding.ts';
import {
  issuerRegistryWith,
  newRecordKey,
  NOW,
  obtainToken,
  publishTokenKey,
  ParticipationTokenKeyRegistry,
  SimulatedPartnerIssuer,
} from './wave7-test-helpers.ts';

const EPOCH = 'epoch:v:wave9:test';
const EPOCH_START = asUtcInstant('2026-07-20T00:00:00.000Z');
const REGISTRATION_AT = asUtcInstant('2026-07-20T12:00:00.000Z');
const COMMIT_AT = asUtcInstant('2026-07-22T00:00:00.000Z');
const REVEAL_AT = asUtcInstant('2026-07-25T00:00:00.000Z');

async function buildTestRuntime(shareMinor = 1024n) {
  const issuers = issuerRegistryWith('issuer.wave9');
  const tokenKeys = new ParticipationTokenKeyRegistry();
  const issuer = new SimulatedPartnerIssuer('issuer.wave9');
  issuer.enrol('person.a', 'ESTABLISHED');
  await publishTokenKey(issuer, tokenKeys, issuers, 'ESTABLISHED', EPOCH);
  const runtime = await createCivicVerificationApiRuntime({
    issuerRegistry: issuers,
    tokenKeys,
    epochs: [
      {
        epochId: EPOCH,
        epochStartUtc: EPOCH_START,
        beaconDigest: 'dd'.repeat(32),
        claims: [
          Object.freeze({
            claimId: 'claim.wave9.live',
            claimKind: 'FACT' as const,
            subjectId: 'inst.alpina.finance.ministry',
            languages: Object.freeze(['en']),
          }),
        ],
        goldItems: Object.freeze([]),
        shareMinorByEpochPseudonym: Object.freeze({}),
      },
    ],
  });
  return { runtime, issuer, tokenKeys, issuers, shareMinor };
}

describe('P9.5 wave9 verification API', () => {
  it('full epoch round trip over handlers with fixture tokens', async () => {
    const { runtime, issuer } = await buildTestRuntime();
    const recordKey = newRecordKey();
    const token = await obtainToken(issuer, runtime.tokenKeys, 'person.a', 'ESTABLISHED', EPOCH);
    assert.ok(typeof token !== 'string');

    const redeemed = await handleRedeemParticipationToken({
      runtime,
      body: {
        epochId: EPOCH,
        token: token as never,
        recordPublicKeyHex: recordKey.publicKeyHex,
        recordSignatureHex: recordKey.sign(
          (await import('../src/privacy/participation-tokens.ts')).recordBindingMessage(
            EPOCH,
            (await import('../src/privacy/participation-tokens.ts')).participationEpochPseudonym(token as never),
          ),
        ),
      },
      nowUtc: REGISTRATION_AT,
    });
    assert.equal(redeemed.kind, 'ok');
    if (redeemed.kind !== 'ok') return;
    const sessionBearer = redeemed.envelope.data.sessionBearer;
    const auth = `VerifierSession ${sessionBearer}`;
    const assignments = await handleGetAssignments({ runtime, authorization: auth, nowUtc: COMMIT_AT });
    assert.equal(assignments.kind, 'ok');
    if (assignments.kind !== 'ok') return;
    assert.ok(assignments.envelope.data.assignments.length >= 1);

    const row = assignments.envelope.data.assignments[0]!;
    const registration = runtime.participation.entries().find((e) => e.epochId === EPOCH);
    assert.ok(registration);
    const epochPseudonym = registration!.epochPseudonym;
    const nullifier = claimNullifier(epochPseudonym, row.claimId, EPOCH);
    const ballot = Object.freeze({
      claimId: row.claimId,
      epoch: EPOCH,
      epochPseudonym,
      nullifier,
      rating: BALLOT_RATINGS.HELPFUL,
      p: q(80n, 100n),
      salt: 'salt-wave9',
    });
    const committed = await handleCommitBallot({
      runtime,
      authorization: auth,
      submission: ballotCommitmentSubmission(ballot),
      nowUtc: COMMIT_AT,
    });
    assert.equal(committed.kind, 'ok');
    const revealed = await handleRevealBallot({
      runtime,
      authorization: auth,
      ballot,
      nowUtc: REVEAL_AT,
    });
    assert.equal(revealed.kind, 'ok');
    assert.equal(revealed.envelope.data.outcome, 'REVEALED');
  });

  it('refuses a participation token used twice', async () => {
    const { runtime, issuer } = await buildTestRuntime();
    const recordKey = newRecordKey();
    const token = (await obtainToken(issuer, runtime.tokenKeys, 'person.a', 'ESTABLISHED', EPOCH)) as never;
    const modules = await import('../src/privacy/participation-tokens.ts');
    const psi = modules.participationEpochPseudonym(token);
    const body = {
      epochId: EPOCH,
      token,
      recordPublicKeyHex: recordKey.publicKeyHex,
      recordSignatureHex: recordKey.sign(modules.recordBindingMessage(EPOCH, psi)),
    };
    const first = await handleRedeemParticipationToken({ runtime, body, nowUtc: REGISTRATION_AT });
    assert.equal(first.kind, 'ok');
    const second = await handleRedeemParticipationToken({ runtime, body, nowUtc: REGISTRATION_AT });
    assert.equal(second.kind, 'err');
    assert.equal(second.envelope.error?.details?.reason, 'TOKEN_ALREADY_USED');
  });

  it('refuses a verifier session from epoch e in epoch e+1 config', async () => {
    const { runtime, issuer, tokenKeys, issuers } = await buildTestRuntime();
    const EPOCH2 = 'epoch:v:wave9:test2';
    await publishTokenKey(issuer, tokenKeys, issuers, 'ESTABLISHED', EPOCH2);
    runtime.epochConfigs.set(EPOCH2, {
      ...runtime.epochConfigs.get(EPOCH)!,
      epochId: EPOCH2,
      epochStartUtc: asUtcInstant('2026-07-27T00:00:00.000Z'),
    });
    runtime.schedules.set(
      EPOCH2,
      (await import('../src/verification/params.ts')).verificationEpochWindowSchedule(
        EPOCH2,
        asUtcInstant('2026-07-27T00:00:00.000Z'),
      ),
    );
    const recordKey = newRecordKey();
    const token = (await obtainToken(issuer, tokenKeys, 'person.a', 'ESTABLISHED', EPOCH)) as never;
    const modules = await import('../src/privacy/participation-tokens.ts');
    const redeemed = await handleRedeemParticipationToken({
      runtime,
      body: {
        epochId: EPOCH,
        token,
        recordPublicKeyHex: recordKey.publicKeyHex,
        recordSignatureHex: recordKey.sign(
          modules.recordBindingMessage(EPOCH, modules.participationEpochPseudonym(token)),
        ),
      },
      nowUtc: REGISTRATION_AT,
    });
    assert.equal(redeemed.kind, 'ok');
    if (redeemed.kind !== 'ok') return;
    const auth = `VerifierSession ${redeemed.envelope.data.sessionBearer}`;
    const assignments = await handleGetAssignments({
      runtime,
      authorization: auth,
      nowUtc: asUtcInstant('2026-07-28T12:00:00.000Z'),
    });
    assert.equal(assignments.kind, 'err');
    assert.ok(
      assignments.envelope.error?.details?.reason === 'VERIFIER_SESSION_EXPIRED' ||
        assignments.envelope.error?.details?.reason === 'VERIFIER_SESSION_INVALID',
    );
  });

  it('bucket-pads response bodies', () => {
    const padded = padCivicWave9JsonBody(JSON.stringify({ ok: true, result: { x: 1 } }));
    const size = Buffer.byteLength(padded, 'utf8');
    assert.ok(CIVIC_WAVE9_RESPONSE_PAD_BUCKETS.some((b) => b === size));
  });

  it('refuses voucher requests beyond the share', async () => {
    const shareMinor = 1024n;
    const { runtime, issuer } = await buildTestRuntime(shareMinor);
    const recordKey = newRecordKey();
    const token = (await obtainToken(issuer, runtime.tokenKeys, 'person.a', 'ESTABLISHED', EPOCH)) as never;
    const modules = await import('../src/privacy/participation-tokens.ts');
    const psi = modules.participationEpochPseudonym(token);
    const epochConfig = runtime.epochConfigs.get(EPOCH)!;
    runtime.epochConfigs.set(EPOCH, {
      ...epochConfig,
      shareMinorByEpochPseudonym: { ...epochConfig.shareMinorByEpochPseudonym, [psi]: shareMinor.toString(10) },
    });
    const redeemed = await handleRedeemParticipationToken({
      runtime,
      body: {
        epochId: EPOCH,
        token,
        recordPublicKeyHex: recordKey.publicKeyHex,
        recordSignatureHex: recordKey.sign(modules.recordBindingMessage(EPOCH, psi)),
      },
      nowUtc: REGISTRATION_AT,
    });
    assert.equal(redeemed.kind, 'ok');
    if (redeemed.kind !== 'ok') return;
    const auth = `VerifierSession ${redeemed.envelope.data.sessionBearer}`;
    const decomposed = decomposeShare(shareMinor);
    const denom = decomposed.denominations[0]!;
    const pk = await runtime.voucherAuthority.publicKey(EPOCH, denom);
    const pendingA = await requestVoucher({ publicKey: pk, epochId: EPOCH, denominationMinor: denom, serial: randomBytes(32) });
    const pendingB = await requestVoucher({ publicKey: pk, epochId: EPOCH, denominationMinor: denom, serial: randomBytes(32) });
    const refused = await handleVoucherRequest({
      runtime,
      authorization: auth,
      body: {
        requests: [
          { denominationMinor: denom.toString(10), blindedMsgHex: Buffer.from(pendingA.blindedMsg).toString('hex') },
          { denominationMinor: denom.toString(10), blindedMsgHex: Buffer.from(pendingB.blindedMsg).toString('hex') },
        ],
      },
      nowUtc: COMMIT_AT,
    });
    assert.equal(refused.kind, 'err');
    assert.match(refused.envelope.error?.details?.reason ?? '', /DENOMINATIONS_DO_NOT_MATCH_SHARE/);
  });

  it('I3 scan passes on handler success envelopes', async () => {
    const { runtime } = await buildTestRuntime();
    const epochStatus = await (
      await import('../src/api/verification/handlers.ts')
    ).handleGetEpochStatus({ runtime, epochId: EPOCH, nowUtc: NOW });
    assert.equal(epochStatus.kind, 'ok');
    assertI3Clean(epochStatus.envelope);
    for (const row of runtime.auditRows) {
      assertI3Clean(row);
    }
  });
});