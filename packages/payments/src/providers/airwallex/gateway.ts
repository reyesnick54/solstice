import { createHash } from 'node:crypto';
import type { CanonicalRailStatus } from '../../rail-types.ts';
import {
  jsonWithDecimals,
  minorToDecimal,
  type BeneficiaryInput,
  type BeneficiaryResult,
  type ProviderBalance,
  type ProviderLookupResult,
  type ProviderPayoutInput,
  type ProviderPayoutResult,
  type TreasuryPayoutProvider,
} from '../treasury/types.ts';
import { airwallexCorridor, type AirwallexCorridor } from './corridors.ts';
import {
  AirwallexTransportError,
  type AirwallexCredentialSource,
  type AirwallexTransport,
} from './transport.ts';

/**
 * Airwallex payout gateway (Payouts API).
 *
 * Documented by Airwallex and relied on here: POST /api/v1/authentication/login
 * with x-client-id and x-api-key returning { token, expires_at } valid 30
 * minutes; Bearer auth; POST /api/v1/beneficiaries/create returning { id };
 * POST /api/v1/transfers/create with a required request_id unique for 7 days
 * (reuse is rejected with request_id_duplicate); GET /api/v1/transfers filtered
 * by request_id; GET /api/v1/balances/current; and the transfer statuses.
 * Every payout's request_id is derived from the SunRey payout id, so an
 * ambiguous send is looked up by request_id, never sent again.
 */

/** Airwallex transfer status to the payments package's canonical rail status. */
export function airwallexStatusToCanonical(status: string): CanonicalRailStatus {
  switch (status.trim().toUpperCase()) {
    case 'PAID':
      return 'SETTLED';
    case 'FAILED':
      return 'REJECTED';
    case 'CANCELLED':
      return 'CANCELLED';
    case 'CREATED':
    case 'SCHEDULED':
    case 'OVERDUE':
    case 'IN_APPROVAL':
    case 'APPROVAL_RECALLED':
    case 'APPROVAL_REJECTED':
    case 'APPROVAL_BLOCKED':
      return 'PENDING';
    case 'PROCESSING':
    case 'SENT':
    case 'CANCELLATION_REQUESTED':
      return 'PROCESSING';
    default:
      return 'UNKNOWN';
  }
}

/** Deterministic Airwallex request_id for a SunRey payout id. */
export function airwallexRequestId(payoutId: string): string {
  return `srp_${createHash('sha256').update(`sunrey-payout:${payoutId}`).digest('hex').slice(0, 28)}`;
}

type CallResult =
  | { readonly kind: 'OK'; readonly status: number; readonly json: unknown }
  | { readonly kind: 'HTTP_ERROR'; readonly status: number; readonly code: string | null; readonly message: string }
  | { readonly kind: 'TIMEOUT' | 'NETWORK' | 'NO_CREDENTIALS' | 'AUTH_FAILED'; readonly message: string };

function describe(result: CallResult): string {
  return result.kind === 'OK' ? `HTTP ${result.status}` : result.message;
}

function field(o: unknown, key: string): unknown {
  return o && typeof o === 'object' ? (o as Record<string, unknown>)[key] : undefined;
}

function str(o: unknown, key: string): string | null {
  const v = field(o, key);
  return typeof v === 'string' && v.length > 0 ? v : null;
}

/** Airwallex writes offsets as +0000; normalise to +00:00 before parsing. */
function parseExpiry(value: string | null): number | null {
  if (!value) return null;
  const ms = Date.parse(value.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return Number.isNaN(ms) ? null : ms;
}

export class AirwallexGateway implements TreasuryPayoutProvider {
  readonly providerId = 'airwallex';
  private readonly transport: AirwallexTransport;
  private readonly credentials: AirwallexCredentialSource;
  private readonly nowMs: () => number;
  private token: { value: string; expiresAtMs: number } | null = null;

  constructor(input: {
    readonly transport: AirwallexTransport;
    readonly credentials: AirwallexCredentialSource;
    readonly nowMs?: () => number;
  }) {
    this.transport = input.transport;
    this.credentials = input.credentials;
    this.nowMs = input.nowMs ?? (() => Date.now());
  }

  corridor(countryCode: string): AirwallexCorridor | null {
    return airwallexCorridor(countryCode);
  }

  async createBeneficiary(input: BeneficiaryInput): Promise<BeneficiaryResult> {
    const corridor = airwallexCorridor(input.corridor.countryCode);
    if (!corridor) return { ok: false, retryable: false, message: `no Airwallex corridor for ${input.corridor.countryCode}` };
    const account = input.account.replace(/\s+/g, '').toUpperCase();
    const bankDetails: Record<string, string> = {
      account_currency: corridor.currency,
      account_name: input.name,
      bank_country_code: corridor.countryCode,
    };
    if (corridor.account === 'IBAN') bankDetails.iban = account;
    else bankDetails.account_number = account;
    if (corridor.localClearingSystem) bankDetails.local_clearing_system = corridor.localClearingSystem;
    const routing = input.routingCode?.replace(/\s+/g, '').toUpperCase() ?? null;
    if (routing && corridor.method === 'SWIFT') bankDetails.swift_code = routing;
    if (routing && corridor.routingType) {
      bankDetails.account_routing_type1 = corridor.routingType;
      bankDetails.account_routing_value1 = routing;
    }
    const body = JSON.stringify({
      beneficiary: { entity_type: 'PERSONAL', type: 'BANK_ACCOUNT', bank_details: bankDetails },
      transfer_methods: [corridor.method],
      nickname: `sunrey-${input.recipientId}`.slice(0, 50),
    });
    const result = await this.call('POST', '/api/v1/beneficiaries/create', body);
    if (result.kind === 'OK') {
      const id = str(result.json, 'id') ?? str(result.json, 'beneficiary_id');
      return id ? { ok: true, beneficiaryId: id } : { ok: false, retryable: true, message: 'beneficiary created but no id in response' };
    }
    if (result.kind === 'HTTP_ERROR') {
      return { ok: false, retryable: result.status >= 500 || result.status === 429, message: result.message };
    }
    return { ok: false, retryable: result.kind === 'TIMEOUT' || result.kind === 'NETWORK', message: result.message };
  }

  async sendPayout(input: ProviderPayoutInput): Promise<ProviderPayoutResult> {
    const corridor = airwallexCorridor(input.corridor.countryCode);
    if (!corridor) return { outcome: 'REJECTED', message: `no Airwallex corridor for ${input.corridor.countryCode}` };
    const requestId = airwallexRequestId(input.payoutId);
    const body = jsonWithDecimals(
      {
        beneficiary_id: input.beneficiaryId,
        request_id: requestId,
        reason: input.purposeCode,
        reference: (input.memo ?? 'SunRey team payout').slice(0, 140),
        source_currency: 'USD',
        transfer_currency: corridor.currency,
        transfer_amount: '__AMOUNT__',
        transfer_method: corridor.method,
      },
      { __AMOUNT__: minorToDecimal(input.amountMinor, corridor.minorDecimals) },
    );
    const result = await this.call('POST', '/api/v1/transfers/create', body);
    if (result.kind === 'OK') {
      const id = str(result.json, 'id');
      return id ? { outcome: 'ACCEPTED', providerReference: id } : { outcome: 'AMBIGUOUS', message: 'transfer response carried no id' };
    }
    if (result.kind === 'NO_CREDENTIALS' || result.kind === 'AUTH_FAILED') return { outcome: 'NOT_SENT', message: result.message };
    if (result.kind !== 'HTTP_ERROR') return { outcome: 'AMBIGUOUS', message: result.message };
    if (result.code === 'request_id_duplicate') {
      return { outcome: 'AMBIGUOUS', message: 'request_id already used: looking up the earlier transfer' };
    }
    if (result.status === 401 || result.status === 403 || result.status === 429) return { outcome: 'NOT_SENT', message: result.message };
    if (result.status >= 500) return { outcome: 'AMBIGUOUS', message: result.message };
    return { outcome: 'REJECTED', message: result.message };
  }

  async lookup(payoutId: string): Promise<ProviderLookupResult> {
    const requestId = airwallexRequestId(payoutId);
    const result = await this.call('GET', `/api/v1/transfers?request_id=${encodeURIComponent(requestId)}`);
    if (result.kind !== 'OK') return { kind: 'UNREACHABLE', message: describe(result) };
    const items = field(result.json, 'items');
    const list = Array.isArray(items) ? items : Array.isArray(result.json) ? (result.json as unknown[]) : null;
    if (!list) return { kind: 'UNREACHABLE', message: 'transfer list response has no items' };
    // Never accept a transfer whose request_id is not ours, even if the filter was ignored.
    const mine = list.filter((t) => str(t, 'request_id') === requestId);
    const latest = mine.at(-1);
    if (!latest) return { kind: 'ABSENT' };
    const status = str(latest, 'status');
    if (!status) return { kind: 'UNREACHABLE', message: 'transfer has no status' };
    return { kind: 'FOUND', providerReference: str(latest, 'id'), providerStatus: status, status: airwallexStatusToCanonical(status) };
  }

  async balances(): Promise<readonly ProviderBalance[] | { readonly error: string }> {
    const result = await this.call('GET', '/api/v1/balances/current');
    if (result.kind !== 'OK') return { error: describe(result) };
    const list = Array.isArray(result.json) ? result.json : field(result.json, 'items');
    if (!Array.isArray(list)) return { error: 'balance response is not a list' };
    const out: ProviderBalance[] = [];
    for (const entry of list) {
      const currency = str(entry, 'currency');
      const amount = field(entry, 'available_amount');
      if (currency && (typeof amount === 'number' || typeof amount === 'string')) out.push({ currency, amount: String(amount) });
    }
    return out;
  }

  /** Confirms credentials by obtaining an access token. Moves no money. */
  async checkCredentials(): Promise<{ readonly ok: boolean; readonly message: string }> {
    this.token = null;
    const token = await this.accessToken();
    return 'error' in token ? { ok: false, message: token.error } : { ok: true, message: 'access token issued' };
  }

  private async accessToken(): Promise<{ readonly value: string } | { readonly error: string; readonly kind: CallResult['kind'] }> {
    if (this.token && this.token.expiresAtMs - 60_000 > this.nowMs()) return { value: this.token.value };
    const creds = this.credentials.read();
    if (!creds) return { error: 'Airwallex credentials are not configured', kind: 'NO_CREDENTIALS' };
    let response;
    try {
      response = await this.transport.send({
        method: 'POST',
        path: '/api/v1/authentication/login',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': creds.clientId,
          'x-api-key': creds.apiKey,
          ...(creds.loginAs ? { 'x-login-as': creds.loginAs } : {}),
        },
        body: '',
      });
    } catch (error) {
      const kind = error instanceof AirwallexTransportError ? error.kind : 'NETWORK';
      return { error: `login: ${error instanceof Error ? error.message : String(error)}`, kind };
    }
    if (response.status < 200 || response.status >= 300) {
      return { error: `login refused (HTTP ${response.status})`, kind: 'AUTH_FAILED' };
    }
    let json: unknown = null;
    try {
      json = JSON.parse(response.body);
    } catch {
      return { error: 'login response is not JSON', kind: 'AUTH_FAILED' };
    }
    const value = str(json, 'token');
    if (!value) return { error: 'login response has no token', kind: 'AUTH_FAILED' };
    // 30-minute validity per Airwallex; use expires_at when it parses.
    this.token = { value, expiresAtMs: parseExpiry(str(json, 'expires_at')) ?? this.nowMs() + 25 * 60_000 };
    return { value };
  }

  private async call(method: 'GET' | 'POST', path: string, body = '', retried = false): Promise<CallResult> {
    const token = await this.accessToken();
    if ('error' in token) {
      // No token means the request was never sent, whatever the reason.
      return { kind: token.kind === 'NO_CREDENTIALS' ? 'NO_CREDENTIALS' : 'AUTH_FAILED', message: token.error };
    }
    let response;
    try {
      response = await this.transport.send({
        method,
        path,
        headers: {
          Authorization: `Bearer ${token.value}`,
          Accept: 'application/json',
          ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
        },
        body,
      });
    } catch (error) {
      if (error instanceof AirwallexTransportError) return { kind: error.kind, message: error.message };
      return { kind: 'NETWORK', message: error instanceof Error ? error.message : String(error) };
    }
    let json: unknown = null;
    try {
      json = response.body.length > 0 ? JSON.parse(response.body) : null;
    } catch {
      json = null;
    }
    if (response.status >= 200 && response.status < 300) return { kind: 'OK', status: response.status, json };
    const code = str(json, 'code');
    if (response.status === 401 && !retried) {
      // Token expired or revoked before refusal: refresh once. Safe for transfers,
      // whose request_id makes a second attempt idempotent.
      this.token = null;
      return this.call(method, path, body, true);
    }
    return { kind: 'HTTP_ERROR', status: response.status, code, message: str(json, 'message') ?? code ?? `HTTP ${response.status}` };
  }
}
