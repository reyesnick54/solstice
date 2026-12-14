import { createHash } from 'node:crypto';
import type { CanonicalRailStatus } from '../../rail-types.ts';
import { minorToDecimal, type NiumCorridor } from './corridors.ts';
import { NiumTransportError, type NiumCredentialSource, type NiumCredentials, type NiumTransport } from './transport.ts';

/**
 * Nium payout gateway: beneficiaries, payouts, lookups and wallet balances in
 * Nium's REST format. Every payout carries a deterministic externalId so an
 * ambiguous send can be looked up instead of sent again.
 *
 * Documented by Nium and relied on here: x-api-key auth, x-request-id
 * idempotency on POST, POST .../wallet/{w}/remittance, the remittance audit
 * endpoint (looked up by externalId with header `externalId: true`), and the
 * payout status names. ASSUMPTIONS to confirm on the first sandbox call: the
 * response field carrying the system reference number, the audit response
 * shape, and the wallet balance shape. Parsers accept the plausible variants
 * and report UNREACHABLE rather than guess.
 */

export type NiumPayoutStatus =
  | 'AWAITING_FUNDS'
  | 'CANCELLED'
  | 'COMPLIANCE_COMPLETED'
  | 'EXPIRED'
  | 'FAILED'
  | 'IN_PROGRESS'
  | 'INITIATED'
  | 'PAID'
  | 'PG_PROCESSING'
  | 'REJECTED'
  | 'RETURN'
  | 'RFI_REQUESTED'
  | 'RFI_RESPONDED'
  | 'SCHEDULED'
  | 'SENT_TO_BANK';

/** Nium status to the payments package's canonical rail status. */
export function niumStatusToCanonical(status: string): CanonicalRailStatus {
  switch (status.trim().toUpperCase()) {
    case 'PAID':
      return 'SETTLED';
    case 'RETURN':
    case 'RETURNED':
      return 'RETURNED';
    case 'CANCELLED':
    case 'EXPIRED':
      return 'CANCELLED';
    case 'REJECTED':
    case 'FAILED':
    case 'COMPLIANCE_REJECTED':
      return 'REJECTED';
    case 'INITIATED':
    case 'SCHEDULED':
    case 'AWAITING_FUNDS':
      return 'PENDING';
    case 'IN_PROGRESS':
    case 'COMPLIANCE_COMPLETED':
    case 'PG_PROCESSING':
    case 'SENT_TO_BANK':
    case 'RFI_REQUESTED':
    case 'RFI_RESPONDED':
      return 'PROCESSING';
    default:
      return 'UNKNOWN';
  }
}

export const TERMINAL_CANONICAL: ReadonlySet<CanonicalRailStatus> = new Set(['SETTLED', 'RETURNED', 'CANCELLED', 'REJECTED']);

/** Deterministic Nium externalId for a SunRey payout id. */
export function niumExternalId(payoutId: string): string {
  return `srp_${createHash('sha256').update(`sunrey-payout:${payoutId}`).digest('hex').slice(0, 28)}`;
}

type CallResult =
  | { readonly kind: 'OK'; readonly status: number; readonly json: unknown }
  | { readonly kind: 'HTTP_ERROR'; readonly status: number; readonly json: unknown; readonly message: string }
  | { readonly kind: 'TIMEOUT' | 'NETWORK' | 'NO_CREDENTIALS'; readonly message: string };

export type NiumBeneficiaryInput = {
  readonly recipientId: string;
  readonly name: string;
  readonly email: string | null;
  readonly corridor: NiumCorridor;
  /** Account number or IBAN, per the corridor. */
  readonly account: string;
  readonly routingCode: string | null;
  readonly accountType: 'Individual' | 'Corporate';
};

export type NiumBeneficiaryResult =
  | { readonly ok: true; readonly beneficiaryHashId: string }
  | { readonly ok: false; readonly retryable: boolean; readonly message: string };

export type NiumPayoutInput = {
  readonly payoutId: string;
  readonly beneficiaryHashId: string;
  readonly corridor: NiumCorridor;
  readonly amountMinor: bigint;
  readonly purposeCode: string;
  readonly memo: string | null;
};

/**
 * ACCEPTED: Nium took it (reference returned). REJECTED: Nium refused it; nothing was sent.
 * NOT_SENT: refused before processing (auth, rate limit, no credentials).
 * AMBIGUOUS: we cannot know; look it up by externalId before doing anything else.
 */
export type NiumPayoutResult =
  | { readonly outcome: 'ACCEPTED'; readonly systemReferenceNumber: string }
  | { readonly outcome: 'REJECTED' | 'NOT_SENT' | 'AMBIGUOUS'; readonly message: string };

export type NiumLookupResult =
  | {
      readonly kind: 'FOUND';
      readonly systemReferenceNumber: string | null;
      readonly niumStatus: string;
      readonly subStatus: string | null;
      readonly status: CanonicalRailStatus;
    }
  | { readonly kind: 'ABSENT' }
  | { readonly kind: 'UNREACHABLE'; readonly message: string };

export type NiumBalance = { readonly currency: string; readonly amount: string };

function errorMessage(json: unknown, status: number): string {
  if (json && typeof json === 'object') {
    const o = json as Record<string, unknown>;
    const m = o.message ?? o.error ?? o.errors ?? o.description;
    if (typeof m === 'string') return m;
    if (m !== undefined) return JSON.stringify(m).slice(0, 300);
  }
  return `HTTP ${status}`;
}

function describe(result: CallResult): string {
  return result.kind === 'OK' ? `HTTP ${result.status}` : result.message;
}

function pickString(o: unknown, ...keys: string[]): string | null {
  if (!o || typeof o !== 'object') return null;
  for (const key of keys) {
    const v = (o as Record<string, unknown>)[key];
    if (typeof v === 'string' && v.length > 0) return v;
  }
  return null;
}

export class NiumGateway {
  readonly providerId = 'nium';
  private readonly transport: NiumTransport;
  private readonly credentials: NiumCredentialSource;

  constructor(input: { readonly transport: NiumTransport; readonly credentials: NiumCredentialSource }) {
    this.transport = input.transport;
    this.credentials = input.credentials;
  }

  async clientDetails(): Promise<{ readonly ok: true; readonly name: string | null } | { readonly ok: false; readonly message: string }> {
    const result = await this.call('GET', (c) => `/v1/client/${c.clientHashId}`);
    if (result.kind !== 'OK') return { ok: false, message: describe(result) };
    return { ok: true, name: pickString(result.json, 'name') };
  }

  async createBeneficiary(input: NiumBeneficiaryInput): Promise<NiumBeneficiaryResult> {
    const { corridor } = input;
    const body: Record<string, string> = {
      beneficiaryName: input.name,
      beneficiaryAccountType: input.accountType,
      beneficiaryCountryCode: corridor.countryCode,
      destinationCountry: corridor.countryCode,
      destinationCurrency: corridor.currency,
      payoutMethod: corridor.payoutMethod,
      beneficiaryAccountNumber: input.account.replace(/\s+/g, '').toUpperCase(),
      beneficiaryAlias: `sunrey-${input.recipientId}`.slice(0, 50),
    };
    if (input.email) body.beneficiaryEmail = input.email;
    if (corridor.routing && input.routingCode) {
      body.routingCodeType1 = corridor.routing.type;
      body.routingCodeValue1 = input.routingCode.replace(/\s+/g, '').toUpperCase();
    }
    const idempotencyKey = `ben_${createHash('sha256').update(`sunrey-beneficiary:${input.recipientId}`).digest('hex').slice(0, 32)}`;
    const result = await this.call('POST', (c) => `/v2/client/${c.clientHashId}/customer/${c.customerHashId}/beneficiaries`, JSON.stringify(body), idempotencyKey);
    if (result.kind === 'OK') {
      const nested = result.json && typeof result.json === 'object' ? (result.json as Record<string, unknown>).data : undefined;
      const id = pickString(result.json, 'beneficiaryHashId', 'beneficiaryId', 'id') ?? pickString(nested, 'beneficiaryHashId', 'id');
      return id ? { ok: true, beneficiaryHashId: id } : { ok: false, retryable: true, message: 'beneficiary created but no id in response' };
    }
    if (result.kind === 'HTTP_ERROR') {
      return { ok: false, retryable: result.status >= 500 || result.status === 429, message: result.message };
    }
    return { ok: false, retryable: result.kind !== 'NO_CREDENTIALS', message: result.message };
  }

  async sendPayout(input: NiumPayoutInput): Promise<NiumPayoutResult> {
    const externalId = niumExternalId(input.payoutId);
    const amount = minorToDecimal(input.amountMinor, input.corridor.minorDecimals);
    // The amount is spliced in as a JSON number literal from an exact decimal string; no float is ever formed.
    const template = JSON.stringify({
      beneficiary: { id: input.beneficiaryHashId },
      payout: { destinationAmount: '__AMOUNT__' },
      purposeCode: input.purposeCode,
      externalId,
      ...(input.memo ? { customerComments: input.memo.slice(0, 140) } : {}),
    });
    const body = template.replace('"__AMOUNT__"', amount);
    const result = await this.call(
      'POST',
      (c) => `/v1/client/${c.clientHashId}/customer/${c.customerHashId}/wallet/${c.walletHashId}/remittance`,
      body,
      externalId,
    );
    if (result.kind === 'OK') {
      const srn = pickString(result.json, 'system_reference_number', 'systemReferenceNumber');
      return srn
        ? { outcome: 'ACCEPTED', systemReferenceNumber: srn }
        : { outcome: 'AMBIGUOUS', message: 'payout response carried no system reference number' };
    }
    if (result.kind === 'NO_CREDENTIALS') return { outcome: 'NOT_SENT', message: result.message };
    if (result.kind !== 'HTTP_ERROR') return { outcome: 'AMBIGUOUS', message: result.message };
    if (result.status === 401 || result.status === 403 || result.status === 429) {
      return { outcome: 'NOT_SENT', message: result.message };
    }
    if (result.status >= 500) return { outcome: 'AMBIGUOUS', message: result.message };
    if (result.status === 409 || /duplicate/i.test(result.message)) {
      // An earlier attempt with this externalId exists: find it, never treat as new.
      return { outcome: 'AMBIGUOUS', message: `duplicate externalId: ${result.message}` };
    }
    return { outcome: 'REJECTED', message: result.message };
  }

  async lookup(payoutId: string): Promise<NiumLookupResult> {
    const externalId = niumExternalId(payoutId);
    const result = await this.call(
      'GET',
      (c) => `/v1/client/${c.clientHashId}/customer/${c.customerHashId}/wallet/${c.walletHashId}/remittance/${externalId}/audit`,
      '',
      null,
      { externalId: 'true' },
    );
    if (result.kind === 'OK') {
      const entries = this.auditEntries(result.json);
      const latest = entries.at(-1);
      if (!latest) return { kind: 'ABSENT' };
      const niumStatus = pickString(latest, 'status', 'remittanceStatus', 'transactionStatus');
      if (!niumStatus) return { kind: 'UNREACHABLE', message: 'audit entry has no status' };
      return {
        kind: 'FOUND',
        systemReferenceNumber: pickString(latest, 'systemReferenceNumber', 'system_reference_number'),
        niumStatus,
        subStatus: pickString(latest, 'subStatus'),
        status: niumStatusToCanonical(niumStatus),
      };
    }
    if (result.kind === 'HTTP_ERROR' && result.status === 404) return { kind: 'ABSENT' };
    return { kind: 'UNREACHABLE', message: describe(result) };
  }

  async balances(): Promise<readonly NiumBalance[] | { readonly error: string }> {
    const result = await this.call('GET', (c) => `/v1/client/${c.clientHashId}/customer/${c.customerHashId}/wallet/${c.walletHashId}`);
    if (result.kind !== 'OK') return { error: describe(result) };
    const json = result.json as Record<string, unknown> | unknown[];
    const raw = Array.isArray(json) ? json : (json.balances ?? json.content ?? json.data);
    if (!Array.isArray(raw)) return { error: 'wallet response has no balances list' };
    const out: NiumBalance[] = [];
    for (const entry of raw) {
      const currency = pickString(entry, 'curSymbol', 'currency', 'currencyCode');
      const value = entry && typeof entry === 'object' ? (entry as Record<string, unknown>).balance ?? (entry as Record<string, unknown>).amount : undefined;
      if (currency && (typeof value === 'string' || typeof value === 'number')) out.push({ currency, amount: String(value) });
    }
    return out;
  }

  private auditEntries(json: unknown): Record<string, unknown>[] {
    const list = Array.isArray(json)
      ? json
      : json && typeof json === 'object'
        ? ((json as Record<string, unknown>).content ?? (json as Record<string, unknown>).data ?? [json])
        : [];
    return (Array.isArray(list) ? list : []).filter((e): e is Record<string, unknown> => !!e && typeof e === 'object');
  }

  private async call(
    method: 'GET' | 'POST',
    path: (c: NiumCredentials) => string,
    body = '',
    idempotencyKey: string | null = null,
    extraHeaders: Record<string, string> = {},
  ): Promise<CallResult> {
    const creds = this.credentials.read();
    if (!creds) return { kind: 'NO_CREDENTIALS', message: 'Nium credentials are not configured' };
    const headers: Record<string, string> = {
      'x-api-key': creds.apiKey,
      Accept: 'application/json',
      ...extraHeaders,
    };
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json';
      if (idempotencyKey) headers['x-request-id'] = idempotencyKey;
    }
    let response;
    try {
      response = await this.transport.send({ method, path: path(creds), headers, body });
    } catch (error) {
      if (error instanceof NiumTransportError) return { kind: error.kind, message: error.message };
      return { kind: 'NETWORK', message: error instanceof Error ? error.message : String(error) };
    }
    let json: unknown = null;
    try {
      json = response.body.length > 0 ? JSON.parse(response.body) : null;
    } catch {
      json = null;
    }
    if (response.status >= 200 && response.status < 300) return { kind: 'OK', status: response.status, json };
    return { kind: 'HTTP_ERROR', status: response.status, json, message: errorMessage(json, response.status) };
  }
}
