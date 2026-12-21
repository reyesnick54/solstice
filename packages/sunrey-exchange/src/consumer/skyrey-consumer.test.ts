import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../../../domain/src/time.ts';
import { SKYREY_COIN_SIMULATION_USD_MARKET_ID } from '../ids.ts';
import { ConsumerExchangeEngine } from './engine.ts';
import type { ConsumerAuthorization } from './types.ts';

const NOW = asUtcInstant('2026-06-01T12:00:00.000Z');

function walletAuth(): ConsumerAuthorization {
  return Object.freeze({
    sessionId: 'cses_skyrey',
    sessionAuthenticated: true,
    wallet: Object.freeze({
      walletId: 'wallet_skyrey',
      signedIntentHex: 'signed-skyrey-intent-aabbccddeeff',
      intentDisplay: 'skyrey-testnet-order',
      authorizationKind: 'WALLET_SIGNATURE' as const,
    }),
    origin: 'HUMAN',
    agentMandate: null,
  });
}

describe('consumer SkyRey trading (Kernel-gated)', () => {
  it('allows testnet quote and order for eligible account', () => {
    const engine = new ConsumerExchangeEngine({ now: NOW });
    engine.registerConsumer({ participantId: 'skyrey_trader', skyreyNetwork: 'testnet' });
    engine.creditSkyreyTestCoins({ participantId: 'skyrey_trader', available: 50_000_000n });
    const skyreyAcct = engine.skyreyAccountByParticipant.get('skyrey_trader');
    assert.ok(skyreyAcct);
    engine.skyreyClearing.faucetToCustody(skyreyAcct!, 'SIMULATION_USD', 1_000_000_000n);
    const quote = engine.getConsumerQuote({
      participantId: 'skyrey_trader',
      side: 'SELL',
      quantity: 1_000_000n,
      now: NOW,
      marketId: SKYREY_COIN_SIMULATION_USD_MARKET_ID,
    });
    assert.ok(!('ok' in quote));
    assert.equal(quote.networkState, 'testnet');
    assert.equal(quote.dataState, 'SKYREY_TEST_COIN_TESTNET');
    const order = engine.submitConsumerTrade({
      participantId: 'skyrey_trader',
      now: NOW,
      authorization: walletAuth(),
      request: {
        clientOrderId: 'skyrey_ord_1',
        marketId: SKYREY_COIN_SIMULATION_USD_MARKET_ID,
        flow: 'SELL',
        side: 'SELL',
        orderType: 'LIMIT',
        quantity: 1_000_000n,
        limitPriceUnits: 100n,
        priceProtectionBps: null,
        quoteId: quote.quoteId,
        previewId: null,
      },
    });
    if ('ok' in order) {
      assert.fail(`order rejected: ${order.reason} ${(order.reasonCodes ?? []).join(',')}`);
    }
    assert.equal(order.marketId, SKYREY_COIN_SIMULATION_USD_MARKET_ID);
    const duplicate = engine.submitConsumerTrade({
      participantId: 'skyrey_trader',
      now: NOW,
      authorization: walletAuth(),
      request: {
        clientOrderId: 'skyrey_ord_1',
        marketId: SKYREY_COIN_SIMULATION_USD_MARKET_ID,
        flow: 'SELL',
        side: 'SELL',
        orderType: 'LIMIT',
        quantity: 1_000_000n,
        limitPriceUnits: 100n,
        priceProtectionBps: null,
        quoteId: quote.quoteId,
        previewId: null,
      },
    });
    if ('ok' in duplicate) {
      assert.fail(`duplicate rejected: ${duplicate.reason}`);
    }
    assert.equal(duplicate.orderId, order.orderId);
  });

  it('blocks live profile with skyrey-exchange-live-trading LICENSE_REQUIRED', () => {
    const engine = new ConsumerExchangeEngine({ now: NOW });
    engine.registerConsumer({ participantId: 'skyrey_live', environment: 'PRODUCTION', skyreyNetwork: 'testnet' });
    const quote = engine.getConsumerQuote({
      participantId: 'skyrey_live',
      side: 'BUY',
      quantity: 1n,
      now: NOW,
      marketId: SKYREY_COIN_SIMULATION_USD_MARKET_ID,
    });
    assert.equal((quote as { ok: false; reason: string }).reason, 'skyrey-exchange-live-trading LICENSE_REQUIRED');
  });

  it('portfolio separates available and challenge-held SkyRey test coins', () => {
    const engine = new ConsumerExchangeEngine({ now: NOW });
    engine.registerConsumer({ participantId: 'skyrey_pf', skyreyNetwork: 'testnet' });
    engine.creditSkyreyTestCoins({
      participantId: 'skyrey_pf',
      available: 10_000_000n,
      challengeHeld: 3_000_000n,
    });
    const portfolio = engine.getConsumerPortfolio({
      participantId: 'skyrey_pf',
      authenticated: true,
      now: NOW,
    });
    assert.ok(!('ok' in portfolio));
    assert.ok(portfolio.skyreyHolding);
    assert.equal(portfolio.skyreyHolding!.availableQuantity, 10_000_000n);
    assert.equal(portfolio.skyreyHolding!.challengeHeldQuantity, 3_000_000n);
    assert.equal(portfolio.networkState, 'testnet');
  });
});