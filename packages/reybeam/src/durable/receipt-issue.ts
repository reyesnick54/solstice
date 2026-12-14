import { err, ok, type Result } from '@solstice/domain';

import type { ReceiptIssuerKind, ReceiptScope } from '../receipt/scope.ts';
import {
  validateScopedReceipt,
  type ScopedReceipt,
  type ScopedReceiptAuthorizationFailure,
  type ScopedReceiptStructureFailure,
} from '../receipt/scoped-receipt.ts';

import type { CommittedDurableAccept, DurableAcceptId, DurableAcceptReadPort } from './atomic-accept.ts';

export type ReceiptIssueFailure =
  | { readonly code: 'OBJECT_NOT_COMMITTED'; readonly accept_id: DurableAcceptId }
  | {
      readonly code: 'COMMITTED_BINDING_MISMATCH';
      readonly accept_id: DurableAcceptId;
      readonly reason: string;
    }
  | ScopedReceiptStructureFailure
  | ScopedReceiptAuthorizationFailure;

export type CommitGatedReceiptRegistry = Readonly<{
  readonly accept_id: DurableAcceptId;
  /** At most one receipt per scope on a committed accept. */
  readonly receipts_by_scope: ReadonlyMap<ReceiptScope, ScopedReceipt>;
}>;

export type IssueScopedReceiptOutcome = Readonly<{
  readonly receipt: ScopedReceipt;
  readonly idempotent_replay: boolean;
}>;

export function emptyCommitGatedReceiptRegistry(acceptId: DurableAcceptId): CommitGatedReceiptRegistry {
  return Object.freeze({
    accept_id: acceptId,
    receipts_by_scope: new Map(),
  });
}

function committedBindingMatchesReceipt(
  committed: CommittedDurableAccept,
  receipt: ScopedReceipt,
): Result<void, ReceiptIssueFailure> {
  const payload = committed.payload;
  if (receipt.object_key !== payload.object_key) {
    return err({
      code: 'COMMITTED_BINDING_MISMATCH',
      accept_id: payload.accept_id,
      reason: 'receipt object_key does not match committed accept',
    });
  }
  if (receipt.envelope_digest !== payload.envelope_digest) {
    return err({
      code: 'COMMITTED_BINDING_MISMATCH',
      accept_id: payload.accept_id,
      reason: 'receipt envelope_digest does not match committed accept',
    });
  }
  return ok(undefined);
}

/**
 * Emits a {@link ScopedReceipt} only after the durable accept is committed.
 * Uncommitted accepts yield {@link ReceiptIssueFailure} with `OBJECT_NOT_COMMITTED`.
 * Each scope transition on a committed accept yields exactly one receipt; retries replay it.
 */
export function issueScopedReceiptOnScopeTransition(
  port: DurableAcceptReadPort,
  registry: CommitGatedReceiptRegistry,
  receipt: ScopedReceipt,
  issuerKind: ReceiptIssuerKind,
): Result<
  { readonly registry: CommitGatedReceiptRegistry; readonly outcome: IssueScopedReceiptOutcome },
  ReceiptIssueFailure
> {
  const acceptId = registry.accept_id;
  const committed = port.getCommitted(acceptId);
  if (committed === null) {
    return err({ code: 'OBJECT_NOT_COMMITTED', accept_id: acceptId });
  }

  const binding = committedBindingMatchesReceipt(committed, receipt);
  if (!binding.ok) {
    return binding;
  }

  const existing = registry.receipts_by_scope.get(receipt.authorized_scope);
  if (existing !== undefined) {
    if (existing.receipt_id !== receipt.receipt_id) {
      return err({
        code: 'COMMITTED_BINDING_MISMATCH',
        accept_id: acceptId,
        reason: 'scope transition already has a different receipt_id',
      });
    }
    return ok({
      registry,
      outcome: Object.freeze({ receipt: existing, idempotent_replay: true }),
    });
  }

  const validated = validateScopedReceipt(receipt, issuerKind);
  if (!validated.ok) {
    return validated;
  }

  const receiptsByScope = new Map(registry.receipts_by_scope);
  receiptsByScope.set(validated.value.authorized_scope, validated.value);

  const nextRegistry: CommitGatedReceiptRegistry = Object.freeze({
    accept_id: acceptId,
    receipts_by_scope: receiptsByScope,
  });

  return ok({
    registry: nextRegistry,
    outcome: Object.freeze({ receipt: validated.value, idempotent_replay: false }),
  });
}

/** Convenience for callers that bind receipt issuance to a specific durable accept id. */
export function issueScopedReceiptForCommittedAccept(
  port: DurableAcceptReadPort,
  acceptId: DurableAcceptId,
  registry: CommitGatedReceiptRegistry | null,
  receipt: ScopedReceipt,
  issuerKind: ReceiptIssuerKind,
): Result<
  { readonly registry: CommitGatedReceiptRegistry; readonly outcome: IssueScopedReceiptOutcome },
  ReceiptIssueFailure
> {
  const base = registry ?? emptyCommitGatedReceiptRegistry(acceptId);
  if (base.accept_id !== acceptId) {
    return err({
      code: 'COMMITTED_BINDING_MISMATCH',
      accept_id: acceptId,
      reason: 'receipt registry accept_id mismatch',
    });
  }
  return issueScopedReceiptOnScopeTransition(port, base, receipt, issuerKind);
}