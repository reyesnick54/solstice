import type { UtcInstant } from '../../../domain/src/time.ts';
import type { EconomicActionType } from './types.ts';

export type FreshnessPolicyKey = {
  readonly institutionId: string;
  readonly accountType: string;
  readonly economicActionType: EconomicActionType;
  readonly settlementRail: string;
};

export type EvidenceFreshnessPolicy = {
  readonly maxAgeMs: number;
  readonly policyRef: string;
};

const DEFAULT_MAX_AGE_MS = 300_000;

const POLICIES: readonly (EvidenceFreshnessPolicy & { readonly match: Partial<FreshnessPolicyKey> })[] = Object.freeze([
  {
    match: { institutionId: '*', accountType: 'INSTITUTIONAL_DDA', economicActionType: 'INSTITUTIONAL_PAYMENT', settlementRail: 'ACH' },
    maxAgeMs: 600_000,
    policyRef: 'atlas-freshness-institutional-ach-v1',
  },
  {
    match: { institutionId: '*', accountType: 'INSTITUTIONAL_DDA', economicActionType: 'AGENT_INITIATED_PAYMENT', settlementRail: 'ACH' },
    maxAgeMs: 120_000,
    policyRef: 'atlas-freshness-agent-ach-v1',
  },
  {
    match: { institutionId: '*', accountType: '*', economicActionType: 'TREASURY_SETTLEMENT', settlementRail: 'WIRE' },
    maxAgeMs: 180_000,
    policyRef: 'atlas-freshness-treasury-wire-v1',
  },
]);

function keyMatches(policy: Partial<FreshnessPolicyKey>, key: FreshnessPolicyKey): boolean {
  for (const field of ['institutionId', 'accountType', 'economicActionType', 'settlementRail'] as const) {
    const pattern = policy[field];
    if (pattern === undefined) {
      continue;
    }
    if (pattern !== '*' && pattern !== key[field]) {
      return false;
    }
  }
  return true;
}

export function resolveFreshnessPolicy(
  key: FreshnessPolicyKey,
  accountType: string,
): EvidenceFreshnessPolicy {
  const fullKey: FreshnessPolicyKey = Object.freeze({ ...key, accountType });
  for (const row of POLICIES) {
    if (keyMatches(row.match, fullKey)) {
      return Object.freeze({ maxAgeMs: row.maxAgeMs, policyRef: row.policyRef });
    }
  }
  return Object.freeze({
    maxAgeMs: DEFAULT_MAX_AGE_MS,
    policyRef: 'atlas-freshness-default-v1',
  });
}

export function evidenceIsStale(observedAt: UtcInstant, now: UtcInstant, maxAgeMs: number): boolean {
  const observed = Date.parse(observedAt);
  const current = Date.parse(now);
  if (Number.isNaN(observed) || Number.isNaN(current)) {
    return true;
  }
  return current - observed > maxAgeMs;
}