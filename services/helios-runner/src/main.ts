/**
 * HELIOS production runner worker — long-running investment engine cycles.
 */

import { systemClock } from '@solstice/config';
import {
  assertRunnerVenuePosture,
  buildSimulationHeliosRunner,
  resolveRunnerVenues,
  serveHeliosRunnerHttpRuntime,
} from '@solstice/platform/helios/runner';

const port = Number(process.env.HELIOS_RUNNER_HTTP_PORT ?? '8792');
const runnerId = process.env.HELIOS_RUNNER_ID ?? 'runner_default';
const equityLive = process.env.SUNREY_HELIOS_EQUITY_LIVE === '1';
const cryptoLive = process.env.SUNREY_HELIOS_CRYPTO_LIVE === '1';

assertRunnerVenuePosture({ requestedEquityLive: equityLive, requestedCryptoLive: cryptoLive });
const venues = resolveRunnerVenues();
console.log(
  JSON.stringify({
    event: 'helios_runner_venues_resolved',
    equity: venues.equity,
    crypto: venues.crypto,
  }),
);

const { service } = buildSimulationHeliosRunner({
  clock: systemClock,
  runnerId,
});

const server = await serveHeliosRunnerHttpRuntime({ service, port });

const tickMs = Number(process.env.HELIOS_RUNNER_TICK_MS ?? '60000');
const timer = setInterval(() => {
  void service.runDueCycles().catch((error: unknown) => {
    console.log(
      JSON.stringify({
        event: 'helios_runner_tick_error',
        message: error instanceof Error ? error.message : 'unknown',
      }),
    );
  });
}, tickMs);

function shutdown(): void {
  service.requestGracefulShutdown();
  clearInterval(timer);
  server.close(() => process.exit(0));
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

console.log(
  JSON.stringify({
    event: 'helios_runner_started',
    port,
    runnerId,
    tickMs,
  }),
);