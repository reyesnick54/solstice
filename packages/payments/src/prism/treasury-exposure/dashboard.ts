import type {
  ConcentrationSlice,
  HeliosMitigationRecommendation,
  LimitBreach,
  ScopedRiskState,
  StressScenarioRun,
  TreasuryExposureState,
  SegregatedCustomerObligations,
  FiatSettlementCoverage,
  NativeLiquidityCoverage,
  TreasuryRiskDashboard,
} from './types.ts';

export function buildTreasuryRiskDashboard(input: {
  readonly asOf: string;
  readonly corporateTreasury: TreasuryExposureState;
  readonly segregatedCustomerObligations: SegregatedCustomerObligations;
  readonly nativeLiquidityCoverage: NativeLiquidityCoverage;
  readonly fiatSettlementCoverage: FiatSettlementCoverage;
  readonly concentration: readonly ConcentrationSlice[];
  readonly stressOutcomes: readonly StressScenarioRun[];
  readonly breachedLimits: readonly LimitBreach[];
  readonly pendingMitigations: readonly HeliosMitigationRecommendation[];
  readonly riskStates: readonly ScopedRiskState[];
}): TreasuryRiskDashboard {
  const unresolved =
    input.corporateTreasury.unresolvedReconciliationExposureMinor +
    input.corporateTreasury.reversalChargebackExposureMinor;
  return Object.freeze({
    asOf: input.asOf,
    corporateTreasury: input.corporateTreasury,
    segregatedCustomerObligations: input.segregatedCustomerObligations,
    nativeLiquidityCoverage: input.nativeLiquidityCoverage,
    fiatSettlementCoverage: input.fiatSettlementCoverage,
    concentration: Object.freeze([...input.concentration]),
    stressOutcomes: Object.freeze([...input.stressOutcomes]),
    breachedLimits: Object.freeze([...input.breachedLimits]),
    unresolvedExposuresMinor: unresolved,
    pendingMitigations: Object.freeze([...input.pendingMitigations]),
    riskStates: Object.freeze([...input.riskStates]),
  });
}

export function serializeTreasuryRiskDashboardForApi(dashboard: TreasuryRiskDashboard): unknown {
  return JSON.parse(
    JSON.stringify(dashboard, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)),
  );
}