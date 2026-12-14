import {
  AirwallexTransportError,
  type AirwallexHttpRequest,
  type AirwallexHttpResponse,
  type AirwallexTransport,
} from './transport.ts';

/**
 * In-memory Airwallex for tests. Follows the documented login (token with
 * expires_at), Bearer auth, beneficiary creation, transfers with request_id
 * (duplicates rejected with request_id_duplicate), lookup by request_id,
 * statuses and current balances. FX rates and fees are simulator assumptions.
 */

export type SimAirwallexFault = 'TIMEOUT_BEFORE_PROCESSING' | 'TIMEOUT_AFTER_PROCESSING' | 'SERVER_ERROR' | 'RATE_LIMIT';
export type SimAirwallexEndpoint = 'LOGIN' | 'BENEFICIARY' | 'TRANSFER_CREATE' | 'TRANSFER_LIST' | 'BALANCES';

type SimTransfer = { id: string; request_id: string; beneficiary_id: string; transfer_currency: string; transfer_amount: string; status: string; usdCents: bigint };

/** Units of currency per 1 USD (test-only). */
const RATES: Record<string, string> = { USD: '1', GBP: '0.79', EUR: '0.92', BHD: '0.376', SAR: '3.75' };

function scaled(value: string, scale: number): bigint {
  const [w = '0', f = ''] = value.split('.');
  return BigInt(w) * 10n ** BigInt(scale) + BigInt((f + '0'.repeat(scale)).slice(0, scale) || '0');
}

export class SimulatedAirwallex implements AirwallexTransport {
  readonly clientId = 'sim-awx-client';
  readonly apiKey = 'sim-awx-key';
  usdCents: bigint;
  readonly requests = new Map<SimAirwallexEndpoint, number>();
  readonly transfers = new Map<string, SimTransfer>();
  logins = 0;
  private readonly beneficiaries = new Map<string, Record<string, unknown>>();
  private readonly tokens = new Map<string, number>();
  private readonly faults: { endpoint: SimAirwallexEndpoint; fault: SimAirwallexFault }[] = [];
  private readonly nowMs: () => number;
  private seq = 0;

  constructor(input: { readonly nowMs: () => number; readonly usdCents?: bigint }) {
    this.nowMs = input.nowMs;
    this.usdCents = input.usdCents ?? 100_000n;
  }

  injectFault(endpoint: SimAirwallexEndpoint, fault: SimAirwallexFault): void {
    this.faults.push({ endpoint, fault });
  }

  advance(id: string, status: string): void {
    const t = this.transfers.get(id);
    if (!t) throw new Error(`no transfer ${id}`);
    t.status = status;
    if (status === 'CANCELLED') {
      this.usdCents += t.usdCents;
      t.usdCents = 0n;
    }
  }

  settleAll(): void {
    for (const t of this.transfers.values()) if (['SCHEDULED', 'PROCESSING', 'SENT'].includes(t.status)) t.status = 'PAID';
  }

  revokeTokens(): void {
    this.tokens.clear();
  }

  async send(request: AirwallexHttpRequest): Promise<AirwallexHttpResponse> {
    const endpoint = this.classify(request);
    this.requests.set(endpoint, (this.requests.get(endpoint) ?? 0) + 1);
    const i = this.faults.findIndex((f) => f.endpoint === endpoint);
    const fault = i === -1 ? null : this.faults.splice(i, 1)[0]!.fault;
    if (fault === 'TIMEOUT_BEFORE_PROCESSING') throw new AirwallexTransportError('TIMEOUT', `${endpoint}: simulated timeout`);
    if (fault === 'SERVER_ERROR') return this.json(500, { code: 'service_unavailable', message: 'Service unavailable' });
    if (fault === 'RATE_LIMIT') return this.json(429, { code: 'too_many_requests', message: 'Too many requests' });
    const response = this.handle(endpoint, request);
    if (fault === 'TIMEOUT_AFTER_PROCESSING') throw new AirwallexTransportError('TIMEOUT', `${endpoint}: simulated timeout after processing`);
    return response;
  }

  private classify(request: AirwallexHttpRequest): SimAirwallexEndpoint {
    if (request.path === '/api/v1/authentication/login') return 'LOGIN';
    if (request.path === '/api/v1/beneficiaries/create') return 'BENEFICIARY';
    if (request.path === '/api/v1/transfers/create') return 'TRANSFER_CREATE';
    if (request.path.startsWith('/api/v1/transfers')) return 'TRANSFER_LIST';
    return 'BALANCES';
  }

  private handle(endpoint: SimAirwallexEndpoint, request: AirwallexHttpRequest): AirwallexHttpResponse {
    if (endpoint === 'LOGIN') {
      if (request.headers['x-client-id'] !== this.clientId || request.headers['x-api-key'] !== this.apiKey) {
        return this.json(401, { code: 'credentials_invalid', message: 'Invalid credentials' });
      }
      this.logins += 1;
      const token = `tok_${this.logins}`;
      const expires = this.nowMs() + 30 * 60_000;
      this.tokens.set(token, expires);
      // Airwallex format: +0000 offset.
      return this.json(201, { token, expires_at: new Date(expires).toISOString().replace('Z', '+0000').replace('.000', '') });
    }
    const auth = request.headers.Authorization ?? '';
    const expires = this.tokens.get(auth.replace(/^Bearer /, ''));
    if (expires === undefined || expires <= this.nowMs()) return this.json(401, { code: 'credentials_expired', message: 'Token expired' });

    switch (endpoint) {
      case 'BENEFICIARY': {
        const body = JSON.parse(request.body) as { beneficiary?: { bank_details?: Record<string, string> }; transfer_methods?: string[] };
        const bd = body.beneficiary?.bank_details;
        for (const k of ['account_currency', 'account_name', 'bank_country_code']) {
          if (!bd?.[k]) return this.json(400, { code: 'field_required', message: `beneficiary.bank_details.${k} is required` });
        }
        if (!body.transfer_methods?.length) return this.json(400, { code: 'field_required', message: 'transfer_methods is required' });
        this.seq += 1;
        const id = `ben-${String(this.seq).padStart(6, '0')}`;
        this.beneficiaries.set(id, body as Record<string, unknown>);
        return this.json(201, { id, ...body });
      }
      case 'TRANSFER_CREATE': {
        const amountMatch = /"transfer_amount":([0-9]+(?:\.[0-9]+)?)/.exec(request.body);
        const body = JSON.parse(request.body) as Record<string, string>;
        for (const k of ['request_id', 'reason', 'reference', 'transfer_currency']) {
          if (!body[k]) return this.json(400, { code: 'field_required', message: `${k} is required` });
        }
        if (!this.beneficiaries.has(body.beneficiary_id ?? '')) return this.json(400, { code: 'invalid_argument', message: 'beneficiary not found' });
        if ([...this.transfers.values()].some((t) => t.request_id === body.request_id)) {
          return this.json(400, { code: 'request_id_duplicate', message: 'request_id has been used' });
        }
        if (!amountMatch) return this.json(400, { code: 'field_required', message: 'transfer_amount is required' });
        const rate = RATES[body.transfer_currency!];
        if (!rate) return this.json(400, { code: 'invalid_argument', message: 'unsupported currency' });
        const usdCents = (scaled(amountMatch[1]!, 6) * 100n + scaled(rate, 6) - 1n) / scaled(rate, 6);
        if (usdCents > this.usdCents) return this.json(400, { code: 'insufficient_fund', message: 'Insufficient balance' });
        this.usdCents -= usdCents;
        this.seq += 1;
        const id = `tr-${String(this.seq).padStart(6, '0')}`;
        const transfer: SimTransfer = {
          id,
          request_id: body.request_id!,
          beneficiary_id: body.beneficiary_id!,
          transfer_currency: body.transfer_currency!,
          transfer_amount: amountMatch[1]!,
          status: 'SCHEDULED',
          usdCents,
        };
        this.transfers.set(id, transfer);
        return this.json(201, { id, request_id: transfer.request_id, status: transfer.status, short_reference_id: `P${this.seq}` });
      }
      case 'TRANSFER_LIST': {
        const q = new URLSearchParams(request.path.split('?')[1] ?? '');
        const rid = q.get('request_id');
        const items = [...this.transfers.values()]
          .filter((t) => !rid || t.request_id === rid)
          .map(({ usdCents: _u, ...t }) => t);
        return this.json(200, { items, has_more: false });
      }
      case 'BALANCES':
        return this.json(200, [{ account_type: 'cash', currency: 'USD', available_amount: Number(this.usdCents) / 100, pending_amount: 0 }]);
      default:
        return this.json(404, { code: 'not_found', message: 'not found' });
    }
  }

  private json(status: number, payload: unknown): AirwallexHttpResponse {
    return { status, body: JSON.stringify(payload) };
  }
}
