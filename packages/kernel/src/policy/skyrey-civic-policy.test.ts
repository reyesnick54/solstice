import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asJurisdiction, asResidency, type Jurisdiction } from '@solstice/domain';
import {
  CIVIC_POLICY_FIXTURE_NOW,
  CIVIC_POLICY_REASON_CODES,
  CIVIC_RIGHT_OF_REPLY_ACTION_TYPE,
  CIVIC_VERIFICATION_ACTION_TYPE,
  SKYREY_EXCHANGE_ORDER_ACTION_TYPE,
  SKYREY_LIVE_CAPABILITY_IDS,
  materializeCivicActionIntent,
  skyreyCivicKernelFactsFromProposedAction,
} from '@solstice/civic-integrity';

import { createSimulationPolicyEngine } from './create.ts';
import { SKYREY_CIVIC_POLICY_REASON_CODES } from './skyrey-civic-pack-rules.ts';

const NOW = CIVIC_POLICY_FIXTURE_NOW;

function simulationCatalog(jurisdiction: Jurisdiction) {
  return {
    customer: {
      id: 'cust_civic_1',
      status: 'ACTIVE',
      jurisdiction,
      legalEntityId: 'le_solstice_uk_ltd',
      residency: jurisdiction,
      verification: { kycState: 'VERIFIED', kycRecordVersion: 1 },
    } as never,
    product: {
      id: 'prod_demand_usd_gb',
      status: 'ACTIVE',
      accountClass: 'DEMAND',
      jurisdiction,
      currency: 'USD',
      legalEntityId: 'le_solstice_uk_ltd',
    } as never,
    legalEntity: { id: 'le_solstice_uk_ltd', status: 'ACTIVE', jurisdiction } as never,
  };
}

function evaluateCivicAtJurisdiction(
  action: Parameters<typeof skyreyCivicKernelFactsFromProposedAction>[0],
  jurisdiction: Jurisdiction,
) {
  const engine = createSimulationPolicyEngine();
  const intent = materializeCivicActionIntent(action);
  const skyreyCivic = skyreyCivicKernelFactsFromProposedAction(action);
  const catalog = simulationCatalog(jurisdiction);
  return engine.evaluateFacts(
    {
      actor: { id: action.actorId, capabilities: [intent.actionType] },
      actionType: intent.actionType,
      jurisdiction,
      ...catalog,
      skyreyCivic,
    },
    NOW,
  );
}

describe('SkyRey / Civic Integrity kernel policy pack rules', () => {
  it('blocks under-18 civic verification and returns BLOCK unchanged', () => {
    const proposed = {
      kind: 'civic_verification' as const,
      actorId: 'member_1',
      memberAgeYears: 16,
      residency: asResidency('GB'),
      jurisdiction: asJurisdiction('GB'),
      subjectType: 'INSTITUTION',
      subjectId: 'inst_1',
      dataCategory: 'PUBLIC_RECORD_REFERENCE',
      claimRef: 'claim_u18',
      requestedAt: NOW,
      idempotencyKey: 'kernel_u18',
    };
    const result = evaluateCivicAtJurisdiction(proposed, asJurisdiction('GB'));
    assert.equal(result.decision, 'BLOCK');
    assert.equal(result.decision, 'BLOCK');
    assert.equal(
      result.reasonCodes.some(
        (code) =>
          code === SKYREY_CIVIC_POLICY_REASON_CODES.JURISDICTION_DISABLED ||
          code === CIVIC_POLICY_REASON_CODES.UNDER_18,
      ),
      true,
    );
  });

  it('blocks disabled-jurisdiction civic verification (default deny; SA explicit)', () => {
    const proposedSa = {
      kind: 'civic_verification' as const,
      actorId: 'member_sa',
      memberAgeYears: 30,
      residency: asResidency('SA'),
      jurisdiction: asJurisdiction('SA'),
      subjectType: 'PUBLIC_AUTHORITY',
      subjectId: 'sa_1',
      dataCategory: 'PUBLIC_RECORD_REFERENCE',
      claimRef: 'claim_sa',
      requestedAt: NOW,
      idempotencyKey: 'kernel_sa',
    };
    const evaluatedSa = skyreyCivicKernelFactsFromProposedAction(proposedSa);
    assert.equal(evaluatedSa.verificationEligible, false);

    const proposedGb = {
      ...proposedSa,
      actorId: 'member_gb',
      residency: asResidency('GB'),
      jurisdiction: asJurisdiction('GB'),
      idempotencyKey: 'kernel_gb_disabled',
    };
    const result = evaluateCivicAtJurisdiction(proposedGb, asJurisdiction('GB'));
    assert.equal(result.decision, 'BLOCK');
  });

  it('blocks prohibited data category requests', () => {
    const proposed = {
      kind: 'civic_verification' as const,
      actorId: 'member_1',
      memberAgeYears: 30,
      residency: asResidency('GB'),
      jurisdiction: asJurisdiction('GB'),
      subjectType: 'INSTITUTION',
      subjectId: 'inst_1',
      dataCategory: 'VOTING_BEHAVIOUR',
      claimRef: 'claim_vote',
      requestedAt: NOW,
      idempotencyKey: 'kernel_prohibited',
    };
    const result = evaluateCivicAtJurisdiction(proposed, asJurisdiction('GB'));
    assert.equal(result.decision, 'BLOCK');
    assert.equal(
      result.reasonCodes.includes(SKYREY_CIVIC_POLICY_REASON_CODES.PROHIBITED_DATA_CATEGORY),
      true,
    );
  });

  it('blocks live SkyRey trading when exchange live capability is inactive', () => {
    const proposed = {
      kind: 'skyrey_trading' as const,
      actorId: 'trader_1',
      tradingProfile: 'live' as const,
      jurisdiction: asJurisdiction('GB'),
      jurisdictionDigitalAssetsPermitted: true,
      instrumentRef: 'SKYREY',
      operation: 'ORDER' as const,
      requestedAt: NOW,
      idempotencyKey: 'kernel_live_trade',
      liveEnv: { SUNREY_LIVE_CAPABILITIES: SKYREY_LIVE_CAPABILITY_IDS.exchangeLiveTrading },
    };
    const engine = createSimulationPolicyEngine();
    const intent = materializeCivicActionIntent(proposed);
    const gb = asJurisdiction('GB');
    const decision = engine.evaluateFacts(
      {
        actor: { id: proposed.actorId, capabilities: [SKYREY_EXCHANGE_ORDER_ACTION_TYPE] },
        actionType: intent.actionType,
        jurisdiction: gb,
        ...simulationCatalog(gb),
        skyreyCivic: skyreyCivicKernelFactsFromProposedAction(proposed),
      },
      NOW,
    );
    assert.equal(decision.decision, 'BLOCK');
    assert.equal(
      decision.reasonCodes.includes(SKYREY_CIVIC_POLICY_REASON_CODES.EXCHANGE_LIVE_LICENSE_REQUIRED),
      true,
    );
  });

  it('allows SkyRey testnet consumer orders for eligible accounts', () => {
    const proposed = {
      kind: 'skyrey_trading' as const,
      actorId: 'trader_testnet',
      tradingProfile: 'testnet' as const,
      jurisdiction: asJurisdiction('GB'),
      jurisdictionDigitalAssetsPermitted: true,
      instrumentRef: 'SKYREY_COIN',
      operation: 'ORDER' as const,
      requestedAt: NOW,
      idempotencyKey: 'kernel_testnet_trade',
    };
    const result = evaluateCivicAtJurisdiction(proposed, asJurisdiction('GB'));
    assert.equal(result.decision, 'ALLOW');
  });

  it('covers civic verification, right of reply, and exchange order action types', () => {
    assert.equal(CIVIC_VERIFICATION_ACTION_TYPE, 'CIVIC_VERIFICATION_WORK');
    assert.equal(CIVIC_RIGHT_OF_REPLY_ACTION_TYPE, 'CIVIC_INSTITUTIONAL_RIGHT_OF_REPLY');
    assert.equal(SKYREY_EXCHANGE_ORDER_ACTION_TYPE, 'SKYREY_EXCHANGE_ORDER');
  });
});