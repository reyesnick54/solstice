import type { Money } from '@solstice/money';
import type { UtcInstant } from '@solstice/domain';
import type {
  FinalityClassification,
  QuoteClassification,
  RouteOptimizationPreference,
} from './taxonomy.ts';

export type PaymentRouteNodeKind =
  | 'SOURCE_CURRENCY'
  | 'DESTINATION_CURRENCY'
  | 'FUNDING_METHOD'
  | 'PROVIDER'
  | 'FX_CONVERSION'
  | 'SETTLEMENT_INSTRUMENT'
  | 'BANKING_CORRIDOR'
  | 'PAYOUT_METHOD'
  | 'LIQUIDITY_POOL'
  | 'JURISDICTION';

export type PaymentRouteNode = {
  readonly nodeId: string;
  readonly kind: PaymentRouteNodeKind;
  readonly label: string;
  readonly jurisdiction?: string;
  readonly currency?: string;
};

export type RouteEdgeFees = {
  readonly fixedFee: Money;
  readonly variableFeeBps: number;
  readonly fxSpreadBps: number;
};

export type PaymentRouteEdge = {
  readonly edgeId: string;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly providerId: string;
  readonly sourceCurrency: string;
  readonly destinationCurrency: string;
  readonly fundingMethod: string;
  readonly payoutMethod: string;
  readonly settlementInstrument: string;
  readonly corridorId: string;
  readonly jurisdiction: string;
  readonly fees: RouteEdgeFees;
  readonly minAmount: Money;
  readonly maxAmount: Money;
  readonly estimatedSettlementMs: bigint;
  readonly liquidityCapacity: Money;
  readonly finality: FinalityClassification;
  readonly counterpartyRiskBps: number;
  readonly operationalReliabilityBps: number;
  readonly quoteClassification: QuoteClassification;
  readonly quoteExpiresAt: UtcInstant | null;
  readonly executableRateNumerator: bigint | null;
  readonly executableRateDenominator: bigint | null;
  readonly evidenceRef: string | null;
};

export type PaymentRoutePath = {
  readonly pathId: string;
  readonly edges: readonly PaymentRouteEdge[];
};

export type PaymentRouteGraph = {
  readonly version: string;
  readonly nodes: readonly PaymentRouteNode[];
  readonly edges: readonly PaymentRouteEdge[];
  readonly asOf: UtcInstant;
};

export type RouteEligibilityContext = {
  readonly now: UtcInstant;
  readonly corridorId: string;
  readonly sourceJurisdiction: string;
  readonly destinationJurisdiction: string;
  readonly institutionEligible: boolean;
  readonly customerEligible: boolean;
  readonly customerAccountActive: boolean;
  readonly providerAuthorized: boolean;
  readonly sanctionsHit: boolean;
  readonly complianceControlsOk: boolean;
  readonly institutionLiquidityRequired: Money;
  readonly riskLimitMinor: bigint;
  readonly permittedFundingMethods: readonly string[];
  readonly permittedProviders: readonly string[] | null;
  readonly assetFirewallOk: boolean;
  readonly acceptedQuoteRequired: boolean;
  readonly quoteAccepted: boolean;
  readonly externalExecutionStateUnknown: boolean;
};

export type RouteRejectionRecord = {
  readonly pathId: string;
  readonly edgeId: string;
  readonly reason: string;
};

export type NormalizedObjectiveVector = {
  readonly totalCostNorm: number;
  readonly fxCostNorm: number;
  readonly settlementLatencyNorm: number;
  readonly liquidityConsumptionNorm: number;
  readonly counterpartyExposureNorm: number;
  readonly settlementUncertaintyNorm: number;
  readonly operationalFailureNorm: number;
  readonly compositeScore: number;
};

export type RouteRiskAssessment = {
  readonly counterpartyRiskBps: number;
  readonly operationalRiskBps: number;
  readonly settlementUncertaintyBps: number;
  readonly heliosAdvisoryRefs: readonly string[];
};

export type RouteRecommendation = {
  readonly recommendationId: string;
  readonly recommendedPath: PaymentRoutePath;
  readonly alternativePaths: readonly PaymentRoutePath[];
  readonly sourceAmount: Money;
  readonly expectedDestinationAmount: Money;
  readonly totalDisclosedFees: Money;
  readonly effectiveFxRateNumerator: bigint;
  readonly effectiveFxRateDenominator: bigint;
  readonly settlementEstimateMs: bigint;
  readonly quoteClassification: QuoteClassification;
  readonly riskAssessment: RouteRiskAssessment;
  readonly liquidityRequirement: Money;
  readonly evidenceRefs: readonly string[];
  readonly expiresAt: UtcInstant;
  readonly explanation: string;
  readonly objectives: NormalizedObjectiveVector;
  readonly preference: RouteOptimizationPreference;
  readonly optimizerVersion: string;
};

export type RouteLiquidityReservationPort = {
  readonly reserve: (input: {
    readonly pathId: string;
    readonly amount: Money;
    readonly authorityId: string;
    readonly idempotencyKey: string;
  }) =>
    | { readonly ok: true; readonly reservationId: string }
    | { readonly ok: false; readonly reason: string };
};

/** Component weights in parts per million; must sum to 1_000_000 for a full mixture. */
export type RouteOptimizationWeights = {
  readonly totalCostPpm: bigint;
  readonly fxCostPpm: bigint;
  readonly settlementLatencyPpm: bigint;
  readonly liquidityConsumptionPpm: bigint;
  readonly counterpartyExposurePpm: bigint;
  readonly settlementUncertaintyPpm: bigint;
  readonly operationalFailurePpm: bigint;
};

export type RouteOptimizationRequest = {
  readonly graph: PaymentRouteGraph;
  readonly sourceAmount: Money;
  readonly destinationCurrency: string;
  readonly context: RouteEligibilityContext;
  readonly preference: RouteOptimizationPreference;
  readonly weights?: RouteOptimizationWeights;
};

export type RouteOptimizationResult = {
  readonly recommendation: RouteRecommendation | null;
  readonly rejected: readonly RouteRejectionRecord[];
  readonly eligiblePathCount: number;
  readonly baselinePathId: string | null;
};

export type RoutePerformanceAttribution = {
  readonly pathId: string;
  readonly quotedFeesMinor: bigint;
  readonly actualFeesMinor: bigint;
  readonly estimatedSettlementMs: bigint;
  readonly actualSettlementMs: bigint;
  readonly expectedDestinationMinor: bigint;
  readonly deliveredDestinationMinor: bigint;
  readonly predictedReliabilityBps: number;
  readonly observedReliabilityBps: number;
  readonly feeDeltaMinor: bigint;
  readonly latencyDeltaMs: bigint;
  readonly destinationDeltaMinor: bigint;
  readonly reliabilityDeltaBps: number;
};

export type RouteFailoverInput = {
  readonly priorRecommendation: RouteRecommendation;
  readonly authorizationFingerprint: string;
  readonly context: RouteEligibilityContext;
  readonly graph: PaymentRouteGraph;
  readonly sourceAmount: Money;
  readonly destinationCurrency: string;
  readonly preference: RouteOptimizationPreference;
  readonly unavailablePathId: string;
};

export type RouteFailoverResult =
  | {
      readonly outcome: 'REQUOTE';
      readonly recommendation: RouteRecommendation;
      readonly reauthorizationRequired: boolean;
      readonly reason: string;
    }
  | {
      readonly outcome: 'BLOCKED';
      readonly reason: string;
    }
  | {
      readonly outcome: 'DEFER';
      readonly reason: string;
    };