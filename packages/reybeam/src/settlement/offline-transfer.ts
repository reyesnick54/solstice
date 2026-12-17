import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import type { ImmutableApplicationObject } from '../application/application-object.ts';
import type { ReyBeamEnvelopeDigest, ReyBeamObjectId, ReyBeamObjectKey } from '../ids.ts';
import {
  REYBEAM_SETTLEMENT_STAMP_VERSION,
  signSettlementStamp,
  verifySettlementStampSignature,
  type ReyBeamSettlementStamp,
} from './settlement-stamp.ts';

export const REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE =
  'REYBEAM_OFFLINE_TRANSFER_SETTLEMENT' as const;

export type ReyBeamOfflineTransferSettlementPayload = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly transfer_minor_units: string;
  readonly transfer_currency: string;
  readonly recipient_ref: string;
  readonly sender_account_id: string;
  readonly recipient_account_id: string;
  readonly memo: string;
}>;

export type ReyBeamOfflineTransferActionIntent = Readonly<{
  readonly id: string;
  readonly actionType: typeof REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE;
  readonly actorId: string;
  readonly idempotencyKey: string;
  readonly requestedAt: UtcInstant;
  readonly purpose: 'CUSTOMER_TRANSFER';
  readonly payload: ReyBeamOfflineTransferSettlementPayload;
}>;

export type ReyBeamOfflineSettlementContext = Readonly<{
  readonly actorId: string;
  readonly senderAccountId: string;
  readonly recipientAccountId: string;
  readonly requestedAt: UtcInstant;
  /** When set (for example by a Wave 5 API command), overrides the default object-derived idempotency key. */
  readonly idempotencyKey?: string;
}>;

export type ReyBeamSettlementDecisionStatus =
  | 'ALLOW'
  | 'HOLD'
  | 'BLOCK'
  | 'DEFER'
  | 'REQUIRE_MANUAL_REVIEW';

export const REYBEAM_NON_SETTLING_DECISION_STATUSES: readonly ReyBeamSettlementDecisionStatus[] = [
  'HOLD',
  'BLOCK',
  'DEFER',
  'REQUIRE_MANUAL_REVIEW',
] as const;

export function settlementDecisionSettles(status: ReyBeamSettlementDecisionStatus): boolean {
  return status === 'ALLOW';
}

export type ReyBeamRecordedExecutionAuthority = Readonly<{
  readonly authorityId: string;
  readonly actionType: string;
  readonly accountId: string;
  readonly intentId: string;
  readonly idempotencyKey: string;
  readonly amountMinorUnits: string | null;
  readonly amountCurrency: string | null;
  readonly issuedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
  readonly signature: string;
}>;

export type ReyBeamKernelSettlementDecision = Readonly<{
  readonly status: ReyBeamSettlementDecisionStatus;
  readonly intentId: string;
  readonly actionType: string;
  readonly evidenceRecordId: string;
  readonly executionAuthority: ReyBeamRecordedExecutionAuthority | null;
}>;

export type ReyBeamAuthorityVerification = Readonly<
  | { readonly ok: true }
  | { readonly ok: false; readonly code: string; readonly message: string }
>;

export type ReyBeamJournalPosted = Readonly<{
  readonly journalId: string;
}>;

export type ReyBeamOfflineTransferSettlementFacts = Readonly<Record<string, unknown>>;

export const REYBEAM_OFFLINE_SETTLEMENT_PHASES = [
  'action_intent',
  'kernel_authorization',
  'execution_authority',
  'ledger_post',
  'settlement_stamp',
  'evidence_seal',
] as const;

export type ReyBeamOfflineSettlementPhase = (typeof REYBEAM_OFFLINE_SETTLEMENT_PHASES)[number];

export type ReyBeamOfflineSettlementPhaseEvent = Readonly<{
  readonly phase: ReyBeamOfflineSettlementPhase;
  readonly correlationId: string;
  readonly requestId: string;
  readonly intentId: string;
  readonly evidenceRecordId?: string;
  readonly journalId?: string;
  readonly decisionStatus?: ReyBeamSettlementDecisionStatus;
}>;

export type ReyBeamOfflineTransferSettlementObservability = Readonly<{
  readonly correlationId: string;
  readonly requestId: string;
  readonly onPhase: (event: ReyBeamOfflineSettlementPhaseEvent) => void;
}>;

export type ReyBeamOfflineTransferSettlementPorts = Readonly<{
  submitOfflineTransferSettlement: (input: {
    intent: ReyBeamOfflineTransferActionIntent;
    facts: ReyBeamOfflineTransferSettlementFacts;
  }) => ReyBeamKernelSettlementDecision;
  verifyExecutionAuthority: (input: {
    authority: ReyBeamRecordedExecutionAuthority;
    intent: ReyBeamOfflineTransferActionIntent;
  }) => ReyBeamAuthorityVerification;
  postSettlementJournal: (input: {
    authority: ReyBeamRecordedExecutionAuthority;
    intent: ReyBeamOfflineTransferActionIntent;
    evidenceRecordId: string;
  }) => ReyBeamJournalPosted;
}>;

export function materializeOfflineTransferSettlementIntent(
  object: ImmutableApplicationObject,
  context: ReyBeamOfflineSettlementContext,
): ReyBeamOfflineTransferActionIntent {
  return Object.freeze({
    id: `reybeam:settle:${object.object_id}`,
    actionType: REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
    actorId: context.actorId,
    idempotencyKey:
      context.idempotencyKey ?? `reybeam:settle:${object.object_key}:${object.envelope_digest}`,
    requestedAt: context.requestedAt,
    purpose: 'CUSTOMER_TRANSFER',
    payload: Object.freeze({
      object_id: object.object_id,
      object_key: object.object_key,
      envelope_digest: object.envelope_digest,
      transfer_minor_units: object.economic_terms.transfer.minorUnits.toString(),
      transfer_currency: object.economic_terms.transfer.currency,
      recipient_ref: object.recipient_authority.recipient_ref,
      sender_account_id: context.senderAccountId,
      recipient_account_id: context.recipientAccountId,
      memo: object.economic_terms.memo,
    }),
  });
}

export type ReyBeamOfflineTransferSettlementRefusal = Readonly<{
  readonly kind: 'refused';
  readonly decision: ReyBeamKernelSettlementDecision;
}>;

export type ReyBeamOfflineTransferSettlementSettled = Readonly<{
  readonly kind: 'settled';
  readonly decision: ReyBeamKernelSettlementDecision;
  readonly journal: ReyBeamJournalPosted;
  readonly stamp: ReyBeamSettlementStamp;
}>;

export type ReyBeamOfflineTransferSettlementResult =
  | ReyBeamOfflineTransferSettlementRefusal
  | ReyBeamOfflineTransferSettlementSettled;

/**
 * Wave 2 canonical offline-transfer settlement: materialize ActionIntent, submit to
 * Kernel through injected ports, verify Execution Authority, and post via Ledger.
 * HOLD/BLOCK/DEFER/REQUIRE_MANUAL_REVIEW settle nothing; evidence is sealed by the port.
 */
function emitOfflineSettlementPhase(
  observability: ReyBeamOfflineTransferSettlementObservability | undefined,
  event: Omit<ReyBeamOfflineSettlementPhaseEvent, 'correlationId' | 'requestId'>,
): void {
  if (observability === undefined) {
    return;
  }
  observability.onPhase(
    Object.freeze({
      ...event,
      correlationId: observability.correlationId,
      requestId: observability.requestId,
    }),
  );
}

export function settleOfflineTransferThroughKernel(input: {
  object: ImmutableApplicationObject;
  context: ReyBeamOfflineSettlementContext;
  facts: ReyBeamOfflineTransferSettlementFacts;
  ports: ReyBeamOfflineTransferSettlementPorts;
  stampKey: string;
  observability?: ReyBeamOfflineTransferSettlementObservability;
}): ReyBeamOfflineTransferSettlementResult {
  const intent = materializeOfflineTransferSettlementIntent(input.object, input.context);
  emitOfflineSettlementPhase(input.observability, {
    phase: 'action_intent',
    intentId: intent.id,
  });
  const decision = input.ports.submitOfflineTransferSettlement({ intent, facts: input.facts });
  emitOfflineSettlementPhase(input.observability, {
    phase: 'kernel_authorization',
    intentId: intent.id,
    evidenceRecordId: decision.evidenceRecordId,
    decisionStatus: decision.status,
  });
  emitOfflineSettlementPhase(input.observability, {
    phase: 'evidence_seal',
    intentId: intent.id,
    evidenceRecordId: decision.evidenceRecordId,
    decisionStatus: decision.status,
  });

  if (!settlementDecisionSettles(decision.status)) {
    return Object.freeze({
      kind: 'refused',
      decision,
    });
  }

  const authority = decision.executionAuthority;
  if (authority === null) {
    return Object.freeze({
      kind: 'refused',
      decision: Object.freeze({
        ...decision,
        status: 'BLOCK',
      }),
    });
  }

  const verified = input.ports.verifyExecutionAuthority({ authority, intent });
  if (!verified.ok) {
    return Object.freeze({
      kind: 'refused',
      decision: Object.freeze({
        ...decision,
        status: 'BLOCK',
      }),
    });
  }
  emitOfflineSettlementPhase(input.observability, {
    phase: 'execution_authority',
    intentId: intent.id,
    evidenceRecordId: decision.evidenceRecordId,
    decisionStatus: decision.status,
  });

  const journal = input.ports.postSettlementJournal({
    authority,
    intent,
    evidenceRecordId: decision.evidenceRecordId,
  });
  emitOfflineSettlementPhase(input.observability, {
    phase: 'ledger_post',
    intentId: intent.id,
    evidenceRecordId: decision.evidenceRecordId,
    journalId: journal.journalId,
    decisionStatus: decision.status,
  });

  const stamp = signSettlementStamp(input.stampKey, {
    stamp_version: REYBEAM_SETTLEMENT_STAMP_VERSION,
    envelope_digest: input.object.envelope_digest,
    object_id: input.object.object_id,
    intent_id: intent.id,
    evidence_record_id: decision.evidenceRecordId,
    journal_id: journal.journalId,
    authority,
  });
  emitOfflineSettlementPhase(input.observability, {
    phase: 'settlement_stamp',
    intentId: intent.id,
    evidenceRecordId: decision.evidenceRecordId,
    journalId: journal.journalId,
    decisionStatus: decision.status,
  });

  return Object.freeze({
    kind: 'settled',
    decision,
    journal,
    stamp,
  });
}

export function verifyOfflineSettlementStamp(input: {
  stampKey: string;
  stamp: ReyBeamSettlementStamp;
  object: ImmutableApplicationObject;
  ports: ReyBeamOfflineTransferSettlementPorts;
  context: ReyBeamOfflineSettlementContext;
}): ReyBeamAuthorityVerification {
  if (input.stamp.envelope_digest !== input.object.envelope_digest) {
    return Object.freeze({
      ok: false,
      code: 'ENVELOPE_DIGEST_MISMATCH',
      message: 'settlement stamp envelope_digest does not match the immutable object',
    });
  }
  if (input.stamp.object_id !== input.object.object_id) {
    return Object.freeze({
      ok: false,
      code: 'OBJECT_ID_MISMATCH',
      message: 'settlement stamp object_id does not match the immutable object',
    });
  }
  if (!verifySettlementStampSignature(input.stampKey, input.stamp)) {
    return Object.freeze({
      ok: false,
      code: 'STAMP_SIGNATURE_INVALID',
      message: 'settlement stamp signature is invalid',
    });
  }

  const intent = materializeOfflineTransferSettlementIntent(input.object, input.context);
  return input.ports.verifyExecutionAuthority({
    authority: input.stamp.authority,
    intent,
  });
}

export function offlineTransferExecutionAuthorityScope(
  authority: ReyBeamRecordedExecutionAuthority,
  intent: ReyBeamOfflineTransferActionIntent,
): Readonly<{ actionType: string; accountId: string; intentId: string }> {
  return Object.freeze({
    actionType: intent.actionType,
    accountId: authority.accountId,
    intentId: intent.id,
  });
}

export function asSettlementRequestedAt(value: string): UtcInstant {
  return asUtcInstant(value);
}