import { err, ok, type Result, type UtcInstant } from '@solstice/domain';

import type { DurableAcceptId, DurableAcceptReadPort } from '../durable/atomic-accept.ts';
import type { ReyBeamDurableEvidenceRef } from '../durable/evidence-port.ts';
import { ReyBeamDurableEventRecorder } from '../durable/recorder.ts';
import type {
  CommitGatedReceiptRegistry,
  ReceiptIssueFailure,
} from '../durable/receipt-issue.ts';
import { issueScopedReceiptForCommittedAccept } from '../durable/receipt-issue.ts';
import type { ReyBeamEnvelopeDigest, ReyBeamObjectId, ReyBeamObjectKey } from '../ids.ts';
import type { ReceiptIssuerKind, ReceiptScope } from '../receipt/scope.ts';
import { isIssuerAuthorizedForScope } from '../receipt/scope.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';

/**
 * Product-facing messaging delivery scopes mapped onto Wave 0/1 receipt scopes.
 * Delivered (mailbox landing) is distinct from read and human-ack, which require
 * explicit recipient action — transport observations alone cannot advance them.
 */
export const MESSAGING_DELIVERY_SCOPES = [
  'sent',
  'stored',
  'delivered',
  'read',
  'human_ack',
] as const;

export type MessagingDeliveryScope = (typeof MESSAGING_DELIVERY_SCOPES)[number];

/** Stored-phase variant when the object rests on relay vs cloud store-and-forward. */
export const MESSAGING_STORED_VARIANTS = ['relay', 'cloud'] as const;

export type MessagingStoredVariant = (typeof MESSAGING_STORED_VARIANTS)[number];

const MESSAGING_SCOPE_RANK: Record<MessagingDeliveryScope, number> = {
  sent: 0,
  stored: 1,
  delivered: 2,
  read: 3,
  human_ack: 4,
};

const STORED_VARIANT_TO_RECEIPT_SCOPE: Record<MessagingStoredVariant, ReceiptScope> = {
  relay: 'RELAY_STORED',
  cloud: 'CLOUD_STORED',
};

/** Scopes that bind to a Wave 0/1 {@link ReceiptScope} when advanced. */
export const MESSAGING_RECEIPT_BACKED_SCOPES = [
  'sent',
  'stored',
  'delivered',
  'human_ack',
] as const satisfies readonly MessagingDeliveryScope[];

export type MessagingReceiptBackedScope = (typeof MESSAGING_RECEIPT_BACKED_SCOPES)[number];

/** Transport or durable handoff alone must never fabricate these messaging scopes. */
export const TRANSPORT_ONLY_FORBIDDEN_MESSAGING_SCOPES = [
  'read',
  'human_ack',
] as const satisfies readonly MessagingDeliveryScope[];

const MESSAGING_TO_RECEIPT_SCOPE: Record<MessagingReceiptBackedScope, ReceiptScope> = {
  sent: 'LOCAL_QUEUED',
  stored: 'RELAY_STORED',
  delivered: 'RECIPIENT_STORED',
  human_ack: 'READ_OR_HUMAN_ACK',
};

export type MessagingDeliveryAdvanceFailure =
  | ReceiptIssueFailure
  | Readonly<{
      readonly code: 'MESSAGING_SCOPE_MISMATCH';
      readonly messaging_scope: MessagingDeliveryScope;
      readonly receipt_scope: ReceiptScope;
    }>
  | Readonly<{
      readonly code: 'MESSAGING_SCOPE_OUT_OF_ORDER';
      readonly expected: MessagingDeliveryScope;
      readonly requested: MessagingDeliveryScope;
    }>
  | Readonly<{
      readonly code: 'MESSAGING_SCOPE_REGRESSION';
      readonly highest_scope: MessagingDeliveryScope;
      readonly requested_scope: MessagingDeliveryScope;
    }>
  | Readonly<{
      readonly code: 'TRANSPORT_FORBIDDEN_MESSAGING_SCOPE';
      readonly scope: MessagingDeliveryScope;
    }>
  | Readonly<{
      readonly code: 'ISSUER_KIND_MISMATCH';
      readonly messaging_scope: MessagingDeliveryScope;
      readonly issuer_kind: ReceiptIssuerKind;
    }>
  | Readonly<{ readonly code: 'STORED_VARIANT_REQUIRED'; readonly messaging_scope: 'stored' }>
  | Readonly<{ readonly code: 'RECEIPT_REQUIRED'; readonly messaging_scope: MessagingDeliveryScope }>;

export type MessagingDeliveryState = Readonly<{
  readonly highest_scope: MessagingDeliveryScope | null;
  readonly delivered_at: UtcInstant | null;
  readonly read_at: UtcInstant | null;
}>;

export function emptyMessagingDeliveryState(): MessagingDeliveryState {
  return Object.freeze({ highest_scope: null, delivered_at: null, read_at: null });
}

export function messagingDeliveryScopeRank(scope: MessagingDeliveryScope): number {
  return MESSAGING_SCOPE_RANK[scope];
}

export function receiptScopeForMessagingScope(
  scope: MessagingReceiptBackedScope,
  storedVariant?: MessagingStoredVariant,
): ReceiptScope {
  if (scope === 'stored') {
    if (storedVariant === undefined) {
      return 'RELAY_STORED';
    }
    return STORED_VARIANT_TO_RECEIPT_SCOPE[storedVariant];
  }
  return MESSAGING_TO_RECEIPT_SCOPE[scope];
}

export function issuerKindForMessagingScope(scope: MessagingDeliveryScope): ReceiptIssuerKind {
  switch (scope) {
    case 'sent':
    case 'stored':
      return 'TRANSPORT';
    case 'delivered':
    case 'read':
    case 'human_ack':
      return 'RECIPIENT';
    default: {
      const exhaustive: never = scope;
      return exhaustive;
    }
  }
}

function isTransportForbiddenMessagingScope(
  scope: MessagingDeliveryScope,
): scope is (typeof TRANSPORT_ONLY_FORBIDDEN_MESSAGING_SCOPES)[number] {
  return (TRANSPORT_ONLY_FORBIDDEN_MESSAGING_SCOPES as readonly string[]).includes(scope);
}

function isReceiptBackedScope(scope: MessagingDeliveryScope): scope is MessagingReceiptBackedScope {
  return (MESSAGING_RECEIPT_BACKED_SCOPES as readonly string[]).includes(scope);
}

function validateMessagingScopeOrder(
  state: MessagingDeliveryState,
  requested: MessagingDeliveryScope,
): Result<void, MessagingDeliveryAdvanceFailure> {
  if (state.highest_scope === null) {
    if (requested !== 'sent') {
      return err({
        code: 'MESSAGING_SCOPE_OUT_OF_ORDER',
        expected: 'sent',
        requested,
      });
    }
    return ok(undefined);
  }
  const currentRank = MESSAGING_SCOPE_RANK[state.highest_scope];
  const requestedRank = MESSAGING_SCOPE_RANK[requested];
  if (requestedRank <= currentRank) {
    return err({
      code: 'MESSAGING_SCOPE_REGRESSION',
      highest_scope: state.highest_scope,
      requested_scope: requested,
    });
  }
  if (requestedRank > currentRank + 1) {
    return err({
      code: 'MESSAGING_SCOPE_OUT_OF_ORDER',
      expected: MESSAGING_DELIVERY_SCOPES[currentRank + 1]!,
      requested,
    });
  }
  return ok(undefined);
}

export type AdvanceMessagingDeliveryInput = Readonly<{
  readonly accept_id: DurableAcceptId;
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly messaging_scope: MessagingDeliveryScope;
  readonly stored_variant?: MessagingStoredVariant;
  readonly receipt?: ScopedReceipt;
  readonly observed_at: UtcInstant;
  /** When true, the caller is recording a transport/durable handoff only (no explicit read/ack). */
  readonly transport_observation_only?: boolean;
}>;

export type MessagingDeliveryAdvanceOutcome = Readonly<{
  readonly state: MessagingDeliveryState;
  readonly registry: CommitGatedReceiptRegistry | null;
  readonly receipt: ScopedReceipt | null;
  readonly messaging_scope: MessagingDeliveryScope;
  readonly evidence: ReyBeamDurableEvidenceRef | null;
  readonly idempotent_replay: boolean;
}>;

/**
 * Advances one messaging delivery scope, maps it to the canonical Wave 0/1 receipt
 * scope when applicable, and seals exactly one Evidence Vault entry per new advancement.
 */
export function advanceMessagingDeliveryScope(
  durableAccept: DurableAcceptReadPort,
  registry: CommitGatedReceiptRegistry | null,
  deliveryState: MessagingDeliveryState,
  input: AdvanceMessagingDeliveryInput,
  recorder: ReyBeamDurableEventRecorder,
): Result<MessagingDeliveryAdvanceOutcome, MessagingDeliveryAdvanceFailure> {
  const { messaging_scope: scope, transport_observation_only } = input;

  if (transport_observation_only === true && isTransportForbiddenMessagingScope(scope)) {
    return err({ code: 'TRANSPORT_FORBIDDEN_MESSAGING_SCOPE', scope });
  }

  const order = validateMessagingScopeOrder(deliveryState, scope);
  if (!order.ok) {
    return order;
  }

  const issuerKind = issuerKindForMessagingScope(scope);

  if (scope === 'read') {
    if (input.receipt !== undefined) {
      return err({
        code: 'MESSAGING_SCOPE_MISMATCH',
        messaging_scope: scope,
        receipt_scope: input.receipt.authorized_scope,
      });
    }
    const committed = durableAccept.getCommitted(input.accept_id);
    if (committed === null) {
      return err({ code: 'OBJECT_NOT_COMMITTED', accept_id: input.accept_id });
    }
    if (
      String(committed.payload.object_key) !== String(input.object_key) ||
      String(committed.payload.envelope_digest) !== String(input.envelope_digest)
    ) {
      return err({
        code: 'COMMITTED_BINDING_MISMATCH',
        accept_id: input.accept_id,
        reason: 'read advancement object_key or envelope_digest mismatch',
      });
    }
    const sealed = recorder.recordMessagingDeliveryAdvanced({
      object_id: input.object_id,
      object_key: input.object_key,
      envelope_digest: input.envelope_digest,
      messaging_scope: scope,
      observed_at: input.observed_at,
    });
    const nextState: MessagingDeliveryState = Object.freeze({
      highest_scope: 'read',
      delivered_at: deliveryState.delivered_at,
      read_at: input.observed_at,
    });
    return ok(
      Object.freeze({
        state: nextState,
        registry,
        receipt: null,
        messaging_scope: scope,
        evidence: sealed.evidence,
        idempotent_replay: false,
      }),
    );
  }

  if (scope === 'stored' && input.stored_variant === undefined && input.receipt !== undefined) {
    const receiptScope = input.receipt.authorized_scope;
    if (receiptScope !== 'RELAY_STORED' && receiptScope !== 'CLOUD_STORED') {
      return err({
        code: 'MESSAGING_SCOPE_MISMATCH',
        messaging_scope: scope,
        receipt_scope: receiptScope,
      });
    }
  }

  const receipt = input.receipt;
  if (receipt === undefined) {
    return err({ code: 'RECEIPT_REQUIRED', messaging_scope: scope });
  }

  if (!isReceiptBackedScope(scope)) {
    return err({
      code: 'MESSAGING_SCOPE_MISMATCH',
      messaging_scope: scope,
      receipt_scope: receipt.authorized_scope,
    });
  }

  let expectedReceiptScope = receiptScopeForMessagingScope(scope, input.stored_variant);
  if (scope === 'stored' && input.stored_variant === undefined) {
    if (receipt.authorized_scope === 'RELAY_STORED' || receipt.authorized_scope === 'CLOUD_STORED') {
      expectedReceiptScope = receipt.authorized_scope;
    } else {
      return err({ code: 'STORED_VARIANT_REQUIRED', messaging_scope: 'stored' });
    }
  }
  if (receipt.authorized_scope !== expectedReceiptScope) {
    return err({
      code: 'MESSAGING_SCOPE_MISMATCH',
      messaging_scope: scope,
      receipt_scope: receipt.authorized_scope,
    });
  }

  if (!isIssuerAuthorizedForScope(issuerKind, receipt.authorized_scope)) {
    return err({ code: 'ISSUER_KIND_MISMATCH', messaging_scope: scope, issuer_kind: issuerKind });
  }

  const issued = issueScopedReceiptForCommittedAccept(
    durableAccept,
    input.accept_id,
    registry,
    receipt,
    issuerKind,
  );
  if (!issued.ok) {
    return issued;
  }

  const { registry: nextRegistry, outcome } = issued.value;
  let evidence: ReyBeamDurableEvidenceRef | null = null;
  if (!outcome.idempotent_replay) {
    const sealed = recorder.recordReceiptIssued({
      object_id: input.object_id,
      object_key: input.object_key,
      envelope_digest: input.envelope_digest,
      receipt: outcome.receipt,
      observed_at: input.observed_at,
    });
    evidence = sealed.evidence;
  }

  const nextState: MessagingDeliveryState = Object.freeze({
    highest_scope: scope,
    delivered_at: scope === 'delivered' ? input.observed_at : deliveryState.delivered_at,
    read_at: deliveryState.read_at,
  });

  return ok(
    Object.freeze({
      state: nextState,
      registry: nextRegistry,
      receipt: outcome.receipt,
      messaging_scope: scope,
      evidence,
      idempotent_replay: outcome.idempotent_replay,
    }),
  );
}

/** Recipient mailbox landing: advances `delivered` (RECIPIENT_STORED), never `read`. */
export function advanceMessagingDeliveredToMailbox(
  durableAccept: DurableAcceptReadPort,
  registry: CommitGatedReceiptRegistry | null,
  deliveryState: MessagingDeliveryState,
  input: Omit<AdvanceMessagingDeliveryInput, 'messaging_scope' | 'transport_observation_only'> & {
    readonly receipt: ScopedReceipt;
  },
  recorder: ReyBeamDurableEventRecorder,
): Result<MessagingDeliveryAdvanceOutcome, MessagingDeliveryAdvanceFailure> {
  return advanceMessagingDeliveryScope(
    durableAccept,
    registry,
    deliveryState,
    {
      ...input,
      messaging_scope: 'delivered',
      transport_observation_only: false,
    },
    recorder,
  );
}