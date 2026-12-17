/**
 * Consumer BFF — ReyBeam simulation gateway (read models + simulated command).
 * Orchestration only: no ledger mutation, no Execution Authority, no live radio.
 */

import { ENVIRONMENT } from '../../../../packages/config/src/flags.ts';
import { bffError, type BffErrorEnvelope } from './errors.ts';
import type { BffPrincipal } from './ports.ts';

export const REYBEAM_BFF_ROUTES = [
  'GET /api/v1/reybeam/offline-reserve',
  'GET /api/v1/reybeam/beams/recent',
  'GET /api/v1/reybeam/money-requests/pending',
  'POST /api/v1/reybeam/commands/beam-payment',
] as const;

type DispatchRequest = {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
  readonly idempotencyKey?: string;
};

type DispatchResponse = {
  readonly status: number;
  readonly body: unknown;
  readonly headers: Readonly<Record<string, string>>;
};

type MoneyView = {
  readonly currency: string;
  readonly minorUnits: string;
};

type BeamRow = {
  readonly beamId: string;
  readonly direction: 'OUTBOUND' | 'INBOUND';
  readonly kind: 'PAYMENT' | 'MESSAGE';
  readonly counterpartyLabel: string;
  readonly status: string;
  readonly amount: MoneyView | null;
  readonly occurredAt: string;
};

type MoneyRequestRow = {
  readonly requestId: string;
  readonly fromLabel: string;
  readonly amount: MoneyView;
  readonly memo: string | null;
  readonly status: 'PENDING';
  readonly receivedAt: string;
};

type CustomerSim = {
  beams: BeamRow[];
  pendingRequests: MoneyRequestRow[];
  reserveReservedMinor: bigint;
};

const simByCustomer = new Map<string, CustomerSim>();
const beamPaymentIdempotency = new Map<string, Record<string, unknown>>();

function commandsEnabled(): boolean {
  return (
    ENVIRONMENT === 'simulation' &&
    process.env.SUNREY_REYBEAM_SIMULATION_COMMANDS === 'true'
  );
}

function json(status: number, body: unknown, headers: Record<string, string>): DispatchResponse {
  return { status, body, headers };
}

function fail(requestId: string, errorCode: string, message: string, headers: Record<string, string>): DispatchResponse {
  const body: BffErrorEnvelope = bffError({
    errorCode,
    category: errorCode === 'FEATURE_UNAVAILABLE' ? 'POLICY' : 'VALIDATION',
    message,
    retryable: false,
    requestId,
  });
  return json(errorCode === 'FEATURE_UNAVAILABLE' ? 403 : 400, body, headers);
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function simFor(principal: BffPrincipal): CustomerSim {
  const key = principal.customerId;
  let row = simByCustomer.get(key);
  if (!row) {
    const now = new Date().toISOString();
    row = {
      reserveReservedMinor: 1_200n,
      pendingRequests: [
        {
          requestId: 'req_sim_coffee',
          fromLabel: 'Approved contact (sim)',
          amount: { currency: 'USD', minorUnits: '450' },
          memo: 'Coffee reimbursement',
          status: 'PENDING',
          receivedAt: now,
        },
      ],
      beams: [
        {
          beamId: 'beam_sim_out_1',
          direction: 'OUTBOUND',
          kind: 'PAYMENT',
          counterpartyLabel: 'Nearby SunRey member',
          status: 'SIMULATED_RELAYING',
          amount: { currency: 'USD', minorUnits: '2500' },
          occurredAt: now,
        },
        {
          beamId: 'beam_sim_in_1',
          direction: 'INBOUND',
          kind: 'MESSAGE',
          counterpartyLabel: 'Approved contact (sim)',
          status: 'DELIVERED_OFFLINE',
          amount: null,
          occurredAt: now,
        },
      ],
    };
    simByCustomer.set(key, row);
  }
  return row;
}

function offlineReserveView(principal: BffPrincipal, requestId: string): Record<string, unknown> {
  const sim = simFor(principal);
  const limitMinor = 5_000n;
  const reserved = sim.reserveReservedMinor;
  const available = limitMinor > reserved ? limitMinor - reserved : 0n;
  return {
    schema: 'sunrey.consumer.reybeam.offline-reserve.v1',
    requestId,
    environment: ENVIRONMENT,
    simulationOnly: true,
    productionMoneyMovement: false,
    liveTransportActive: false,
    commandsEnabled: commandsEnabled(),
    reserve: {
      currency: 'USD',
      limitMinorUnits: limitMinor.toString(),
      reservedMinorUnits: reserved.toString(),
      availableMinorUnits: available.toString(),
      state: 'SIMULATION_ONLY',
    },
    disclosure:
      'Offline reserve figures are simulated. Live offline transfer capabilities remain licence-gated and inactive.',
  };
}

function recentBeamsView(principal: BffPrincipal, requestId: string): Record<string, unknown> {
  const sim = simFor(principal);
  return {
    schema: 'sunrey.consumer.reybeam.recent-beams.v1',
    requestId,
    simulationOnly: true,
    productionMoneyMovement: false,
    items: sim.beams,
  };
}

function pendingMoneyRequestsView(principal: BffPrincipal, requestId: string): Record<string, unknown> {
  const sim = simFor(principal);
  return {
    schema: 'sunrey.consumer.reybeam.money-requests.v1',
    requestId,
    simulationOnly: true,
    productionMoneyMovement: false,
    items: sim.pendingRequests,
  };
}

function parseAmountMinor(rec: Record<string, unknown>): bigint | null {
  const raw = rec.amountMinorUnits ?? rec.amount_minor_units;
  if (typeof raw === 'string' && /^-?\d+$/.test(raw.trim())) return BigInt(raw.trim());
  if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0) return BigInt(raw);
  return null;
}

function beamPayment(
  principal: BffPrincipal,
  requestId: string,
  body: unknown,
  idempotencyKey: string | undefined,
  headers: Record<string, string>,
): DispatchResponse {
  if (!commandsEnabled()) {
    return fail(
      requestId,
      'FEATURE_UNAVAILABLE',
      'ReyBeam simulated commands are disabled. Set SUNREY_REYBEAM_SIMULATION_COMMANDS=true in simulation only.',
      headers,
    );
  }
  const rec = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const amountMinor = parseAmountMinor(rec);
  const currency = (str(rec.currency) ?? 'USD').toUpperCase();
  if (amountMinor === null || amountMinor <= 0n) {
    return fail(requestId, 'VALIDATION', 'amountMinorUnits must be a positive integer string', headers);
  }
  if (idempotencyKey) {
    const cached = beamPaymentIdempotency.get(`${principal.customerId}:${idempotencyKey}`);
    if (cached) {
      return json(201, cached, headers);
    }
  }
  const sim = simFor(principal);
  const beamId = `beam_sim_${idempotencyKey?.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24) || requestId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`;
  const counterpartyLabel = str(rec.recipientLabel) ?? 'Nearby SunRey member';
  const occurredAt = new Date().toISOString();
  const row: BeamRow = {
    beamId,
    direction: 'OUTBOUND',
    kind: 'PAYMENT',
    counterpartyLabel,
    status: 'SIMULATED_QUEUED',
    amount: { currency, minorUnits: amountMinor.toString() },
    occurredAt,
  };
  sim.beams = [row, ...sim.beams].slice(0, 20);
  if (sim.reserveReservedMinor + amountMinor <= 5_000n) {
    sim.reserveReservedMinor += amountMinor;
  }
  const accepted = {
    schema: 'sunrey.consumer.reybeam.beam-payment.v1',
    requestId,
    simulationOnly: true,
    productionMoneyMovement: false,
    beamId,
    state: 'SIMULATED_QUEUED',
    message: 'Simulated beam queued for offline relay. No real money moved.',
    beam: row,
  };
  if (idempotencyKey) {
    beamPaymentIdempotency.set(`${principal.customerId}:${idempotencyKey}`, accepted);
  }
  return json(201, accepted, headers);
}

/** Returns a response when the path is a ReyBeam route; otherwise null. */
export function dispatchReybeam(
  request: DispatchRequest,
  principal: BffPrincipal,
  requestId: string,
  headers: Readonly<Record<string, string>>,
): DispatchResponse | null {
  if (!request.path.startsWith('/api/v1/reybeam')) {
    return null;
  }
  const h = { ...headers };
  const { method, path } = request;
  if (path === '/api/v1/reybeam/offline-reserve' && method === 'GET') {
    return json(200, offlineReserveView(principal, requestId), h);
  }
  if (path === '/api/v1/reybeam/beams/recent' && method === 'GET') {
    return json(200, recentBeamsView(principal, requestId), h);
  }
  if (path === '/api/v1/reybeam/money-requests/pending' && method === 'GET') {
    return json(200, pendingMoneyRequestsView(principal, requestId), h);
  }
  if (path === '/api/v1/reybeam/commands/beam-payment' && method === 'POST') {
    return beamPayment(principal, requestId, request.body, request.idempotencyKey, h);
  }
  return json(
    404,
    bffError({
      errorCode: 'NOT_FOUND',
      category: 'NOT_FOUND',
      message: 'reybeam resource not found',
      retryable: false,
      requestId,
    }),
    h,
  );
}

/** Test-only reset */
export function resetReybeamSimulationForTests(): void {
  simByCustomer.clear();
  beamPaymentIdempotency.clear();
}