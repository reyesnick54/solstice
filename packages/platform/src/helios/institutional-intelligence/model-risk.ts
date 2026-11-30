import { MODEL_DEPLOYMENT_STATUS } from './taxonomy.ts';
import type { ModelRiskRecord } from './types.ts';

export const INSTITUTIONAL_INTELLIGENCE_MODEL_REGISTRY = Object.freeze({
  treasuryForecast: 'helios.atlas.institutional-treasury.forecast.v1',
  routeOptimizer: 'helios.prism.route-advisory.v1',
  anomalyDetector: 'helios.atlas.institutional-anomaly.v1',
  recommendationRanker: 'helios.atlas.institutional-ranker.v1',
});

export function buildInstitutionalModelRiskSnapshot(input?: {
  readonly driftDetected?: boolean;
  readonly baselineErrorBps?: number;
}): readonly ModelRiskRecord[] {
  const drift = input?.driftDetected ?? false;
  const baseline = input?.baselineErrorBps ?? 450;
  return Object.freeze([
    Object.freeze({
      modelId: 'treasury-forecast',
      registryRef: INSTITUTIONAL_INTELLIGENCE_MODEL_REGISTRY.treasuryForecast,
      deploymentStatus: MODEL_DEPLOYMENT_STATUS.APPROVED_SHADOW,
      version: '1.0.0',
      performanceBaselineBps: baseline,
      driftDetected: drift,
      evaluationResultRef: drift ? 'eval:drift_review_required' : 'eval:shadow_ok',
      knownLimitations: Object.freeze([
        'Simulation fixtures only',
        'No live payment provider quotes',
        'Not legal or compliance advice',
      ]),
      rollbackAvailable: true,
      independentApprovalRequired: true,
    }),
    Object.freeze({
      modelId: 'route-advisory',
      registryRef: INSTITUTIONAL_INTELLIGENCE_MODEL_REGISTRY.routeOptimizer,
      deploymentStatus: MODEL_DEPLOYMENT_STATUS.APPROVED_SHADOW,
      version: '1.0.0',
      performanceBaselineBps: 520,
      driftDetected: false,
      evaluationResultRef: 'eval:strategy_lab_pass',
      knownLimitations: Object.freeze(['Indicative routes rejected for execution']),
      rollbackAvailable: true,
      independentApprovalRequired: true,
    }),
  ]);
}