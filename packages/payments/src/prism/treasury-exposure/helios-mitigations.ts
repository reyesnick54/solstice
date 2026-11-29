import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../../domain/src/time.ts';
import { MITIGATION_KINDS, TREASURY_RISK_STATES, type TreasuryRiskState } from './taxonomy.ts';
import type { HeliosMitigationRecommendation, LimitBreach, StressScenarioRun } from './types.ts';

export function buildHeliosMitigations(input: {
  readonly runs: readonly StressScenarioRun[];
  readonly breaches: readonly LimitBreach[];
  readonly riskState: TreasuryRiskState;
  readonly expiresAt: UtcInstant;
}): readonly HeliosMitigationRecommendation[] {
  const recs: HeliosMitigationRecommendation[] = [];
  const worstShortfall = input.runs.reduce((m, r) => (r.fundingShortfallMinor > m ? r.fundingShortfallMinor : m), 0n);

  if (worstShortfall > 0n) {
    recs.push(
      Object.freeze({
        recommendationId: `helios-mit:${randomUUID()}`,
        kind: MITIGATION_KINDS.INCREASE_SETTLEMENT_RESERVES,
        narrative: `Modeled funding shortfall ${worstShortfall} minor units — increase settlement reserves via governed treasury action`,
        targetRef: 'corporate-treasury-settlement',
        grantsExecutionAuthority: false,
        heliosMayNotExecute: true,
        requiresHumanAuthorization: true,
        expiresAt: input.expiresAt,
      }),
    );
  }

  if (input.breaches.some((b) => b.thresholdKind === 'SUSPENSION' || b.thresholdKind === 'MAXIMUM')) {
    recs.push(
      Object.freeze({
        recommendationId: `helios-mit:${randomUUID()}`,
        kind: MITIGATION_KINDS.SUSPEND_AFFECTED_ROUTE,
        narrative: 'Exposure limit suspension threshold breached — suspend affected payment route pending human review',
        targetRef: 'prism-settlement-routes',
        grantsExecutionAuthority: false,
        heliosMayNotExecute: true,
        requiresHumanAuthorization: true,
        expiresAt: input.expiresAt,
      }),
    );
  }

  if (input.riskState === TREASURY_RISK_STATES.CRITICAL || input.riskState === TREASURY_RISK_STATES.RESTRICTED) {
    recs.push(
      Object.freeze({
        recommendationId: `helios-mit:${randomUUID()}`,
        kind: MITIGATION_KINDS.REDUCE_MARKET_MAKING,
        narrative: 'Reduce new market-making commitments until risk state normalizes',
        targetRef: 'native-market-making',
        grantsExecutionAuthority: false,
        heliosMayNotExecute: true,
        requiresHumanAuthorization: true,
        expiresAt: input.expiresAt,
      }),
    );
    recs.push(
      Object.freeze({
        recommendationId: `helios-mit:${randomUUID()}`,
        kind: MITIGATION_KINDS.ENHANCED_MONITORING,
        narrative: 'Enable enhanced treasury and liquidity monitoring',
        targetRef: 'prism-treasury-exposure',
        grantsExecutionAuthority: false,
        heliosMayNotExecute: true,
        requiresHumanAuthorization: true,
        expiresAt: input.expiresAt,
      }),
    );
  }

  return Object.freeze(recs);
}