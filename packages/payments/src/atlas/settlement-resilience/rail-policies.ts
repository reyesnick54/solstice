import type { SettlementFailureClassification, SettlementRailId } from './taxonomy.ts';
import type { RecommendedRecoveryAction } from './types.ts';

export type RailRecoveryPolicy = {
  readonly rail: SettlementRailId;
  readonly supportsCancellation: boolean;
  readonly supportsReversal: boolean;
  readonly supportsReturn: boolean;
  readonly finalityModel: 'PROVISIONAL' | 'FINAL_ON_ACK' | 'CHAIN_DEPTH';
  readonly universalRollback: false;
  readonly queryBeforeRetry: boolean;
  readonly staleEvidenceBlocksRetry: boolean;
};

export const RAIL_RECOVERY_POLICIES: Readonly<Record<SettlementRailId, RailRecoveryPolicy>> = Object.freeze({
  ACH: Object.freeze({
    rail: 'ACH',
    supportsCancellation: true,
    supportsReversal: false,
    supportsReturn: true,
    finalityModel: 'PROVISIONAL',
    universalRollback: false,
    queryBeforeRetry: true,
    staleEvidenceBlocksRetry: true,
  }),
  WIRE: Object.freeze({
    rail: 'WIRE',
    supportsCancellation: false,
    supportsReversal: false,
    supportsReturn: false,
    finalityModel: 'FINAL_ON_ACK',
    universalRollback: false,
    queryBeforeRetry: true,
    staleEvidenceBlocksRetry: true,
  }),
  SEPA: Object.freeze({
    rail: 'SEPA',
    supportsCancellation: true,
    supportsReversal: false,
    supportsReturn: true,
    finalityModel: 'PROVISIONAL',
    universalRollback: false,
    queryBeforeRetry: true,
    staleEvidenceBlocksRetry: true,
  }),
  FPS: Object.freeze({
    rail: 'FPS',
    supportsCancellation: false,
    supportsReversal: false,
    supportsReturn: false,
    finalityModel: 'FINAL_ON_ACK',
    universalRollback: false,
    queryBeforeRetry: true,
    staleEvidenceBlocksRetry: true,
  }),
  CHAIN_NATIVE: Object.freeze({
    rail: 'CHAIN_NATIVE',
    supportsCancellation: false,
    supportsReversal: false,
    supportsReturn: false,
    finalityModel: 'CHAIN_DEPTH',
    universalRollback: false,
    queryBeforeRetry: true,
    staleEvidenceBlocksRetry: true,
  }),
  STABLECOIN_SIM: Object.freeze({
    rail: 'STABLECOIN_SIM',
    supportsCancellation: true,
    supportsReversal: false,
    supportsReturn: false,
    finalityModel: 'PROVISIONAL',
    universalRollback: false,
    queryBeforeRetry: true,
    staleEvidenceBlocksRetry: true,
  }),
  INTERNAL_LEDGER: Object.freeze({
    rail: 'INTERNAL_LEDGER',
    supportsCancellation: true,
    supportsReversal: false,
    supportsReturn: false,
    finalityModel: 'FINAL_ON_ACK',
    universalRollback: false,
    queryBeforeRetry: false,
    staleEvidenceBlocksRetry: false,
  }),
});

export function policyForRail(rail: SettlementRailId): RailRecoveryPolicy {
  return RAIL_RECOVERY_POLICIES[rail];
}

export function recommendRecoveryForRail(input: {
  readonly rail: SettlementRailId;
  readonly failure: SettlementFailureClassification;
  readonly queryCompleted: boolean;
  readonly uncertainExternal: boolean;
  readonly compensationEligible: boolean;
}): RecommendedRecoveryAction {
  const policy = policyForRail(input.rail);

  if (input.failure === 'SECURITY_INCIDENT') {
    return Object.freeze({
      action: 'ESCALATE',
      rationale: 'security incidents require incident command review',
      requiresAuthority: true,
    });
  }

  if (input.compensationEligible) {
    return Object.freeze({
      action: 'COMPENSATE',
      rationale: 'rail policy requires compensating ledger entry rather than external rollback',
      requiresAuthority: true,
    });
  }

  if (input.uncertainExternal && !input.queryCompleted) {
    return Object.freeze({
      action: 'QUERY_PROVIDER',
      rationale: `${policy.rail} mandates provider status query before any further mutation`,
      requiresAuthority: false,
    });
  }

  if (input.failure === 'DUPLICATE_INSTRUCTION') {
    return Object.freeze({
      action: 'NO_OP',
      rationale: 'duplicate instruction converges on existing idempotency record',
      requiresAuthority: false,
    });
  }

  if (policy.queryBeforeRetry) {
    return Object.freeze({
      action: input.queryCompleted ? 'SAFE_RETRY' : 'QUERY_PROVIDER',
      rationale: input.queryCompleted
        ? 'provider query satisfied; safe retry permitted under rail policy'
        : 'blind retry forbidden until provider query completes',
      requiresAuthority: input.queryCompleted,
    });
  }

  return Object.freeze({
    action: 'AWAIT_APPROVAL',
    rationale: 'recovery requires human approval under rail policy',
    requiresAuthority: true,
  });
}