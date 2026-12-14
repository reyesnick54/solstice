/**
 * The only seam between the Alpaca adapter and the outside world.
 *
 * Inside `solstice` the only implementation is SimulatedAlpacaExchange. A live
 * HTTPS transport belongs in alpaca/live-transport.ts (ADR-0048).
 */
export type AlpacaHttpRequest = {
  readonly method: 'GET' | 'POST' | 'DELETE';
  /** Path starting at /v2/ (trading) or market-data paths on the data API. */
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  /** Trading host or read-only market data host (same API keys). */
  readonly host: 'trading' | 'data';
};

export type AlpacaHttpResponse = {
  readonly status: number;
  readonly body: string;
};

export class AlpacaTransportError extends Error {
  readonly kind: 'TIMEOUT' | 'NETWORK';
  constructor(kind: 'TIMEOUT' | 'NETWORK', message: string) {
    super(message);
    this.kind = kind;
    this.name = 'AlpacaTransportError';
  }
}

export interface AlpacaTransport {
  send(request: AlpacaHttpRequest): Promise<AlpacaHttpResponse>;
}

/** Where API credentials come from. Values are read at call time and never logged. */
export interface AlpacaCredentialSource {
  readonly keyLabel: string;
  read(): { readonly apiKeyId: string; readonly apiSecret: string } | null;
}