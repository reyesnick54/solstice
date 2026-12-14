import type { Clock } from '@solstice/config';
import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import {
  AlpacaRestClient,
  AlpacaVenueGateway,
  DEFAULT_EXPERIMENT_LIMITS,
  KrakenNonceSource,
  KrakenRestClient,
  KrakenVenueGateway,
  SimulatedAlpacaExchange,
  SimulatedKrakenExchange,
} from '../venue-gateway/index.ts';
import { createRunnerVenueLane } from './lane.ts';
import { createSimulationRunnerCyclePorts } from './simulation.ts';
import { HeliosRunnerService } from './service.ts';
import { InMemoryHeliosRunnerDurableStore } from './store.ts';
import type { HeliosRunnerDurableStore } from './ports.ts';

const SECRET = Buffer.from('helios-simulated-kraken-secret-0123456789').toString('base64');

export function buildSimulationHeliosRunner(input?: {
  readonly clock?: Clock;
  readonly store?: HeliosRunnerDurableStore;
  readonly runnerId?: string;
}): {
  readonly service: HeliosRunnerService;
  readonly alpacaSim: SimulatedAlpacaExchange;
  readonly krakenSim: SimulatedKrakenExchange;
  readonly clock: Clock;
} {
  const clock = input?.clock ?? new FrozenClock(asUtcInstant('2026-12-14T14:30:00.000Z'));
  const store = input?.store ?? new InMemoryHeliosRunnerDurableStore();

  const alpacaSim = new SimulatedAlpacaExchange({ clock, startingCashUsd: '50000' });
  alpacaSim.addKey('sim-alpaca-key');
  alpacaSim.setQuote('SPY_USD', '450.00', '450.02');
  const alpacaClient = new AlpacaRestClient({
    transport: alpacaSim,
    credentials: {
      keyLabel: 'sim',
      read: () => ({ apiKeyId: 'sim-alpaca-key', apiSecret: 'sim-secret' }),
    },
  });
  const alpacaGateway = new AlpacaVenueGateway({
    client: alpacaClient,
    now: () => clock.now(),
    venueId: 'alpaca_paper',
  });

  const krakenSim = new SimulatedKrakenExchange({ clock });
  krakenSim.addKey('sim-key', SECRET, ['query_funds', 'create_orders', 'cancel_orders', 'query_orders']);
  krakenSim.setBalance('ZUSD', '50000.00');
  krakenSim.setQuote('BTC_USD', '100000.0', '100010.0');
  const krakenClient = new KrakenRestClient({
    transport: krakenSim,
    credentials: { keyLabel: 'sim', read: () => ({ apiKey: 'sim-key', secretBase64: SECRET }) },
    nonces: new KrakenNonceSource(() => BigInt(Date.parse(clock.now()))),
  });
  const krakenGateway = new KrakenVenueGateway({ client: krakenClient, now: () => clock.now() });

  const kernelGate = () => ({ permitted: true as const, authorityReference: 'ea_sim_runner' });
  const riskGate = () => ({ permits: true, reason: null });

  const equityLimits = Object.freeze({
    ...DEFAULT_EXPERIMENT_LIMITS,
    allowedInstruments: Object.freeze(['SPY_USD']),
    capitalCapMinorUnits: 50_000_00n,
  });
  const equityLane = createRunnerVenueLane({
    laneId: 'equity',
    gateway: alpacaGateway,
    clock,
    kernelGate,
    startingCashMinorUnits: 50_000_00n,
    limits: equityLimits,
  });
  const cryptoLane = createRunnerVenueLane({
    laneId: 'crypto',
    gateway: krakenGateway,
    clock,
    kernelGate,
    startingCashMinorUnits: 50_000_00n,
    limits: Object.freeze({
      ...DEFAULT_EXPERIMENT_LIMITS,
      capitalCapMinorUnits: 50_000_00n,
    }),
  });

  const cyclePorts = createSimulationRunnerCyclePorts({
    clock,
    equityVenueId: alpacaGateway.venueId,
    cryptoVenueId: krakenGateway.venueId,
  });

  const service = new HeliosRunnerService({
    runnerId: input?.runnerId ?? 'runner_sim_default',
    clock,
    store,
    lanes: [equityLane, cryptoLane],
    cyclePorts,
    kernelGate,
    riskGate,
  });

  return { service, alpacaSim, krakenSim, clock };
}