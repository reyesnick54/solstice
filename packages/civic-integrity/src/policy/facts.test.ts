import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asJurisdiction, asResidency } from '@solstice/domain';

import {
  CIVIC_POLICY_FACT_DEFINITIONS,
  CIVIC_POLICY_FIXTURE_NOW,
  CIVIC_POLICY_REASON_CODES,
  SKYREY_LIVE_CAPABILITY_IDS,
  evaluateCivicPolicyFacts,
  materializeCivicActionIntent,
} from './facts.ts';

describe('Civic Integrity policy facts (Wave 0)', () => {
  it('declares four facts with RESEARCH_REQUIRED legalReviewState', () => {
    assert.equal(CIVIC_POLICY_FACT_DEFINITIONS.length, 4);
    for (const fact of CIVIC_POLICY_FACT_DEFINITIONS) {
      assert.equal(fact.legalReviewState, 'RESEARCH_REQUIRED');
    }
  });

  it('refuses verification for members under 18', () => {
    const evaluated = evaluateCivicPolicyFacts({
      kind: 'civic_verification',
      actorId: 'member_1',
      memberAgeYears: 17,
      residency: asResidency('GB'),
      jurisdiction: asJurisdiction('GB'),
      subjectType: 'INSTITUTION',
      subjectId: 'inst_1',
      dataCategory: 'PUBLIC_RECORD_REFERENCE',
      claimRef: 'claim_1',
      requestedAt: CIVIC_POLICY_FIXTURE_NOW,
      idempotencyKey: 'idem_u18',
    });
    assert.equal(evaluated.verificationEligible, false);
    assert.equal(evaluated.reasonCodes.includes(CIVIC_POLICY_REASON_CODES.UNDER_18), true);
  });

  it('refuses verification in disabled jurisdictions including Saudi Arabia', () => {
    const evaluated = evaluateCivicPolicyFacts({
      kind: 'civic_verification',
      actorId: 'member_1',
      memberAgeYears: 30,
      residency: asResidency('SA'),
      jurisdiction: asJurisdiction('SA'),
      subjectType: 'PUBLIC_AUTHORITY',
      subjectId: 'sa_authority_1',
      dataCategory: 'PUBLIC_RECORD_REFERENCE',
      claimRef: 'claim_sa',
      requestedAt: CIVIC_POLICY_FIXTURE_NOW,
      idempotencyKey: 'idem_sa',
    });
    assert.equal(evaluated.verificationEligible, false);
    assert.equal(
      evaluated.reasonCodes.includes(CIVIC_POLICY_REASON_CODES.JURISDICTION_DISABLED),
      true,
    );
  });

  it('refuses prohibited civic data categories', () => {
    const evaluated = evaluateCivicPolicyFacts({
      kind: 'civic_verification',
      actorId: 'member_1',
      memberAgeYears: 25,
      residency: asResidency('GB'),
      jurisdiction: asJurisdiction('GB'),
      subjectType: 'INSTITUTION',
      subjectId: 'inst_1',
      dataCategory: 'POLITICAL_OPINION',
      claimRef: 'claim_political',
      requestedAt: CIVIC_POLICY_FIXTURE_NOW,
      idempotencyKey: 'idem_prohibited',
    });
    assert.equal(evaluated.prohibitedDataCategoryRequested, true);
    assert.equal(
      evaluated.reasonCodes.includes(CIVIC_POLICY_REASON_CODES.PROHIBITED_DATA_CATEGORY),
      true,
    );
  });

  it('allows simulation SkyRey trading without live exchange capability', () => {
    const evaluated = evaluateCivicPolicyFacts({
      kind: 'skyrey_trading',
      actorId: 'trader_1',
      tradingProfile: 'simulation',
      jurisdiction: asJurisdiction('GB'),
      jurisdictionDigitalAssetsPermitted: true,
      instrumentRef: 'SKYREY_SIM',
      operation: 'ORDER',
      requestedAt: CIVIC_POLICY_FIXTURE_NOW,
      idempotencyKey: 'idem_sim_trade',
    });
    assert.equal(evaluated.skyreyTradingEligible, true);
  });

  it('refuses real-money trading while skyrey-exchange-live-trading is inactive', () => {
    const evaluated = evaluateCivicPolicyFacts({
      kind: 'skyrey_trading',
      actorId: 'trader_1',
      tradingProfile: 'live',
      jurisdiction: asJurisdiction('GB'),
      jurisdictionDigitalAssetsPermitted: true,
      instrumentRef: 'SKYREY_LIVE',
      operation: 'ORDER',
      requestedAt: CIVIC_POLICY_FIXTURE_NOW,
      idempotencyKey: 'idem_live_trade',
      liveEnv: { SUNREY_LIVE_CAPABILITIES: SKYREY_LIVE_CAPABILITY_IDS.exchangeLiveTrading },
    });
    assert.equal(evaluated.skyreyTradingEligible, false);
    assert.equal(
      evaluated.reasonCodes.includes(CIVIC_POLICY_REASON_CODES.LIVE_TRADING_CAPABILITY_INACTIVE),
      true,
    );
  });

  it('materializes ActionIntent-shaped payloads without Kernel imports', () => {
    const intent = materializeCivicActionIntent({
      kind: 'civic_verification',
      actorId: 'member_1',
      memberAgeYears: 25,
      residency: asResidency('GB'),
      jurisdiction: asJurisdiction('GB'),
      subjectType: 'JURISDICTION',
      subjectId: 'jur_gb',
      dataCategory: 'PUBLIC_RECORD_REFERENCE',
      claimRef: 'claim_materialize',
      requestedAt: CIVIC_POLICY_FIXTURE_NOW,
      idempotencyKey: 'idem_materialize',
    });
    assert.equal(intent.actionType, 'CIVIC_VERIFICATION_WORK');
    assert.equal(intent.actorId, 'member_1');
    assert.equal(typeof intent.id, 'string');
  });
});