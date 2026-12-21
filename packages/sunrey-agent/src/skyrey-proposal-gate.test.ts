import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../../config/src/clock.ts';
import { asJurisdiction } from '../../domain/src/index.ts';
import { asUtcInstant } from '../../domain/src/time.ts';
import {
  SKYREY_EXCHANGE_ORDER_ACTION_TYPE,
  skyreyCivicKernelFactsFromProposedAction,
} from '../../civic-integrity/src/policy/facts.ts';
import { createSimulationPolicyEngine } from '../../kernel/src/policy/create.ts';
import { asAgentProposalRefId } from './ids.ts';
import { ProposalGate } from './gate.ts';
import { UserAgentMandateEngine } from './engine.ts';
import { createAgentSandboxScenario } from './sandbox.ts';
import type { AgentTransactionProposal, UserAgentMandate } from './types.ts';

const NOW = asUtcInstant('2026-06-01T12:00:00.000Z');

function mandate(): UserAgentMandate {
  const sandbox = createAgentSandboxScenario('skyrey-gate');
  const svc = new UserAgentMandateEngine({
    clock: new FrozenClock(NOW),
    kernel: { submit: () => ({ status: 'ALLOW', evidenceRecordId: 'ev_skyrey' }) },
  });
  const created = svc.createMandate({
    owner: {
      kind: 'USER',
      ownerId: 'user_skyrey',
      walletId: 'wallet_1',
      accountId: sandbox.walletAccountId,
    },
    agentLabel: 'skyrey-trader',
    modelRef: 'model:sim-v1',
    policyRef: 'policy:agent-mandates-v1',
    mode: 'PRODUCTION',
    environment: 'simulation',
    permissions: {
      actionClasses: ['EXECUTE_BOUNDED_EXCHANGE_ORDER'],
      assets: [{ assetId: 'SKYREY_COIN', wildcard: false }],
      markets: [],
      destinations: [],
      humanInformationAccess: false,
      allowWildcardAssets: false,
    },
    budget: {
      perTransaction: 100n,
      perPeriod: 250n,
      periodHours: 24,
      perAsset: {},
      perMarket: {},
      perActionClass: {},
    },
    approval: { class: 'NO_ADDITIONAL_APPROVAL_WITHIN_MANDATE', highRiskAlwaysHuman: true },
    expiry: asUtcInstant('2030-01-01T00:00:00.000Z'),
    frequencyMaxPerPeriod: 5,
    riskPolicyId: 'risk:sim',
    jurisdictionPackId: 'SIM',
    delegatedSigningKeyId: null,
    createdByActorId: 'user_skyrey',
  });
  if (!created.ok) {
    throw new Error('mandate');
  }
  return created.value;
}

function proposal(m: UserAgentMandate): AgentTransactionProposal {
  return {
    proposalId: asAgentProposalRefId('prp_skyrey'),
    mandateId: m.mandateId,
    mandateHash: m.mandateHash,
    policyVersion: m.policy.policyVersion,
    agentId: m.agentId,
    intent: 'EXECUTE_BOUNDED_EXCHANGE_ORDER',
    reasonCode: 'skyrey_trade',
    strategyRef: null,
    assetId: 'SKYREY_COIN',
    quantity: 5n,
    destinationOrMarket: 'market:skyrey-coin-simulation-usd',
    fees: 0n,
    riskCheckIds: [],
    expectedOutcomeClass: 'EXCHANGE_ORDER_SUBMITTED_FOR_AUTHORIZATION',
    modelRef: 'model:sim',
    operationalRationale: 'testnet skyrey spot',
    guaranteedReturn: false,
    createdAt: NOW,
    state: 'PENDING_APPROVAL',
    proposalHash: 'phash_skyrey',
    walletId: 'wallet_1',
    networkId: 'net_sunrey_testnet_1',
  };
}

describe('SkyRey agent proposals via ProposalGate', () => {
  it('routes SKYREY_COIN proposals through SKYREY_EXCHANGE_ORDER and the Kernel', () => {
    const m = mandate();
    const gate = new ProposalGate({
      submit: () => ({ status: 'ALLOW', reasonCodes: [], evidenceRecordId: 'ev_skyrey' }),
    });
    const built = gate.toActionIntent({
      proposal: proposal(m),
      mandate: m,
      humanApproved: true,
      actorId: 'user_skyrey',
    });
    assert.equal(built.ok, true);
    if (!built.ok) {
      return;
    }
    assert.equal(built.intent.actionType, SKYREY_EXCHANGE_ORDER_ACTION_TYPE);
    assert.equal((built.intent.payload as { readonly assetId?: string }).assetId, undefined);
    assert.equal((built.intent.payload as { readonly instrumentRef: string }).instrumentRef, 'SKYREY_COIN');
  });

  it('evaluates SkyRey simulation facts through the civic policy engine', () => {
    const proposed = {
      kind: 'skyrey_trading' as const,
      actorId: 'user_skyrey',
      tradingProfile: 'simulation' as const,
      jurisdiction: asJurisdiction('GB'),
      jurisdictionDigitalAssetsPermitted: true,
      instrumentRef: 'SKYREY',
      operation: 'ORDER' as const,
      requestedAt: NOW,
      idempotencyKey: 'agent_skyrey_sim',
    };
    const engine = createSimulationPolicyEngine();
    const gb = asJurisdiction('GB');
    const catalog = {
      customer: {
        id: 'cust_civic_1',
        status: 'ACTIVE',
        jurisdiction: gb,
        legalEntityId: 'le_solstice_uk_ltd',
        residency: gb,
        verification: { kycState: 'VERIFIED', kycRecordVersion: 1 },
      } as never,
      product: {
        id: 'prod_demand_usd_gb',
        status: 'ACTIVE',
        accountClass: 'DEMAND',
        jurisdiction: gb,
        currency: 'USD',
        legalEntityId: 'le_solstice_uk_ltd',
      } as never,
      legalEntity: { id: 'le_solstice_uk_ltd', status: 'ACTIVE', jurisdiction: gb } as never,
    };
    const decision = engine.evaluateFacts(
      {
        actor: { id: proposed.actorId, capabilities: [SKYREY_EXCHANGE_ORDER_ACTION_TYPE] },
        actionType: SKYREY_EXCHANGE_ORDER_ACTION_TYPE,
        jurisdiction: gb,
        ...catalog,
        skyreyCivic: skyreyCivicKernelFactsFromProposedAction(proposed),
      },
      NOW,
    );
    assert.equal(decision.decision, 'ALLOW');
  });
});