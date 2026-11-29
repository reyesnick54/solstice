import { STRESS_SCENARIO_KINDS, type StressScenarioKind } from './taxonomy.ts';
import type { StressScenarioDefinition } from './types.ts';

const BASE_ASSUMPTIONS = Object.freeze([
  'Engineering simulation scenario — not a price or liquidity forecast',
  'Preserves native monetary integrity; does not authorize minting',
  'Customer segregated obligations modeled separately from corporate treasury',
]);

function defineScenario(kind: StressScenarioKind): StressScenarioDefinition {
  return Object.freeze({
    scenarioId: `prism-stress:${kind.toLowerCase()}`,
    kind,
    version: 'sff3-030-v1',
    configurable: true,
    predictiveClaim: false,
    assumptions: BASE_ASSUMPTIONS,
  });
}

export const DEFAULT_PRISM_STRESS_SCENARIOS: readonly StressScenarioDefinition[] = Object.freeze(
  (Object.values(STRESS_SCENARIO_KINDS) as StressScenarioKind[]).map(defineScenario),
);

export function stressPriceShockBps(kind: StressScenarioKind): number {
  switch (kind) {
    case STRESS_SCENARIO_KINDS.NATIVE_PRICE_DECLINE_20:
      return 2000;
    case STRESS_SCENARIO_KINDS.NATIVE_PRICE_DECLINE_50:
      return 5000;
    case STRESS_SCENARIO_KINDS.NATIVE_PRICE_DECLINE_80:
      return 8000;
    default:
      return 0;
  }
}

export function stressLiquidityDeclineBps(kind: StressScenarioKind): number {
  switch (kind) {
    case STRESS_SCENARIO_KINDS.NATIVE_LIQUIDITY_DECLINE_25:
      return 2500;
    case STRESS_SCENARIO_KINDS.NATIVE_LIQUIDITY_DECLINE_50:
      return 5000;
    case STRESS_SCENARIO_KINDS.NATIVE_LIQUIDITY_DECLINE_90:
      return 9000;
    default:
      return 0;
  }
}

export function stressDemandMultiplier(kind: StressScenarioKind): number {
  switch (kind) {
    case STRESS_SCENARIO_KINDS.CONVERSION_DEMAND_SURGE_2X:
      return 2;
    case STRESS_SCENARIO_KINDS.CONVERSION_DEMAND_SURGE_5X:
      return 5;
    case STRESS_SCENARIO_KINDS.COMBINED_MARKET_INFRA_STRESS:
      return 3;
    default:
      return 1;
  }
}