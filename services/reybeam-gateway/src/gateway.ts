import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import { asCustomerId } from '../../../packages/domain/src/customer.ts';
import { asUtcInstant } from '../../../packages/domain/src/time.ts';
import { Money } from '../../../packages/money/src/money.ts';
import {
  executeReyBeamCommandAsync,
  isMoneyMovingReyBeamCommand,
  createInMemoryReyBeamCommandIdempotencyStore,
  createMessagingSimulator,
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  type ReyBeamCommandDependencies,
  type ReyBeamCommandInput,
  type ReyBeamCommandName,
  type ReyBeamRequestMoneyEvidenceSealInput,
  type ReyBeamMessagingParticipantPolicy,
  type ReyBeamRequestMoneyMessage,
  withReyBeamOfflinePolicyFacts,
} from '@solstice/reybeam';
import { PRODUCT_DEMAND_USD_GB, SOLSTICE_UK } from '../../accounts/src/catalog.ts';
import { createReyBeamKernelSettlementPorts } from '../../accounts/src/reybeam-settlement-ports.ts';
import type { SimulationRuntime } from '../../accounts/src/runtime.ts';
import { evaluateReyBeamInfrastructure, type ReyBeamGatewayInfrastructureState } from './infrastructure.ts';

export type ReyBeamGatewayOptions = Readonly<{
  readonly runtime: SimulationRuntime;
  readonly host?: string;
  readonly port?: number;
  readonly stampKey?: string;
  readonly infrastructure?: Partial<ReyBeamGatewayInfrastructureState>;
  readonly customerIdForFacts?: string;
}>;

export type RunningReyBeamCommandGateway = Readonly<{
  readonly url: string;
  readonly deps: ReyBeamCommandDependencies;
  readonly close: () => Promise<void>;
}>;

class InMemoryEvidencePort {
  readonly sealed: ReyBeamRequestMoneyEvidenceSealInput[] = [];
  private seq = 0;
  seal(input: ReyBeamRequestMoneyEvidenceSealInput) {
    this.sealed.push(input);
    this.seq += 1;
    return Object.freeze({ evidenceRecordId: `ev_gateway_${this.seq}` });
  }
}

const ROUTE_BY_SUFFIX: Record<string, ReyBeamCommandName> = {
  'create-offline-delegation': 'CREATE_OFFLINE_DELEGATION',
  'beam-payment': 'BEAM_PAYMENT',
  'send-message': 'SEND_MESSAGE',
  'create-money-request': 'CREATE_MONEY_REQUEST',
  'accept-money-request': 'ACCEPT_MONEY_REQUEST',
  'decline-money-request': 'DECLINE_MONEY_REQUEST',
};

function json(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(payload);
}

async function readBody(req: IncomingMessage, limit = 64 * 1024): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    total += buf.length;
    if (total > limit) {
      throw new Error('body too large');
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function commandFromPath(path: string): ReyBeamCommandName | null {
  const match = /^\/api\/v1\/reybeam\/commands\/([^/]+)$/.exec(path);
  if (!match) {
    return null;
  }
  return ROUTE_BY_SUFFIX[match[1] ?? ''] ?? null;
}

export function buildReyBeamGatewayDependencies(options: ReyBeamGatewayOptions): ReyBeamCommandDependencies {
  const evidence = new InMemoryEvidencePort();
  const stampKey = options.stampKey ?? 'reybeam-gateway-stamp-key';
  const customerKey = options.customerIdForFacts ?? 'cust_reybeam_gateway';
  return Object.freeze({
    now: () => options.runtime.clock.now(),
    stampKey,
    idempotency: createInMemoryReyBeamCommandIdempotencyStore(),
    messaging: createMessagingSimulator({ approved_senders: ['identity:sender', 'hin:alice.offline.v0'] }),
    settlementPorts: createReyBeamKernelSettlementPorts(options.runtime),
    kernelFacts: ({ actorId, amount }) => {
      const customer = options.runtime.customers.get(asCustomerId(customerKey));
      if (!customer) {
        throw new Error(`expected customer ${customerKey} for kernel facts`);
      }
      const base = Object.freeze({
        actor: Object.freeze({
          id: actorId,
          capabilities: Object.freeze([REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE]),
        }),
        customer,
        identity: options.runtime.identity.service.identityFactsFor(actorId),
        jurisdiction: customer.jurisdiction,
        product: PRODUCT_DEMAND_USD_GB,
        legalEntity: SOLSTICE_UK,
        amount,
      });
      return withReyBeamOfflinePolicyFacts(base as Record<string, unknown>, amount, {
        device_id: 'dev_reybeam_gateway_sim',
        device_spend_minor_before: 0n,
        beams_in_sync_window: 0,
        delegation_status: 'ACTIVE',
      });
    },
    moneyRequestPolicy: Object.freeze({
      isApprovedSender: (input) => input.sender_ref === 'hin:alice.offline.v0',
    } satisfies ReyBeamMessagingParticipantPolicy),
    moneyRequestEvidence: evidence,
  });
}

export async function handleReyBeamGatewayRequest(input: {
  readonly method: string;
  readonly path: string;
  readonly body: string;
  readonly idempotencyHeader?: string;
  readonly actorId: string;
  readonly deps: ReyBeamCommandDependencies;
  readonly infrastructure: ReyBeamGatewayInfrastructureState;
}): Promise<{ readonly status: number; readonly body: unknown }> {
  if (input.method !== 'POST') {
    return { status: 405, body: { error: 'method_not_allowed' } };
  }
  const commandName = commandFromPath(input.path);
  if (!commandName) {
    return { status: 404, body: { error: 'not_found' } };
  }

  const moneyMoving = isMoneyMovingReyBeamCommand(commandName);
  const infra = evaluateReyBeamInfrastructure(input.infrastructure, {
    command: commandName,
    moneyMoving,
    actorId: input.actorId,
    ...(moneyMoving
      ? { requiredCapability: REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE }
      : {}),
  });
  if (!infra.ok) {
    return { status: infra.httpStatus, body: { error: infra.code, message: infra.message } };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(input.body) as Record<string, unknown>;
  } catch {
    return { status: 400, body: { error: 'invalid_json' } };
  }

  const idempotencyKey =
    (typeof parsed.idempotencyKey === 'string' ? parsed.idempotencyKey : undefined) ??
    input.idempotencyHeader;
  if (moneyMoving && (!idempotencyKey || idempotencyKey.trim().length < 8)) {
    return {
      status: 400,
      body: { error: 'idempotency_required', message: 'Idempotency-Key header or body idempotencyKey required' },
    };
  }

  let commandInput = parseCommandBody(commandName, parsed, idempotencyKey);
  if ('error' in commandInput) {
    return { status: 400, body: commandInput };
  }
  if (moneyMoving) {
    commandInput = bindMoneyCommandActor(commandInput, input.actorId);
  }

  const outcome = await executeReyBeamCommandAsync(input.deps, commandInput);
  if (outcome.kind === 'idempotency_required') {
    return { status: 400, body: { error: 'idempotency_required', message: outcome.message } };
  }
  if (outcome.kind === 'validation_error') {
    return { status: 400, body: { error: 'validation_failed', message: outcome.message } };
  }
  return {
    status: 200,
    body: Object.freeze({
      command: commandName,
      replay: outcome.replay,
      result: serializeCommandResult(outcome.result),
    }),
  };
}

function bindMoneyCommandActor(input: ReyBeamCommandInput, actorId: string): ReyBeamCommandInput {
  if (input.command === 'BEAM_PAYMENT' || input.command === 'ACCEPT_MONEY_REQUEST') {
    return Object.freeze({ ...input, actorId });
  }
  return input;
}

function parseCommandBody(
  command: ReyBeamCommandName,
  body: Record<string, unknown>,
  idempotencyKey: string | undefined,
): ReyBeamCommandInput | { error: string } {
  switch (command) {
    case 'CREATE_OFFLINE_DELEGATION': {
      const allowedPartitions = Array.isArray(body.allowed_partitions)
        ? (body.allowed_partitions as string[])
        : undefined;
      return Object.freeze({
        command,
        max_hops: Number(body.max_hops ?? 0),
        ...(allowedPartitions !== undefined ? { allowed_partitions: allowedPartitions } : {}),
      });
    }
    case 'BEAM_PAYMENT':
      return Object.freeze({
        command,
        idempotencyKey: idempotencyKey!,
        actorId: String(body.actorId ?? ''),
        sender_account_id: String(body.sender_account_id ?? ''),
        recipient_account_id: String(body.recipient_account_id ?? ''),
        recipient_ref: String(body.recipient_ref ?? ''),
        amount_minor_units: String(body.amount_minor_units ?? ''),
        currency: String(body.currency ?? 'USD'),
        memo: String(body.memo ?? ''),
        object_id: String(body.object_id ?? ''),
        object_key: String(body.object_key ?? ''),
        envelope_digest: String(body.envelope_digest ?? ''),
        lifetime_deadline: asUtcInstant(String(body.lifetime_deadline ?? '')),
        authority_digest: String(body.authority_digest ?? ''),
      });
    case 'SEND_MESSAGE':
      return Object.freeze({
        command,
        message_id: String(body.message_id ?? ''),
        sender_ref: String(body.sender_ref ?? ''),
        recipient_ref: String(body.recipient_ref ?? ''),
        body_utf8: String(body.body_utf8 ?? ''),
      });
    case 'CREATE_MONEY_REQUEST':
      return Object.freeze({
        command,
        request_id: String(body.request_id ?? ''),
        requester_ref: String(body.requester_ref ?? ''),
        payer_ref: String(body.payer_ref ?? ''),
        recipient_ref: String(body.recipient_ref ?? ''),
        recipient_sovereign_cell_id: String(body.recipient_sovereign_cell_id ?? ''),
        amount_minor_units: String(body.amount_minor_units ?? ''),
        currency: String(body.currency ?? 'USD'),
        purpose: String(body.purpose ?? ''),
        expires_at: asUtcInstant(String(body.expires_at ?? '')),
        sovereign_cell_id: String(body.sovereign_cell_id ?? ''),
        object_id: String(body.object_id ?? ''),
        object_key: String(body.object_key ?? ''),
        envelope_digest: String(body.envelope_digest ?? ''),
        conversation_id: String(body.conversation_id ?? ''),
      });
    case 'ACCEPT_MONEY_REQUEST':
      return Object.freeze({
        command,
        idempotencyKey: idempotencyKey!,
        actorId: String(body.actorId ?? ''),
        message: body.message as ReyBeamRequestMoneyMessage,
        sender_account_id: String(body.sender_account_id ?? ''),
        recipient_account_id: String(body.recipient_account_id ?? ''),
        authority_digest: String(body.authority_digest ?? ''),
      });
    case 'DECLINE_MONEY_REQUEST':
      return Object.freeze({
        command,
        message: body.message as ReyBeamRequestMoneyMessage,
      });
    default:
      return { error: 'unsupported_command' };
  }
}

function serializeCommandResult(result: unknown): unknown {
  return JSON.parse(
    JSON.stringify(result, (_key, value) => {
      if (typeof value === 'bigint') {
        return value.toString();
      }
      if (value instanceof Uint8Array) {
        return Buffer.from(value).toString('base64');
      }
      return value;
    }),
  );
}

export async function startReyBeamGateway(options: ReyBeamGatewayOptions): Promise<RunningReyBeamCommandGateway> {
  const host = options.host ?? '127.0.0.1';
  const deps = buildReyBeamGatewayDependencies(options);
  const infrastructure: ReyBeamGatewayInfrastructureState = Object.freeze({
    moneyCommandsEnabled: options.infrastructure?.moneyCommandsEnabled ?? true,
    messagingCommandsEnabled: options.infrastructure?.messagingCommandsEnabled ?? true,
    actorCapabilities:
      options.infrastructure?.actorCapabilities ??
      new Set([REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE]),
  });

  const server: Server = createServer((req, res) => {
    void (async () => {
      try {
        const path = req.url?.split('?')[0] ?? '';
        const body = await readBody(req);
        const idempotencyHeader =
          typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : undefined;
        const handled = await handleReyBeamGatewayRequest({
          method: req.method ?? 'GET',
          path,
          body,
          actorId: typeof req.headers['x-reybeam-actor-id'] === 'string' ? req.headers['x-reybeam-actor-id'] : 'operator_1',
          deps,
          infrastructure,
          ...(idempotencyHeader !== undefined ? { idempotencyHeader } : {}),
        });
        json(res, handled.status, handled.body);
      } catch (error) {
        json(res, 500, { error: 'internal_error', message: error instanceof Error ? error.message : String(error) });
      }
    })();
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('reybeam gateway failed to bind');
  }
  return Object.freeze({
    url: `http://${host}:${address.port}`,
    deps,
    close: async () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  });
}