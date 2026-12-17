import { asUtcInstant, isUtcInstant, type UtcInstant } from '@solstice/domain';
import { isExpired } from '@solstice/config';
import { Money, type LedgerAmount } from '@solstice/money';

import { createImmutableApplicationObject, type ImmutableApplicationObject } from '../application/application-object.ts';
import { cborMap, encodeCanonicalCbor, type CborValue } from '../codec/cbor.ts';
import {
  COSE_ALG_A256GCM,
  encodeCoseEncrypt0,
  REYBEAM_COSE_PROFILE,
  buildReyBeamProtectedHeaders,
} from '../codec/cose-profile.ts';
import type { ReyBeamEnvelopeDigest, ReyBeamObjectId, ReyBeamObjectKey } from '../ids.ts';
import {
  REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
  validateWave2SettlementAttempt,
  type ReyBeamWave2SettlementAttempt,
} from '../settlement/wave2-path.ts';
import {
  materializeOfflineTransferSettlementIntent,
  settleOfflineTransferThroughKernel,
  type ReyBeamOfflineSettlementContext,
  type ReyBeamOfflineTransferSettlementFacts,
  type ReyBeamOfflineTransferSettlementPorts,
  type ReyBeamOfflineTransferSettlementResult,
} from '../settlement/offline-transfer.ts';

export const REYBEAM_REQUEST_MONEY_MESSAGE_TYPE = 'reybeam.message.request_money' as const;

export type ReyBeamRequestMoneyMessageType = typeof REYBEAM_REQUEST_MONEY_MESSAGE_TYPE;

export type ReyBeamRequestMoneyContent = Readonly<{
  readonly message_type: ReyBeamRequestMoneyMessageType;
  readonly request_id: string;
  /** Party asking to receive funds (message author). */
  readonly requester_ref: string;
  /** Approved counterparty expected to fund the request on acceptance. */
  readonly payer_ref: string;
  readonly amount: Money;
  readonly purpose: string;
  readonly expires_at: UtcInstant;
  readonly sovereign_cell_id: string;
}>;

/** Message envelope: relays and cells route on identity only; {@link sealed_ciphertext} stays opaque. */
export type ReyBeamRequestMoneyMessage = Readonly<{
  readonly message_type: ReyBeamRequestMoneyMessageType;
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly conversation_id: string;
  readonly created_at: UtcInstant;
  readonly sovereign_cell_id: string;
  readonly sealed_ciphertext: Uint8Array;
  readonly content: ReyBeamRequestMoneyContent;
}>;

export type ReyBeamMessagingParticipantPolicy = Readonly<{
  isApprovedSender: (input: {
    readonly recipient_ref: string;
    readonly sender_ref: string;
    readonly sovereign_cell_id: string;
  }) => boolean;
}>;

export type ReyBeamRequestMoneyEvidencePort = Readonly<{
  seal: (input: ReyBeamRequestMoneyEvidenceSealInput) => ReyBeamRequestMoneyEvidenceRecord;
}>;

export type ReyBeamRequestMoneyEvidenceEvent =
  | 'MESSAGE_DELIVERED'
  | 'REQUEST_DECLINED'
  | 'DELIVERY_REFUSED';

export type ReyBeamRequestMoneyEvidenceSealInput = Readonly<{
  readonly event: ReyBeamRequestMoneyEvidenceEvent;
  readonly message: ReyBeamRequestMoneyMessage;
  readonly observed_at: UtcInstant;
  readonly detail_code?: string;
}>;

export type ReyBeamRequestMoneyEvidenceRecord = Readonly<{
  readonly evidenceRecordId: string;
}>;

export type ReyBeamRequestMoneyDelivered = Readonly<{
  readonly kind: 'delivered';
  readonly evidence: ReyBeamRequestMoneyEvidenceRecord;
}>;

export type ReyBeamRequestMoneyDeliveryRefused = Readonly<{
  readonly kind: 'refused';
  readonly code:
    | 'UNAPPROVED_SENDER'
    | 'WRONG_RECIPIENT'
    | 'SOVEREIGN_CELL_MISMATCH'
    | 'INVALID_CONTENT';
  readonly evidence: ReyBeamRequestMoneyEvidenceRecord;
}>;

export type ReyBeamRequestMoneyDeliveryOutcome =
  | ReyBeamRequestMoneyDelivered
  | ReyBeamRequestMoneyDeliveryRefused;

export type ReyBeamRequestMoneyDeclined = Readonly<{
  readonly kind: 'declined';
  readonly evidence: ReyBeamRequestMoneyEvidenceRecord;
}>;

export type ReyBeamRequestMoneyAcceptanceRefused = Readonly<{
  readonly kind: 'refused';
  readonly code: 'REQUEST_EXPIRED' | 'INVALID_CONTENT';
  readonly evidence: ReyBeamRequestMoneyEvidenceRecord;
}>;

export type ReyBeamRequestMoneyAcceptanceSettled = Readonly<{
  readonly kind: 'settled';
  readonly settlement: ReyBeamOfflineTransferSettlementResult & { readonly kind: 'settled' };
  readonly wave2_attempt: ReyBeamWave2SettlementAttempt;
  readonly evidence: ReyBeamRequestMoneyEvidenceRecord;
}>;

export type ReyBeamRequestMoneyAcceptanceKernelRefused = Readonly<{
  readonly kind: 'kernel_refused';
  readonly settlement: ReyBeamOfflineTransferSettlementResult & { readonly kind: 'refused' };
  readonly wave2_attempt: ReyBeamWave2SettlementAttempt;
  readonly evidence: ReyBeamRequestMoneyEvidenceRecord;
}>;

export type ReyBeamRequestMoneyAcceptanceOutcome =
  | ReyBeamRequestMoneyAcceptanceRefused
  | ReyBeamRequestMoneyAcceptanceSettled
  | ReyBeamRequestMoneyAcceptanceKernelRefused;

function assertUtcInstant(value: UtcInstant, field: string): void {
  if (!isUtcInstant(value)) {
    throw new TypeError(`${field} must be a UTC instant ending with Z`);
  }
}

function freezeMoney(amount: Money): Money {
  return Money.fromMinorUnits(amount.minorUnits, amount.currency);
}

function requestMoneyPayloadCbor(content: ReyBeamRequestMoneyContent): CborValue {
  return cborMap({
    message_type: content.message_type,
    request_id: content.request_id,
    requester_ref: content.requester_ref,
    payer_ref: content.payer_ref,
    amount_minor_units: content.amount.minorUnits.toString(),
    amount_currency: content.amount.currency,
    purpose: content.purpose,
    expires_at: content.expires_at,
    sovereign_cell_id: content.sovereign_cell_id,
  });
}

/**
 * Wave 0 COSE_Encrypt0 wrapper for request-money plaintext (simulation-only material).
 * Production adapters supply real keys outside this package.
 */
export function sealRequestMoneyContent(content: ReyBeamRequestMoneyContent): Uint8Array {
  const plaintext = encodeCanonicalCbor(requestMoneyPayloadCbor(content));
  const protectedHeaders = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'encrypt', COSE_ALG_A256GCM);
  return encodeCoseEncrypt0({
    protectedHeaders,
    unprotectedHeaders: cborMap({}),
    ciphertext: plaintext,
  });
}

export function validateRequestMoneyContent(
  content: ReyBeamRequestMoneyContent,
): ReyBeamRequestMoneyDeliveryRefused['code'] | null {
  if (content.message_type !== REYBEAM_REQUEST_MONEY_MESSAGE_TYPE) {
    return 'INVALID_CONTENT';
  }
  if (!content.request_id.trim() || !content.requester_ref.trim() || !content.payer_ref.trim()) {
    return 'INVALID_CONTENT';
  }
  if (content.requester_ref === content.payer_ref) {
    return 'INVALID_CONTENT';
  }
  if (!content.purpose.trim()) {
    return 'INVALID_CONTENT';
  }
  if (!content.sovereign_cell_id.trim()) {
    return 'INVALID_CONTENT';
  }
  try {
    assertUtcInstant(content.expires_at, 'expires_at');
  } catch {
    return 'INVALID_CONTENT';
  }
  try {
    freezeMoney(content.amount);
  } catch {
    return 'INVALID_CONTENT';
  }
  return null;
}

export function createRequestMoneyMessage(input: {
  readonly request_id: string;
  readonly requester_ref: string;
  readonly payer_ref: string;
  readonly amount: Money;
  readonly purpose: string;
  readonly expires_at: UtcInstant;
  readonly sovereign_cell_id: string;
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly conversation_id: string;
  readonly created_at: UtcInstant;
}): ReyBeamRequestMoneyMessage {
  assertUtcInstant(input.expires_at, 'expires_at');
  assertUtcInstant(input.created_at, 'created_at');
  const amount = freezeMoney(input.amount);
  const content = Object.freeze({
    message_type: REYBEAM_REQUEST_MONEY_MESSAGE_TYPE,
    request_id: input.request_id.trim(),
    requester_ref: input.requester_ref.trim(),
    payer_ref: input.payer_ref.trim(),
    amount,
    purpose: input.purpose.trim(),
    expires_at: input.expires_at,
    sovereign_cell_id: input.sovereign_cell_id.trim(),
  });
  const invalid = validateRequestMoneyContent(content);
  if (invalid !== null) {
    throw new TypeError(`invalid request-money content: ${invalid}`);
  }
  const sealed_ciphertext = sealRequestMoneyContent(content);
  return Object.freeze({
    message_type: REYBEAM_REQUEST_MONEY_MESSAGE_TYPE,
    object_id: input.object_id,
    object_key: input.object_key,
    envelope_digest: input.envelope_digest,
    conversation_id: input.conversation_id.trim(),
    created_at: input.created_at,
    sovereign_cell_id: input.sovereign_cell_id.trim(),
    sealed_ciphertext,
    content,
  });
}

function sealEvidence(
  evidence: ReyBeamRequestMoneyEvidencePort,
  input: ReyBeamRequestMoneyEvidenceSealInput,
): ReyBeamRequestMoneyEvidenceRecord {
  return Object.freeze({ ...evidence.seal(input) });
}

/**
 * Delivers a request-money message to the payer inbox. Messaging moves no value.
 */
export function deliverRequestMoneyMessage(input: {
  readonly message: ReyBeamRequestMoneyMessage;
  readonly recipient_ref: string;
  readonly recipient_sovereign_cell_id: string;
  readonly policy: ReyBeamMessagingParticipantPolicy;
  readonly observed_at: UtcInstant;
  readonly evidence: ReyBeamRequestMoneyEvidencePort;
}): ReyBeamRequestMoneyDeliveryOutcome {
  assertUtcInstant(input.observed_at, 'observed_at');
  const contentInvalid = validateRequestMoneyContent(input.message.content);
  if (contentInvalid !== null) {
    return Object.freeze({
      kind: 'refused',
      code: contentInvalid,
      evidence: sealEvidence(input.evidence, {
        event: 'DELIVERY_REFUSED',
        message: input.message,
        observed_at: input.observed_at,
        detail_code: contentInvalid,
      }),
    });
  }

  if (input.recipient_ref !== input.message.content.payer_ref) {
    return Object.freeze({
      kind: 'refused',
      code: 'WRONG_RECIPIENT',
      evidence: sealEvidence(input.evidence, {
        event: 'DELIVERY_REFUSED',
        message: input.message,
        observed_at: input.observed_at,
        detail_code: 'WRONG_RECIPIENT',
      }),
    });
  }

  if (input.recipient_sovereign_cell_id !== input.message.sovereign_cell_id) {
    return Object.freeze({
      kind: 'refused',
      code: 'SOVEREIGN_CELL_MISMATCH',
      evidence: sealEvidence(input.evidence, {
        event: 'DELIVERY_REFUSED',
        message: input.message,
        observed_at: input.observed_at,
        detail_code: 'SOVEREIGN_CELL_MISMATCH',
      }),
    });
  }

  const approved = input.policy.isApprovedSender({
    recipient_ref: input.recipient_ref,
    sender_ref: input.message.content.requester_ref,
    sovereign_cell_id: input.recipient_sovereign_cell_id,
  });
  if (!approved) {
    return Object.freeze({
      kind: 'refused',
      code: 'UNAPPROVED_SENDER',
      evidence: sealEvidence(input.evidence, {
        event: 'DELIVERY_REFUSED',
        message: input.message,
        observed_at: input.observed_at,
        detail_code: 'UNAPPROVED_SENDER',
      }),
    });
  }

  return Object.freeze({
    kind: 'delivered',
    evidence: sealEvidence(input.evidence, {
      event: 'MESSAGE_DELIVERED',
      message: input.message,
      observed_at: input.observed_at,
    }),
  });
}

export function immutableApplicationObjectFromRequestMoney(input: {
  readonly message: ReyBeamRequestMoneyMessage;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly authority_digest: string;
}): ImmutableApplicationObject {
  const { content } = input.message;
  return createImmutableApplicationObject({
    object_id: input.message.object_id,
    object_key: input.message.object_key,
    envelope_digest: input.envelope_digest,
    economic_terms: Object.freeze({
      transfer: freezeMoney(content.amount),
      memo: content.purpose,
    }),
    recipient_authority: Object.freeze({
      recipient_ref: content.requester_ref,
      authority_digest: input.authority_digest,
    }),
    lifetime_deadline: content.expires_at,
  });
}

export function declineRequestMoneyMessage(input: {
  readonly message: ReyBeamRequestMoneyMessage;
  readonly observed_at: UtcInstant;
  readonly evidence: ReyBeamRequestMoneyEvidencePort;
}): ReyBeamRequestMoneyDeclined {
  assertUtcInstant(input.observed_at, 'observed_at');
  return Object.freeze({
    kind: 'declined',
    evidence: sealEvidence(input.evidence, {
      event: 'REQUEST_DECLINED',
      message: input.message,
      observed_at: input.observed_at,
    }),
  });
}

function wave2AttemptFromSettlement(input: {
  readonly intent_materialized: boolean;
  readonly kernel_submitted: boolean;
  readonly result: ReyBeamOfflineTransferSettlementResult;
}): ReyBeamWave2SettlementAttempt {
  const kernel_decision = input.result.decision.status;
  const base: ReyBeamWave2SettlementAttempt = {
    path_id: REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
    intent_materialized: input.intent_materialized,
    kernel_submitted: input.kernel_submitted,
    kernel_decision,
    journal_posted: input.result.kind === 'settled',
    evidence_sealed: input.kernel_submitted,
  };
  if (input.result.kind === 'settled') {
    return Object.freeze({ ...base, execution_authority_verified: true });
  }
  if (input.kernel_submitted) {
    return Object.freeze({ ...base, execution_authority_verified: false });
  }
  return Object.freeze(base);
}

/**
 * Acceptance materializes the Wave 2 offline-transfer ActionIntent and settles only through Kernel + EA + Ledger ports.
 */
export function acceptRequestMoneyMessage(input: {
  readonly message: ReyBeamRequestMoneyMessage;
  readonly now: UtcInstant;
  readonly authority_digest: string;
  readonly context: ReyBeamOfflineSettlementContext;
  readonly facts: ReyBeamOfflineTransferSettlementFacts;
  readonly ports: ReyBeamOfflineTransferSettlementPorts;
  readonly stampKey: string;
  readonly evidence: ReyBeamRequestMoneyEvidencePort;
}): ReyBeamRequestMoneyAcceptanceOutcome {
  assertUtcInstant(input.now, 'now');
  const contentInvalid = validateRequestMoneyContent(input.message.content);
  if (contentInvalid !== null) {
    return Object.freeze({
      kind: 'refused',
      code: 'INVALID_CONTENT',
      evidence: sealEvidence(input.evidence, {
        event: 'DELIVERY_REFUSED',
        message: input.message,
        observed_at: input.now,
        detail_code: contentInvalid,
      }),
    });
  }

  if (isExpired(input.message.content.expires_at, input.now)) {
    return Object.freeze({
      kind: 'refused',
      code: 'REQUEST_EXPIRED',
      evidence: sealEvidence(input.evidence, {
        event: 'DELIVERY_REFUSED',
        message: input.message,
        observed_at: input.now,
        detail_code: 'REQUEST_EXPIRED',
      }),
    });
  }

  const object = immutableApplicationObjectFromRequestMoney({
    message: input.message,
    envelope_digest: input.message.envelope_digest,
    authority_digest: input.authority_digest,
  });

  // Prove we materialize the canonical Wave 2 intent before calling settlement.
  materializeOfflineTransferSettlementIntent(object, input.context);

  const settlement = settleOfflineTransferThroughKernel({
    object,
    context: input.context,
    facts: input.facts,
    ports: input.ports,
    stampKey: input.stampKey,
  });

  const wave2_attempt = wave2AttemptFromSettlement({
    intent_materialized: true,
    kernel_submitted: true,
    result: settlement,
  });
  const pathViolation = validateWave2SettlementAttempt(wave2_attempt);
  if (pathViolation !== null) {
    throw new Error(pathViolation.detail);
  }

  if (settlement.kind === 'refused') {
    return Object.freeze({
      kind: 'kernel_refused',
      settlement,
      wave2_attempt,
      evidence: sealEvidence(input.evidence, {
        event: 'REQUEST_DECLINED',
        message: input.message,
        observed_at: input.now,
        detail_code: settlement.decision.status,
      }),
    });
  }

  return Object.freeze({
    kind: 'settled',
    settlement,
    wave2_attempt,
    evidence: sealEvidence(input.evidence, {
      event: 'MESSAGE_DELIVERED',
      message: input.message,
      observed_at: input.now,
      detail_code: 'ACCEPTANCE_SETTLED',
    }),
  });
}

export function asRequestMoneyExpiresAt(value: string): UtcInstant {
  return asUtcInstant(value);
}

/** @internal exported for tests — ledger amount view without floating point. */
export function requestMoneyLedgerAmount(content: ReyBeamRequestMoneyContent): LedgerAmount {
  return freezeMoney(content.amount);
}