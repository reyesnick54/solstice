import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildTestimonyAggregationRequest } from '../src/testimony/aggregation/request.ts';
import { runTestimonyAggregation } from '../src/testimony/aggregation/runtime.ts';
import { evaluateTestimonyCustodianPolicy } from '../src/testimony/aggregation/custodian-policy.ts';
import { simulationSealTestimonyRecord } from '../src/testimony/simulation/records.ts';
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