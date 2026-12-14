import type { UtcInstant } from '@solstice/domain';

import { asStrategyCapsuleId, asStrategyCapsuleVersion, asStrategyFamilyId } from '../capsule/ids.ts';
import { computeStrategyCapsuleMaterialHash } from '../capsule/fingerprint.ts';
import type { StrategyCapsuleMaterial, StrategyCapsuleRecord } from '../capsule/types.ts';
import {
  frozenParametersFor,
  parameterFingerprintFor,
} from './parameters.ts';
import {
  HELIOS_PR_AI_OVERLAY_CAPSULE_ID,
  HELIOS_PR_AI_OVERLAY_FAMILY_ID,
  HELIOS_PR_AI_RESEARCH_OVERLAY_V1,
  HELIOS_PR_CASH_SWEEP_CAPSULE_ID,
  HELIOS_PR_CASH_SWEEP_FAMILY_ID,
  HELIOS_PR_CASH_SWEEP_V1,
  HELIOS_PR_CRYPTO_MOMENTUM_CAPSULE_ID,
  HELIOS_PR_CRYPTO_MOMENTUM_FAMILY_ID,
  HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1,
  HELIOS_PR_EARNINGS_DRIFT_CAPSULE_ID,
  HELIOS_PR_EARNINGS_DRIFT_FAMILY_ID,
  HELIOS_PR_EARNINGS_DRIFT_V1,
  HELIOS_PR_MULTI_ASSET_TREND_CAPSULE_ID,
  HELIOS_PR_MULTI_ASSET_TREND_FAMILY_ID,
  HELIOS_PR_MULTI_ASSET_TREND_V1,
  HELIOS_PR_RULE_VERSION,
  HELIOS_PR_SECTOR_ROTATION_CAPSULE_ID,
  HELIOS_PR_SECTOR_ROTATION_FAMILY_ID,
  HELIOS_PR_SECTOR_ROTATION_V1,
  type HeliosProductionRuleId,
} from './taxonomy.ts';
import {
  CASH_SWEEP_INSTRUMENT_BIL,
  CRYPTO_MOMENTUM_UNIVERSE,
  MULTI_ASSET_TREND_UNIVERSE,
  SECTOR_ROTATION_UNIVERSE,
  US_LARGE_CAP_INSTRUMENTS,
} from './universe.ts';

type CapsuleSpec = {
  readonly familyId: string;
  readonly capsuleId: string;
  readonly ruleId: HeliosProductionRuleId;
  readonly strategyName: string;
  readonly hypothesis: string;
  readonly ruleType: string;
  readonly instrumentIds: readonly string[];
  readonly featureIds: readonly string[];
};

function baseMaterial(spec: CapsuleSpec): StrategyCapsuleMaterial {
  const params = frozenParametersFor(spec.ruleId);
  return Object.freeze({
    description: Object.freeze({
      strategyName: spec.strategyName,
      hypothesis: spec.hypothesis,
      economicRationale: 'Deterministic production rule strategy — proposals only.',
      intendedEdge: spec.hypothesis,
      expectedOperatingRegime: 'Forward paper and H12 historical replay with execution twin costs.',
      knownFailureModes: Object.freeze(['Stale history', 'Regime shift', 'Liquidity stress']),
    }),
    instrumentUniverse: Object.freeze({
      supportedInstrumentClasses: Object.freeze(['ETF', 'EQUITY', 'CRYPTO']),
      instrumentIds: Object.freeze([...spec.instrumentIds]),
      universeSelectionRules: Object.freeze([spec.ruleType]),
      venues: Object.freeze(['REFERENCE', 'SIMULATION']),
      currencies: Object.freeze(['USD']),
      liquidityRequirements: Object.freeze(['REFERENCE_SPREAD_WITHIN_LIMIT']),
      eligibilityRestrictions: Object.freeze(['WORK_ORDER_ACTIVE', 'FORWARD_PREREGISTERED']),
    }),
    featureSpecification: Object.freeze({
      featureIds: Object.freeze([...spec.featureIds]),
      dataDependencies: Object.freeze(['sunrey.helios.h12.historical-market-history.v1']),
      observationTypes: Object.freeze(['DAILY_BAR', 'EARNINGS_SURPRISE_TENSOR']),
      lookbackWindows: Object.freeze(Object.keys(params).filter((k) => k.toLowerCase().includes('day') || k.toLowerCase().includes('month'))),
      normalizationRules: Object.freeze(['minor_units_bigint']),
      transformationVersions: Object.freeze(['helios-production-rules-v1']),
      sourceProviderRequirements: Object.freeze(['H12_HISTORICAL_FIXTURE']),
      freshnessRequirements: Object.freeze(['KNOWABLE_AT_ENFORCED']),
    }),
    modelDependencies: Object.freeze({
      grok: Object.freeze([]),
      s3m: Object.freeze(
        spec.ruleId === HELIOS_PR_AI_RESEARCH_OVERLAY_V1
          ? [{ profileId: 'helios.h14.screening-model', version: 'v1' }]
          : [],
      ),
      quantitative: Object.freeze([]),
      deterministicRuleId: spec.ruleId,
      deterministicRuleVersion: HELIOS_PR_RULE_VERSION,
      featureEngineVersion: `helios-production-rules-v1:${parameterFingerprintFor(spec.ruleId)}`,
    }),
    decisionRule: Object.freeze({
      ruleType: spec.ruleType,
      entryRule: Object.freeze({ ...params, action: 'BUY' }),
      noActionRule: Object.freeze({ when: 'conditions_not_met', action: 'NO_ACTION' }),
      exitRule: Object.freeze({ ...params, action: 'SELL' }),
      invalidationRule: Object.freeze({ when: 'stale_data_or_capsule_revoked', action: 'NO_ACTION' }),
      positionSizingRule: Object.freeze({
        authority: 'META_ALLOCATOR_AND_RISK',
        recommendedExposureOnly: true,
      }),
      maximumExposureAssumptions: Object.freeze({
        metaAllocatorCapBound: true,
      }),
      minimumEvidenceRequirements: Object.freeze({
        frozenParameters: true,
        forwardTuningForbidden: true,
      }),
    }),
    operatingAssumptions: Object.freeze({
      marketHours: Object.freeze(['US_EQUITY_SESSION', 'CRYPTO_24X7']),
      minimumLiquidity: 'SANDBOX_MIN_ORDER',
      quoteRequirements: Object.freeze(['DAILY_OHLCV']),
      spreadLimitsBps: 50,
      dataDelayAssumptionMs: 0,
      maximumObservationAgeMs: 86_400_000,
      orderTypeAssumptions: Object.freeze(['PAPER_SIMULATION']),
      executionModelAssumptions: Object.freeze(['helios-execution-twin-v1', 'strategy-lab-realistic-fill-v1']),
      accountSizeLimits: Object.freeze({ minimumSandboxMinor: '0' }),
      capacityAssumptions: Object.freeze(['PER_STRATEGY_CAPITAL_CAP']),
    }),
    costModel: Object.freeze({
      commissionMinorPerShare: '1',
      spreadBps: 5,
      slippageBps: 8,
      exchangeFeesBps: 1,
      fundingBorrowCostBps: 0,
      marketDataCostAllocation: 'research_budget',
      inferenceResearchCostAllocation: spec.ruleId === HELIOS_PR_AI_RESEARCH_OVERLAY_V1 ? 'screening_model_only' : 'zero',
      zeroCostForbidden: true,
    }),
    validity: Object.freeze({
      validFrom: null,
      expiresAt: null,
      regimeConstraints: Object.freeze(['PAPER', 'SIMULATION']),
      invalidatingConditions: Object.freeze(['PARAMETER_FINGERPRINT_MISMATCH', 'CAPSULE_REVOKED']),
      modelVersionCompatibility: Object.freeze(['helios-production-rules-v1']),
      dataVersionCompatibility: Object.freeze(['sunrey.helios.h12.historical-market-history.v1']),
    }),
    marketRegimePreferences: Object.freeze({
      permittedRegimes: Object.freeze(['TRENDING_UP', 'TRENDING_DOWN', 'RANGE_BOUND', 'HIGH_VOL']),
      prohibitedRegimes: Object.freeze(['LIQUIDITY_STRESS']),
      preferredRegimes: Object.freeze([]),
    }),
    fixedQualifiedParameters: Object.freeze({
      maximumPortfolioAllocationPct: '5.00',
      maximumPositionSizeUnits: '0',
      maximumConcurrentPositions: 12,
      horizonDays: 90,
    }),
  });
}

const SPECS: readonly CapsuleSpec[] = Object.freeze([
  {
    familyId: HELIOS_PR_MULTI_ASSET_TREND_FAMILY_ID,
    capsuleId: HELIOS_PR_MULTI_ASSET_TREND_CAPSULE_ID,
    ruleId: HELIOS_PR_MULTI_ASSET_TREND_V1,
    strategyName: 'HELIOS MULTI_ASSET_TREND',
    hypothesis: '12m and 3m dual trend filter with vol-scaled weights, monthly rebalance.',
    ruleType: 'MULTI_ASSET_TREND',
    instrumentIds: MULTI_ASSET_TREND_UNIVERSE,
    featureIds: Object.freeze(['daily_close', 'realized_vol']),
  },
  {
    familyId: HELIOS_PR_SECTOR_ROTATION_FAMILY_ID,
    capsuleId: HELIOS_PR_SECTOR_ROTATION_CAPSULE_ID,
    ruleId: HELIOS_PR_SECTOR_ROTATION_V1,
    strategyName: 'HELIOS SECTOR_ROTATION',
    hypothesis: 'Hold top 3 sector ETFs on 6m momentum excluding last month.',
    ruleType: 'SECTOR_ROTATION',
    instrumentIds: SECTOR_ROTATION_UNIVERSE,
    featureIds: Object.freeze(['sector_momentum_6m']),
  },
  {
    familyId: HELIOS_PR_CRYPTO_MOMENTUM_FAMILY_ID,
    capsuleId: HELIOS_PR_CRYPTO_MOMENTUM_CAPSULE_ID,
    ruleId: HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1,
    strategyName: 'HELIOS CRYPTO_MOMENTUM_BREAKOUT',
    hypothesis: 'Daily 20d high + volume; exit 10d low or vol stop.',
    ruleType: 'CRYPTO_MOMENTUM_BREAKOUT',
    instrumentIds: CRYPTO_MOMENTUM_UNIVERSE,
    featureIds: Object.freeze(['daily_ohlcv', 'volume_ratio']),
  },
  {
    familyId: HELIOS_PR_CASH_SWEEP_FAMILY_ID,
    capsuleId: HELIOS_PR_CASH_SWEEP_CAPSULE_ID,
    ruleId: HELIOS_PR_CASH_SWEEP_V1,
    strategyName: 'HELIOS CASH_SWEEP',
    hypothesis: 'Park idle cash in BIL; release first for other strategies.',
    ruleType: 'CASH_SWEEP',
    instrumentIds: Object.freeze([CASH_SWEEP_INSTRUMENT_BIL]),
    featureIds: Object.freeze(['cash_balance']),
  },
  {
    familyId: HELIOS_PR_EARNINGS_DRIFT_FAMILY_ID,
    capsuleId: HELIOS_PR_EARNINGS_DRIFT_CAPSULE_ID,
    ruleId: HELIOS_PR_EARNINGS_DRIFT_V1,
    strategyName: 'HELIOS EARNINGS_DRIFT',
    hypothesis: 'Trade large post-EDGAR EPS surprise up to 40 sessions.',
    ruleType: 'EARNINGS_DRIFT',
    instrumentIds: US_LARGE_CAP_INSTRUMENTS,
    featureIds: Object.freeze(['earn03_surprise_tensor']),
  },
  {
    familyId: HELIOS_PR_AI_OVERLAY_FAMILY_ID,
    capsuleId: HELIOS_PR_AI_OVERLAY_CAPSULE_ID,
    ruleId: HELIOS_PR_AI_RESEARCH_OVERLAY_V1,
    strategyName: 'HELIOS AI_RESEARCH_OVERLAY',
    hypothesis: 'H1.4 screening flags proposals; veto shrinks only.',
    ruleType: 'AI_RESEARCH_OVERLAY',
    instrumentIds: Object.freeze([]),
    featureIds: Object.freeze(['news_screen', 'filing_screen']),
  },
]);

export function buildProductionRuleStrategyCapsule(input: {
  readonly spec: CapsuleSpec;
  readonly createdAt: UtcInstant;
  readonly createdBy: string;
}): StrategyCapsuleRecord {
  const material = baseMaterial(input.spec);
  const scope = 'GLOBAL' as const;
  return Object.freeze({
    strategyCapsuleId: asStrategyCapsuleId(input.spec.capsuleId),
    strategyFamilyId: asStrategyFamilyId(input.spec.familyId),
    version: asStrategyCapsuleVersion('1'),
    parentVersion: null,
    scope,
    customerId: null,
    environment: 'PAPER',
    createdAt: input.createdAt,
    createdBy: input.createdBy,
    lineage: Object.freeze({
      workOrderId: null,
      researchLineageRefs: Object.freeze(['helios-production-rule-strategies']),
      parentProposalIds: Object.freeze([]),
    }),
    material,
    evidence: Object.freeze({
      researchResultRefs: Object.freeze([]),
      observationRefs: Object.freeze([]),
      provenanceRefs: Object.freeze(['H12_HISTORICAL_FIXTURE_ONLY']),
      sourceIndependenceNotes: Object.freeze(['deterministic_rules_no_order_submit']),
      knownContradictions: Object.freeze([]),
      rejectedEvidenceRefs: Object.freeze([]),
      evidenceVaultRefs: Object.freeze([]),
    }),
    qualificationState: 'PAPER_ELIGIBLE',
    qualificationAt: input.createdAt,
    materialHash: computeStrategyCapsuleMaterialHash(material, scope),
    frozen: true,
    evaluationRefs: Object.freeze([]),
    simulationOnly: true,
    llmDeployable: false,
  });
}

export function buildAllProductionRuleCapsules(createdAt: UtcInstant, createdBy: string): readonly StrategyCapsuleRecord[] {
  return Object.freeze(SPECS.map((spec) => buildProductionRuleStrategyCapsule({ spec, createdAt, createdBy })));
}

export function productionRuleCapsuleSpecs(): readonly CapsuleSpec[] {
  return SPECS;
}