import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import { createImmutableApplicationObject } from '../application/application-object.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../ids.ts';
import {
  acceptRequestMoneyMessage,
  createRequestMoneyMessage,
  declineRequestMoneyMessage,
  deliverRequestMoneyMessage,
  type ReyBeamMessagingParticipantPolicy,
  type ReyBeamRequestMoneyEvidencePort,
  type ReyBeamRequestMoneyMessage,
} from '../messaging/request-money.ts';

export type { ReyBeamMessagingParticipantPolicy } from '../messaging/request-money.ts';
import type { ReyBeamMessagingOutbound, ReyBeamMessagingPort } from '../messaging/port.ts';
import { settleOfflineTransferThroughKernel } from '../settlement/offline-transfer.ts';
import type {
  ReyBeamOfflineSettlementContext,
  ReyBeamOfflineTransferSettlementFacts,
  ReyBeamOfflineTransferSettlementPorts,
} from '../settlement/offline-transfer.ts';
import { createRelayDelegation, type RelayDelegation } from '../transport/relay-delegation.ts';
import type { ReyBeamCommandIdempotencyStore } from './idempotency.ts';
import {
  REYBEAM_COMMAND_IDEMPOTENCY_PENDING,
  commandRequestFingerprint,
  isReyBeamCommandIdempotencyPending,
} from './idempotency.ts';

export const REYBEAM_WAVE_5_COMMAND_API = 'reybeam.commands/wave5/v1' as const;

export type ReyBeamCommandName =
  | 'CREATE_OFFLINE_DELEGATION'
  | 'BEAM_PAYMENT'
  | 'SEND_MESSAGE'
  | 'CREATE_MONEY_REQUEST'
  | 'ACCEPT_MONEY_REQUEST'
  | 'DECLINE_MONEY_REQUEST';

export function isMoneyMovingReyBeamCommand(name: ReyBeamCommandName): boolean {
  return name === 'BEAM_PAYMENT' || name === 'ACCEPT_MONEY_REQUEST';
}

export type ReyBeamCommandOutcome<T> =
  | Readonly<{ readonly kind: 'ok'; readonly result: T; readonly replay: boolean }>
  | Readonly<{ readonly kind: 'idempotency_required'; readonly message: string }>
  | Readonly<{ readonly kind: 'validation_error'; readonly message: string }>;

export type ReyBeamCommandDependencies = Readonly<{
  readonly now: () => UtcInstant;
  readonly stampKey: string;
  readonly idempotency: ReyBeamCommandIdempotencyStore;
  readonly messaging: ReyBeamMessagingPort;
  readonly settlementPorts: ReyBeamOfflineTransferSettlementPorts;
  readonly kernelFacts: (input: {
    readonly actorId: string;
    readonly amount: Money;
  }) => ReyBeamOfflineTransferSettlementFacts;
  readonly moneyRequestPolicy: ReyBeamMessagingParticipantPolicy;
  readonly moneyRequestEvidence: ReyBeamRequestMoneyEvidencePort;
}>;

export type CreateOfflineDelegationInput = Readonly<{
  readonly command: 'CREATE_OFFLINE_DELEGATION';
  readonly max_hops: number;
  readonly allowed_partitions?: readonly string[];
}>;

export type BeamPaymentInput = Readonly<{
  readonly command: 'BEAM_PAYMENT';
  readonly idempotencyKey: string;
  readonly actorId: string;
  readonly sender_account_id: string;
  readonly recipient_account_id: string;
  readonly recipient_ref: string;
  readonly amount_minor_units: string;
  readonly currency: string;
  readonly memo: string;
  readonly object_id: string;
  readonly object_key: string;
  readonly envelope_digest: string;
  readonly lifetime_deadline: UtcInstant;
  readonly authority_digest: string;
}>;

export type SendMessageInput = Readonly<{
  readonly command: 'SEND_MESSAGE';
  readonly message_id: string;
  readonly sender_ref: string;
  readonly recipient_ref: string;
  readonly body_utf8: string;
}>;

export type CreateMoneyRequestInput = Readonly<{
  readonly command: 'CREATE_MONEY_REQUEST';
  readonly request_id: string;
  readonly requester_ref: string;
  readonly payer_ref: string;
  readonly recipient_ref: string;
  readonly recipient_sovereign_cell_id: string;
  readonly amount_minor_units: string;
  readonly currency: string;
  readonly purpose: string;
  readonly expires_at: UtcInstant;
  readonly sovereign_cell_id: string;
  readonly object_id: string;
  readonly object_key: string;
  readonly envelope_digest: string;
  readonly conversation_id: string;
}>;

export type AcceptMoneyRequestInput = Readonly<{
  readonly command: 'ACCEPT_MONEY_REQUEST';
  readonly idempotencyKey: string;
  readonly actorId: string;
  readonly message: ReyBeamRequestMoneyMessage;
  readonly sender_account_id: string;
  readonly recipient_account_id: string;
  readonly authority_digest: string;
}>;

export type DeclineMoneyRequestInput = Readonly<{
  readonly command: 'DECLINE_MONEY_REQUEST';
  readonly message: ReyBeamRequestMoneyMessage;
}>;

export type ReyBeamCommandInput =
  | CreateOfflineDelegationInput
  | BeamPaymentInput
  | SendMessageInput
  | CreateMoneyRequestInput
  | AcceptMoneyRequestInput
  | DeclineMoneyRequestInput;

function requireIdempotencyKey(key: string | undefined, command: ReyBeamCommandName): string | ReyBeamCommandOutcome<never> {
  const trimmed = key?.trim() ?? '';
  if (trimmed.length < 8) {
    return Object.freeze({
      kind: 'idempotency_required',
      message: `${command} requires idempotencyKey (8+ characters)`,
    });
  }
  return trimmed;
}

function mapIdempotencyBeginConflict(
  begin: Awaited<ReturnType<ReyBeamCommandIdempotencyStore['begin']>>,
): ReyBeamCommandOutcome<never> | null {
  if (begin.kind === 'fingerprint_conflict') {
    return Object.freeze({
      kind: 'validation_error',
      message: 'idempotency key reused with different request body',
    });
  }
  if (begin.kind === 'in_progress') {
    return Object.freeze({
      kind: 'validation_error',
      message: 'idempotency key already in progress for this command',
    });
  }
  return null;
}

async function withMoneyIdempotencyAsync<T>(
  deps: ReyBeamCommandDependencies,
  input: { readonly command: ReyBeamCommandName; readonly idempotencyKey: string; readonly body: unknown },
  execute: () => T | Promise<T>,
): Promise<ReyBeamCommandOutcome<T>> {
  const fingerprint = commandRequestFingerprint(input.body);
  const begin = await deps.idempotency.begin({
    command: input.command,
    idempotencyKey: input.idempotencyKey,
    fingerprint,
  });
  const conflict = mapIdempotencyBeginConflict(begin);
  if (conflict) {
    return conflict;
  }
  if (begin.kind === 'replay') {
    return Object.freeze({ kind: 'ok', result: begin.record.result as T, replay: true });
  }
  if (begin.kind !== 'execute') {
    return Object.freeze({
      kind: 'validation_error',
      message: 'unexpected idempotency begin outcome',
    });
  }
  let completed = false;
  try {
    await Promise.resolve();
    const result = await execute();
    await deps.idempotency.complete({
      command: input.command,
      idempotencyKey: input.idempotencyKey,
      fingerprint,
      result,
    });
    completed = true;
    return Object.freeze({ kind: 'ok', result, replay: false });
  } finally {
    if (!completed) {
      await deps.idempotency.abortInProgress({
        command: input.command,
        idempotencyKey: input.idempotencyKey,
      });
    }
  }
}

function withMoneyIdempotency<T>(
  deps: ReyBeamCommandDependencies,
  input: { readonly command: ReyBeamCommandName; readonly idempotencyKey: string; readonly body: unknown },
  execute: () => T,
): ReyBeamCommandOutcome<T> {
  const fingerprint = commandRequestFingerprint(input.body);
  const existing = deps.idempotency.get({
    command: input.command,
    idempotencyKey: input.idempotencyKey,
  });
  if (existing) {
    if (existing.fingerprint !== fingerprint) {
      return Object.freeze({
        kind: 'validation_error',
        message: 'idempotency key reused with different request body',
      });
    }
    if (isReyBeamCommandIdempotencyPending(existing.result)) {
      const result = execute();
      deps.idempotency.put({
        command: input.command,
        idempotencyKey: input.idempotencyKey,
        fingerprint,
        result,
      });
      return Object.freeze({ kind: 'ok', result, replay: true });
    }
    return Object.freeze({ kind: 'ok', result: existing.result as T, replay: true });
  }
  deps.idempotency.put({
    command: input.command,
    idempotencyKey: input.idempotencyKey,
    fingerprint,
    result: REYBEAM_COMMAND_IDEMPOTENCY_PENDING,
  });
  const result = execute();
  deps.idempotency.put({
    command: input.command,
    idempotencyKey: input.idempotencyKey,
    fingerprint,
    result,
  });
  return Object.freeze({ kind: 'ok', result, replay: false });
}

export function executeReyBeamCommand(
  deps: ReyBeamCommandDependencies,
  input: ReyBeamCommandInput,
): ReyBeamCommandOutcome<unknown> {
  switch (input.command) {
    case 'CREATE_OFFLINE_DELEGATION': {
      const delegation = createRelayDelegation({
        max_hops: input.max_hops,
        issued_at: deps.now(),
        ...(input.allowed_partitions !== undefined
          ? { allowed_partitions: input.allowed_partitions }
          : {}),
      });
      return Object.freeze({ kind: 'ok', result: Object.freeze({ delegation }), replay: false });
    }
    case 'BEAM_PAYMENT': {
      const keyOrErr = requireIdempotencyKey(input.idempotencyKey, input.command);
      if (typeof keyOrErr !== 'string') {
        return keyOrErr;
      }
      return withMoneyIdempotency(deps, { command: input.command, idempotencyKey: keyOrErr, body: input }, () => {
        const amount = Money.fromMinorUnits(BigInt(input.amount_minor_units), input.currency);
        const object = createImmutableApplicationObject({
          object_id: asReyBeamObjectId(input.object_id),
          object_key: asReyBeamObjectKey(input.object_key),
          envelope_digest: asReyBeamEnvelopeDigest(input.envelope_digest),
          economic_terms: Object.freeze({ transfer: amount, memo: input.memo }),
          recipient_authority: Object.freeze({
            recipient_ref: input.recipient_ref,
            authority_digest: input.authority_digest,
          }),
          lifetime_deadline: input.lifetime_deadline,
        });
        const context: ReyBeamOfflineSettlementContext = Object.freeze({
          actorId: input.actorId,
          senderAccountId: input.sender_account_id,
          recipientAccountId: input.recipient_account_id,
          requestedAt: deps.now(),
          idempotencyKey: keyOrErr,
        });
        const facts = deps.kernelFacts({ actorId: input.actorId, amount });
        return settleOfflineTransferThroughKernel({
          object,
          context,
          facts,
          ports: deps.settlementPorts,
          stampKey: deps.stampKey,
        });
      });
    }
    case 'SEND_MESSAGE': {
      const outbound: ReyBeamMessagingOutbound = Object.freeze({
        message_id: input.message_id,
        sender_ref: input.sender_ref,
        recipient_ref: input.recipient_ref,
        kind: 'text',
        plaintext_body: new TextEncoder().encode(input.body_utf8),
      });
      return Object.freeze({
        kind: 'ok',
        result: Object.freeze({ outbound }),
        replay: false,
      });
    }
    case 'CREATE_MONEY_REQUEST': {
      const amount = Money.fromMinorUnits(BigInt(input.amount_minor_units), input.currency);
      const message = createRequestMoneyMessage({
        request_id: input.request_id,
        requester_ref: input.requester_ref,
        payer_ref: input.payer_ref,
        amount,
        purpose: input.purpose,
        expires_at: input.expires_at,
        sovereign_cell_id: input.sovereign_cell_id,
        object_id: asReyBeamObjectId(input.object_id),
        object_key: asReyBeamObjectKey(input.object_key),
        envelope_digest: asReyBeamEnvelopeDigest(input.envelope_digest),
        conversation_id: input.conversation_id,
        created_at: deps.now(),
      });
      const delivery = deliverRequestMoneyMessage({
        message,
        recipient_ref: input.recipient_ref,
        recipient_sovereign_cell_id: input.recipient_sovereign_cell_id,
        policy: deps.moneyRequestPolicy,
        observed_at: deps.now(),
        evidence: deps.moneyRequestEvidence,
      });
      return Object.freeze({ kind: 'ok', result: Object.freeze({ message, delivery }), replay: false });
    }
    case 'ACCEPT_MONEY_REQUEST': {
      const keyOrErr = requireIdempotencyKey(input.idempotencyKey, input.command);
      if (typeof keyOrErr !== 'string') {
        return keyOrErr;
      }
      return withMoneyIdempotency(deps, { command: input.command, idempotencyKey: keyOrErr, body: input }, () => {
        const context: ReyBeamOfflineSettlementContext = Object.freeze({
          actorId: input.actorId,
          senderAccountId: input.sender_account_id,
          recipientAccountId: input.recipient_account_id,
          requestedAt: deps.now(),
          idempotencyKey: keyOrErr,
        });
        const facts = deps.kernelFacts({
          actorId: input.actorId,
          amount: input.message.content.amount,
        });
        return acceptRequestMoneyMessage({
          message: input.message,
          now: deps.now(),
          authority_digest: input.authority_digest,
          context,
          facts,
          ports: deps.settlementPorts,
          stampKey: deps.stampKey,
          evidence: deps.moneyRequestEvidence,
        });
      });
    }
    case 'DECLINE_MONEY_REQUEST': {
      return Object.freeze({
        kind: 'ok',
        result: declineRequestMoneyMessage({
          message: input.message,
          observed_at: deps.now(),
          evidence: deps.moneyRequestEvidence,
        }),
        replay: false,
      });
    }
    default: {
      const _exhaustive: never = input;
      return Object.freeze({
        kind: 'validation_error',
        message: `unknown command ${(_exhaustive as { command: string }).command}`,
      });
    }
  }
}

export async function executeReyBeamCommandAsync(
  deps: ReyBeamCommandDependencies,
  input: ReyBeamCommandInput,
): Promise<ReyBeamCommandOutcome<unknown>> {
  switch (input.command) {
    case 'BEAM_PAYMENT': {
      const keyOrErr = requireIdempotencyKey(input.idempotencyKey, input.command);
      if (typeof keyOrErr !== 'string') {
        return keyOrErr;
      }
      return withMoneyIdempotencyAsync(
        deps,
        { command: input.command, idempotencyKey: keyOrErr, body: input },
        async () => {
          const amount = Money.fromMinorUnits(BigInt(input.amount_minor_units), input.currency);
          const object = createImmutableApplicationObject({
            object_id: asReyBeamObjectId(input.object_id),
            object_key: asReyBeamObjectKey(input.object_key),
            envelope_digest: asReyBeamEnvelopeDigest(input.envelope_digest),
            economic_terms: Object.freeze({ transfer: amount, memo: input.memo }),
            recipient_authority: Object.freeze({
              recipient_ref: input.recipient_ref,
              authority_digest: input.authority_digest,
            }),
            lifetime_deadline: input.lifetime_deadline,
          });
          const context: ReyBeamOfflineSettlementContext = Object.freeze({
            actorId: input.actorId,
            senderAccountId: input.sender_account_id,
            recipientAccountId: input.recipient_account_id,
            requestedAt: deps.now(),
            idempotencyKey: keyOrErr,
          });
          const facts = deps.kernelFacts({ actorId: input.actorId, amount });
          return settleOfflineTransferThroughKernel({
            object,
            context,
            facts,
            ports: deps.settlementPorts,
            stampKey: deps.stampKey,
          });
        },
      );
    }
    case 'ACCEPT_MONEY_REQUEST': {
      const keyOrErr = requireIdempotencyKey(input.idempotencyKey, input.command);
      if (typeof keyOrErr !== 'string') {
        return keyOrErr;
      }
      return withMoneyIdempotencyAsync(
        deps,
        { command: input.command, idempotencyKey: keyOrErr, body: input },
        async () => {
          const context: ReyBeamOfflineSettlementContext = Object.freeze({
            actorId: input.actorId,
            senderAccountId: input.sender_account_id,
            recipientAccountId: input.recipient_account_id,
            requestedAt: deps.now(),
            idempotencyKey: keyOrErr,
          });
          const facts = deps.kernelFacts({
            actorId: input.actorId,
            amount: input.message.content.amount,
          });
          return acceptRequestMoneyMessage({
            message: input.message,
            now: deps.now(),
            authority_digest: input.authority_digest,
            context,
            facts,
            ports: deps.settlementPorts,
            stampKey: deps.stampKey,
            evidence: deps.moneyRequestEvidence,
          });
        },
      );
    }
    case 'SEND_MESSAGE': {
      const prepared = executeReyBeamCommand(deps, input);
      if (prepared.kind !== 'ok' || prepared.result === undefined) {
        return prepared;
      }
      const outbound = (prepared.result as { outbound: ReyBeamMessagingOutbound }).outbound;
      const delivered = await deps.messaging.send(outbound);
      return Object.freeze({ kind: 'ok', result: Object.freeze({ outbound, delivered }), replay: false });
    }
    default:
      return executeReyBeamCommand(deps, input);
  }
}

export function asCommandDeadline(value: string): UtcInstant {
  return asUtcInstant(value);
}

export type { RelayDelegation };