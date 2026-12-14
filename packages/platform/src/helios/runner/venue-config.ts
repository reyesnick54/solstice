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