import { err, ok, type Result, type UtcInstant } from '@solstice/domain';

import type { DurableAcceptReadPort } from '../durable/atomic-accept.ts';
import type { ReyBeamDurableEvidenceRef } from '../durable/evidence-port.ts';
import { ReyBeamDurableEventRecorder } from '../durable/recorder.ts';
import type {
  CommitGatedReceiptRegistry,
  ReceiptIssueFailure,
} from '../durable/receipt-issue.ts';
import { issueScopedReceiptForCommittedAccept } from '../durable/receipt-issue.ts';
import type { ReyBeamEnvelopeDigest, ReyBeamObjectId, ReyBeamObjectKey } from '../ids.ts';
import type { ReceiptIssuerKind, ReceiptScope } from '../receipt/scope.ts';
import {
  isIssuerAuthorizedForScope,
  TRANSPORT_RECEIPT_SCOPES,
} from '../receipt/scope.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import type { DurableAcceptId } from '../durable/atomic-accept.ts';

/** Durable storage phases modeled as an object moves across simulated transport. */
export const TRANSPORT_STORAGE_MILESTONES = ['local_queued', 'relay_stored', 'recipient_stored'] as const;

export type TransportStorageMilestone = (typeof TRANSPORT_STORAGE_MILESTONES)[number];

/** Scopes transport milestones may advance; never includes human read/ack or financial scopes. */
export const TRANSPORT_MILESTONE_RECEIPT_SCOPES = [
  'LOCAL_QUEUED',
  'RELAY_STORED',
  'RECIPIENT_STORED',
] as const satisfies readonly ReceiptScope[];

export type TransportMilestoneReceiptScope = (typeof TRANSPORT_MILESTONE_RECEIPT_SCOPES)[number];

const MILESTONE_TO_SCOPE: Record<TransportStorageMilestone, TransportMilestoneReceiptScope> = {
  local_queued: 'LOCAL_QUEUED',
  relay_stored: 'RELAY_STORED',
  recipient_stored: 'RECIPIENT_STORED',
};

const MILESTONE_RANK: Record<TransportStorageMilestone, number> = {
  local_queued: 1,
  relay_stored: 2,
  recipient_stored: 3,
};

const SCOPE_TO_MILESTONE: Record<TransportMilestoneReceiptScope, TransportStorageMilestone> = {
  LOCAL_QUEUED: 'local_queued',
  RELAY_STORED: 'relay_stored',
  RECIPIENT_STORED: 'recipient_stored',
};

/** Scopes transport alone must never fabricate from durable handoff observations. */
export const TRANSPORT_ONLY_FORBIDDEN_RECEIPT_SCOPES = [
  'READ_OR_HUMAN_ACK',
  'PAYMENT_ACCEPTED',
  'SETTLED',
] as const satisfies readonly ReceiptScope[];

export type ReceiptAdvanceFailure =
  | ReceiptIssueFailure
  | Readonly<{ readonly code: 'MILESTONE_SCOPE_MISMATCH'; readonly milestone: TransportStorageMilestone; readonly scope: ReceiptScope }>
  | Readonly<{ readonly code: 'MILESTONE_OUT_OF_ORDER'; readonly expected: TransportStorageMilestone; readonly requested: TransportStorageMilestone }>
  | Readonly<{ readonly code: 'SCOPE_REGRESSION'; readonly highest_scope: ReceiptScope; readonly requested_scope: ReceiptScope }>
  | Readonly<{ readonly code: 'TRANSPORT_FORBIDDEN_SCOPE'; readonly scope: ReceiptScope }>
  | Readonly<{ readonly code: 'ISSUER_KIND_MISMATCH'; readonly milestone: TransportStorageMilestone; readonly issuer_kind: ReceiptIssuerKind }>;

export type TransportReceiptAdvanceState = Readonly<{
  readonly highest_milestone: TransportStorageMilestone | null;
  readonly highest_scope: TransportMilestoneReceiptScope | null;
}>;

export function emptyTransportReceiptAdvanceState(): TransportReceiptAdvanceState {
  return Object.freeze({ highest_milestone: null, highest_scope: null });
}

export function receiptScopeForTransportMilestone(
  milestone: TransportStorageMilestone,
): TransportMilestoneReceiptScope {
  return MILESTONE_TO_SCOPE[milestone];
}

export function transportMilestoneForReceiptScope(
  scope: TransportMilestoneReceiptScope,
): TransportStorageMilestone {
  return SCOPE_TO_MILESTONE[scope];
}

export function issuerKindForTransportMilestone(milestone: TransportStorageMilestone): ReceiptIssuerKind {
  return milestone === 'recipient_stored' ? 'RECIPIENT' : 'TRANSPORT';
}

export function transportMilestoneRank(milestone: TransportStorageMilestone): number {
  return MILESTONE_RANK[milestone];
}

function isTransportOnlyForbiddenScope(scope: ReceiptScope): scope is (typeof TRANSPORT_ONLY_FORBIDDEN_RECEIPT_SCOPES)[number] {
  return (TRANSPORT_ONLY_FORBIDDEN_RECEIPT_SCOPES as readonly string[]).includes(scope);
}

function validateMilestoneOrder(
  state: TransportReceiptAdvanceState,
  milestone: TransportStorageMilestone,
): Result<void, ReceiptAdvanceFailure> {
  if (state.highest_milestone === null) {
    if (milestone !== 'local_queued') {
      return err({
        code: 'MILESTONE_OUT_OF_ORDER',
        expected: 'local_queued',
        requested: milestone,
      });
    }
    return ok(undefined);
  }
  const currentRank = MILESTONE_RANK[state.highest_milestone];
  const requestedRank = MILESTONE_RANK[milestone];
  if (requestedRank < currentRank) {
    return err({
      code: 'SCOPE_REGRESSION',
      highest_scope: state.highest_scope!,
      requested_scope: MILESTONE_TO_SCOPE[milestone],
    });
  }
  if (requestedRank > currentRank + 1) {
    return err({
      code: 'MILESTONE_OUT_OF_ORDER',
      expected: TRANSPORT_STORAGE_MILESTONES[currentRank]!,
      requested: milestone,
    });
  }
  return ok(undefined);
}

export type AdvanceTransportReceiptInput = Readonly<{
  readonly accept_id: DurableAcceptId;
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly milestone: TransportStorageMilestone;
  readonly receipt: ScopedReceipt;
  readonly observed_at: UtcInstant;
}>;

export type TransportReceiptAdvanceOutcome = Readonly<{
  readonly state: TransportReceiptAdvanceState;
  readonly registry: CommitGatedReceiptRegistry;
  readonly receipt: ScopedReceipt;
  readonly milestone: TransportStorageMilestone;
  readonly evidence: ReyBeamDurableEvidenceRef | null;
  readonly idempotent_replay: boolean;
}>;

/**
 * Advances exactly one Wave 0/1 receipt scope when an object reaches a transport
 * storage milestone, seals evidence for new issuances, and rejects human-ack or
 * financial scopes from transport observations.
 */
export function advanceReceiptOnTransportMilestone(
  durableAccept: DurableAcceptReadPort,
  registry: CommitGatedReceiptRegistry | null,
  advanceState: TransportReceiptAdvanceState,
  input: AdvanceTransportReceiptInput,
  recorder: ReyBeamDurableEventRecorder,
): Result<TransportReceiptAdvanceOutcome, ReceiptAdvanceFailure> {
  const { milestone, receipt } = input;

  if (isTransportOnlyForbiddenScope(receipt.authorized_scope)) {
    return err({ code: 'TRANSPORT_FORBIDDEN_SCOPE', scope: receipt.authorized_scope });
  }

  const expectedScope = receiptScopeForTransportMilestone(milestone);
  if (receipt.authorized_scope !== expectedScope) {
    return err({
      code: 'MILESTONE_SCOPE_MISMATCH',
      milestone,
      scope: receipt.authorized_scope,
    });
  }

  const issuerKind = issuerKindForTransportMilestone(milestone);
  if (!isIssuerAuthorizedForScope(issuerKind, receipt.authorized_scope)) {
    return err({ code: 'ISSUER_KIND_MISMATCH', milestone, issuer_kind: issuerKind });
  }

  const order = validateMilestoneOrder(advanceState, milestone);
  if (!order.ok) {
    return order;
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

  const nextState: TransportReceiptAdvanceState = Object.freeze({
    highest_milestone: milestone,
    highest_scope: expectedScope,
  });

  return ok(
    Object.freeze({
      state: nextState,
      registry: nextRegistry,
      receipt: outcome.receipt,
      milestone,
      evidence,
      idempotent_replay: outcome.idempotent_replay,
    }),
  );
}

/** True when the scope is a pure transport handoff scope (excludes recipient-stored). */
export function isPureTransportReceiptScope(scope: ReceiptScope): boolean {
  return (TRANSPORT_RECEIPT_SCOPES as readonly string[]).includes(scope);
}