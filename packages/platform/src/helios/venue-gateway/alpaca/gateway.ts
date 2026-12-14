import type { HeliosVenueOrderGateway } from '../types.ts';
import { SimulatedAlpacaExchange } from './simulator.ts';

/** Alpaca paper / sim gateway — delegates to an injected transport (simulator or live). */
export class AlpacaVenueGateway implements HeliosVenueOrderGateway {
  readonly venueId: string;
  private readonly inner: HeliosVenueOrderGateway;

  constructor(inner: HeliosVenueOrderGateway) {
    this.inner = inner;
    this.venueId = inner.venueId;
  }

  static fromSimulator(sim: SimulatedAlpacaExchange): AlpacaVenueGateway {
    return new AlpacaVenueGateway(sim);
  }

  submit(request: Parameters<HeliosVenueOrderGateway['submit']>[0]) {
    return this.inner.submit(request);
  }

  queryByOperation(externalOperationId: string) {
    return this.inner.queryByOperation(externalOperationId);
  }

  cancel(externalOperationId: string) {
    return this.inner.cancel(externalOperationId);
  }

  quote(instrumentId: string) {
    return this.inner.quote(instrumentId);
  }

  balances() {
    return this.inner.balances();
  }
}