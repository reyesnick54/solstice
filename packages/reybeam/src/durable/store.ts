import { asUtcInstant } from '@solstice/domain';

import { applicationObjectIdentity } from '../application/application-object.ts';
import type { ReyBeamObjectId, ReyBeamObjectKey } from '../ids.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import { applyTransitObservation, type TransitObservationPatch, type TransportAttempt } from '../transport/transport-attempt.ts';
import {
  EMPTY_REYBEAM_DURABLE_SNAPSHOT,
  type ReyBeamAdmitInboxInput,
  type ReyBeamDurableCrashPhase,
  type ReyBeamDurableMutation,
  type ReyBeamDurableSnapshot,
  type ReyBeamInboxRecord,
  type ReyBeamObjectDurableState,
  type ReyBeamObjectLifecycle,
} from './types.ts';

export class ReyBeamDurableCrashError extends Error {
  readonly phase: Exclude<ReyBeamDurableCrashPhase, 'NONE'>;

  constructor(phase: Exclude<ReyBeamDurableCrashPhase, 'NONE'>) {
    super(`injected ReyBeam durable crash at ${phase}`);
    this.name = 'ReyBeamDurableCrashError';
    this.phase = phase;
  }
}

export type ReyBeamDurableRejectCode =
  | 'OBJECT_TOMBSTONED'
  | 'OBJECT_CONFLICT'
  | 'OBJECT_EXPIRED'
  | 'ALREADY_APPLIED'
  | 'INBOX_MISSING_FOR_RECEIPT'
  | 'RECEIPT_OBJECT_KEY_UNKNOWN'
  | 'RESURRECT_FORBIDDEN'
  | 'TRANSPORT_OBJECT_MISMATCH';

export type ReyBeamDurableResult<T> =
  | Readonly<{ readonly ok: true; readonly value: T }>
  | Readonly<{ readonly ok: false; readonly code: ReyBeamDurableRejectCode }>;

type WritableSnapshot = {
  sequence: number;
  objects_by_id: Map<ReyBeamObjectId, ReyBeamObjectDurableState>;
  receipts_by_id: Map<string, ScopedReceipt>;
  inbox_by_object_key: Map<ReyBeamObjectKey, ReyBeamInboxRecord>;
};

function cloneSnapshot(snapshot: ReyBeamDurableSnapshot): WritableSnapshot {
  return {
    sequence: snapshot.sequence,
    objects_by_id: new Map(snapshot.objects_by_id),
    receipts_by_id: new Map(snapshot.receipts_by_id),
    inbox_by_object_key: new Map(snapshot.inbox_by_object_key),
  };
}

function freezeSnapshot(draft: WritableSnapshot): ReyBeamDurableSnapshot {
  return Object.freeze({
    sequence: draft.sequence,
    objects_by_id: new Map(draft.objects_by_id),
    receipts_by_id: new Map(draft.receipts_by_id),
    inbox_by_object_key: new Map(draft.inbox_by_object_key),
  });
}

function emptyObjectState(object_id: ReyBeamObjectId, object_key: ReyBeamObjectKey): ReyBeamObjectDurableState {
  return Object.freeze({
    object_id,
    object_key,
    lifecycle: 'admitted',
    apply_count: 0,
    inbox: null,
    receipt_ids: Object.freeze([]),
    conflict_digest: null,
    latest_transport: null,
  });
}

function isExpired(deadline: string, now: string): boolean {
  return now > deadline;
}

function withLifecycle(
  row: ReyBeamObjectDurableState,
  lifecycle: ReyBeamObjectLifecycle,
): ReyBeamObjectDurableState {
  return Object.freeze({ ...row, lifecycle });
}

export class ReyBeamDurableStore {
  private committed: ReyBeamDurableSnapshot;
  crashBeforeCommit: ReyBeamDurableCrashPhase = 'NONE';

  constructor(initial: ReyBeamDurableSnapshot = EMPTY_REYBEAM_DURABLE_SNAPSHOT) {
    this.committed = initial;
  }

  exportSnapshot(): ReyBeamDurableSnapshot {
    return this.committed;
  }

  importSnapshot(snapshot: ReyBeamDurableSnapshot): void {
    this.committed = snapshot;
  }

  clone(): ReyBeamDurableStore {
    const next = new ReyBeamDurableStore(this.committed);
    next.crashBeforeCommit = this.crashBeforeCommit;
    return next;
  }

  /** After a crash, discard uncommitted work and continue from the last committed snapshot. */
  recoverFromCrash(): void {
    this.crashBeforeCommit = 'NONE';
  }

  getObjectState(object_id: ReyBeamObjectId): ReyBeamObjectDurableState | undefined {
    return this.committed.objects_by_id.get(object_id);
  }

  mutate(mutation: ReyBeamDurableMutation, now: string): ReyBeamDurableResult<ReyBeamObjectDurableState | void> {
    if (this.crashBeforeCommit === 'BEFORE_COMMIT') {
      throw new ReyBeamDurableCrashError('BEFORE_COMMIT');
    }
    const draft = cloneSnapshot(this.committed);
    const result = applyMutation(draft, mutation, now);
    const persistDespiteReject =
      !result.ok && (result.code === 'OBJECT_CONFLICT' || result.code === 'OBJECT_EXPIRED');
    if (!result.ok && !persistDespiteReject) {
      return result;
    }
    draft.sequence += 1;
    this.committed = freezeSnapshot(draft);
    if (!result.ok) {
      return result;
    }
    if (this.crashBeforeCommit === 'AFTER_COMMIT') {
      throw new ReyBeamDurableCrashError('AFTER_COMMIT');
    }
    return result;
  }
}

function upsertObject(
  draft: WritableSnapshot,
  object_id: ReyBeamObjectId,
  object_key: ReyBeamObjectKey,
): ReyBeamObjectDurableState {
  const existing = draft.objects_by_id.get(object_id);
  if (existing) {
    return existing;
  }
  const created = emptyObjectState(object_id, object_key);
  draft.objects_by_id.set(object_id, created);
  return created;
}

function replaceObject(draft: WritableSnapshot, next: ReyBeamObjectDurableState): void {
  draft.objects_by_id.set(next.object_id, next);
}

function applyMutation(
  draft: WritableSnapshot,
  mutation: ReyBeamDurableMutation,
  now: string,
): ReyBeamDurableResult<ReyBeamObjectDurableState | void> {
  switch (mutation.kind) {
    case 'ADMIT_INBOX':
      return admitInbox(draft, mutation.input);
    case 'STORE_RECEIPT':
      return storeReceipt(draft, mutation.receipt);
    case 'APPLY_OBJECT':
      return applyObject(draft, mutation.object_id, mutation.at);
    case 'TOMBSTONE':
      return tombstone(draft, mutation.object_id, mutation.at);
    case 'BIND_TRANSPORT':
      return bindTransport(draft, mutation.attempt);
    case 'OBSERVE_TRANSIT':
      return observeTransit(draft, mutation.object_id, mutation.attempt);
    default: {
      const _exhaustive: never = mutation;
      return _exhaustive;
    }
  }
}

function admitInbox(draft: WritableSnapshot, input: ReyBeamAdmitInboxInput): ReyBeamDurableResult<ReyBeamObjectDurableState> {
  const identity = applicationObjectIdentity(input.object);
  const object_id = input.object.object_id;
  const object_key = input.object.object_key;
  const row = upsertObject(draft, object_id, object_key);

  if (row.lifecycle === 'tombstoned') {
    return { ok: false, code: 'OBJECT_TOMBSTONED' };
  }
  if (row.lifecycle === 'conflict') {
    return { ok: false, code: 'OBJECT_CONFLICT' };
  }

  const existingInbox = draft.inbox_by_object_key.get(object_key);
  if (existingInbox && existingInbox.identity.envelope_digest !== identity.envelope_digest) {
    const conflicted = Object.freeze({
      ...row,
      lifecycle: 'conflict' as const,
      conflict_digest: identity.envelope_digest,
      inbox: existingInbox,
    });
    replaceObject(draft, conflicted);
    return { ok: false, code: 'OBJECT_CONFLICT' };
  }

  const inbox: ReyBeamInboxRecord = Object.freeze({
    object_id,
    identity: Object.freeze({ ...identity }),
    admitted_at: input.admitted_at,
    lifetime_deadline: input.object.lifetime_deadline,
  });
  draft.inbox_by_object_key.set(object_key, inbox);

  const next = Object.freeze({
    ...row,
    lifecycle: isExpired(input.object.lifetime_deadline, input.admitted_at) ? ('expired' as const) : row.lifecycle,
    inbox,
  });
  replaceObject(draft, next);
  return { ok: true, value: next };
}

function storeReceipt(draft: WritableSnapshot, receipt: ScopedReceipt): ReyBeamDurableResult<void> {
  if (draft.receipts_by_id.has(receipt.receipt_id)) {
    return { ok: true, value: undefined };
  }
  const inbox = draft.inbox_by_object_key.get(receipt.object_key as ReyBeamObjectKey);
  if (!inbox) {
    return { ok: false, code: 'INBOX_MISSING_FOR_RECEIPT' };
  }
  if (inbox.identity.envelope_digest !== receipt.envelope_digest) {
    return { ok: false, code: 'RECEIPT_OBJECT_KEY_UNKNOWN' };
  }
  const row = draft.objects_by_id.get(inbox.object_id);
  if (!row) {
    return { ok: false, code: 'INBOX_MISSING_FOR_RECEIPT' };
  }
  if (row.lifecycle === 'tombstoned') {
    return { ok: false, code: 'OBJECT_TOMBSTONED' };
  }
  if (row.lifecycle === 'conflict') {
    return { ok: false, code: 'OBJECT_CONFLICT' };
  }

  draft.receipts_by_id.set(receipt.receipt_id, receipt);
  const receipt_ids = Object.freeze([...row.receipt_ids, receipt.receipt_id]);
  replaceObject(draft, Object.freeze({ ...row, receipt_ids }));
  return { ok: true, value: undefined };
}

function applyObject(
  draft: WritableSnapshot,
  object_id: ReyBeamObjectId,
  at: string,
): ReyBeamDurableResult<ReyBeamObjectDurableState> {
  const row = draft.objects_by_id.get(object_id);
  if (!row || !row.inbox) {
    return { ok: false, code: 'INBOX_MISSING_FOR_RECEIPT' };
  }
  if (row.lifecycle === 'tombstoned') {
    return { ok: false, code: 'OBJECT_TOMBSTONED' };
  }
  if (row.lifecycle === 'conflict') {
    return { ok: false, code: 'OBJECT_CONFLICT' };
  }
  if (isExpired(row.inbox.lifetime_deadline, at)) {
    const expired = withLifecycle(row, 'expired');
    replaceObject(draft, expired);
    return { ok: false, code: 'OBJECT_EXPIRED' };
  }
  if (row.apply_count >= 1) {
    return { ok: true, value: row };
  }
  const applied = Object.freeze({
    ...row,
    lifecycle: 'applied' as const,
    apply_count: 1,
  });
  replaceObject(draft, applied);
  return { ok: true, value: applied };
}

function tombstone(
  draft: WritableSnapshot,
  object_id: ReyBeamObjectId,
  _at: string,
): ReyBeamDurableResult<ReyBeamObjectDurableState> {
  const row = draft.objects_by_id.get(object_id);
  if (!row) {
    return { ok: false, code: 'INBOX_MISSING_FOR_RECEIPT' };
  }
  if (row.lifecycle === 'tombstoned') {
    return { ok: true, value: row };
  }
  const next = Object.freeze({
    ...row,
    lifecycle: 'tombstoned' as const,
  });
  replaceObject(draft, next);
  return { ok: true, value: next };
}

function bindTransport(draft: WritableSnapshot, attempt: TransportAttempt): ReyBeamDurableResult<ReyBeamObjectDurableState> {
  const row = draft.objects_by_id.get(attempt.object_id);
  if (!row) {
    return { ok: false, code: 'INBOX_MISSING_FOR_RECEIPT' };
  }
  if (row.lifecycle === 'tombstoned') {
    return { ok: false, code: 'OBJECT_TOMBSTONED' };
  }
  if (attempt.immutable_binding.envelope_digest !== row.inbox?.identity.envelope_digest) {
    return { ok: false, code: 'TRANSPORT_OBJECT_MISMATCH' };
  }
  if (attempt.remaining_lifetime_bound.deadline !== row.inbox.lifetime_deadline) {
    return { ok: false, code: 'TRANSPORT_OBJECT_MISMATCH' };
  }
  const next = Object.freeze({ ...row, latest_transport: attempt });
  replaceObject(draft, next);
  return { ok: true, value: next };
}

function observeTransit(
  draft: WritableSnapshot,
  object_id: ReyBeamObjectId,
  attemptAfterPatch: TransportAttempt,
): ReyBeamDurableResult<ReyBeamObjectDurableState> {
  const row = draft.objects_by_id.get(object_id);
  if (!row?.latest_transport) {
    return bindTransport(draft, attemptAfterPatch);
  }
  if (row.lifecycle === 'tombstoned') {
    return { ok: false, code: 'OBJECT_TOMBSTONED' };
  }
  const boundDeadline = row.inbox?.lifetime_deadline;
  if (!boundDeadline) {
    return { ok: false, code: 'INBOX_MISSING_FOR_RECEIPT' };
  }
  if (attemptAfterPatch.remaining_lifetime_bound.deadline !== boundDeadline) {
    return { ok: false, code: 'TRANSPORT_OBJECT_MISMATCH' };
  }
  const next = Object.freeze({ ...row, latest_transport: attemptAfterPatch });
  replaceObject(draft, next);
  return { ok: true, value: next };
}

/** Applies a transit patch on the bound attempt; rejects patches that smuggle lifetime renewal. */
export function observeTransportPatch(
  store: ReyBeamDurableStore,
  object_id: ReyBeamObjectId,
  patch: TransitObservationPatch,
  now: string,
): ReyBeamDurableResult<ReyBeamObjectDurableState> {
  const row = store.getObjectState(object_id);
  const attempt = row?.latest_transport;
  if (!attempt) {
    return { ok: false, code: 'INBOX_MISSING_FOR_RECEIPT' };
  }
  if ('remaining_lifetime_bound' in patch || 'immutable_binding' in patch || 'lifetime_deadline' in patch) {
    return { ok: false, code: 'TRANSPORT_OBJECT_MISMATCH' };
  }
  const updated = applyTransitObservation(attempt, patch);
  if (updated.remaining_lifetime_bound.deadline !== attempt.remaining_lifetime_bound.deadline) {
    return { ok: false, code: 'TRANSPORT_OBJECT_MISMATCH' };
  }
  return store.mutate({ kind: 'OBSERVE_TRANSIT', object_id, attempt: updated }, now);
}

export function assertUtcNow(value: string): string {
  return asUtcInstant(value);
}