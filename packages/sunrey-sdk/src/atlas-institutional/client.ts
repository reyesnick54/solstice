/**
 * ATLAS institutional developer SDK (simulation sandbox).
 */

import { SdkHttpError } from '../http.ts';
import { bindIdempotencyKey } from '../idempotency.ts';
import type {
  AtlasBalanceResponse,
  AtlasInstitutionCapabilitiesResponse,
  AtlasOperationalMetricsResponse,
  AtlasSettlementRecord,
} from './types.ts';

export type AtlasInstitutionalClientOptions = {
  readonly baseUrl: string;
  readonly institutionId: string;
  readonly accessToken: string;
  readonly fetchImpl?: typeof fetch;
};

export class AtlasInstitutionalClient {
  readonly #baseUrl: string;
  readonly #institutionId: string;
  readonly #accessToken: string;
  readonly #fetch: typeof fetch;

  constructor(options: AtlasInstitutionalClientOptions) {
    this.#baseUrl = options.baseUrl.replace(/\/$/, '');
    this.#institutionId = options.institutionId;
    this.#accessToken = options.accessToken;
    this.#fetch = options.fetchImpl ?? fetch;
  }

  #headers(idempotencyKey?: string): Record<string, string> {
    return {
      accept: 'application/json',
      authorization: `Bearer ${this.#accessToken}`,
      'x-atlas-institution-id': this.#institutionId,
      ...(idempotencyKey ? bindIdempotencyKey(idempotencyKey) : {}),
    };
  }

  async #request<T>(method: 'GET' | 'POST', path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
    const response = await this.#fetch(`${this.#baseUrl}${path}`, {
      method,
      headers: {
        ...this.#headers(idempotencyKey),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    const parsed = text.length > 0 ? (JSON.parse(text) as unknown) : {};
    if (!response.ok) {
      throw new SdkHttpError(response.status, response.statusText, null);
    }
    return parsed as T;
  }

  async discoverCapabilities(): Promise<AtlasInstitutionCapabilitiesResponse> {
    return this.#request('GET', '/api/v1/atlas/capabilities');
  }

  async getAccountBalance(accountId: string, currency: string): Promise<AtlasBalanceResponse> {
    const query = new URLSearchParams({ currency }).toString();
    return this.#request(
      'GET',
      `/api/v1/atlas/institutions/${encodeURIComponent(this.#institutionId)}/accounts/${encodeURIComponent(accountId)}/balance?${query}`,
    );
  }

  async getSettlement(settlementId: string): Promise<AtlasSettlementRecord> {
    return this.#request(
      'GET',
      `/api/v1/atlas/institutions/${encodeURIComponent(this.#institutionId)}/settlements/${encodeURIComponent(settlementId)}`,
    );
  }

  async verifySettlementCertificate(
    body: unknown,
    idempotencyKey: string,
  ): Promise<{ readonly verified: boolean; readonly institutionId: string }> {
    return this.#request(
      'POST',
      `/api/v1/atlas/institutions/${encodeURIComponent(this.#institutionId)}/settlements/certificates/verify`,
      body,
      idempotencyKey,
    );
  }

  async getOperationalMetrics(): Promise<AtlasOperationalMetricsResponse> {
    return this.#request('GET', '/api/v1/atlas/metrics');
  }
}