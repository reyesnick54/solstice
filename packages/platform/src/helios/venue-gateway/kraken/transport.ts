/**
 * The only seam between the Kraken adapter and the outside world.
 *
 * Inside `solstice` the only implementation is SimulatedKrakenExchange: the
 * repository rules forbid real network calls. A live HTTPS transport belongs in
 * the separate HELIOS Lab service, never in this package.
 */
export type KrakenHttpRequest = {
  readonly method: 'GET' | 'POST';
  /** Path starting at /0/, e.g. /0/private/AddOrder or /0/public/Ticker. */
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
};

export type KrakenHttpResponse = {
  readonly status: number;
  readonly body: string;
};

export class KrakenTransportError extends Error {
  readonly kind: 'TIMEOUT' | 'NETWORK';
  constructor(kind: 'TIMEOUT' | 'NETWORK', message: string) {
    super(message);
    this.kind = kind;
    this.name = 'KrakenTransportError';
  }
}

export interface KrakenTransport {
  /** Resolves with the HTTP response, or rejects with KrakenTransportError. */
  send(request: KrakenHttpRequest): Promise<KrakenHttpResponse>;
}

/** Where API credentials come from. Values are read at call time and never logged. */
export interface KrakenCredentialSource {
  readonly keyLabel: string;
  read(): { readonly apiKey: string; readonly secretBase64: string } | null;
}
