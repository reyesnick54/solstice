import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import {
  ALPACA_LIVE_CAPABILITY,
  ALPACA_PAPER_CAPABILITY,
  AlpacaLiveTransport,
  AlpacaPaperTransport,
  HeliosExperimentDesk,
  KRAKEN_LIVE_CAPABILITY,
  krakenCredentialsFromEnv,
  KrakenNonceSource,
  KrakenRestClient,
  KrakenVenueGateway,
  LiveKrakenTransport,
  SimulatedKrakenExchange,
} from './index.ts';

const LIVE_ENV = {
  SUNREY_LIVE_CAPABILITIES: KRAKEN_LIVE_CAPABILITY,
  SUNREY_LIVE_AUTHORIZED_BY: 'Nick, test',
};
const ALPACA_PAPER_ENV = {
  SUNREY_LIVE_CAPABILITIES: ALPACA_PAPER_CAPABILITY,
  SUNREY_LIVE_AUTHORIZED_BY: 'Nick, test',
};
const ALPACA_LIVE_ENV = {
  SUNREY_LIVE_CAPABILITIES: ALPACA_LIVE_CAPABILITY,
  SUNREY_LIVE_AUTHORIZED_BY: 'Nick, test',
};
const SECRET = Buffer.from('helios-live-test-secret').toString('base64');

describe('Alpaca paper/live transports (no network: fetch is injected)', () => {
  it('refuses construction when the capability is off', () => {
    assert.throws(() => new AlpacaPaperTransport({ env: {} }), /not active/);
    assert.throws(() => new AlpacaLiveTransport({ env: {} }), /not active/);
    assert.throws(
      () => new AlpacaPaperTransport({ env: { SUNREY_LIVE_CAPABILITIES: ALPACA_PAPER_CAPABILITY } }),
      /AUTHORIZATION_MARKER_MISSING/,
    );
  });

  it('calls only the declared Alpaca hosts and re-checks capability on send', async () => {
    const paperCalls: string[] = [];
    const paper = new AlpacaPaperTransport({
      env: { ...ALPACA_PAPER_ENV },
      fetchFn: async (url) => {
        paperCalls.push(url);
        return { status: 200, text: async () => '{}' };
      },
    });
    await paper.send({ method: 'GET', path: '/v2/account' });
    assert.deepEqual(paperCalls, ['https://paper-api.alpaca.markets/v2/account']);
    await assert.rejects(paper.send({ method: 'GET', path: '/v1/account' }), /unexpected Alpaca paper path/);

    const liveCalls: string[] = [];
    const live = new AlpacaLiveTransport({
      env: { ...ALPACA_LIVE_ENV },
      fetchFn: async (url) => {
        liveCalls.push(url);
        return { status: 200, text: async () => '{}' };
      },
    });
    await live.send({ method: 'GET', path: '/v2/clock' });
    assert.deepEqual(liveCalls, ['https://api.alpaca.markets/v2/clock']);
  });
});

describe('Live Kraken transport (no network: fetch is injected)', () => {
  it('refuses to exist while the capability is off', () => {
    assert.throws(() => new LiveKrakenTransport({ env: {} }), /not active/);
    assert.throws(
      () => new LiveKrakenTransport({ env: { SUNREY_LIVE_CAPABILITIES: KRAKEN_LIVE_CAPABILITY } }),
      /AUTHORIZATION_MARKER_MISSING/,
    );
  });

  it('calls only api.kraken.com and stops when the capability is switched off', async () => {
    const env: Record<string, string> = { ...LIVE_ENV };
    const calls: string[] = [];
    const transport = new LiveKrakenTransport({
      env,
      fetchFn: async (url) => {
        calls.push(url);
        return { status: 200, text: async () => JSON.stringify({ error: [], result: { unixtime: 1 } }) };
      },
    });
    const response = await transport.send({ method: 'GET', path: '/0/public/Time', query: {}, headers: {}, body: '' });
    assert.equal(response.status, 200);
    assert.deepEqual(calls, ['https://api.kraken.com/0/public/Time']);

    await assert.rejects(
      transport.send({ method: 'GET', path: '/elsewhere', query: {}, headers: {}, body: '' }),
      /unexpected Kraken path/,
    );

    delete env.SUNREY_LIVE_CAPABILITIES;
    await assert.rejects(
      transport.send({ method: 'GET', path: '/0/public/Time', query: {}, headers: {}, body: '' }),
      /not active/,
    );
    assert.equal(calls.length, 1);
  });

  it('maps an aborted request to a timeout', async () => {
    const transport = new LiveKrakenTransport({
      env: LIVE_ENV,
      timeoutMs: 5,
      fetchFn: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    });
    await assert.rejects(
      transport.send({ method: 'GET', path: '/0/public/Time', query: {}, headers: {}, body: '' }),
      (error: Error & { kind?: string }) => error.kind === 'TIMEOUT',
    );
  });

  it('reads credentials from the deployment secrets only when both are present', () => {
    assert.equal(krakenCredentialsFromEnv({}).read(), null);
    assert.equal(krakenCredentialsFromEnv({ SUNREY_KRAKEN_API_KEY: 'k' }).read(), null);
    assert.deepEqual(krakenCredentialsFromEnv({ SUNREY_KRAKEN_API_KEY: 'k', SUNREY_KRAKEN_API_SECRET: 's' }).read(), {
      apiKey: 'k',
      secretBase64: 's',
    });
  });
});

function deskWith(environment: 'SIMULATION' | 'LIVE', env: Record<string, string>) {
  const clock = new FrozenClock(asUtcInstant('2026-12-14T10:00:00.000Z'));
  const exchange = new SimulatedKrakenExchange({ clock });
  exchange.addKey('sim-key', SECRET, ['query_funds', 'create_orders', 'cancel_orders', 'query_orders']);
  exchange.setBalance('ZUSD', '500.0000');
  exchange.setQuote('BTC_USD', '100000.0', '100010.0');
  exchange.setQuote('ETH_USD', '3000.00', '3001.00');
  const client = new KrakenRestClient({
    transport: exchange,
    credentials: { keyLabel: 'sim', read: () => ({ apiKey: 'sim-key', secretBase64: SECRET }) },
    nonces: new KrakenNonceSource(() => BigInt(Date.parse(clock.now()))),
  });
  const desk = new HeliosExperimentDesk({
    experimentId: 'live1',
    gateway: new KrakenVenueGateway({ client, now: () => clock.now() }),
    clock,
    kernelPermits: () => ({ permitted: true, authorityReference: 'auth_live_test' }),
    startingCashMinorUnits: 50_000n,
    mode: 'AUTONOMOUS',
    environment,
    liveCapability: KRAKEN_LIVE_CAPABILITY,
    liveEnv: env,
  });
  return { desk, exchange };
}

describe('LIVE orders through the order lifecycle', () => {
  it('a LIVE desk cannot start while the capability is off', () => {
    assert.throws(() => deskWith('LIVE', {}), /not active/);
  });

  it('a LIVE desk sends LIVE orders, marked as live with financial effect', async () => {
    const { desk, exchange } = deskWith('LIVE', { ...LIVE_ENV });
    await desk.refreshQuotes();
    const result = await desk.propose({
      proposalId: 'live-p1',
      instrumentId: 'BTC_USD',
      side: 'BUY',
      quantityUnits: '20000',
      orderType: 'MARKET',
      rationale: 'test',
    });
    assert.equal(result.status, 'AVAILABLE');
    assert.equal(exchange.acceptedOrders, 1);
    const order = desk.service.store.getOrder(result.orderId as never)!;
    assert.equal(order.environment, 'LIVE');
    assert.equal(order.liveExecution, true);
    assert.equal(order.grantsFinancialEffect, true);
    assert.equal(desk.service.store.getFills(order.orderId)[0]!.simulation, false);
    assert.equal(desk.snapshot().environment, 'LIVE');
  });

  it('switching the capability off mid-run stops the next LIVE order before it reaches the venue', async () => {
    const env: Record<string, string> = { ...LIVE_ENV };
    const { desk, exchange } = deskWith('LIVE', env);
    await desk.refreshQuotes();
    delete env.SUNREY_LIVE_CAPABILITIES;
    const result = await desk.propose({
      proposalId: 'live-p2',
      instrumentId: 'BTC_USD',
      side: 'BUY',
      quantityUnits: '20000',
      orderType: 'MARKET',
      rationale: 'test',
    });
    assert.equal(result.refusal?.code, 'LIVE_CAPABILITY_INACTIVE');
    assert.equal(exchange.requests.get('AddOrder'), undefined);
  });

  it('a simulation desk keeps producing simulation orders', async () => {
    const { desk } = deskWith('SIMULATION', {});
    await desk.refreshQuotes();
    const result = await desk.propose({
      proposalId: 'sim-p1',
      instrumentId: 'BTC_USD',
      side: 'BUY',
      quantityUnits: '20000',
      orderType: 'MARKET',
      rationale: 'test',
    });
    const order = desk.service.store.getOrder(result.orderId as never)!;
    assert.equal(order.environment, 'SIMULATION');
    assert.equal(order.liveExecution, false);
  });
});
