/**
 * The only seam between the Nium adapter and the network.
 * Tests use SimulatedNium; the live connection is live-transport.ts, gated by
 * the live capability `treasury.payouts.nium` (ADR-0048).
 */
export type NiumHttpRequest = {
  readonly method: 'GET' | 'POST';
  /** Path after the base URL, starting /v1/ or /v2/. */
  readonly path: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
};

export type NiumHttpResponse = {
  readonly status: number;
  readonly body: string;
};

export class NiumTransportError extends Error {
  readonly kind: 'TIMEOUT' | 'NETWORK';
  constructor(kind: 'TIMEOUT' | 'NETWORK', message: string) {
    super(message);
    this.kind = kind;
    this.name = 'NiumTransportError';
  }
}

export interface NiumTransport {
  send(request: NiumHttpRequest): Promise<NiumHttpResponse>;
}

export type NiumCredentials = {
  readonly apiKey: string;
  readonly clientHashId: string;
  /** The company's own Nium customer (SunRey Technology Inc.). */
  readonly customerHashId: string;
  /** The company wallet payouts are funded from. */
  readonly walletHashId: string;
};

/** Values are read per request and never logged or returned in errors. */
export interface NiumCredentialSource {
  read(): NiumCredentials | null;
}
