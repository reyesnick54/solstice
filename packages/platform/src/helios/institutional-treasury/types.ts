import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { ActionIntent } from '../../../../permissions/src/action-intent.ts';
import type {
  CashFlowForecastId,
  InstitutionalTreasuryRunId,
  ShadowTreasuryRunId,
  TreasuryRecommendationId,
} from './ids.ts';
import type {
  ForecastHorizon,
  ForecastMethod,
  RecommendationDisposition,
  RecommendationKind,
  RoutePriceClassification,
  StressScenarioKind,
} from './taxonomy.ts';

export type TreasuryPolicyRef = {
  readonly policyId: string;
  readonly version: string;
  readonly contentHash: string;
};

export type CurrencyExposureRow = {
  readonly currency: string;
  readonly verifiedAvailableMinor: bigint;
  readonly reservedMinor: bigint;
  readonly netExposureMinor: bigint;
};

export type CounterpartyExposureRow = {
  readonly counterpartyRef: string;
  readonly currency: string;
  readonly exposureMinor: bigint;
  readonly limitMinor: bigint;
};

export type ProviderExposureRow = {
  readonly providerId: string;
  readonly currency: string;
  readonly reportedAvailableMinor: bigint;
  readonly stale: boolean;
  readonly lastObservedAt: UtcInstant;
};

export type SettlementDeadline = {
  readonly obligationRef: string;
  readonly currency: string;
  readonly amountMinor: bigint;
  readonly dueAt: UtcInstant;
  readonly direction: 'INBOUND' | 'OUTBOUND';
};

export type InstitutionalTreasuryState = {
  readonly institutionId: string;
  readonly asOf: UtcInstant;
  readonly accounts: readonly {
    readonly accountRef: string;
    readonly currency: string;
    readonly verifiedAvailableMinor: bigint;
    readonly reservedMinor: bigint;
    readonly evidenceRef: string;
    readonly evidenceObservedAt: UtcInstant;
  }[];
  readonly expectedIncoming: readonly SettlementDeadline[];
  readonly expectedOutgoing: readonly SettlementDeadline[];
  readonly pendingObligations: readonly SettlementDeadline[];
  readonly counterpartyExposure: readonly CounterpartyExposureRow[];
  readonly providerExposure: readonly ProviderExposureRow[];
  readonly currencyExposure: readonly CurrencyExposureRow[];
  readonly liquidityBuffersMinor: Readonly<Record<string, bigint>>;
  readonly treasuryPolicies: readonly TreasuryPolicyRef[];
  readonly evidenceFreshnessMs: bigint;
  readonly simulationOnly: true;
  readonly heliosMayNotMutateFinancialState: true;
};

export type ForecastUncertainty = {
  readonly confidenceBps: number;
  readonly lowerBoundMinor: bigint;
  readonly pointEstimateMinor: bigint;
  readonly upperBoundMinor: bigint;
  readonly method: ForecastMethod;
};

export type CashFlowForecastPoint = {
  readonly at: UtcInstant;
  readonly netPositionMinor: bigint;
  readonly inboundMinor: bigint;
  readonly outboundMinor: bigint;
};

export type CashFlowForecast = {
  readonly forecastId: CashFlowForecastId;
  readonly institutionId: string;
  readonly currency: string;
  readonly horizon: ForecastHorizon;
  readonly horizonMs: bigint;
  readonly method: ForecastMethod;
  readonly baselineMethod: typeof import('./taxonomy.ts').FORECAST_METHODS.DETERMINISTIC_BASELINE;
  readonly baselineErrorBps: number;
  readonly modelErrorBps: number;
  readonly beatsBaseline: boolean;
  readonly points: readonly CashFlowForecastPoint[];
  readonly uncertainty: ForecastUncertainty;
  readonly assumptions: readonly { readonly key: string; readonly value: string }[];
  readonly sourceEvidenceRefs: readonly string[];
  readonly generatedAt: UtcInstant;
  readonly predictiveClaim: true;
};

export type LiquidityDemandEstimate = {
  readonly currency: string;
  readonly horizonMs: bigint;
  readonly scheduledPaymentsMinor: bigint;
  readonly historicalPatternMinor: bigint;
  readonly contractualMinor: bigint;
  readonly pendingWithdrawalsMinor: bigint;
  readonly customerActivityMinor: bigint;
  readonly providerSettlementMinor: bigint;
  readonly stressOverlayMinor: bigint;
  readonly totalDemandMinor: bigint;
};

export type OptimizationWeights = {
  readonly transactionFees: number;
  readonly fxCosts: number;
  readonly settlementLatency: number;
  readonly idleLiquidity: number;
  readonly fundingShortfallRisk: number;
  readonly counterpartyConcentration: number;
  readonly operationalRisk: number;
};

export type HardTreasuryConstraints = {
  readonly minReservesByCurrency: Readonly<Record<string, bigint>>;
  readonly verifiedAvailableByCurrency: Readonly<Record<string, bigint>>;
  readonly riskLimitsByCurrency: Readonly<Record<string, bigint>>;
  readonly counterpartyLimits: Readonly<Record<string, bigint>>;
  readonly authorizedCurrencies: readonly string[];
  readonly permittedRails: readonly string[];
  readonly jurisdictionBlocks: readonly string[];
};

export type SettlementRouteQuote = {
  readonly routeId: string;
  readonly providerId: string;
  readonly rail: string;
  readonly sourceCurrency: string;
  readonly destinationCurrency: string;
  readonly feeMinor: bigint;
  readonly fxSpreadBps: number;
  readonly settlementLatencyMs: bigint;
  readonly priceClassification: RoutePriceClassification;
  readonly evidenceRef: string | null;
  readonly quotedAt: UtcInstant | null;
  readonly maxTransferMinor: bigint | null;
};

export type FundingAlternative = {
  readonly alternativeId: string;
  readonly narrative: string;
  readonly route: SettlementRouteQuote;
  readonly estimatedBenefitMinor: bigint;
  readonly estimatedCostMinor: bigint;
  readonly risks: readonly string[];
  readonly feasible: boolean;
  readonly infeasibilityReasons: readonly string[];
};

export type StressScenarioResult = {
  readonly scenario: StressScenarioKind;
  readonly currency: string;
  readonly projectedShortfallMinor: bigint;
  readonly bufferBreached: boolean;
  readonly narrative: string;
};

export type TreasuryRecommendation = {
  readonly recommendationId: TreasuryRecommendationId;
  readonly institutionId: string;
  readonly kind: RecommendationKind;
  readonly proposedAction: string;
  readonly expectedBenefitMinor: bigint;
  readonly estimatedCostsMinor: bigint;
  readonly risks: readonly string[];
  readonly evidenceRefs: readonly string[];
  readonly assumptions: readonly { readonly key: string; readonly value: string }[];
  readonly confidenceBps: number;
  readonly uncertainty: ForecastUncertainty;
  readonly alternatives: readonly FundingAlternative[];
  readonly requiredAuthorization: 'HUMAN_TREASURER' | 'COMPLIANCE_KERNEL' | 'BOTH';
  readonly expiresAt: UtcInstant;
  readonly grantsExecutionAuthority: false;
  readonly heliosMayNotExecute: true;
  readonly createdAt: UtcInstant;
  readonly disposition: RecommendationDisposition;
  readonly intentTemplate: ActionIntent | null;
};

export type ShadowTreasuryOutcome = {
  readonly shadowRunId: ShadowTreasuryRunId;
  readonly recommendationId: TreasuryRecommendationId;
  readonly paperOnly: true;
  readonly projectedBenefitMinor: bigint;
  readonly realizedBenefitMinor: bigint;
  readonly constraintViolations: readonly string[];
  readonly comparedAt: UtcInstant;
};

export type ModelPerformanceSnapshot = {
  readonly institutionId: string;
  readonly asOf: UtcInstant;
  readonly cashFlowForecastErrorBps: number;
  readonly shortfallPredictionAccuracyBps: number;
  readonly routeCostEstimationErrorBps: number;
  readonly realizedVsProjectedSavingsBps: number;
  readonly constraintViolationCount: number;
  readonly modelDriftDetected: boolean;
  readonly falsePositiveAlerts: number;
  readonly falseNegativeAlerts: number;
  readonly recommendationAcceptanceRateBps: number;
  readonly baselineReferenceErrorBps: number;
};

export type TreasuryDashboardPanel = {
  readonly title: string;
  readonly narrative: string;
  readonly metrics: readonly { readonly label: string; readonly value: string }[];
  readonly evidenceRefs: readonly string[];
};

export type InstitutionalTreasuryRun = {
  readonly runId: InstitutionalTreasuryRunId;
  readonly state: InstitutionalTreasuryState;
  readonly forecasts: readonly CashFlowForecast[];
  readonly liquidityDemand: readonly LiquidityDemandEstimate[];
  readonly stressResults: readonly StressScenarioResult[];
  readonly shortfallDetected: boolean;
  readonly shortfallCurrencies: readonly string[];
  readonly fundingAlternatives: readonly FundingAlternative[];
  readonly recommendation: TreasuryRecommendation | null;
  readonly shadowOutcome: ShadowTreasuryOutcome | null;
  readonly performance: ModelPerformanceSnapshot;
  readonly dashboard: readonly TreasuryDashboardPanel[];
  readonly qualificationMarker: typeof import('./taxonomy.ts').HELIOS_SFF3_016_QUALIFIED;
};