import { encodeKrakenForm, signKrakenRequest } from './signing.ts';
import {
  KrakenTransportError,
  type KrakenCredentialSource,
  type KrakenTransport,
} from './transport.ts';

/**
 * What a Kraken error string means for HELIOS.
 * DEFINITE_REJECT: the request was understood and refused; nothing happened.
 * NOT_PROCESSED: refused before processing (auth, nonce, permission, rate limit).
 * AMBIGUOUS: we cannot know whether it took effect; reconcile before acting again.
 */
export type KrakenErrorClass =
  | 'DEFINITE_REJECT'
  | 'NOT_FOUND'
  | 'PERMISSION_DENIED'
  | 'AUTH'
  | 'NONCE'
  | 'RATE_LIMIT'
  | 'AMBIGUOUS';

export function classifyKrakenErrors(errors: readonly string[]): KrakenErrorClass {
  const all = errors.join(' | ');
  if (all.includes('EGeneral:Permission denied')) return 'PERMISSION_DENIED';
  if (all.includes('EAPI:Invalid key') || all.includes('EAPI:Invalid signature')) return 'AUTH';
  if (all.includes('EAPI:Invalid nonce')) return 'NONCE';
  if (all.includes('Rate limit exceeded') || all.includes('EAPI:Rate limit')) return 'RATE_LIMIT';
  if (all.includes('EOrder:Unknown order')) return 'NOT_FOUND';
  if (all.includes('EService:') || all.includes('EGeneral:Internal error') || all.includes('EGeneral:Temporary lockout')) {
    return 'AMBIGUOUS';
  }
  if (all.includes('EOrder:') || all.includes('EGeneral:Invalid arguments') || all.includes('EQuery:') || all.includes('EFunding:')) {
    return 'DEFINITE_REJECT';
  }
  return 'AMBIGUOUS';
}

export type KrakenCallResult<T> =
  | { readonly ok: true; readonly result: T }
  | { readonly ok: false; readonly errorClass: KrakenErrorClass | 'TIMEOUT' | 'NETWORK' | 'NO_CREDENTIALS'; readonly errors: readonly string[] };

/** Strictly increasing millisecond nonce, safe against a clock that repeats or steps back. */
export class KrakenNonceSource {
  private last = 0n;
  private readonly nowMs: () => bigint;
  constructor(nowMs: () => bigint) {
    this.nowMs = nowMs;
  }
  next(): string {
    const candidate = this.nowMs();
    this.last = candidate > this.last ? candidate : this.last + 1n;
    return this.last.toString();
  }
}

/**
 * Minimal signed Kraken Spot REST client. Speaks only through the injected transport.
 */
export class KrakenRestClient {
  private readonly transport: KrakenTransport;
  private readonly credentials: KrakenCredentialSource;
  private readonly nonces: KrakenNonceSource;

  constructor(input: {
    readonly transport: KrakenTransport;
    readonly credentials: KrakenCredentialSource;
    readonly nonces: KrakenNonceSource;
  }) {
    this.transport = input.transport;
    this.credentials = input.credentials;
    this.nonces = input.nonces;
  }

  async publicGet<T>(endpoint: string, query: Readonly<Record<string, string>> = {}): Promise<KrakenCallResult<T>> {
    return this.execute<T>({
      method: 'GET',
      path: `/0/public/${endpoint}`,
      query,
      headers: {},
      body: '',
    });
  }

  async privatePost<T>(endpoint: string, params: Readonly<Record<string, string>> = {}): Promise<KrakenCallResult<T>> {
    const creds = this.credentials.read();
    if (!creds) {
      return { ok: false, errorClass: 'NO_CREDENTIALS', errors: [`no credentials for ${this.credentials.keyLabel}`] };
    }
    const path = `/0/private/${endpoint}`;
    const nonce = this.nonces.next();
    const body = encodeKrakenForm(nonce, params);
    const sign = signKrakenRequest({ uriPath: path, nonce, postData: body, secretBase64: creds.secretBase64 });
    return this.execute<T>({
      method: 'POST',
      path,
      query: {},
      headers: {
        'API-Key': creds.apiKey,
        'API-Sign': sign,
        'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8',
      },
      body,
    });
  }

  private async execute<T>(request: Parameters<KrakenTransport['send']>[0]): Promise<KrakenCallResult<T>> {
    let response;
    try {
      response = await this.transport.send(request);
    } catch (error) {
      if (error instanceof KrakenTransportError) {
        return { ok: false, errorClass: error.kind, errors: [error.message] };
      }
      return { ok: false, errorClass: 'NETWORK', errors: [error instanceof Error ? error.message : String(error)] };
    }
    if (response.status >= 500) {
      return { ok: false, errorClass: 'AMBIGUOUS', errors: [`HTTP ${response.status}`] };
    }
    let parsed: { error?: unknown; result?: unknown };
    try {
      parsed = JSON.parse(response.body) as { error?: unknown; result?: unknown };
    } catch {
      return { ok: false, errorClass: 'AMBIGUOUS', errors: ['malformed JSON response'] };
    }
    const errors = Array.isArray(parsed.error) ? parsed.error.map(String) : [];
    if (errors.length > 0) {
      return { ok: false, errorClass: classifyKrakenErrors(errors), errors };
    }
    if (parsed.result === undefined) {
      return { ok: false, errorClass: 'AMBIGUOUS', errors: ['response has no result'] };
    }
    return { ok: true, result: parsed.result as T };
  }
}
