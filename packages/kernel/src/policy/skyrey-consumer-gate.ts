import { asJurisdiction, type Jurisdiction, type UtcInstant } from '@solstice/domain';
import {
  CIVIC_POLICY_FIXTURE_NOW,
  materializeCivicActionIntent,
  skyreyCivicKernelFactsFromProposedAction,
  type SkyreyConsumerTradingOperation,
  type SkyreyTradingProfile,
} from '@solstice/civic-integrity';

import { createSimulationPolicyEngine } from './create.ts';

export type ConsumerSkyreyNetworkState = SkyreyTradingProfile;

export type ConsumerSkyreyDataState = 'SKYREY_TEST_COIN_SIMULATION' | 'SKYREY_TEST_COIN_TESTNET';

export type ConsumerSkyreyStateEnvelope = Readonly<{
  readonly dataState: ConsumerSkyreyDataState;
  readonly networkState: ConsumerSkyreyNetworkState;
  readonly testCoinLabel: 'NON_PRODUCTION_TEST_COINS';
}>;

export type ConsumerEnvironmentLabel = 'SANDBOX' | 'SIMULATION' | 'PRODUCTION';

export function consumerSkyreyTradingProfile(input: {
  readonly environment: ConsumerEnvironmentLabel;
  readonly skyreyNetwork?: ConsumerSkyreyNetworkState;
}): SkyreyTradingProfile {
  if (input.environment === 'PRODUCTION') {
    return 'live';
  }
  if (input.skyreyNetwork === 'testnet') {
    return 'testnet';
  }
  return 'simulation';
}

export function consumerSkyreyStateEnvelope(tradingProfile: SkyreyTradingProfile): ConsumerSkyreyStateEnvelope {
  return Object.freeze({
    dataState: tradingProfile === 'testnet' ? 'SKYREY_TEST_COIN_TESTNET' : 'SKYREY_TEST_COIN_SIMULATION',
    networkState: tradingProfile,
    testCoinLabel: 'NON_PRODUCTION_TEST_COINS',
  });
}

function simulationCatalog(jurisdiction: Jurisdiction) {
  return {
    customer: {
      id: 'cust_skyrey_consumer',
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

export function evaluateSkyreyConsumerKernel(input: {
  readonly actorId: string;
  readonly jurisdictionCode: string;
  readonly tradingProfile: SkyreyTradingProfile;
  readonly operation: SkyreyConsumerTradingOperation;
  readonly instrumentRef: string;
  readonly idempotencyKey: string;
  readonly requestedAt?: UtcInstant;
  readonly jurisdictionDigitalAssetsPermitted?: boolean;
}): { readonly allowed: boolean; readonly decision: string; readonly reasonCodes: readonly string[] } {
  const jurisdiction = asJurisdiction(input.jurisdictionCode);
  const proposed = Object.freeze({
    kind: 'skyrey_trading' as const,
    actorId: input.actorId,
    tradingProfile: input.tradingProfile,
    jurisdiction,
    jurisdictionDigitalAssetsPermitted: input.jurisdictionDigitalAssetsPermitted ?? true,
    instrumentRef: input.instrumentRef,
    operation: input.operation,
    requestedAt: input.requestedAt ?? CIVIC_POLICY_FIXTURE_NOW,
    idempotencyKey: input.idempotencyKey,
  });
  const engine = createSimulationPolicyEngine();
  const intent = materializeCivicActionIntent(proposed);
  const result = engine.evaluateFacts(
    {
      actor: { id: input.actorId, capabilities: [intent.actionType] },
      actionType: intent.actionType,
      jurisdiction,
      ...simulationCatalog(jurisdiction),
      skyreyCivic: skyreyCivicKernelFactsFromProposedAction(proposed),
    },
    proposed.requestedAt,
  );
  return Object.freeze({
    allowed: result.decision === 'ALLOW',
    decision: result.decision,
    reasonCodes: result.reasonCodes,
  });
}