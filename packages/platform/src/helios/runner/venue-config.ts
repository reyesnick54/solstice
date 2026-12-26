import { assertLiveCapabilityActive, isLiveCapabilityActive, type LiveCapabilityEnv } from '@solstice/config';

import { ALPACA_LIVE_CAPABILITY } from '../venue-gateway/alpaca/live-transport.ts';
import { KRAKEN_LIVE_CAPABILITY } from '../venue-gateway/kraken/live-transport.ts';
import type { HeliosRunnerVenueMode } from './taxonomy.ts';

export type ResolvedRunnerVenue = {
  readonly venueId: string;
  readonly mode: HeliosRunnerVenueMode;
  readonly liveCapability: string | null;
};

export function resolveRunnerVenues(env: LiveCapabilityEnv = process.env): {
  readonly equity: ResolvedRunnerVenue;
  readonly crypto: ResolvedRunnerVenue;
} {
  const equityLive = isLiveCapabilityActive(ALPACA_LIVE_CAPABILITY, env);
  const cryptoLive = isLiveCapabilityActive(KRAKEN_LIVE_CAPABILITY, env);
  return Object.freeze({
    equity: Object.freeze({
      venueId: equityLive ? 'alpaca_live' : 'alpaca_paper',
      mode: equityLive ? 'LIVE' : 'PAPER',
      liveCapability: equityLive ? ALPACA_LIVE_CAPABILITY : null,
    }),
    crypto: Object.freeze({
      venueId: cryptoLive ? 'kraken_spot' : 'kraken_spot',
      mode: cryptoLive ? 'LIVE' : 'PAPER',
      liveCapability: cryptoLive ? KRAKEN_LIVE_CAPABILITY : null,
    }),
  });
}

/** Refuses to start the runner when env requests a live venue without an active capability. */
export function assertRunnerVenuePosture(input: {
  readonly requestedEquityLive: boolean;
  readonly requestedCryptoLive: boolean;
  readonly env?: LiveCapabilityEnv;
}): void {
  const env = input.env ?? process.env;
  if (input.requestedEquityLive) {
    assertLiveCapabilityActive(ALPACA_LIVE_CAPABILITY, env);
  }
  if (input.requestedCryptoLive) {
    assertLiveCapabilityActive(KRAKEN_LIVE_CAPABILITY, env);
  }
}
/** Default and floor for the runner's cycle interval. */
export const RUNNER_DEFAULT_TICK_MS = 60_000;
export const RUNNER_MIN_TICK_MS = 1_000;
export const RUNNER_DEFAULT_ID = 'runner_default';

export type RunnerProcessConfig = Readonly<{
  readonly runnerId: string;
  readonly tickMs: number;
  readonly port: number;
}>;

/**
 * Reads the runner's own settings. Empty or invalid values fall back to the defaults: an empty
 * HELIOS_RUNNER_TICK_MS used to become Number('') = 0, so the engine cycles ran back to back.
 */
export function resolveRunnerProcessConfig(env: Readonly<Record<string, string | undefined>> = process.env): RunnerProcessConfig {
  const text = (name: string): string | null => {
    const value = (env[name] ?? '').trim();
    return value.length > 0 ? value : null;
  };
  const tickRaw = text('HELIOS_RUNNER_TICK_MS');
  const tickParsed = tickRaw !== null && /^\d+$/.test(tickRaw) ? Number(tickRaw) : RUNNER_DEFAULT_TICK_MS;
  const portRaw = text('HELIOS_RUNNER_HTTP_PORT');
  const portParsed = portRaw !== null && /^\d+$/.test(portRaw) ? Number(portRaw) : 8792;
  return Object.freeze({
    runnerId: text('HELIOS_RUNNER_ID') ?? RUNNER_DEFAULT_ID,
    tickMs: Math.max(RUNNER_MIN_TICK_MS, tickParsed),
    port: portParsed > 0 && portParsed < 65_536 ? portParsed : 8792,
  });
}
