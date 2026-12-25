import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildTestimonyAggregationRequest } from '../src/testimony/aggregation/request.ts';
import { runTestimonyAggregation } from '../src/testimony/aggregation/runtime.ts';
import { evaluateTestimonyCustodianPolicy } from '../src/testimony/aggregation/custodian-policy.ts';
import { partnerSealTestimony } from '../src/testimony/partner/seal.ts';
import { sealTestimonyPlaintext } from '../src/testimony/plaintext.ts';
import {
  WAVE10_BOARD_DECISION,
  WAVE10_COMMITMENT_SALT,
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
      commitmentSalt: WAVE10_COMMITMENT_SALT,
      custodianSet: WAVE10_CUSTODIAN_SET,
      expectedCustodianSetId: WAVE10_CUSTODIAN_SET.custodianSetId,
      requiredJurisdictions: Object.freeze(['US', 'CA']),
      sharesPresent: 3,
    });
    assert.equal(result.ok, true);
    if (!result.ok) {
      return;
    }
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
    if (policy.ok) {
      return;
    }
    assert.equal(policy.reason, 'THRESHOLD_NOT_MET');
  });

  it('T3 — month bucket mismatch refuses aggregation', () => {
    const wrongMonthRecord = partnerSealTestimony({
      partnerId: 'partner.alpina',
      commitmentSalt: WAVE10_COMMITMENT_SALT,
      body: {
        categoryCode: 'RIGHT_OF_REPLY',
        regionIso3166_2: 'US-CA',
        monthBucket: '2026-05',
        witnessToken: 'wt_d4e5f67890123456',
      },
    });
    const result = runTestimonyAggregation({
      simulation: true,
      request: baseRequest(),
      records: Object.freeze([wrongMonthRecord]),
      commitmentSalt: WAVE10_COMMITMENT_SALT,
      custodianSet: WAVE10_CUSTODIAN_SET,
      expectedCustodianSetId: WAVE10_CUSTODIAN_SET.custodianSetId,
      requiredJurisdictions: Object.freeze(['US']),
      sharesPresent: 3,
    });
    assert.equal(result.ok, false);
    if (result.ok) {
      return;
    }
    assert.equal(result.reason, 'MONTH_BUCKET_MISMATCH');
  });

  it('T4 — jurisdiction coverage policy refusal', () => {
    const policy = evaluateTestimonyCustodianPolicy({
      custodianSet: WAVE10_CUSTODIAN_SET,
      expectedCustodianSetId: WAVE10_CUSTODIAN_SET.custodianSetId,
      requiredJurisdictions: Object.freeze(['US', 'JP']),
      sharesPresent: 4,
    });
    assert.equal(policy.ok, false);
    if (policy.ok) {
      return;
    }
    assert.equal(policy.reason, 'JURISDICTION_COVERAGE_INSUFFICIENT');
  });

  it('T8 — prohibited fields rejected at plaintext seal', () => {
    const polluted = {
      categoryCode: 'RIGHT_OF_REPLY',
      regionIso3166_2: 'US-CA',
      monthBucket: WAVE10_MONTH,
      witnessToken: 'wt_deadbeefdeadbeef',
      email: 'forbidden@example.com',
    };
    assert.throws(() => sealTestimonyPlaintext(polluted as never), /prohibited testimony field/);
  });

  it('T9 — board decision without testimony methodDigest is refused at request build', () => {
    assert.throws(
      () =>
        buildTestimonyAggregationRequest({
          queryId: 'query.wave10.t9',
          monthBucket: WAVE10_MONTH,
          regionIso3166_2: null,
          categoryCodes: Object.freeze(['RIGHT_OF_REPLY']),
          minimumCellCount: 1,
          boardDecision: { ...WAVE10_BOARD_DECISION, methodDigest: 'method.digest.wave8' },
        }),
      /methodDigest must authorize testimony aggregation/,
    );
  });

  it('policy refusal — cell size floor blocks sparse release', () => {
    const single = Object.freeze([wave10FixtureRecords()[2]!]);
    const result = runTestimonyAggregation({
      simulation: true,
      request: buildTestimonyAggregationRequest({
        queryId: 'query.wave10.sparse',
        monthBucket: WAVE10_MONTH,
        regionIso3166_2: 'CA-ON',
        categoryCodes: Object.freeze(['PROCEDURAL']),
        minimumCellCount: 2,
        boardDecision: WAVE10_BOARD_DECISION,
      }),
      records: single,
      commitmentSalt: WAVE10_COMMITMENT_SALT,
      custodianSet: WAVE10_CUSTODIAN_SET,
      expectedCustodianSetId: WAVE10_CUSTODIAN_SET.custodianSetId,
      requiredJurisdictions: Object.freeze(['CA']),
      sharesPresent: 3,
    });
    assert.equal(result.ok, false);
    if (result.ok) {
      return;
    }
    assert.equal(result.reason, 'CELL_SIZE_POLICY');
  });
});