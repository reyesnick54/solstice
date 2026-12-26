import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { installTestCapabilityActivationForEnv } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import { asHeliosOperationId, asHeliosOrderId } from '../order-lifecycle/ids.ts';
import {
  ALPACA_PAPER_LIVE_CAPABILITY,
  alpacaClientOrderId,
  AlpacaRestClient,
  AlpacaVenueGateway,
  alpacaCredentialsFromEnv,
  alpacaVenueDeskBinding,
  HeliosExperimentDesk,
  LiveAlpacaTransport,
  runAlpacaReadinessCheck,
  SimulatedAlpacaExchange,
  type ExperimentRiskLimits,
} from './index.ts';
import type { ProviderSubmitRequest } from '../order-lifecycle/provider-port.ts';

const LIVE_ENV = {
  SUNREY_LIVE_CAPABILITIES: ALPACA_PAPER_LIVE_CAPABILITY,
  SUNREY_LIVE_AUTHORIZED_BY: 'Nick, test',
};

const ALPACA_LIMITS: ExperimentRiskLimits = {
  allowedInstruments: ['SPY_USD', 'BTC_USD'],
  maxOrderBpsOfEquity: 2_500,
  maxOpenPositions: 1,
  dailyLossLimitBps: 500,
  totalLossLimitBps: 2_000,
  maxOrdersPerHour: 10,
  maxQuoteAgeMs: 60_000,
  capitalCapMinorUnits: 50_000n,
  feeReserveBps: 100,
};

function setup() {
  const clock = new FrozenClock(asUtcInstant('2026-12-14T10:00:00.000Z'));
  const exchange = new SimulatedAlpacaExchange({ clock, startingCashUsd: '500' });
  exchange.addKey('sim-key');
  exchange.setQuote('SPY_USD', '499.00', '500.00');
  exchange.setQuote('BTC_USD', '100000.0', '100010.0');
  const client = new AlpacaRestClient({
    transport: exchange,
    credentials: { keyLabel: 'sim', read: () => ({ apiKeyId: 'sim-key', apiSecret: 'sim-secret' }) },
  });
  const gateway = new AlpacaVenueGateway({ client, now: () => clock.now(), venueId: 'alpaca_paper' });
  const desk = new HeliosExperimentDesk({
    experimentId: 'alpaca-lab',
    gateway,
    venueBinding: alpacaVenueDeskBinding(gateway),
    clock,
    kernelPermits: () => ({ permitted: true, authorityReference: 'auth_sim' }),
    startingCashMinorUnits: 50_000n,
    limits: ALPACA_LIMITS,
    mode: 'AUTONOMOUS',
  });
  return { clock, exchange, gateway, desk };
}

const buySpy = (id: string, units = '2000') => ({
  proposalId: id,
  instrumentId: 'SPY_USD' as const,
  side: 'BUY' as const,
  quantityUnits: units,
  orderType: 'MARKET' as const,
  rationale: 'test',
});

function alpacaSubmit(overrides: Partial<ProviderSubmitRequest> & { readonly externalOperationId: string }): ProviderSubmitRequest {
  return {
    externalOperationId: overrides.externalOperationId,
    operationId: overrides.operationId ?? asHeliosOperationId('op_test'),
    orderId: overrides.orderId ?? asHeliosOrderId('ord_test'),
    instrumentId: overrides.instrumentId ?? 'SPY_USD',
    side: overrides.side ?? 'BUY',
    quantityUnits: overrides.quantityUnits ?? '2000',
    orderType: overrides.orderType ?? 'MARKET',
    limitPriceMinorUnits: overrides.limitPriceMinorUnits ?? null,
    currency: overrides.currency ?? 'USD',
    timeInForce: overrides.timeInForce ?? 'IOC',
  };
}

describe('Alpaca adapter (simulator)', () => {
  it('derives a stable client_order_id per operation', () => {
    const a = alpacaClientOrderId('ext_op_1');
    assert.match(a, /^[0-9a-f]{32}$/);
    assert.equal(a, alpacaClientOrderId('ext_op_1'));
  });

  it('places and fills a market buy', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();
    const result = await desk.propose(buySpy('p1')); // 0.2 SPY ≈ $100
    assert.equal(result.decision.outcome, 'ALLOW');
    assert.equal(result.status, 'AVAILABLE');
    assert.equal(exchange.acceptedOrders, 1);
    assert.equal(desk.snapshot().positions[0]!.units, '2000');
  });

  it('attributes simulator taker fees on fills so venue cash reconciles', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();
    await desk.propose(buySpy('fee-sync', '2000'));
    await desk.sync();
    const snap = desk.snapshot();
    assert.ok(BigInt(snap.feesMinorUnits) > 0n);
    assert.equal(snap.venueCashDriftMinorUnits, '0');
    assert.equal(exchange.acceptedOrders, 1);
  });

  it('reports a partial fill from the venue', async () => {
    const { gateway, exchange } = setup();
    exchange.markPartialFillNext(alpacaClientOrderId('partial-op'));
    await gateway.quote('SPY_USD');
    const submit = await gateway.submit(alpacaSubmit({ externalOperationId: 'partial-op', quantityUnits: '4000' }));
    assert.equal(submit.outcome, 'ACKNOWLEDGED');
    const snap = await gateway.queryByOperation('partial-op');
    assert.equal(snap.kind, 'FOUND');
    if (snap.kind === 'FOUND') assert.equal(snap.status, 'PARTIAL_FILL');
  });

  it('cancels a resting limit order via the gateway', async () => {
    const { gateway, exchange } = setup();
    await gateway.quote('SPY_USD');
    const placed = await gateway.submit(
      alpacaSubmit({
        externalOperationId: 'limit-op',
        quantityUnits: '2000',
        orderType: 'LIMIT',
        timeInForce: 'GTC',
        limitPriceMinorUnits: '40000',
      }),
    );
    assert.equal(placed.outcome, 'ACKNOWLEDGED');
    assert.equal(exchange.openOrderCount(), 1);
    const canceled = await gateway.cancel('limit-op');
    assert.equal(canceled.outcome, 'CANCEL_ACKNOWLEDGED');
    assert.equal(exchange.openOrderCount(), 0);
  });

  it('rejects insufficient buying power', async () => {
    const { gateway, exchange } = setup();
    exchange.setCash('10');
    await gateway.quote('SPY_USD');
    const rejected = await gateway.submit(alpacaSubmit({ externalOperationId: 'rej-op', quantityUnits: '200000' }));
    assert.equal(rejected.outcome, 'REJECTED');
  });

  it('resolves ambiguous submit by lookup without resending', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();
    exchange.injectFault('orders', 'TIMEOUT_AFTER_PROCESSING');
    const result = await desk.propose(buySpy('ambig'));
    assert.equal(result.status, 'AVAILABLE');
    assert.equal(exchange.requests.get('orders'), 1);
    assert.equal(exchange.acceptedOrders, 1);
  });

  it('treats duplicate client_order_id as already sent', async () => {
    const { gateway, exchange } = setup();
    await gateway.quote('SPY_USD');
    const req = alpacaSubmit({ externalOperationId: 'dup-op', quantityUnits: '2000' });
    assert.equal((await gateway.submit(req)).outcome, 'ACKNOWLEDGED');
    assert.equal((await gateway.submit(req)).outcome, 'ACKNOWLEDGED');
    assert.equal(exchange.requests.get('orders'), 2);
  });

  it('readiness passes for a funded trade-enabled key', async () => {
    const { gateway, clock } = setup();
    const report = await runAlpacaReadinessCheck({ gateway, limits: ALPACA_LIMITS, clock });
    assert.equal(report.ready, true);
    assert.equal(report.checks.find((c) => c.id === 'trading_enabled')?.status, 'PASS');
  });
});

describe('Live Alpaca transport (no network)', () => {
  it('refuses to start when the capability is inactive', () => {
    assert.throws(
      () => new LiveAlpacaTransport({ capabilityId: ALPACA_PAPER_LIVE_CAPABILITY, env: {} }),
      /not active/,
    );
  });

  describe('with P11.7 ACTIVE activation record', () => {
    let restoreActivation = () => {};
    before(() => {
      ({ restore: restoreActivation } = installTestCapabilityActivationForEnv(LIVE_ENV));
    });
    after(() => {
      restoreActivation();
    });

  it('paper transport uses paper-api only', async () => {
    const calls: string[] = [];
    const transport = new LiveAlpacaTransport({
      capabilityId: ALPACA_PAPER_LIVE_CAPABILITY,
      env: LIVE_ENV,
      fetchFn: async (url) => {
        calls.push(url);
        return { status: 200, text: async () => JSON.stringify({ status: 'ACTIVE', cash: '1' }) };
      },
    });
    assert.equal(transport.tradingBaseUrl(), 'https://paper-api.alpaca.markets');
    await transport.send({
      method: 'GET',
      path: '/v2/account',
      query: {},
      headers: {},
      body: '',
      host: 'trading',
    });
    assert.ok(calls[0]!.startsWith('https://paper-api.alpaca.markets/'));
    assert.notEqual(transport.tradingBaseUrl(), 'https://api.alpaca.markets');
  });

  it('reads credentials from environment only when both are set', () => {
    assert.equal(alpacaCredentialsFromEnv({}).read(), null);
    assert.deepEqual(
      alpacaCredentialsFromEnv({ SUNREY_ALPACA_API_KEY_ID: 'k', SUNREY_ALPACA_API_SECRET: 's' }).read(),
      { apiKeyId: 'k', apiSecret: 's' },
    );
  });
  });
});