import type { UtcInstant } from '../../../domain/src/time.ts';
import { asInstrumentId, resolveAlphaMarketRef, type ExchangeMarketId } from '../ids.ts';
import { clearAuction, openAuction } from '../auction.ts';
import type { AuctionBook } from '../types-universal.ts';
import { executionMethodSupported, assertApprovedNativeMarket } from './markets.ts';

export type NativeBatchAuctionState = {
  readonly marketId: ExchangeMarketId;
  readonly auctionId: string;
  readonly phase: 'OPEN' | 'CLEARING' | 'CLEARED';
  readonly openedAt: UtcInstant;
  readonly uniformClearing: true;
};

export function openNativeBatchAuction(input: {
  readonly marketId: ExchangeMarketId;
  readonly auctionId: string;
  readonly at: UtcInstant;
}): { readonly state: NativeBatchAuctionState; readonly book: AuctionBook } {
  const config = assertApprovedNativeMarket(input.marketId);
  if (!executionMethodSupported(config, 'PERIODIC_BATCH_AUCTION')) {
    throw new TypeError('market does not support batch auction');
  }
  const alpha = resolveAlphaMarketRef(input.marketId);
  const instrumentId = asInstrumentId(alpha?.instrument ?? `instrument:${input.marketId}`);
  const book = openAuction({
    auctionId: input.auctionId,
    marketId: input.marketId,
    instrumentId,
    openHeight: 1n,
    closeHeight: 100n,
    clearingMethod: 'UNIFORM_PRICE',
  });
  return {
    state: Object.freeze({
      marketId: input.marketId,
      auctionId: input.auctionId,
      phase: 'OPEN',
      openedAt: input.at,
      uniformClearing: true,
    }),
    book,
  };
}

export function clearNativeBatchAuction(book: AuctionBook) {
  return clearAuction(book, 'UNIFORM_PRICE');
}