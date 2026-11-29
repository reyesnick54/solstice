import { TREASURY_RISK_STATES, type TreasuryRiskState } from './taxonomy.ts';
import type { LimitBreach, ScopedRiskState, StressScenarioRun } from './types.ts';
import { deriveRiskResponses } from './risk-responses.ts';

export function deriveTreasuryRiskState(input: {
  readonly breaches: readonly LimitBreach[];
  readonly runs: readonly StressScenarioRun[];
  readonly legalEntityId: string;
  readonly asOf: string;
}): TreasuryRiskState {
  const maxBreach = input.breaches.some((b) => b.thresholdKind === 'MAXIMUM' || b.thresholdKind === 'SUSPENSION');
  const severeShortfall = input.runs.some((r) => r.fundingShortfallMinor > 500_000_00n);
  const moderateShortfall = input.runs.some((r) => r.fundingShortfallMinor > 0n);
  const warningsOnly = input.breaches.length > 0 && !maxBreach;

  if (severeShortfall || maxBreach) {
    return TREASURY_RISK_STATES.CRITICAL;
  }
  if (moderateShortfall) {
    return TREASURY_RISK_STATES.RESTRICTED;
  }
  if (warningsOnly) {
    return TREASURY_RISK_STATES.ELEVATED;
  }
  return TREASURY_RISK_STATES.NORMAL;
}

export function scopeRiskState(input: {
  readonly state: TreasuryRiskState;
  readonly legalEntityId: string;
  readonly asOf: string;
  readonly breaches: readonly LimitBreach[];
  readonly runs: readonly StressScenarioRun[];
}): readonly ScopedRiskState[] {
  const responses = deriveRiskResponses(input.state, input.breaches);
  return Object.freeze([
    Object.freeze({
      state: input.state,
      scopeKind: 'LEGAL_ENTITY',
      scopeRef: input.legalEntityId,
      effectiveAt: input.asOf,
      responses,
    }),
    Object.freeze({
      state: input.state,
      scopeKind: 'PLATFORM',
      scopeRef: 'sunrey-platform',
      effectiveAt: input.asOf,
      responses,
    }),
  ]);
}