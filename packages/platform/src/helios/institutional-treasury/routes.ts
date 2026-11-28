import type { UtcInstant } from '../../../../domain/src/time.ts';
import { ROUTE_PRICE_CLASSIFICATIONS } from './taxonomy.ts';
import type { SettlementRouteQuote } from './types.ts';

const STALE_MS = 15n * 60n * 1000n;

export type ProviderRouteInput = {
  readonly routeId: string;
  readonly providerId: string;
  readonly rail: string;
  readonly sourceCurrency: string;
  readonly destinationCurrency: string;
  readonly feeMinor: bigint | null;
  readonly fxSpreadBps: number | null;
  readonly settlementLatencyMs: bigint;
  readonly evidenceRef: string | null;
  readonly quotedAt: UtcInstant | null;
  readonly maxTransferMinor: bigint | null;
  readonly now: UtcInstant;
};

export function classifyProviderRoute(input: ProviderRouteInput): SettlementRouteQuote {
  const missingPrice = input.feeMinor === null || input.fxSpreadBps === null;
  const stale =
    input.quotedAt === null ||
    BigInt(Math.max(0, Date.parse(input.now) - Date.parse(input.quotedAt))) > STALE_MS;

  let priceClassification: SettlementRouteQuote['priceClassification'];
  if (missingPrice) {
    priceClassification = ROUTE_PRICE_CLASSIFICATIONS.UNAVAILABLE;
  } else if (stale) {
    priceClassification = ROUTE_PRICE_CLASSIFICATIONS.INDICATIVE;
  } else {
    priceClassification = ROUTE_PRICE_CLASSIFICATIONS.EXECUTABLE;
  }

  return Object.freeze({
    routeId: input.routeId,
    providerId: input.providerId,
    rail: input.rail,
    sourceCurrency: input.sourceCurrency,
    destinationCurrency: input.destinationCurrency,
    feeMinor: input.feeMinor ?? 0n,
    fxSpreadBps: input.fxSpreadBps ?? 0,
    settlementLatencyMs: input.settlementLatencyMs,
    priceClassification,
    evidenceRef: input.evidenceRef,
    quotedAt: input.quotedAt,
    maxTransferMinor: input.maxTransferMinor,
  });
}

export function compareSettlementRoutes(routes: readonly SettlementRouteQuote[]): readonly SettlementRouteQuote[] {
  return Object.freeze(
    [...routes].sort((a, b) => {
      const rank = (row: SettlementRouteQuote) =>
        row.priceClassification === ROUTE_PRICE_CLASSIFICATIONS.EXECUTABLE
          ? 0
          : row.priceClassification === ROUTE_PRICE_CLASSIFICATIONS.INDICATIVE
            ? 1
            : 2;
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      if (a.feeMinor !== b.feeMinor) return a.feeMinor < b.feeMinor ? -1 : 1;
      return Number(a.settlementLatencyMs - b.settlementLatencyMs);
    }),
  );
}