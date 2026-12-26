import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import { buildTestimonyAggregationRequest } from '../src/testimony/aggregation/request.ts';
import { runTestimonyAggregation } from '../src/testimony/aggregation/runtime.ts';
import { evaluateTestimonyCustodianPolicy } from '../src/testimony/aggregation/custodian-policy.ts';
import { simulationSealTestimonyRecord } from '../src/testimony/simulation/records.ts';
import {
  buildSimulationCustodianDirectory,
  isTestimonyPlaintext,
  quorumDecryptTestimonyEnvelope,
  operatorCompulsionCannotReconstructDataKey,
  jurisdictionCompulsionBelowThreshold,
  recoverTestimonyDataKeyFromShares,
  sealTestimonyAtPartner,
  SIMULATION_CUSTODIAN_SET_ID,
  splitTestimonyDataKey,
  submitTestimonyIntake,
  createInMemoryTestimonyIntakeLog,
  testimonyShareCommitmentDigest,
  verifyTestimonyShareCommitments,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';
import {
  WAVE10_BOARD_DECISION,
  WAVE10_COMMITMENT_KEY,
  WAVE10_CUSTODIAN_SET,
  WAVE10_MONTH,
  wave10FixtureRecords,
} from './fixtures/wave10/fixture-pack.ts';

function baseRequest(month = WAVE10_MONTH) {
  return buildTestimonyAggregationRequest({
    queryId: 'query.wave10.t1',
    monthBucket: month,
    regionIso3166_2: 'US-CA',
    categoryCodes: Object.freeze(['RIGHT_OF_REPLY', 'PROCEDURAL']),
    minimumCellCount: 2,
    boardDecision: WAVE10_BOARD_DECISION,
  });
}

describe('Wave 10 testimony compulsion scenarios', () => {
  it('T1 — approved query returns aggregate count vector', () => {
    const result = runTestimonyAggregation({
      simulation: true,
      request: baseRequest(),
      records: wave10FixtureRecords(),
      custodianSet: WAVE10_CUSTODIAN_SET,
      expectedCustodianSetId: WAVE10_CUSTODIAN_SET.custodianSetId,
      requiredJurisdictions: Object.freeze(['US', 'CA']),
      sharesPresent: 3,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.vector.categoryCodes, ['RIGHT_OF_REPLY', 'PROCEDURAL']);
    assert.deepEqual(result.vector.counts, [2, 0]);
    assert.equal(result.vector.totalMatched, 2);
  });

  it('T2 — custodian policy refuses when threshold shares are missing', () => {
    const policy = evaluateTestimonyCustodianPolicy({
      custodianSet: WAVE10_CUSTODIAN_SET,
      expectedCustodianSetId: WAVE10_CUSTODIAN_SET.custodianSetId,
      requiredJurisdictions: Object.freeze(['US']),
      sharesPresent: 2,
    });
    assert.equal(policy.ok, false);
    if (policy.ok) return;
    assert.equal(policy.reason, 'THRESHOLD_NOT_MET');
  });

  it('T3 — month bucket mismatch refuses aggregation', () => {
    const wrongMonthRecord = simulationSealTestimonyRecord({
      testimonyId: 'tst_wrong_month',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: String(WAVE10_CUSTODIAN_SET.custodianSetId),
      custodianSetVersion: 1,
      monthBucket: '2026-05',
      commitmentKey: WAVE10_COMMITMENT_KEY,
      categoryCode: 'RIGHT_OF_REPLY',
      regionIso3166_2: 'US-CA',
      witnessToken: 'wt_d4e5f67890123456',
    });
    const result = runTestimonyAggregation({
      simulation: true,
      request: baseRequest(),
      records: Object.freeze([wrongMonthRecord]),
      custodianSet: WAVE10_CUSTODIAN_SET,
      expectedCustodianSetId: WAVE10_CUSTODIAN_SET.custodianSetId,
      requiredJurisdictions: Object.freeze(['US']),
      sharesPresent: 3,
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.reason, 'MONTH_BUCKET_MISMATCH');
  });

  it('runtime response carries only aggregate vector fields', () => {
    const result = runTestimonyAggregation({
      simulation: true,
      request: baseRequest(),
      records: wave10FixtureRecords(),
      custodianSet: WAVE10_CUSTODIAN_SET,
      expectedCustodianSetId: WAVE10_CUSTODIAN_SET.custodianSetId,
      requiredJurisdictions: Object.freeze(['US', 'CA']),
      sharesPresent: 3,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(Object.keys(result.vector).sort(), ['categoryCodes', 'counts', 'totalMatched']);
  });
});

describe('P10.6 testimony compulsion threat matrix', () => {
  const commitmentKey = secureRandomBytes(32);
  const contentSalt = secureRandomBytes(32);
  const directory = buildSimulationCustodianDirectory();
  const custodianIds = directory.map((c) => c.custodianId);

  const plaintextBytes = Buffer.from('compulsion-matrix testimony', 'utf8');
  const bundle = sealTestimonyAtPartner({
    testimonyId: 'tst_compulsion_001',
    partnerId: 'partner_sim_hrdoc',
    custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
    custodianSetVersion: 1,
    monthBucket: '2026-01',
    commitmentKey,
    contentSalt,
    plaintext: testimonyPlaintext(plaintextBytes),
  });

  const dataKey = Buffer.from(bundle.dataKeyBase64, 'base64');
  const { shares } = splitTestimonyDataKey({
    dataKey,
    custodianIds,
    setVersion: 1,
    randomBytes: { randomBytes: (n) => secureRandomBytes(n) },
  });

  const sharesWithCommitments = shares.map((share) =>
    Object.freeze({
      share,
      commitmentDigest: testimonyShareCommitmentDigest({
        testimonyId: bundle.partnerEnvelope.testimonyId,
        custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
        setVersion: 1,
        custodianId: share.custodianId,
        shareIndex: share.shareIndex,
        shareBytes: share.shareBytes,
      }),
    }),
  );

  it('T1 — SunRey compulsion: one operator share cannot reconstruct data key', () => {
    assert.ok(
      operatorCompulsionCannotReconstructDataKey({ directory, shares }),
    );
    const sunreyShare = shares.filter((s) => s.custodianId === 'cust_sim_sunrey');
    assert.equal(sunreyShare.length, 1);
    assert.equal(recoverTestimonyDataKeyFromShares(sunreyShare).ok, false);
  });

  it('T2 — single-jurisdiction compulsion holds fewer than threshold shares', () => {
    for (const jurisdiction of new Set(directory.map((m) => m.jurisdiction))) {
      assert.ok(
        jurisdictionCompulsionBelowThreshold({
          directory,
          shares,
          jurisdiction,
        }),
      );
    }
  });

  it('T3 — malicious insider (SunRey + one custodian) still below threshold', () => {
    const insider = shares.filter(
      (s) => s.custodianId === 'cust_sim_sunrey' || s.custodianId === 'cust_sim_alpha',
    );
    assert.equal(insider.length, 2);
    assert.equal(recoverTestimonyDataKeyFromShares(insider).ok, false);
  });

  it('T4 — compromised partner cannot block Shamir-only quorum decryption', () => {
    assert.ok(bundle.dataKeyBase64.length > 0);
    const outcome = quorumDecryptTestimonyEnvelope({
      envelope: bundle.partnerEnvelope,
      shares: sharesWithCommitments.slice(0, 3),
      commitmentKey,
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) {
      return;
    }
    assert.ok(isTestimonyPlaintext(outcome.plaintext));
    assert.deepEqual(Buffer.from(outcome.plaintext.bytes), plaintextBytes);
  });

  it('T8 — retargeted envelope fails intake commitment binding', () => {
    const tampered = {
      ...bundle,
      partnerEnvelope: {
        ...bundle.partnerEnvelope,
        monthBucket: '2026-02',
      },
    };
    const log = createInMemoryTestimonyIntakeLog();
    const intake = submitTestimonyIntake({
      bundle: tampered,
      receivedAtUtc: '2026-01-12T00:00:00.000Z',
      log,
    });
    assert.equal(intake.ok, false);
    if (intake.ok) {
      return;
    }
    assert.equal(intake.code, 'INVALID_PUBLIC_ANCHOR');
  });

  it('T9 — bad custodian share is dropped; quorum still decrypts', () => {
    const corrupted = sharesWithCommitments.map((row, index) => {
      if (index !== 1) {
        return row;
      }
      const shareBytes = row.share.shareBytes;
      assert.ok(shareBytes !== undefined && shareBytes.length > 0);
      const badBytes = new Uint8Array(shareBytes);
      const first = badBytes[0];
      assert.ok(first !== undefined);
      badBytes[0] = first ^ 0xff;
      return Object.freeze({
        share: Object.freeze({ ...row.share, shareBytes: badBytes }),
        commitmentDigest: row.commitmentDigest,
      });
    });
    const honest = verifyTestimonyShareCommitments({
      testimonyId: bundle.partnerEnvelope.testimonyId,
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      setVersion: 1,
      shares: corrupted,
    });
    assert.equal(honest.length, 4);
    const outcome = quorumDecryptTestimonyEnvelope({
      envelope: bundle.partnerEnvelope,
      shares: corrupted,
      commitmentKey,
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) {
      return;
    }
    assert.deepEqual(Buffer.from(outcome.plaintext.bytes), plaintextBytes);
  });
});