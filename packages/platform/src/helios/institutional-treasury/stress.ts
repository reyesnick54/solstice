import { STRESS_SCENARIOS, type StressScenarioKind } from './taxonomy.ts';
import type { InstitutionalTreasuryState, LiquidityDemandEstimate, StressScenarioResult } from './types.ts';

function applyStressDemand(base: bigint, scenario: StressScenarioKind): bigint {
  switch (scenario) {
    case STRESS_SCENARIOS.SUDDEN_WITHDRAWAL_DEMAND:
      return base + base / 3n;
    case STRESS_SCENARIOS.DELAYED_INCOMING_PAYMENTS:
      return base + base / 5n;
    case STRESS_SCENARIOS.PROVIDER_UNAVAILABLE:
      return base + base / 4n;
    case STRESS_SCENARIOS.CURRENCY_VOLATILITY:
      return base + base / 10n;
    case STRESS_SCENARIOS.COUNTERPARTY_FAILURE:
      return base + base / 2n;
    case STRESS_SCENARIOS.REDUCED_SETTLEMENT_LIQUIDITY:
      return base + base / 6n;
    case STRESS_SCENARIOS.STABLECOIN_ROUTE_DISRUPTION:
      return base + base / 8n;
    default:
      return base;
  }
}

export function runTreasuryStressSuite(input: {
  readonly state: InstitutionalTreasuryState;
  readonly demandByCurrency: Readonly<Record<string, LiquidityDemandEstimate>>;
}): readonly StressScenarioResult[] {
  const scenarios = Object.values(STRESS_SCENARIOS) as StressScenarioKind[];
  const results: StressScenarioResult[] = [];
  for (const currencyRow of input.state.currencyExposure) {
    const available = currencyRow.verifiedAvailableMinor - currencyRow.reservedMinor;
    const buffer = input.state.liquidityBuffersMinor[currencyRow.currency] ?? 0n;
    const demand = input.demandByCurrency[currencyRow.currency]?.totalDemandMinor ?? 0n;
    for (const scenario of scenarios) {
      const stressedDemand = applyStressDemand(demand, scenario);
      const shortfall = stressedDemand > available ? stressedDemand - available : 0n;
      results.push(
        Object.freeze({
          scenario,
          currency: currencyRow.currency,
          projectedShortfallMinor: shortfall,
          bufferBreached: available - stressedDemand < buffer,
          narrative: `Stress ${scenario} on ${currencyRow.currency}: demand ${stressedDemand} vs available ${available}`,
        }),
      );
    }
  }
  return Object.freeze(results);
}