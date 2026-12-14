/**
 * The only seam between the Airwallex adapter and the network.
 * Tests use SimulatedAirwallex; the live connection is live-transport.ts,
 * gated by the live capability `treasury.payouts.airwallex` (ADR-0048).
 */
export type AirwallexHttpRequest = {
  readonly method: 'GET' | 'POST';
  /** Path after the base URL, starting /api/v1/. May include a query string. */
  readonly path: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
};

export type AirwallexHttpResponse = {
  readonly status: number;
  readonly body: string;
};

export class AirwallexTransportError extends Error {
  readonly kind: 'TIMEOUT' | 'NETWORK';
  constructor(kind: 'TIMEOUT' | 'NETWORK', message: string) {
    super(message);
    this.kind = kind;
    this.name = 'AirwallexTransportError';
  }
}

export interface AirwallexTransport {
  send(request: AirwallexHttpRequest): Promise<AirwallexHttpResponse>;
}

export type AirwallexCredentials = {
  readonly clientId: string;
  readonly apiKey: string;
  /** Account id for x-login-as, when the key is linked to several accounts. */
  readonly loginAs: string | null;
};

/** Values are read when a token is needed and never logged or returned in errors. */
export interface AirwallexCredentialSource {
  read(): AirwallexCredentials | null;
}
