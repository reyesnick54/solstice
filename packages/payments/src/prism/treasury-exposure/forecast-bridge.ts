import { FORECAST_HORIZONS, type ForecastHorizon } from './taxonomy.ts';
import type { CashFlowForecastSlice, HeliosInstitutionalForecastPort } from './types.ts';

export function mergeHeliosForecasts(
  port: HeliosInstitutionalForecastPort,
  input: { readonly legalEntityId: string; readonly currency: string },
): readonly CashFlowForecastSlice[] {
  const horizons = Object.values(FORECAST_HORIZONS) as ForecastHorizon[];
  return port.forecastCashFlows({ legalEntityId: input.legalEntityId, currency: input.currency, horizons });
}