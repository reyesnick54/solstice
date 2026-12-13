import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import {
  DEFAULT_EXPERIMENT_LIMITS,
  decimalToUnits,
  evaluateExperimentOrder,
  HeliosExperimentDesk,
  KRAKEN_INSTRUMENTS,
  krakenClientOrderId,
  KrakenNonceSource,
  krakenPriceString,
  KrakenRestClient,
  KrakenVenueGateway,
  runKrakenReadinessCheck,
  signKrakenRequest,
  SimulatedKrakenExchange,
  unitsToDecimal,
  type ExperimentMode,
  type ExperimentOrderContext,
  type ExperimentRiskLimits,
  type SimPermission,
} from './index.ts';

const SECRET = Buffer.from('helios-simulated-kraken-secret-0123456789').toString('base64');
const TRADE_ONLY: SimPermission[] = ['query_funds', 'create_orders', 'cancel_orders', 'query_orders'];
const kernelAllows = () => ({ permitted: true, authorityReference: 'auth_sim_experiment' });

function setup(options: {
  readonly permissions?: SimPermission[];
  readonly venueUsd?: string;
  readonly mode?: ExperimentMode;
  readonly limits?: ExperimentRiskLimits;
  readonly secret?: string;
} = {}) {
  const clock = new FrozenClock(asUtcInstant('2026-12-14T10:00:00.000Z'));
  const exchange = new SimulatedKrakenExchange({ clock });
  exchange.addKey('sim-key', SECRET, options.permissions ?? TRADE_ONLY);
  exchange.setBalance('ZUSD', options.venueUsd ?? '500.0000');
  exchange.setQuote('BTC_USD', '100000.0', '100010.0');
  exchange.setQuote('ETH_USD', '3000.00', '3001.00');
  const client = new KrakenRestClient({
    transport: exchange,
    credentials: { keyLabel: 'sim', read: () => ({ apiKey: 'sim-key', secretBase64: options.secret ?? SECRET }) },
    nonces: new KrakenNonceSource(() => BigInt(Date.parse(clock.now()))),
  });
  const gateway = new KrakenVenueGateway({ client, now: () => clock.now() });
  const desk = new HeliosExperimentDesk({
    experimentId: 'lab1',
    gateway,
    clock,
    kernelPermits: kernelAllows,
    startingCashMinorUnits: 50_000n,
    mode: options.mode ?? 'AUTONOMOUS',
    ...(options.limits ? { limits: options.limits } : {}),
  });
  return { clock, exchange, gateway, desk };
}

const buy = (id: string, units: string, extra: Partial<{ orderType: 'MARKET' | 'LIMIT'; limitPriceMinorUnits: string; instrumentId: string }> = {}) => ({
  proposalId: id,
  instrumentId: extra.instrumentId ?? 'BTC_USD',
  side: 'BUY' as const,
  quantityUnits: units,
  orderType: extra.orderType ?? ('MARKET' as const),
  ...(extra.limitPriceMinorUnits ? { limitPriceMinorUnits: extra.limitPriceMinorUnits } : {}),
  rationale: 'test',
});
const sell = (id: string, units: string) => ({
  proposalId: id,
  instrumentId: 'BTC_USD',
  side: 'SELL' as const,
  quantityUnits: units,
  orderType: 'MARKET' as const,
  rationale: 'test',
});

describe('Kraken wire format', () => {
  it('reproduces Kraken’s published API-Sign test vector', () => {
    const sign = signKrakenRequest({
      uriPath: '/0/private/AddOrder',
      nonce: '1616492376594',
      postData: 'nonce=1616492376594&ordertype=limit&pair=XBTUSD&price=37500&type=buy&volume=1.25',
      secretBase64: 'kQH5HW/8p1uGOVjbgWA7FunAmGO8lsSUXNsu3eow76sz84Q18fWxnyRzBHCd3pd5nE9qa99HAZtuZuj6F1huXg==',
    });
    assert.equal(sign, '4/dpxb3iT4tp/ZCVEwSnEsLxx0bqyhLpdfOpc6fn7OR8+UClSV5n9E6aSS8MPtnRfp32bAb0nmbRn6H8ndwLUQ==');
  });

  it('converts units and prices exactly, never through floats', () => {
    assert.equal(unitsToDecimal(10_000n, 8), '0.00010000');
    assert.equal(decimalToUnits('0.0001', 8), 10_000n);
    assert.throws(() => decimalToUnits('0.123', 2));
    assert.equal(decimalToUnits('0.121', 2, 'UP'), 13n);
    assert.equal(decimalToUnits('0.125', 2, 'HALF_UP'), 13n);
    assert.equal(krakenPriceString(KRAKEN_INSTRUMENTS.BTC_USD, 10_001_050n), '100010.5');
    assert.equal(krakenPriceString(KRAKEN_INSTRUMENTS.BTC_USD, 10_001_055n), null);
    assert.equal(krakenPriceString(KRAKEN_INSTRUMENTS.ETH_USD, 300_123n), '3001.23');
  });

  it('derives a stable 32-hex client order id per operation', () => {
    const a = krakenClientOrderId('ext_op_1');
    assert.match(a, /^[0-9a-f]{32}$/);
    assert.equal(a, krakenClientOrderId('ext_op_1'));
    assert.notEqual(a, krakenClientOrderId('ext_op_2'));
  });

  it('is refused by the exchange when a nonce is replayed', async () => {
    const { exchange, clock, gateway } = setup();
    assert.ok(!('error' in (await gateway.balances())));
    // A second client starting from the same clock reuses a nonce the key has already seen.
    const replay = new KrakenRestClient({
      transport: exchange,
      credentials: { keyLabel: 'sim', read: () => ({ apiKey: 'sim-key', secretBase64: SECRET }) },
      nonces: new KrakenNonceSource(() => BigInt(Date.parse(clock.now()))),
    });
    const result = await replay.privatePost('Balance');
    assert.equal(result.ok, false);
    assert.equal(result.ok ? null : result.errorClass, 'NONCE');
  });

  it('is refused by the exchange when signed with the wrong secret', async () => {
    const { gateway } = setup({ secret: Buffer.from('wrong-secret').toString('base64') });
    const balances = await gateway.balances();
    assert.ok('error' in balances && balances.error.startsWith('AUTH'));
  });
});

describe('HELIOS order path: propose → policy → Kernel → venue → fill → book', () => {
  it('runs a market buy and sell end to end and the book matches the venue', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();

    const bought = await desk.propose(buy('p1', '20000')); // 0.0002 BTC ≈ $20
    assert.equal(bought.decision.outcome, 'ALLOW');
    assert.equal(bought.status, 'AVAILABLE');
    assert.equal(exchange.acceptedOrders, 1);

    let snap = desk.snapshot();
    assert.equal(snap.positions.length, 1);
    assert.equal(snap.positions[0]!.units, '20000');
    assert.ok(BigInt(snap.feesMinorUnits) > 0n);
    assert.equal(snap.venueCashDriftMinorUnits, '0');

    const sold = await desk.propose(sell('p2', '20000'));
    assert.equal(sold.status, 'AVAILABLE');
    snap = desk.snapshot();
    assert.equal(snap.positions.length, 0);
    assert.ok(BigInt(snap.netResultMinorUnits!) < 0n, 'spread and fees make a round trip cost money');
    assert.equal(snap.venueCashDriftMinorUnits, '0');
    assert.equal(snap.openOrders.length, 0);
    assert.ok(desk.verifyEventLog());
  });

  it('never dispatches the same proposal twice', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();
    await desk.propose(buy('same', '20000'));
    const again = await desk.propose(buy('same', '20000'));
    assert.equal(again.status, 'AVAILABLE');
    assert.equal(exchange.acceptedOrders, 1);
  });

  it('holds orders for a person in approve-each mode', async () => {
    const { desk, exchange } = setup({ mode: 'APPROVE_EACH' });
    await desk.refreshQuotes();
    const proposed = await desk.propose(buy('p1', '20000'));
    assert.equal(proposed.decision.outcome, 'NEEDS_APPROVAL');
    assert.equal(exchange.acceptedOrders, 0);
    assert.equal(desk.snapshot().pendingApprovals.length, 1);

    const approved = await desk.approve(proposed.orderId!, 'nick');
    assert.equal(approved.status, 'AVAILABLE');
    assert.equal(exchange.acceptedOrders, 1);
    assert.equal(desk.snapshot().pendingApprovals.length, 0);
  });

  it('sends nothing in shadow mode', async () => {
    const { desk, exchange } = setup({ mode: 'SHADOW' });
    await desk.refreshQuotes();
    const result = await desk.propose(buy('p1', '20000'));
    assert.equal(result.decision.outcome, 'SHADOW_ONLY');
    assert.equal(exchange.requests.get('AddOrder'), undefined);
  });

  it('a resting limit order fills later and is picked up on sync', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();
    const placed = await desk.propose(buy('lim', '20000', { orderType: 'LIMIT', limitPriceMinorUnits: '9000000' }));
    assert.equal(placed.status, 'ACKNOWLEDGED');
    assert.equal(exchange.openOrderCount(), 1);

    exchange.setQuote('BTC_USD', '89900.0', '89990.0');
    await desk.sync();
    const snap = desk.snapshot();
    assert.equal(snap.openOrders.length, 0);
    assert.equal(snap.positions[0]!.units, '20000');
    assert.equal(snap.venueCashDriftMinorUnits, '0');
  });
});

describe('Ambiguous venue answers', () => {
  it('a timeout after Kraken accepted the order is resolved by lookup, not a resend', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();
    exchange.injectFault('AddOrder', 'TIMEOUT_AFTER_PROCESSING');
    const result = await desk.propose(buy('p1', '20000'));
    assert.equal(result.status, 'AVAILABLE');
    assert.equal(exchange.requests.get('AddOrder'), 1);
    assert.equal(exchange.acceptedOrders, 1);
    assert.equal(desk.snapshot().positions[0]!.units, '20000');
  });

  it('a timeout before Kraken saw the order stays unresolved until the venue confirms absence', async () => {
    const { desk, exchange, clock } = setup();
    await desk.refreshQuotes();
    exchange.injectFault('AddOrder', 'TIMEOUT_BEFORE_PROCESSING');
    const result = await desk.propose(buy('p1', '20000'));
    assert.equal(result.status, 'SUBMITTED');
    assert.equal(desk.snapshot().unresolvedSubmits.length, 1);

    await desk.sync(); // still inside the grace period: no decision yet
    assert.equal(desk.snapshot().openOrders[0]!.status, 'SUBMITTED');

    clock.advanceMs(180_000n);
    await desk.sync();
    assert.equal(desk.snapshot().openOrders.length, 0);
    assert.equal(desk.service.store.getOrder(result.orderId as never)?.status, 'REJECTED');
    assert.equal(exchange.requests.get('AddOrder'), 1, 'never re-sent');
    assert.equal(exchange.acceptedOrders, 0);

    // The reservation was released: the next order can use the cash.
    const next = await desk.propose(buy('p2', '20000'));
    assert.equal(next.status, 'AVAILABLE');
  });

  it('a service error on submit is treated as ambiguous and reconciled', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();
    exchange.injectFault('AddOrder', 'SERVICE_UNAVAILABLE');
    const result = await desk.propose(buy('p1', '20000'));
    assert.equal(result.status, 'SUBMITTED');
    assert.equal(exchange.acceptedOrders, 0);
  });

  it('a rate-limit refusal means not placed and frees the cash at once', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();
    exchange.injectFault('AddOrder', 'RATE_LIMIT');
    const result = await desk.propose(buy('p1', '20000'));
    assert.equal(result.status, 'REJECTED');
    assert.equal(exchange.acceptedOrders, 0);
  });

  it('a venue rejection is recorded and the cash reservation released', async () => {
    const { desk, gateway } = setup({ venueUsd: '10.0000' });
    await desk.refreshQuotes();
    const result = await desk.propose(buy('p1', '20000'));
    assert.equal(result.status, 'REJECTED');
    const order = desk.service.store.getOrder(result.orderId as never)!;
    assert.deepEqual(gateway.lastErrorFor(order.externalOperationId), ['EOrder:Insufficient funds']);
    assert.equal(desk.snapshot().venueCashDriftMinorUnits, '-49000', 'book vs venue mismatch is surfaced');
  });
});

describe('Experiment safety limits', () => {
  it('blocks orders below the venue minimum, too large, or selling what is not held', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();
    assert.deepEqual((await desk.propose(buy('a', '5000'))).decision.reasons, ['BELOW_VENUE_MINIMUM']);
    assert.ok((await desk.propose(buy('b', '200000'))).decision.reasons.includes('ORDER_TOO_LARGE_FOR_EQUITY'));
    assert.deepEqual((await desk.propose(sell('c', '20000'))).decision.reasons, ['SELL_EXCEEDS_HOLDING']);
    assert.equal(exchange.requests.get('AddOrder'), undefined);
  });

  it('allows one open position at a time', async () => {
    const { desk } = setup();
    await desk.refreshQuotes();
    await desk.propose(buy('btc', '20000'));
    const eth = await desk.propose(buy('eth', '1000000', { instrumentId: 'ETH_USD' }));
    assert.deepEqual(eth.decision.reasons, ['MAX_OPEN_POSITIONS']);
  });

  it('blocks trading on a stale quote', async () => {
    const { desk, clock } = setup();
    await desk.refreshQuotes();
    clock.advanceMs(120_000n);
    assert.deepEqual((await desk.propose(buy('p1', '20000'))).decision.reasons, ['QUOTE_STALE']);
  });

  it('stops new buys after the daily loss limit but still lets the position be sold', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();
    await desk.propose(buy('p1', '100000')); // 0.001 BTC ≈ $100
    exchange.setQuote('BTC_USD', '70000.0', '70010.0');
    await desk.sync();
    const blocked = await desk.propose(buy('p2', '20000'));
    assert.ok(blocked.decision.reasons.includes('DAILY_LOSS_LIMIT_HALT'));
    const exit = await desk.propose(sell('p3', '100000'));
    assert.equal(exit.status, 'AVAILABLE');
  });

  it('enforces the hourly order limit', async () => {
    const { desk } = setup({ limits: { ...DEFAULT_EXPERIMENT_LIMITS, maxOrdersPerHour: 2 } });
    await desk.refreshQuotes();
    await desk.propose(buy('p1', '20000'));
    await desk.propose(buy('p2', '20000'));
    assert.deepEqual((await desk.propose(buy('p3', '20000'))).decision.reasons, ['ORDER_RATE_LIMIT']);
  });

  it('refuses when the Kernel port refuses', async () => {
    const clock = new FrozenClock(asUtcInstant('2026-12-14T10:00:00.000Z'));
    const exchange = new SimulatedKrakenExchange({ clock });
    exchange.addKey('sim-key', SECRET, TRADE_ONLY);
    exchange.setBalance('ZUSD', '500.0000');
    exchange.setQuote('BTC_USD', '100000.0', '100010.0');
    exchange.setQuote('ETH_USD', '3000.00', '3001.00');
    const client = new KrakenRestClient({
      transport: exchange,
      credentials: { keyLabel: 'sim', read: () => ({ apiKey: 'sim-key', secretBase64: SECRET }) },
      nonces: new KrakenNonceSource(() => BigInt(Date.parse(clock.now()))),
    });
    const desk = new HeliosExperimentDesk({
      experimentId: 'lab2',
      gateway: new KrakenVenueGateway({ client, now: () => clock.now() }),
      clock,
      kernelPermits: () => ({ permitted: false, authorityReference: null }),
      startingCashMinorUnits: 50_000n,
      mode: 'AUTONOMOUS',
    });
    await desk.refreshQuotes();
    const result = await desk.propose(buy('p1', '20000'));
    assert.equal(result.refusal?.code, 'ENVELOPE_INVALID');
    assert.equal(exchange.requests.get('AddOrder'), undefined);
  });

  it('the kill switch cancels resting orders, blocks new ones, and restarts in shadow', async () => {
    const { desk, exchange } = setup();
    await desk.refreshQuotes();
    await desk.propose(buy('lim', '20000', { orderType: 'LIMIT', limitPriceMinorUnits: '9000000' }));
    assert.equal(exchange.openOrderCount(), 1);

    await desk.engageKillSwitch('nick', 'test');
    assert.equal(exchange.openOrderCount(), 0);
    assert.equal(desk.snapshot().openOrders.length, 0);
    assert.deepEqual((await desk.propose(buy('p2', '20000'))).decision.reasons, ['KILL_SWITCH_ENGAGED']);
    assert.equal(desk.setMode('AUTONOMOUS', 'nick').ok, false);

    desk.releaseKillSwitch('nick', 'test done');
    assert.equal(desk.snapshot().mode, 'SHADOW');
  });

  it('policy: total loss limit halts buys; every refusal reason is reported', () => {
    const ctx: ExperimentOrderContext = {
      mode: 'AUTONOMOUS',
      killSwitchEngaged: true,
      instrumentId: 'DOGE_USD',
      side: 'BUY',
      quantityUnits: 1n,
      orderMinUnits: 10n,
      notionalMinorUnits: 10_000n,
      equityMinorUnits: 39_000n,
      startEquityMinorUnits: 50_000n,
      dayStartEquityMinorUnits: 39_000n,
      availableCashMinorUnits: 39_000n,
      heldUnits: 0n,
      committedSellUnits: 0n,
      otherOpenPositions: 0,
      ordersInLastHour: 0,
      quoteAgeMs: 1_000,
      approved: false,
    };
    const decision = evaluateExperimentOrder(DEFAULT_EXPERIMENT_LIMITS, ctx);
    assert.equal(decision.outcome, 'BLOCK');
    for (const reason of ['KILL_SWITCH_ENGAGED', 'INSTRUMENT_NOT_ALLOWED', 'BELOW_VENUE_MINIMUM', 'TOTAL_LOSS_LIMIT_HALT', 'ORDER_TOO_LARGE_FOR_EQUITY']) {
      assert.ok(decision.reasons.includes(reason), reason);
    }
  });
});

describe('Kraken readiness check', () => {
  it('passes for a funded trade-only key', async () => {
    const { gateway, clock } = setup();
    const report = await runKrakenReadinessCheck({ gateway, limits: DEFAULT_EXPERIMENT_LIMITS, clock });
    const failed = report.checks.filter((c) => c.status === 'FAIL');
    assert.deepEqual(failed, []);
    assert.equal(report.ready, true);
    assert.equal(report.checks.find((c) => c.id === 'withdrawals_disabled')?.status, 'PASS');
    assert.equal(report.checks.find((c) => c.id === 'trading_enabled')?.status, 'PASS');
  });

  it('fails when the key can withdraw', async () => {
    const { gateway, clock } = setup({ permissions: [...TRADE_ONLY, 'withdraw'] });
    const report = await runKrakenReadinessCheck({ gateway, limits: DEFAULT_EXPERIMENT_LIMITS, clock });
    assert.equal(report.ready, false);
    assert.equal(report.checks.find((c) => c.id === 'withdrawals_disabled')?.status, 'FAIL');
  });

  it('fails when the key cannot trade', async () => {
    const { gateway, clock } = setup({ permissions: ['query_funds', 'query_orders'] });
    const report = await runKrakenReadinessCheck({ gateway, limits: DEFAULT_EXPERIMENT_LIMITS, clock });
    assert.equal(report.checks.find((c) => c.id === 'trading_enabled')?.status, 'FAIL');
  });

  it('fails when Kraken’s pair rules differ from the adapter’s', async () => {
    const { gateway, clock, exchange } = setup();
    exchange.overridePairMeta('XXBTZUSD', { ordermin: '0.001' });
    const report = await runKrakenReadinessCheck({ gateway, limits: DEFAULT_EXPERIMENT_LIMITS, clock });
    assert.equal(report.checks.find((c) => c.id === 'pair_metadata_BTC_USD')?.status, 'FAIL');
  });

  it('fails when the account holds more than the experiment cap', async () => {
    const { gateway, clock } = setup({ venueUsd: '1000.0000' });
    const report = await runKrakenReadinessCheck({ gateway, limits: DEFAULT_EXPERIMENT_LIMITS, clock });
    assert.equal(report.checks.find((c) => c.id === 'capital_within_cap')?.status, 'FAIL');
  });
});
