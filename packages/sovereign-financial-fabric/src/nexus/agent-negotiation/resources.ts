import { DEFAULT_NEGOTIATION_RESOURCE_BUDGET } from './constants.ts';
import type { NegotiationResourceBudget } from './types.ts';

export function createResourceBudget(sessionId: string, startedAtMs: number): NegotiationResourceBudget {
  return Object.freeze({
    sessionId,
    modelCallsUsed: 0,
    tokensUsed: 0,
    networkRequestsUsed: 0,
    startedAtMs,
    counterpartyInteractions: 0,
    computationalUnitsUsed: 0,
  });
}

export function consumeNegotiationResources(
  budget: NegotiationResourceBudget,
  delta: {
    readonly modelCalls?: number;
    readonly tokens?: number;
    readonly networkRequests?: number;
    readonly counterpartyInteractions?: number;
    readonly computationalUnits?: number;
  },
): { readonly budget: NegotiationResourceBudget; readonly exceeded: boolean; readonly refusalCode: string | null } {
  const next = Object.freeze({
    ...budget,
    modelCallsUsed: budget.modelCallsUsed + (delta.modelCalls ?? 0),
    tokensUsed: budget.tokensUsed + (delta.tokens ?? 0),
    networkRequestsUsed: budget.networkRequestsUsed + (delta.networkRequests ?? 0),
    counterpartyInteractions: budget.counterpartyInteractions + (delta.counterpartyInteractions ?? 0),
    computationalUnitsUsed: budget.computationalUnitsUsed + (delta.computationalUnits ?? 0),
  });
  const limits = DEFAULT_NEGOTIATION_RESOURCE_BUDGET;
  let refusalCode: string | null = null;
  if (next.modelCallsUsed > limits.maxModelCalls) {
    refusalCode = 'MODEL_CALL_BUDGET_EXCEEDED';
  } else if (next.tokensUsed > limits.maxTokens) {
    refusalCode = 'TOKEN_BUDGET_EXCEEDED';
  } else if (next.networkRequestsUsed > limits.maxNetworkRequests) {
    refusalCode = 'NETWORK_BUDGET_EXCEEDED';
  } else if (next.counterpartyInteractions > limits.maxCounterpartyInteractions) {
    refusalCode = 'COUNTERPARTY_INTERACTION_BUDGET_EXCEEDED';
  } else if (next.computationalUnitsUsed > limits.maxComputationalUnits) {
    refusalCode = 'COMPUTATIONAL_BUDGET_EXCEEDED';
  }
  return Object.freeze({ budget: next, exceeded: refusalCode !== null, refusalCode });
}

export function negotiationDurationExceeded(budget: NegotiationResourceBudget, nowMs: number): boolean {
  return nowMs - budget.startedAtMs > DEFAULT_NEGOTIATION_RESOURCE_BUDGET.maxDurationMs;
}