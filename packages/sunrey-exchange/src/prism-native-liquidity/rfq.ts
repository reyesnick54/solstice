import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import type { ExchangeAccountId, ExchangeMarketId } from '../ids.ts';
import { executionMethodSupported, assertApprovedNativeMarket } from './markets.ts';
import type { LiquidityProviderRegistry } from './registry.ts';
import { verifyLiquidityFunding } from './funding.ts';
import type { InstitutionalNativeRfq, InstitutionalNativeRfqQuote, LiquidityReservation } from './types.ts';

function id(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, '')}`;
}

export function openInstitutionalNativeRfq(input: {
  readonly marketId: ExchangeMarketId;
  readonly requesterAccountId: ExchangeAccountId;
  readonly side: 'BUY' | 'SELL';
  readonly quantity: bigint;
  readonly at: UtcInstant;
  readonly ttlMs?: number;
}): InstitutionalNativeRfq {
  const config = assertApprovedNativeMarket(input.marketId);
  if (!executionMethodSupported(config, 'INSTITUTIONAL_RFQ')) {
    throw new TypeError('market does not support institutional RFQ');
  }
  if (input.quantity < config.minimumOrderSize || input.quantity > config.maximumOrderSize) {
    throw new TypeError('quantity outside market bounds');
  }
  const expiresAt = new Date(Date.parse(input.at) + (input.ttlMs ?? 300_000)).toISOString() as UtcInstant;
  return Object.freeze({
    rfqId: id('nrfq'),
    marketId: input.marketId,
    requesterAccountId: input.requesterAccountId,
    side: input.side,
    quantity: input.quantity,
    state: 'OPEN',
    createdAt: input.at,
    expiresAt,
  });
}

export function submitInstitutionalRfqQuote(input: {
  readonly rfq: InstitutionalNativeRfq;
  readonly registry: LiquidityProviderRegistry;
  readonly providerId: string;
  readonly executablePriceUnits: bigint;
  readonly availableQuantity: bigint;
  readonly fundingRef: string;
  readonly verifiedInventoryMinor: bigint;
  readonly at: UtcInstant;
}): InstitutionalNativeRfqQuote {
  if (input.rfq.state !== 'OPEN' && input.rfq.state !== 'QUOTED') {
    throw new TypeError('RFQ not accepting quotes');
  }
  if (Date.parse(input.at) >= Date.parse(input.rfq.expiresAt)) {
    throw new TypeError('RFQ expired');
  }
  const provider = input.registry.requireProvider(input.providerId);
  if (!provider.authorizedMarkets.includes(input.rfq.marketId)) {
    throw new TypeError('provider not authorized for market');
  }
  if (input.availableQuantity < input.rfq.quantity) {
    throw new TypeError('insufficient executable quantity');
  }
  const funding = verifyLiquidityFunding({
    providerId: input.providerId,
    fundingRef: input.fundingRef,
    commitmentQuantity: input.availableQuantity,
    verifiedInventoryMinor: input.verifiedInventoryMinor,
    at: input.at,
  });
  if (!funding.ok) {
    throw new TypeError(funding.reason);
  }
  const ttl = new Date(Date.parse(input.at) + 60_000).toISOString() as UtcInstant;
  return Object.freeze({
    quoteId: id('nrqq'),
    rfqId: input.rfq.rfqId,
    providerId: input.providerId,
    executablePriceUnits: input.executablePriceUnits,
    availableQuantity: input.availableQuantity,
    expiresAt: ttl,
    fundingVerified: true,
    liquidityReservationId: null,
  });
}

export function reserveRfqLiquidity(input: {
  readonly quote: InstitutionalNativeRfqQuote;
  readonly marketId: ExchangeMarketId;
  readonly at: UtcInstant;
}): LiquidityReservation {
  if (!input.quote.fundingVerified) {
    throw new TypeError('quote not funding verified');
  }
  return Object.freeze({
    reservationId: id('nliq_res'),
    marketId: input.marketId,
    providerId: input.quote.providerId,
    quantity: input.quote.availableQuantity,
    priceUnits: input.quote.executablePriceUnits,
    fundingRef: `rfq_quote_${input.quote.quoteId}`,
    expiresAt: input.quote.expiresAt,
    bucket: 'MARKET_MAKER_INVENTORY',
  });
}

export function authorizeRfqExecution(rfq: InstitutionalNativeRfq): InstitutionalNativeRfq {
  if (rfq.state !== 'QUOTED' && rfq.state !== 'RESERVED') {
    throw new TypeError('RFQ not ready for authorization');
  }
  return Object.freeze({ ...rfq, state: 'AUTHORIZED' });
}