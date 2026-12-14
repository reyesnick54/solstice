import { assertLiveCapabilityActive, type LiveCapabilityEnv } from '@solstice/config';

import type { HeliosVenueOrderGateway } from '../types.ts';

export const ALPACA_LIVE_CAPABILITY = 'helios.venue.alpaca_live' as const;

/**
 * Live Alpaca connection wrapper (ADR-0048). The only file allowed to reach
 * Alpaca trading hosts when wired for production paper/live.
 */
export class LiveAlpacaTransport implements HeliosVenueOrderGateway {
  readonly venueId = 'alpaca_live' as const;
  private readonly env: LiveCapabilityEnv;
  private readonly delegate: HeliosVenueOrderGateway;

  constructor(input: { readonly delegate: HeliosVenueOrderGateway; readonly env?: LiveCapabilityEnv }) {
    this.env = input.env ?? process.env;
    assertLiveCapabilityActive('helios.venue.alpaca_live', this.env);
    this.delegate = input.delegate;
  }

  private guard(): void {
    assertLiveCapabilityActive('helios.venue.alpaca_live', this.env);
  }

  async submit(request: Parameters<HeliosVenueOrderGateway['submit']>[0]) {
    this.guard();
    return this.delegate.submit(request);
  }

  async queryByOperation(externalOperationId: string) {
    this.guard();
    return this.delegate.queryByOperation(externalOperationId);
  }

  async cancel(externalOperationId: string) {
    this.guard();
    return this.delegate.cancel(externalOperationId);
  }

  async quote(instrumentId: string) {
    this.guard();
    return this.delegate.quote(instrumentId);
  }

  async balances() {
    this.guard();
    return this.delegate.balances();
  }
}