import type { UtcInstant } from '../../../domain/src/time.ts';
import type { Money } from '../../../money/src/money.ts';
import type {
  EligibleExecutablePriceSource,
  LiquiditySource,
  QuoteClassification,
  ReservationLifecycleState,
} from './taxonomy.ts';

export type FeeLine = {
  readonly feeCode: string;
  readonly amountMinor: bigint;
  readonly currency: string;
  readonly assetId: string | null;
};

export type ExecutableEconomicQuote = {
  readonly quoteId: string;
  readonly quoteIssuer: string;
  readonly authorizedPrincipal: string | null;
  readonly marketId: string;
  readonly sourceAsset: string;
  readonly destinationAsset: string;
  readonly sourceAmountMinor: bigint;
  readonly destinationAmountMinor: bigint;
  readonly unitPriceUnits: bigint;
  readonly feeBreakdown: readonly FeeLine[];
  readonly fxRateNumerator: bigint | null;
  readonly fxRateDenominator: bigint | null;
  readonly maxPermittedSlippageBps: bigint;
  readonly liquiditySource: LiquiditySource;
  readonly priceSource: EligibleExecutablePriceSource;
  readonly availableExecutableQuantity: bigint;
  readonly classification: QuoteClassification;
  readonly settlementConditions: string;
  readonly evidenceReference: string;
  readonly providerBindingDigest: string;
  readonly marketDataSequence: bigint | null;
  readonly marketDataObservedAt: UtcInstant | null;
  readonly createdAt: UtcInstant;
  readonly expiresAt: UtcInstant;
  readonly guaranteedExecution: boolean;
  readonly indicative: boolean;
};

export type LiquidityReservation = {
  readonly reservationId: string;
  readonly quoteId: string;
  readonly settlementCapsuleRef: string | null;
  readonly authorizedPrincipal: string;
  readonly assetOrCurrency: string;
  readonly reservedQuantityMinor: bigint;
  readonly reservationAuthority: string;
  readonly liquiditySource: LiquiditySource;
  readonly externalProviderRef: string | null;
  readonly lifecycle: ReservationLifecycleState;
  readonly consumedQuantityMinor: bigint;
  readonly creationTimestamp: UtcInstant;
  readonly expirationTimestamp: UtcInstant;
  readonly releaseConditions: string;
  readonly idempotencyKey: string;
  readonly uncertainExternalCommit: boolean;
};

export type ExecutionProtectionPolicy = {
  readonly minimumReceivedMinor: bigint | null;
  readonly maximumTotalCostMinor: bigint | null;
  readonly maximumSlippageBps: bigint | null;
  readonly partialFillAllowed: boolean;
  readonly timeInForce: 'IOC' | 'FOK' | 'GTC' | null;
};

export type QuoteComputationRequest = {
  readonly quoteId: string;
  readonly marketId: string;
  readonly side: 'BUY' | 'SELL';
  readonly sourceAsset: string;
  readonly destinationAsset: string;
  readonly requestedQuantityScaled: bigint;
  readonly principalId: string | null;
  readonly protections: ExecutionProtectionPolicy;
  readonly reserveLiquidity: boolean;
  readonly settlementCapsuleRef: string | null;
  readonly reservationAuthority: string;
  readonly idempotencyKey: string;
  readonly issuer: string;
  readonly liquiditySource: LiquiditySource;
  readonly priceSource: EligibleExecutablePriceSource;
  readonly quoteTtlMs: number;
  readonly maxPermittedSlippageBps: bigint;
  readonly takerFeeBps: bigint;
  readonly fxRate: { readonly numerator: bigint; readonly denominator: bigint } | null;
};

export type MarketDataReference = {
  readonly sequence: bigint;
  readonly observedAt: UtcInstant;
  readonly sourceId: string;
  readonly bindingDigest: string;
};

export type CapsuleQuoteValidity = {
  readonly valid: boolean;
  readonly reasons: readonly string[];
  readonly quoteCommitmentDigest: string | null;
  readonly reservationCommitmentDigest: string | null;
};

export type RepriceDecision = {
  readonly required: boolean;
  readonly priorQuoteId: string | null;
  readonly newQuote: ExecutableEconomicQuote | null;
  readonly reasons: readonly string[];
};

export function freezeQuote(quote: ExecutableEconomicQuote): ExecutableEconomicQuote {
  if (quote.indicative && quote.guaranteedExecution) {
    throw new Error('indicative quote cannot guarantee execution');
  }
  if (quote.guaranteedExecution && quote.classification === 'INDICATIVE') {
    throw new Error('INDICATIVE classification cannot guarantee execution');
  }
  return Object.freeze({ ...quote, feeBreakdown: Object.freeze([...quote.feeBreakdown]) });
}

export function freezeReservation(row: LiquidityReservation): LiquidityReservation {
  if (row.reservedQuantityMinor <= 0n) {
    throw new Error('reserved quantity must be positive');
  }
  if (row.consumedQuantityMinor > row.reservedQuantityMinor) {
    throw new Error('consumed quantity exceeds reservation');
  }
  return Object.freeze({ ...row });
}

export function moneyMinor(m: Money): bigint {
  return m.toMinorUnits();
}