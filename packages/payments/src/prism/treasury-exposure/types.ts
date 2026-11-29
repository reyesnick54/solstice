/** UTC instant as ISO-8601 string (no domain package import — package boundary). */
export type PrismUtcInstant = string;
import type {
  ConcentrationDimension,
  ExposureCategory,
  ForecastHorizon,
  MitigationKind,
  RiskResponseAction,
  StressScenarioKind,
  TreasuryRiskState,
} from './taxonomy.ts';

export type TreasuryExposureState = {
  readonly legalEntityId: string;
  readonly currency: string;
  readonly asOf: PrismUtcInstant;
  readonly nativeAssetExposureMinor: bigint;
  readonly availableCorporateCashMinor: bigint;
  readonly reservedCorporateCashMinor: bigint;
  readonly marketMakingCapitalMinor: bigint;
  readonly institutionalSettlementExposureMinor: bigint;
  readonly externalPaymentProviderExposureMinor: bigint;
  readonly pendingSettlementObligationsMinor: bigint;
  readonly counterpartyConcentrationMinor: bigint;
  readonly currencyMismatchExposureMinor: bigint;
  readonly nativeAssetInventoryExposureMinor: bigint;
  readonly reversalChargebackExposureMinor: bigint;
  readonly restrictedFundsMinor: bigint;
  readonly unresolvedReconciliationExposureMinor: bigint;
  readonly evidenceFreshnessMs: number;
  readonly customerSegregatedObligationsMinor: bigint;
  readonly customerAssetsExcludedFromCorporateCapital: true;
  readonly simulationOnly: true;
};

export type SegregatedCustomerObligations = {
  readonly legalEntityId: string;
  readonly currency: string;
  readonly pendingPayoutsMinor: bigint;
  readonly unsettledExchangeMinor: bigint;
  readonly custodySegregatedMinor: bigint;
  readonly asOf: PrismUtcInstant;
};

export type RawExposureLine = {
  readonly dedupeKey: string;
  readonly category: ExposureCategory;
  readonly legalEntityId: string;
  readonly currency: string;
  readonly exposureMinor: bigint;
  readonly sourceRef: string;
  readonly evidenceRef?: string;
  readonly uncertain: boolean;
};

export type AggregatedExposure = {
  readonly byCategory: Readonly<Record<ExposureCategory, bigint>>;
  readonly byCurrency: Readonly<Record<string, bigint>>;
  readonly totalCorporateMinor: bigint;
  readonly dedupeKeys: readonly string[];
  readonly uncertainCategories: readonly ExposureCategory[];
};

export type LiquidityCoverageAssumptions = {
  readonly stressHorizonMs: number;
  readonly permittedPriceImpactBps: number;
  readonly liquidityHaircutBps: number;
  readonly counterpartyEligibleOnly: true;
  readonly quoteExpiryMs: number;
  readonly demandScenarioRef: string;
  readonly marketDepthAssumption: string;
  readonly pricingAssumption: string;
  readonly modelUncertaintyBps: number;
};

export type NativeLiquidityCoverage = {
  readonly metricKind: 'NATIVE_MARKET_EXECUTABLE_LIQUIDITY_COVERAGE';
  readonly eligibleExecutableFiatSideMinor: bigint;
  readonly projectedNativeSaleDemandFiatMinor: bigint;
  readonly ratioBps: number | null;
  readonly assumptions: LiquidityCoverageAssumptions;
  readonly disclaimerRef: 'NATIVE_LIQUIDITY_COVERAGE_DISCLAIMER';
};

export type FiatSettlementCoverage = {
  readonly metricKind: 'FIAT_SETTLEMENT_COVERAGE';
  readonly eligibleSettlementFundsMinor: bigint;
  readonly knownCorporateObligationsMinor: bigint;
  readonly modeledCorporateObligationsMinor: bigint;
  readonly customerObligationsReportedSeparatelyMinor: bigint;
  readonly ratioBps: number | null;
  readonly disclaimerRef: 'FIAT_SETTLEMENT_COVERAGE_DISCLAIMER';
};

export type ConcentrationSlice = {
  readonly dimension: ConcentrationDimension;
  readonly bucketId: string;
  readonly currency: string;
  readonly exposureMinor: bigint;
  readonly shareBps: number;
};

export type ExposureLimitEntry = {
  readonly limitId: string;
  readonly exposureCategory: ExposureCategory | 'PLATFORM_AGGREGATE' | 'LEGAL_ENTITY_AGGREGATE';
  readonly legalEntityId: string;
  readonly marketOrProviderRef: string | null;
  readonly approvedMaximumMinor: bigint;
  readonly warningThresholdMinor: bigint;
  readonly suspensionThresholdMinor: bigint;
  readonly measurementHorizonMs: number;
  readonly policyRef: string;
  readonly governanceApprovalRef: string;
  readonly effectiveAt: PrismUtcInstant;
  readonly expiresAt: PrismUtcInstant | null;
  readonly escalationRequired: boolean;
  readonly aggregateParentLimitId: string | null;
};

export type LimitBreach = {
  readonly limitId: string;
  readonly measuredMinor: bigint;
  readonly thresholdKind: 'WARNING' | 'SUSPENSION' | 'MAXIMUM';
  readonly at: PrismUtcInstant;
};

export type PreExecutionExposureInput = {
  readonly legalEntityId: string;
  readonly currency: string;
  readonly currentVerifiedExposureMinor: bigint;
  readonly proposedIncrementalMinor: bigint;
  readonly availableApprovedCapitalMinor: bigint;
  readonly existingReservationsMinor: bigint;
  readonly expectedSettlementObligationsMinor: bigint;
  readonly potentialReversalExposureMinor: bigint;
  readonly concentrationSlices: readonly ConcentrationSlice[];
  readonly limits: readonly ExposureLimitEntry[];
  readonly requiredRiskBufferMinor: bigint;
};

export type PreExecutionExposureDecision = {
  readonly allowed: boolean;
  readonly reasons: readonly string[];
  readonly breachedLimits: readonly LimitBreach[];
  readonly effectiveExposureAfterMinor: bigint;
  readonly hierarchicalLimitsApplied: true;
};

export type StressScenarioDefinition = {
  readonly scenarioId: string;
  readonly kind: StressScenarioKind;
  readonly version: string;
  readonly configurable: true;
  readonly predictiveClaim: false;
  readonly assumptions: readonly string[];
};

export type StressObligationProjection = {
  readonly pendingCustomerPayoutsMinor: bigint;
  readonly unsettledExchangeMinor: bigint;
  readonly corporateTreasuryObligationsMinor: bigint;
  readonly providerSettlementCommitmentsMinor: bigint;
  readonly marketMakerLossesMinor: bigint;
  readonly requiredFiatFundingMinor: bigint;
  readonly reconciliationExposureMinor: bigint;
  readonly recoveryCostsMinor: bigint;
};

export type StressScenarioRun = {
  readonly runId: string;
  readonly scenario: StressScenarioDefinition;
  readonly initialExposure: AggregatedExposure;
  readonly projectedLossesMinor: bigint;
  readonly fundingShortfallMinor: bigint;
  readonly obligationProjection: StressObligationProjection;
  readonly nativeLiquidityCoverage: NativeLiquidityCoverage;
  readonly fiatSettlementCoverage: FiatSettlementCoverage;
  readonly policyBreaches: readonly LimitBreach[];
  readonly confidenceBps: number;
  readonly limitations: readonly string[];
  readonly evidenceRefs: readonly string[];
  readonly generatedAt: PrismUtcInstant;
};

export type TreasuryStressReport = {
  readonly reportId: string;
  readonly scenarioIdentifier: string;
  readonly inputAssumptions: readonly string[];
  readonly initialExposure: AggregatedExposure;
  readonly projectedLossesMinor: bigint;
  readonly fundingShortfallsMinor: bigint;
  readonly affectedSettlementObligationsMinor: bigint;
  readonly nativeMarketLiquidityEffects: string;
  readonly counterpartyImpacts: readonly string[];
  readonly policyBreaches: readonly LimitBreach[];
  readonly recommendedMitigations: readonly HeliosMitigationRecommendation[];
  readonly confidenceBps: number;
  readonly limitations: readonly string[];
  readonly evidenceRefs: readonly string[];
};

export type HeliosMitigationRecommendation = {
  readonly recommendationId: string;
  readonly kind: MitigationKind;
  readonly narrative: string;
  readonly targetRef: string;
  readonly grantsExecutionAuthority: false;
  readonly heliosMayNotExecute: true;
  readonly requiresHumanAuthorization: true;
  readonly expiresAt: PrismUtcInstant;
};

export type ScopedRiskState = {
  readonly state: TreasuryRiskState;
  readonly scopeKind: 'PLATFORM' | 'LEGAL_ENTITY' | 'CAPABILITY' | 'ROUTE';
  readonly scopeRef: string;
  readonly effectiveAt: PrismUtcInstant;
  readonly responses: readonly RiskResponseAction[];
};

export type CashFlowForecastSlice = {
  readonly horizon: ForecastHorizon;
  readonly currency: string;
  readonly inboundMinor: bigint;
  readonly outboundMinor: bigint;
  readonly netMinor: bigint;
  readonly uncertaintyBps: number;
};

export type CapitalAdequacySnapshot = {
  readonly lossBudgetMinor: bigint;
  readonly utilizedLossMinor: bigint;
  readonly remainingLossBudgetMinor: bigint;
  readonly regulatoryCapitalClaim: false;
  readonly internalRiskToolOnly: true;
};

export type TreasuryRiskDashboard = {
  readonly asOf: PrismUtcInstant;
  readonly corporateTreasury: TreasuryExposureState;
  readonly segregatedCustomerObligations: SegregatedCustomerObligations;
  readonly nativeLiquidityCoverage: NativeLiquidityCoverage;
  readonly fiatSettlementCoverage: FiatSettlementCoverage;
  readonly concentration: readonly ConcentrationSlice[];
  readonly stressOutcomes: readonly StressScenarioRun[];
  readonly breachedLimits: readonly LimitBreach[];
  readonly unresolvedExposuresMinor: bigint;
  readonly pendingMitigations: readonly HeliosMitigationRecommendation[];
  readonly riskStates: readonly ScopedRiskState[];
};

export type TreasuryExposureSnapshot = {
  readonly snapshotId: string;
  readonly digestSha256: string;
  readonly dashboard: TreasuryRiskDashboard;
  readonly sealedAt: PrismUtcInstant;
  readonly priorSnapshotId: string | null;
};

export type ReverseStressFinding = {
  readonly findingId: string;
  readonly breachedLimitIds: readonly string[];
  readonly modeledFundingShortfallMinor: bigint;
  readonly factorCombination: readonly string[];
};

export type HeliosInstitutionalForecastPort = {
  readonly heliosMayNotMutateFinancialState: true;
  forecastCashFlows(input: {
    readonly legalEntityId: string;
    readonly currency: string;
    readonly horizons: readonly ForecastHorizon[];
  }): readonly CashFlowForecastSlice[];
};

export type AtlasReconciliationPort = {
  readonly unresolvedExceptionsMinor: bigint;
  readonly evidenceRefs: readonly string[];
};