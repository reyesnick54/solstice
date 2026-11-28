import { type Brand, brandAs } from '../../../../domain/src/brand.ts';

export type InstitutionalTreasuryRunId = Brand<string, 'InstitutionalTreasuryRunId'>;
export type CashFlowForecastId = Brand<string, 'CashFlowForecastId'>;
export type TreasuryRecommendationId = Brand<string, 'TreasuryRecommendationId'>;
export type ShadowTreasuryRunId = Brand<string, 'ShadowTreasuryRunId'>;

export function asInstitutionalTreasuryRunId(value: string): InstitutionalTreasuryRunId {
  return brandAs<string, 'InstitutionalTreasuryRunId'>(value);
}

export function asCashFlowForecastId(value: string): CashFlowForecastId {
  return brandAs<string, 'CashFlowForecastId'>(value);
}

export function asTreasuryRecommendationId(value: string): TreasuryRecommendationId {
  return brandAs<string, 'TreasuryRecommendationId'>(value);
}

export function asShadowTreasuryRunId(value: string): ShadowTreasuryRunId {
  return brandAs<string, 'ShadowTreasuryRunId'>(value);
}

export function treasuryRunIdFor(seed: string): InstitutionalTreasuryRunId {
  return asInstitutionalTreasuryRunId(`helios_atlas_treasury_run_${seed}`);
}

export function cashFlowForecastIdFor(seed: string): CashFlowForecastId {
  return asCashFlowForecastId(`helios_cf_forecast_${seed}`);
}

export function treasuryRecommendationIdFor(seed: string): TreasuryRecommendationId {
  return asTreasuryRecommendationId(`helios_treasury_rec_${seed}`);
}