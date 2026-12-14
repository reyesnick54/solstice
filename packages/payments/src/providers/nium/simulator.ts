import { NiumTransportError, type NiumHttpRequest, type NiumHttpResponse, type NiumTransport } from './transport.ts';

/**
 * In-memory Nium for tests. Follows Nium's documented paths, x-api-key auth,
 * x-request-id idempotency (first response replayed), externalId duplicate
 * rejection, payout statuses and the externalId audit lookup. Response field
 * names, FX rates and the wallet shape are simulator assumptions.
 */

export type SimNiumFault = 'TIMEOUT_BEFORE_PROCESSING' | 'TIMEOUT_AFTER_PROCESSING' | 'SERVER_ERROR' | 'RATE_LIMIT';
export type SimNiumEndpoint = 'CLIENT' | 'BENEFICIARY' | 'REMITTANCE' | 'AUDIT' | 'WALLET';

type SimRemittance = {
  srn: string;
  externalId: string;
  beneficiaryId: string;
  currency: string;
  amount: string;
  history: { status: string; subStatus: string | null; at: string }[];
};

/** Simulator FX: units of payout currency per 1 USD (assumption, test-only). */
const SIM_RATES: Record<string, { per: string; decimals: number }> = {
  USD: { per: '1', decimals: 2 },
  GBP: { per: '0.79', decimals: 2 },
  EUR: { per: '0.92', decimals: 2 },
  SAR: { per: '3.75', decimals: 2 },
  BHD: { per: '0.376', decimals: 3 },
};

function toScaled(value: string, scale: number): bigint {
  const [w = '0', f = ''] = value.split('.');
  return BigInt(w) * 10n ** BigInt(scale) + BigInt((f + '0'.repeat(scale)).slice(0, scale) || '0');
}

export class SimulatedNium implements NiumTransport {
  readonly apiKey: string;
  readonly clientHashId: string;
  readonly customerHashId: string;
  readonly walletHashId: string;
  /** Company wallet balance in USD cents. */
  usdCents: bigint;
  readonly requests = new Map<SimNiumEndpoint, number>();
  readonly remittances = new Map<string, SimRemittance>();
  private readonly beneficiaries = new Map<string, Record<string, string>>();
  private readonly idempotent = new Map<string, NiumHttpResponse>();
  private readonly faults: { endpoint: SimNiumEndpoint; fault: SimNiumFault }[] = [];
  private seq = 0;
  private readonly now: () => string;

  constructor(input: { readonly now: () => string; readonly usdCents?: bigint }) {
    this.apiKey = 'sim-nium-key';
    this.clientHashId = 'c0ffee00-0000-4000-8000-000000000001';
    this.customerHashId = 'c0ffee00-0000-4000-8000-000000000002';
    this.walletHashId = 'c0ffee00-0000-4000-8000-000000000003';
    this.now = input.now;
    this.usdCents = input.usdCents ?? 100_000n;
  }

  // ---- test controls ----
  injectFault(endpoint: SimNiumEndpoint, fault: SimNiumFault): void {
    this.faults.push({ endpoint, fault });
  }

  advance(srn: string, status: string, subStatus: string | null = null): void {
    const r = this.remittances.get(srn);
    if (!r) throw new Error(`no remittance ${srn}`);
    r.history.push({ status, subStatus, at: this.now() });
    if (status === 'RETURN' || status === 'REJECTED' || status === 'FAILED') this.refund(r);
  }

  /** Moves every open remittance to PAID, as sandbox auto-progression would. */
  settleAll(): void {
    for (const r of this.remittances.values()) {
      const last = r.history.at(-1)!.status;
      if (['INITIATED', 'IN_PROGRESS', 'COMPLIANCE_COMPLETED', 'SENT_TO_BANK'].includes(last)) {
        r.history.push({ status: 'SENT_TO_BANK', subStatus: null, at: this.now() });
        r.history.push({ status: 'PAID', subStatus: 'SENT_TO_BENEFICIARY_BANK', at: this.now() });
      }
    }
  }

  bySrnExternal(externalId: string): SimRemittance | undefined {
    return [...this.remittances.values()].find((r) => r.externalId === externalId);
  }

  // ---- transport ----
  async send(request: NiumHttpRequest): Promise<NiumHttpResponse> {
    const endpoint = this.classify(request);
    this.requests.set(endpoint, (this.requests.get(endpoint) ?? 0) + 1);
    const i = this.faults.findIndex((f) => f.endpoint === endpoint);
    const fault = i === -1 ? null : this.faults.splice(i, 1)[0]!.fault;
    if (fault === 'TIMEOUT_BEFORE_PROCESSING') throw new NiumTransportError('TIMEOUT', `${endpoint}: simulated timeout`);
    if (fault === 'SERVER_ERROR') return this.json(500, { message: 'Internal server error' });
    if (fault === 'RATE_LIMIT') return this.json(429, { message: 'Too many requests' });

    if (request.headers['x-api-key'] !== this.apiKey) return this.json(401, { message: 'Unauthorized' });

    const idem = request.method === 'POST' ? request.headers['x-request-id'] : undefined;
    let response: NiumHttpResponse;
    if (idem && this.idempotent.has(idem)) {
      response = this.idempotent.get(idem)!;
    } else {
      response = this.handle(endpoint, request);
      if (idem) this.idempotent.set(idem, response);
    }
    if (fault === 'TIMEOUT_AFTER_PROCESSING') throw new NiumTransportError('TIMEOUT', `${endpoint}: simulated timeout after processing`);
    return response;
  }

  private classify(request: NiumHttpRequest): SimNiumEndpoint {
    if (request.path.endsWith('/beneficiaries')) return 'BENEFICIARY';
    if (request.path.endsWith('/audit')) return 'AUDIT';
    if (request.path.endsWith('/remittance')) return 'REMITTANCE';
    if (request.path.includes('/wallet/')) return 'WALLET';
    return 'CLIENT';
  }

  private handle(endpoint: SimNiumEndpoint, request: NiumHttpRequest): NiumHttpResponse {
    const base = `/client/${this.clientHashId}`;
    if (!request.path.includes(base)) return this.json(404, { message: 'Client not found' });
    if (endpoint !== 'CLIENT' && !request.path.includes(`/customer/${this.customerHashId}`)) {
      return this.json(404, { message: 'Customer not found' });
    }
    if ((endpoint === 'REMITTANCE' || endpoint === 'AUDIT' || endpoint === 'WALLET') && !request.path.includes(`/wallet/${this.walletHashId}`)) {
      return this.json(404, { message: 'Wallet not found' });
    }
    switch (endpoint) {
      case 'CLIENT':
        return this.json(200, { name: 'SunRey Technology Inc.', clientHashId: this.clientHashId });
      case 'WALLET':
        return this.json(200, { balances: [{ curSymbol: 'USD', balance: Number(this.usdCents) / 100 }] });
      case 'BENEFICIARY': {
        const body = JSON.parse(request.body) as Record<string, string>;
        for (const k of ['beneficiaryName', 'beneficiaryAccountType', 'beneficiaryCountryCode', 'destinationCurrency', 'payoutMethod']) {
          if (!body[k]) return this.json(400, { message: `${k} is required` });
        }
        this.seq += 1;
        const id = `ben_${String(this.seq).padStart(6, '0')}`;
        this.beneficiaries.set(id, body);
        return this.json(200, { beneficiaryHashId: id });
      }
      case 'REMITTANCE': {
        // Parse the amount from the raw text so the simulator never round-trips it through a float.
        const amountMatch = /"destinationAmount":([0-9]+(?:\.[0-9]+)?)/.exec(request.body);
        const body = JSON.parse(request.body) as { beneficiary?: { id?: string }; externalId?: string; purposeCode?: string };
        const beneficiary = body.beneficiary?.id ? this.beneficiaries.get(body.beneficiary.id) : undefined;
        if (!beneficiary) return this.json(400, { message: 'Invalid beneficiary' });
        if (!amountMatch) return this.json(400, { message: 'destinationAmount is required' });
        if (!body.purposeCode) return this.json(400, { message: 'purposeCode is required' });
        if (body.externalId && this.bySrnExternal(body.externalId)) {
          return this.json(400, { message: 'Duplicate externalId' });
        }
        const currency = beneficiary.destinationCurrency!;
        const rate = SIM_RATES[currency];
        if (!rate) return this.json(400, { message: `Unsupported currency ${currency}` });
        // USD cost = amount / rate, in cents, rounded up.
        const amountScaled = toScaled(amountMatch[1]!, 6);
        const perScaled = toScaled(rate.per, 6);
        const usdCents = (amountScaled * 100n + perScaled - 1n) / perScaled;
        if (usdCents > this.usdCents) return this.json(400, { message: 'Insufficient wallet balance' });
        this.usdCents -= usdCents;
        this.seq += 1;
        const srn = `RT${String(this.seq).padStart(10, '0')}`;
        this.remittances.set(srn, {
          srn,
          externalId: body.externalId ?? srn,
          beneficiaryId: body.beneficiary!.id!,
          currency,
          amount: amountMatch[1]!,
          history: [{ status: 'INITIATED', subStatus: null, at: this.now() }],
        });
        (this.remittances.get(srn) as SimRemittance & { usdCents?: bigint }).usdCents = usdCents;
        return this.json(200, { system_reference_number: srn, message: 'Remit request received' });
      }
      case 'AUDIT': {
        const parts = request.path.split('/');
        const id = parts[parts.length - 2]!;
        const r = request.headers.externalId === 'true' ? this.bySrnExternal(id) : this.remittances.get(id);
        if (!r) return this.json(404, { message: 'Transaction not found' });
        return this.json(
          200,
          r.history.map((h) => ({ status: h.status, subStatus: h.subStatus, systemReferenceNumber: r.srn, createdAt: h.at })),
        );
      }
    }
  }

  private refund(r: SimRemittance): void {
    const cents = (r as SimRemittance & { usdCents?: bigint }).usdCents ?? 0n;
    this.usdCents += cents;
    (r as SimRemittance & { usdCents?: bigint }).usdCents = 0n;
  }

  private json(status: number, payload: unknown): NiumHttpResponse {
    return { status, body: JSON.stringify(payload) };
  }
}
