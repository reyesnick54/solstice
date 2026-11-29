import type { Clock } from '@solstice/config';
import {
  HeliosInstitutionalTreasuryEngine,
  type HardTreasuryConstraints,
  type SettlementRouteQuote,
  buildSimulatedInstitutionState,
  simulatedHardConstraints,
  simulatedProviderRoutes,
  SIM_EUR_OPERATING,
  SIM_GBP_OPERATING,
  SIM_USD_OPERATING,
} from '../institutional-treasury/index.ts';
import { assembleInstitutionalIntelligenceContext, buildVerifiedFinancialContextBundle } from './context.ts';
import { detectInstitutionalFinancialAnomalies } from './anomaly-detection.ts';
import { compareTreasuryScenarios } from './scenario-optimization.ts';
import { buildCompetingTreasuryRecommendations } from './multi-agent.ts';
import { evaluateInstitutionalRecommendation, selectPreferredRecommendation } from './evaluation-engine.ts';
import { buildInstitutionalModelRiskSnapshot, INSTITUTIONAL_INTELLIGENCE_MODEL_REGISTRY } from './model-risk.ts';
import { buildInstitutionalIntelligenceDashboard } from './dashboard-contracts.ts';
import { assessInstitutionalIntelligenceQualification } from './qualification.ts';
import { HELIOS_SFF3_051_BLOCKED, HELIOS_SFF3_051_QUALIFIED } from './taxonomy.ts';
import type { InstitutionalIntelligenceRun } from './types.ts';

export type InstitutionalIntelligenceRunInput = {
  readonly actorId: string;
  readonly authorizedPrincipalId: string;
  readonly agentMandateRef: string;
  readonly focusCurrency: string;
  readonly seed: string;
  readonly routes?: readonly SettlementRouteQuote[];
  readonly constraints?: HardTreasuryConstraints;
};

export class HeliosInstitutionalFinancialIntelligenceOrchestrator {
  readonly #clock: Clock;
  readonly #treasury: HeliosInstitutionalTreasuryEngine;

  constructor(clock: Clock) {
    this.#clock = clock;
    this.#treasury = new HeliosInstitutionalTreasuryEngine({ clock });
  }

  run(input: InstitutionalIntelligenceRunInput): InstitutionalIntelligenceRun {
    const now = this.#clock.now();
    const state = buildSimulatedInstitutionState();
    const routes = input.routes ?? simulatedProviderRoutes();
    const constraints = input.constraints ?? simulatedHardConstraints(state);

    const treasuryRun = this.#treasury.run({
      state,
      routes,
      constraints,
      actorId: input.actorId,
      focusCurrency: input.focusCurrency,
      seed: input.seed,
    });

    const context = assembleInstitutionalIntelligenceContext({
      state,
      authorizedPrincipalId: input.authorizedPrincipalId,
      agentMandateRef: input.agentMandateRef,
      authorizedFinancialAccounts: Object.freeze([SIM_USD_OPERATING, SIM_EUR_OPERATING, SIM_GBP_OPERATING]),
      at: now,
    });

    const policyRef = context.institutionalPolicyVersion;
    const contextBundle = buildVerifiedFinancialContextBundle({
      state,
      modelVersion: INSTITUTIONAL_INTELLIGENCE_MODEL_REGISTRY.treasuryForecast,
      policyRef,
      at: now,
    });

    const demand = treasuryRun.liquidityDemand.find((d) => d.currency === input.focusCurrency);
    const exposure = treasuryRun.state.currencyExposure.find((c) => c.currency === input.focusCurrency);
    const available = (exposure?.verifiedAvailableMinor ?? 0n) - (exposure?.reservedMinor ?? 0n);
    const shortfallMinor =
      demand && demand.totalDemandMinor > available ? demand.totalDemandMinor - available : 0n;

    const competing = buildCompetingTreasuryRecommendations({
      primary: treasuryRun.recommendation,
      contextBundle,
      shortfallMinor,
      currency: input.focusCurrency,
      seed: input.seed,
    });

    const evaluations = competing.map((rec) =>
      evaluateInstitutionalRecommendation({
        recommendation: rec,
        constraints,
        mandateCurrencyAllowList: Object.freeze(['USD', 'EUR', 'GBP']),
        aggregateTransferCapMinor: (constraints.riskLimitsByCurrency[input.focusCurrency] ?? 50_000_000n) * 3n,
        cumulativePlannedMinor: 0n,
        policyBlocksAiOverride: true,
        policyViolation: null,
      }),
    );

    const preferred = selectPreferredRecommendation(competing, evaluations);

    const scenarios = compareTreasuryScenarios({
      alternatives: treasuryRun.fundingAlternatives,
      shortfallMinor: shortfallMinor > 0n ? shortfallMinor : 1n,
      currency: input.focusCurrency,
    });

    const anomalies = detectInstitutionalFinancialAnomalies({
      state,
      at: now,
      unauthorizedAgentIds: Object.freeze(['agent:prompt_injection_probe']),
    });

    const modelRisk = buildInstitutionalModelRiskSnapshot({
      driftDetected: false,
      baselineErrorBps: treasuryRun.performance.baselineReferenceErrorBps,
    });

    const dashboard = buildInstitutionalIntelligenceDashboard({
      context,
      treasuryRun,
      recommendations: competing,
      preferredId: preferred?.recommendationId ?? null,
    });

  const partial: InstitutionalIntelligenceRun = Object.freeze({
      runId: `hiir:${input.seed}`,
      context,
      treasuryRun,
      competingRecommendations: competing,
      preferredRecommendation: preferred,
      evaluationResults: Object.freeze([...evaluations]),
      anomalySignals: anomalies,
      scenarioComparisons: scenarios,
      modelRisk,
      shadowMode: true,
      dashboardContract: dashboard,
      qualificationMarker: HELIOS_SFF3_051_BLOCKED,
    });

    const qualification = assessInstitutionalIntelligenceQualification(partial);
    return Object.freeze({
      ...partial,
      qualificationMarker:
        qualification.marker === HELIOS_SFF3_051_QUALIFIED
          ? HELIOS_SFF3_051_QUALIFIED
          : HELIOS_SFF3_051_BLOCKED,
    });
  }
}