import type { Jurisdiction } from '../../../domain/src/jurisdiction.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { ExchangeAccountId, ExchangeMarketId } from '../ids.ts';
import type {
  LiquidityProviderStatus,
  LiquiditySegregationBucket,
  NativeLiquidityExecutionMethod,
  NativeMarketOperatingStatus,
} from './taxonomy.ts';

export type GovernanceApprovalRef = {
  readonly approvalId: string;
  readonly approvedAt: UtcInstant;
  readonly approverRole: 'MARKET_GOVERNANCE' | 'TREASURY_COMMITTEE' | 'COMPLIANCE';
};

export type NativeMarketConfiguration = {
  readonly marketId: ExchangeMarketId;
  readonly baseNativeAsset: string;
  readonly quoteAsset: string;
  readonly pricePrecision: number;
  readonly quantityPrecision: number;
  readonly minimumOrderSize: bigint;
  readonly maximumOrderSize: bigint;
  readonly supportedExecutionMethods: readonly NativeLiquidityExecutionMethod[];
  readonly operatingStatus: NativeMarketOperatingStatus;
  readonly liquidityQualificationRequirements: readonly string[];
  readonly marketRiskLimits: {
    readonly maxOpenInterest: bigint;
    readonly maxOrderRatePerSecond: bigint;
    readonly maxPriceDeviationBps: bigint;
  };
  readonly surveillanceConfigurationId: string;
  readonly jurisdiction: Jurisdiction;
  readonly governanceApprovals: readonly GovernanceApprovalRef[];
};

export type LiquidityProviderRecord = {
  readonly providerId: string;
  readonly legalEntityId: string;
  readonly beneficialOwnershipVerificationRef: string;
  readonly jurisdiction: Jurisdiction;
  readonly regulatoryEligibility: 'SIMULATION_QUALIFIED' | 'RESEARCH_REQUIRED' | 'INELIGIBLE';
  readonly authorizedMarkets: readonly ExchangeMarketId[];
  readonly approvedTradingCapabilities: readonly NativeLiquidityExecutionMethod[];
  readonly fundingStatus: 'VERIFIED' | 'PENDING' | 'INSUFFICIENT';
  readonly nativeInventoryRefs: readonly string[];
  readonly fiatInventoryRefs: readonly string[];
  readonly exposureLimits: {
    readonly maxNotionalMinor: bigint;
    readonly maxPerMarketMinor: bigint;
  };
  readonly marketMakingAgreementRefs: readonly string[];
  readonly operationalStatus: LiquidityProviderStatus;
  readonly securityQualification: 'SANDBOX' | 'CERTIFIED' | 'UNQUALIFIED';
  readonly conflictOfInterestDisclosures: readonly string[];
};

export type MarketMakerMandate = {
  readonly mandateId: string;
  readonly providerId: string;
  readonly eligibleMarkets: readonly ExchangeMarketId[];
  readonly maxInventory: bigint;
  readonly maxPositionSize: bigint;
  readonly maxOrderSize: bigint;
  readonly maxOpenOrderExposure: bigint;
  readonly permittedQuotationBehavior: 'TWO_SIDED' | 'ONE_SIDED_WITH_DISCLOSURE';
  readonly approvedPricingInputs: readonly string[];
  readonly spreadParametersBps: { readonly minimum: bigint; readonly maximum: bigint };
  readonly maxCancelsPerMinute: bigint | null;
  readonly maxLossMinor: bigint;
  readonly counterpartyRestrictions: readonly string[];
  readonly emergencySuspensionRules: readonly string[];
  readonly effectiveFrom: UtcInstant;
  readonly expiresAt: UtcInstant;
};

export type NativeLiquidityState = {
  readonly marketId: ExchangeMarketId;
  readonly at: UtcInstant;
  readonly executableBidDepth: bigint;
  readonly executableAskDepth: bigint;
  readonly bestBid: bigint | null;
  readonly bestAsk: bigint | null;
  readonly bidAskSpread: bigint | null;
  readonly marketMakerInventory: bigint;
  readonly committedLiquidity: bigint;
  readonly reservedLiquidity: bigint;
  readonly availableLiquidity: bigint;
  readonly liquidityConcentrationBps: bigint;
  readonly recentExecutedVolume: bigint;
  readonly orderBookImbalanceBps: bigint | null;
  readonly volatilityEstimateBps: bigint;
  readonly marketDataFresh: boolean;
  readonly dataFreshnessMs: number;
};

export type LiquidityQualityReport = {
  readonly marketId: ExchangeMarketId;
  readonly at: UtcInstant;
  readonly depthAt10BpsBid: bigint;
  readonly depthAt10BpsAsk: bigint;
  readonly averageSpreadUnits: bigint | null;
  readonly maxSpreadUnits: bigint | null;
  readonly quoteAvailabilityRatio: bigint;
  readonly orderFillRatioBps: bigint;
  readonly priceImpactBySize: Readonly<Record<string, bigint>>;
  readonly providerConcentrationBps: bigint;
  readonly resilienceScoreBps: bigint;
  readonly settlementSuccessRateBps: bigint;
};

export type LiquidityReservation = {
  readonly reservationId: string;
  readonly marketId: ExchangeMarketId;
  readonly providerId: string;
  readonly quantity: bigint;
  readonly priceUnits: bigint;
  readonly fundingRef: string;
  readonly expiresAt: UtcInstant;
  readonly bucket: LiquiditySegregationBucket;
};

export type InstitutionalNativeRfq = {
  readonly rfqId: string;
  readonly marketId: ExchangeMarketId;
  readonly requesterAccountId: ExchangeAccountId;
  readonly side: 'BUY' | 'SELL';
  readonly quantity: bigint;
  readonly state: 'OPEN' | 'QUOTED' | 'RESERVED' | 'AUTHORIZED' | 'EXECUTED' | 'EXPIRED' | 'CANCELLED';
  readonly createdAt: UtcInstant;
  readonly expiresAt: UtcInstant;
};

export type InstitutionalNativeRfqQuote = {
  readonly quoteId: string;
  readonly rfqId: string;
  readonly providerId: string;
  readonly executablePriceUnits: bigint;
  readonly availableQuantity: bigint;
  readonly expiresAt: UtcInstant;
  readonly fundingVerified: boolean;
  readonly liquidityReservationId: string | null;
};

export type MarketIntegrityAlert = {
  readonly alertId: string;
  readonly kind:
    | 'ABNORMAL_SPREAD'
    | 'STALE_MARKET_DATA'
    | 'PRICE_DEVIATION'
    | 'VOLATILITY_INTERRUPTION'
    | 'INSUFFICIENT_LIQUIDITY'
    | 'MARKET_SUSPENDED';
  readonly marketId: ExchangeMarketId;
  readonly detail: string;
  readonly at: UtcInstant;
};

export type MarketMakingCapitalAllocation = {
  readonly allocationId: string;
  readonly treasuryCommitmentMinor: bigint;
  readonly currency: string;
  readonly humanApprovalRef: string;
  readonly legalAuthorizationRef: string;
  readonly capitalLimitMinor: bigint;
  readonly riskConstraintRefs: readonly string[];
  readonly active: boolean;
};

export type NativeLiquidityDashboard = {
  readonly at: UtcInstant;
  readonly markets: readonly {
    readonly marketId: ExchangeMarketId;
    readonly state: NativeLiquidityState;
    readonly quality: LiquidityQualityReport;
  }[];
  readonly providerCount: number;
  readonly integrityAlerts: readonly MarketIntegrityAlert[];
  readonly unresolvedReconciliationCount: number;
};

export type PrismNativeLiquidityScenarioId =
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'I'
  | 'J'
  | 'K';

export type PrismNativeLiquiditySimulationReport = {
  readonly scenarioId: PrismNativeLiquidityScenarioId;
  readonly passed: boolean;
  readonly detail: string;
};