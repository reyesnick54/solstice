import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { AssetQuantity, Money } from '@solstice/money';
import {
  asExchangeAccountId,
  asExchangeMarketId,
  asOrderId,
  asTradeId,
  newExecutionId,
  SKRC_USD_ALPHA_MARKET_ID,
  type MarketDataSequence,
} from '../ids.ts';
import { exchangePrice, quoteForQuantity } from '../price.ts';
import type { DigitalOrder, ImmutableTrade } from '../types.ts';
import { validateMarketDataEventEnvelope } from '../market-data/canonical-events.ts';
import { SkyreyMarketDataPublisher } from './publisher.ts';

const NOW = asUtcInstant('2026-12-21T12:00:00.000Z');

function skyreyCoins(units: bigint): AssetQuantity {
  return AssetQuantity.fromScaledUnits(units, 'SKYREY_COIN');
}

function usdPerSkyrey(priceUnits: bigint) {
  return exchangePrice({
    baseAssetId: 'SKYREY_COIN',
    quoteAssetId: 'USD',
    quoteKind: 'FIAT_MONEY',
    priceUnits,
    basePrecision: 6,
  });
}

function sampleTrade(priceUnits: bigint, qty: bigint): ImmutableTrade {
  const price = usdPerSkyrey(priceUnits);
  const quantity = skyreyCoins(qty);
  const quoteMinor = quoteForQuantity(price, quantity);
  return Object.freeze({
    tradeId: asTradeId('xtrd_skyrey_1'),
    executionId: newExecutionId(),
    marketId: SKRC_USD_ALPHA_MARKET_ID,
    makerOrderId: asOrderId('xord_m1'),
    takerOrderId: asOrderId('xord_t1'),
    quantity,
    price,
    quoteAmount: Money.fromMinorUnits(quoteMinor, 'USD'),
    makerFee: Money.fromMinorUnits(0n, 'USD'),
    takerFee: Money.fromMinorUnits(0n, 'USD'),
    feeScheduleId: 'fees:simulation-v1' as ImmutableTrade['feeScheduleId'],
    matchedAt: NOW,
    sequence: 1 as MarketDataSequence,
  }) as ImmutableTrade;
}

function restingAsk(priceUnits: bigint, qty: bigint): DigitalOrder {
  return Object.freeze({
    orderId: asOrderId('xord_ask1'),
    version: 1 as DigitalOrder['version'],
    exchangeAccountId: asExchangeAccountId('xacct_mm'),
    beneficialParticipantId: 'mm_1',
    marketId: SKRC_USD_ALPHA_MARKET_ID,
    family: 'DIGITAL_ASSET',
    side: 'SELL',
    orderType: 'LIMIT',
    quantity: skyreyCoins(qty),
    remaining: skyreyCoins(qty),
    limitPrice: usdPerSkyrey(priceUnits),
    createdAt: NOW,
    timeInForce: 'GTC',
    status: 'OPEN',
    clientIdempotencyKey: 'ask1',
    authorizationRef: null,
    holdId: null,
    coinHoldId: null,
    sourceAccountId: 'custody_mm',
    sequence: 1,
  }) as DigitalOrder;
}

describe('SkyRey market data — Wave 3', () => {
  it('feeds match the matching engine trade print', () => {
    const publisher = new SkyreyMarketDataPublisher();
    const trade = sampleTrade(200n, 1_000_000n);
    const published = publisher.publishMatch({
      trade,
      orders: [restingAsk(200n, 10_000_000n)],
      now: NOW,
    });
    assert.equal(published.trade.tradeId, trade.tradeId);
    assert.equal(published.trade.price.priceUnits, 200n);
    assert.equal(published.canonicalTradeEvent.price, '200');
    assert.equal(published.canonicalTradeEvent.quantity, '1000000');
    assert.equal(published.snapshot.lastTradePrice, 200n);
    assert.deepEqual(validateMarketDataEventEnvelope(published.canonicalTradeEvent), []);
    assert.deepEqual(validateMarketDataEventEnvelope(published.canonicalBookSnapshot), []);
    assert.equal('civicScore' in published, false);
    assert.equal('measure' in (published.trade as object), false);
  });

  it('resolves simulation market ids', () => {
    const publisher = new SkyreyMarketDataPublisher();
    const trade = sampleTrade(200n, 1_000_000n);
    const published = publisher.publishMatch({
      trade: { ...trade, marketId: asExchangeMarketId('market:skyrey-coin-usd-simulation') },
      orders: [],
      now: NOW,
    });
    assert.equal(published.marketId, SKRC_USD_ALPHA_MARKET_ID);
  });
});