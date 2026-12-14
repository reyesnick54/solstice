import { createHash } from 'node:crypto';
import { AlpacaTransportError, type AlpacaCredentialSource, type AlpacaTransport } from './transport.ts';

export type AlpacaErrorClass =
  | 'DEFINITE_REJECT'
  | 'NOT_FOUND'
  | 'AUTH'
  | 'PERMISSION_DENIED'
  | 'DUPLICATE_CLIENT_ORDER_ID'
  | 'AMBIGUOUS';

export function alpacaClientOrderId(externalOperationId: string): string {
  return createHash('sha256').update(`helios:alpaca:${externalOperationId}`).digest('hex').slice(0, 32);
}

type AlpacaErrorBody = { readonly message?: string; readonly code?: number };

export function classifyAlpacaHttp(status: number, body: string): AlpacaErrorClass {
  let message = '';
  try {
    const parsed = JSON.parse(body) as AlpacaErrorBody;
    message = String(parsed.message ?? '');
  } catch {
    message = body.slice(0, 200);
  }
  const lower = message.toLowerCase();
  if (status === 401) return 'AUTH';
  if (status === 404) return 'NOT_FOUND';
  if (status === 403) {
    if (lower.includes('trading') && lower.includes('block')) return 'PERMISSION_DENIED';
    return 'DEFINITE_REJECT';
  }
  if (status === 422) {
    if (lower.includes('client_order_id') || lower.includes('duplicate')) return 'DUPLICATE_CLIENT_ORDER_ID';
    return 'DEFINITE_REJECT';
  }
  if (status >= 500) return 'AMBIGUOUS';
  if (status >= 400) return 'DEFINITE_REJECT';
  return 'AMBIGUOUS';
}

export type AlpacaCallResult<T> =
  | { readonly ok: true; readonly result: T }
  | {
      readonly ok: false;
      readonly errorClass: AlpacaErrorClass | 'TIMEOUT' | 'NETWORK' | 'NO_CREDENTIALS';
      readonly errors: readonly string[];
    };

/**
 * Minimal Alpaca REST client. Speaks only through the injected transport.
 */
export class AlpacaRestClient {
  private readonly transport: AlpacaTransport;
  private readonly credentials: AlpacaCredentialSource;

  constructor(input: { readonly transport: AlpacaTransport; readonly credentials: AlpacaCredentialSource }) {
    this.transport = input.transport;
    this.credentials = input.credentials;
  }

  async tradingGet<T>(path: string, query: Readonly<Record<string, string>> = {}): Promise<AlpacaCallResult<T>> {
    return this.execute<T>({ method: 'GET', path, query, body: '', host: 'trading' });
  }

  async tradingPost<T>(path: string, body: Record<string, unknown>): Promise<AlpacaCallResult<T>> {
    return this.execute<T>({ method: 'POST', path, query: {}, body: JSON.stringify(body), host: 'trading' });
  }

  async tradingDelete<T>(path: string): Promise<AlpacaCallResult<T>> {
    return this.execute<T>({ method: 'DELETE', path, query: {}, body: '', host: 'trading' });
  }

  async dataGet<T>(path: string, query: Readonly<Record<string, string>> = {}): Promise<AlpacaCallResult<T>> {
    return this.execute<T>({ method: 'GET', path, query, body: '', host: 'data' });
  }

  private authHeaders(): Record<string, string> | null {
    const creds = this.credentials.read();
    if (!creds) return null;
    return {
      'APCA-API-KEY-ID': creds.apiKeyId,
      'APCA-API-SECRET-KEY': creds.apiSecret,
      'Content-Type': 'application/json',
    };
  }

  private async execute<T>(request: {
    readonly method: 'GET' | 'POST' | 'DELETE';
    readonly path: string;
    readonly query: Readonly<Record<string, string>>;
    readonly body: string;
    readonly host: 'trading' | 'data';
  }): Promise<AlpacaCallResult<T>> {
    const headers = this.authHeaders();
    if (!headers) {
      return { ok: false, errorClass: 'NO_CREDENTIALS', errors: [`no credentials for ${this.credentials.keyLabel}`] };
    }
    let response;
    try {
      response = await this.transport.send({
        method: request.method,
        path: request.path,
        query: request.query,
        headers,
        body: request.body,
        host: request.host,
      });
    } catch (error) {
      if (error instanceof AlpacaTransportError) {
        return { ok: false, errorClass: error.kind, errors: [error.message] };
      }
      return { ok: false, errorClass: 'NETWORK', errors: [error instanceof Error ? error.message : String(error)] };
    }
    if (response.status >= 200 && response.status < 300) {
      if (response.status === 204 || response.body.length === 0) {
        return { ok: true, result: {} as T };
      }
      try {
        return { ok: true, result: JSON.parse(response.body) as T };
      } catch {
        return { ok: false, errorClass: 'AMBIGUOUS', errors: ['malformed JSON response'] };
      }
    }
    const errorClass = classifyAlpacaHttp(response.status, response.body);
    let message = `HTTP ${response.status}`;
    try {
      const parsed = JSON.parse(response.body) as AlpacaErrorBody;
      if (parsed.message) message = parsed.message;
    } catch {
      /* use status line only */
    }
    return { ok: false, errorClass, errors: [message] };
  }
}