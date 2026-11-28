import type { Clock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { HORIZON_MS } from './taxonomy.ts';
import { buildHorizonForecastSuite } from './forecast.ts';
import { estimateLiquidityDemand } from './liquidity-demand.ts';
import { evaluateFundingAlternatives, selectBestFeasibleAlternative } from './optimization.ts';
import { buildTreasuryRecommendation } from './recommendations.ts';
import { runTreasuryStressSuite } from './stress.ts';
import { compareSettlementRoutes } from './routes.ts';
import { treasuryRunIdFor } from './ids.ts';
import { runShadowTreasuryEvaluation } from './shadow.ts';
import { buildTreasuryDashboard } from './dashboard.ts';
import { buildModelPerformanceSnapshot } from './monitoring.ts';
import { HELIOS_SFF3_016_QUALIFIED } from './taxonomy.ts';
import { SIM_BANK_ACCOUNT_ID, SIM_EUR_OPERATING, SIM_USD_OPERATING } from './simulation.ts';
import type {
  HardTreasuryConstraints,
  InstitutionalTreasuryRun,
  InstitutionalTreasuryState,
  SettlementRouteQuote,
} from './types.ts';

export type HeliosInstitutionalTreasuryPorts = {
  readonly clock: Clock;
};

export type InstitutionalTreasuryRunInput = {
  readonly state: InstitutionalTreasuryState;
  readonly routes: readonly SettlementRouteQuote[];
  readonly constraints: HardTreasuryConstraints;
  readonly actorId: string;
  readonly focusCurrency: string;
  readonly seed: string;
  readonly configuredHorizonMs?: bigint;
};

export class HeliosInstitutionalTreasuryEngine {
  readonly #clock: Clock;

  constructor(ports: HeliosInstitutionalTreasuryPorts) {
    this.#clock = ports.clock;
  }

  run(input: InstitutionalTreasuryRunInput): InstitutionalTreasuryRun {
    const horizonMs = input.configuredHorizonMs ?? HORIZON_MS.HOURS_24;
    const forecastInput = {
      state: input.state,
      currency: input.focusCurrency,
      seed: input.seed,
      ...(input.configuredHorizonMs !== undefined
        ? { configuredHorizonMs: input.configuredHorizonMs }
        : {}),
    };
    const forecasts = buildHorizonForecastSuite(forecastInput);

    const demand = estimateLiquidityDemand({
      state: input.state,
      currency: input.focusCurrency,
      horizonMs,
    });
    const demandMap = Object.freeze({ [input.focusCurrency]: demand });

    const exposure = input.state.currencyExposure.find((c) => c.currency === input.focusCurrency);
    const available = (exposure?.verifiedAvailableMinor ?? 0n) - (exposure?.reservedMinor ?? 0n);
    const shortfallMinor = demand.totalDemandMinor > available ? demand.totalDemandMinor - available : 0n;
    const shortfallDetected = shortfallMinor > 0n;

    const sortedRoutes = compareSettlementRoutes(input.routes);
    const fundingAlternatives = evaluateFundingAlternatives({
      routes: sortedRoutes,
      transferMinor: shortfallMinor > 0n ? shortfallMinor : 1n,
      shortfallMinor,
      constraints: input.constraints,
      destinationCurrency: input.focusCurrency,
    });
    const chosen = selectBestFeasibleAlternative(fundingAlternatives);

    const dayForecast = forecasts.find((f) => f.horizon === 'HOURS_24') ?? forecasts[0]!;
    const expiresAt = asUtcInstant(new Date(Date.parse(input.state.asOf) + 60 * 60 * 1000).toISOString());
    const recommendation = buildTreasuryRecommendation({
      state: input.state,
      currency: input.focusCurrency,
      shortfallMinor,
      chosen,
      alternatives: fundingAlternatives,
      uncertainty: dayForecast.uncertainty,
      expiresAt,
      actorId: input.actorId,
      seed: input.seed,
      sourceTreasuryAccountId: SIM_EUR_OPERATING,
      destinationTreasuryAccountId: SIM_USD_OPERATING,
      institutionAccountId: SIM_BANK_ACCOUNT_ID,
    });

    const stressResults = runTreasuryStressSuite({ state: input.state, demandByCurrency: demandMap });
    const shadowOutcome =
      recommendation === null
        ? null
        : runShadowTreasuryEvaluation({
            recommendation,
            simulatedRealizedBenefitMinor:
              recommendation.expectedBenefitMinor - recommendation.estimatedCostsMinor - 50_000n,
            at: input.state.asOf,
            seed: input.seed,
          });

    const partialRun: InstitutionalTreasuryRun = Object.freeze({
      runId: treasuryRunIdFor(input.seed),
      state: input.state,
      forecasts,
      liquidityDemand: Object.freeze([demand]),
      stressResults,
      shortfallDetected,
      shortfallCurrencies: Object.freeze(shortfallDetected ? [input.focusCurrency] : []),
      fundingAlternatives,
      recommendation,
      shadowOutcome,
      performance: buildModelPerformanceSnapshot({
        institutionId: input.state.institutionId,
        asOf: input.state.asOf,
        forecasts,
        shortfallDetected,
        shortfallPredicted: shortfallDetected,
        auditEvents: [],
      }),
      dashboard: Object.freeze([]),
      qualificationMarker: HELIOS_SFF3_016_QUALIFIED,
    });

    return Object.freeze({
      ...partialRun,
      dashboard: buildTreasuryDashboard(partialRun),
    });
  }
}