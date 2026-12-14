import { err, ok, type Result, type UtcInstant } from '@solstice/domain';

export type DurableAcceptId = string;

export type DurableAcceptPayload = Readonly<{
  readonly accept_id: DurableAcceptId;
  readonly object_key: string;
  readonly envelope_digest: string;
}>;

export type UncommittedDurableAccept = Readonly<{
  readonly kind: 'uncommitted';
  readonly payload: DurableAcceptPayload;
  readonly staged_at: UtcInstant;
}>;

export type CommittedDurableAccept = Readonly<{
  readonly kind: 'committed';
  readonly payload: DurableAcceptPayload;
  readonly committed_at: UtcInstant;
}>;

export type DurableAcceptRecord = UncommittedDurableAccept | CommittedDurableAccept;

export type AtomicAcceptFailure =
  | { readonly code: 'ACCEPT_NOT_STAGED'; readonly accept_id: DurableAcceptId }
  | { readonly code: 'ACCEPT_ALREADY_COMMITTED'; readonly accept_id: DurableAcceptId }
  | { readonly code: 'CRASH_BEFORE_COMMIT'; readonly accept_id: DurableAcceptId };

export type AtomicAcceptCommitOptions = Readonly<{
  /** Test hook: commit must not become visible when this is set. */
  readonly injectCrashBeforeCommit?: boolean;
}>;

export type DurableAcceptReadPort = Readonly<{
  /** Committed accepts only — uncommitted staging is never returned here. */
  getCommitted(acceptId: DurableAcceptId): CommittedDurableAccept | null;
  /** Recovery view including staged (uncommitted) accepts. */
  getRecord(acceptId: DurableAcceptId): DurableAcceptRecord | null;
}>;

export type DurableAcceptWritePort = Readonly<{
  stageUncommitted(record: UncommittedDurableAccept): Result<void, AtomicAcceptFailure>;
  commitAtomic(
    acceptId: DurableAcceptId,
    committedAt: UtcInstant,
    options?: AtomicAcceptCommitOptions,
  ): Result<CommittedDurableAccept, AtomicAcceptFailure>;
}>;

export type DurableAcceptPort = DurableAcceptReadPort & DurableAcceptWritePort;

export function stageDurableAccept(
  port: DurableAcceptPort,
  payload: DurableAcceptPayload,
  stagedAt: UtcInstant,
): Result<UncommittedDurableAccept, AtomicAcceptFailure> {
  const acceptId = payload.accept_id;
  const existing = port.getRecord(acceptId);
  if (existing?.kind === 'committed') {
    return err({ code: 'ACCEPT_ALREADY_COMMITTED', accept_id: acceptId });
  }
  const staged: UncommittedDurableAccept = Object.freeze({
    kind: 'uncommitted',
    payload: Object.freeze({ ...payload }),
    staged_at: stagedAt,
  });
  const stagedResult = port.stageUncommitted(staged);
  if (!stagedResult.ok) {
    return stagedResult;
  }
  return ok(staged);
}

export function finalizeDurableAccept(
  port: DurableAcceptPort,
  acceptId: DurableAcceptId,
  committedAt: UtcInstant,
  options?: AtomicAcceptCommitOptions,
): Result<CommittedDurableAccept, AtomicAcceptFailure> {
  return port.commitAtomic(acceptId, committedAt, options);
}

export function isDurableAcceptCommitted(
  port: DurableAcceptReadPort,
  acceptId: DurableAcceptId,
): boolean {
  return port.getCommitted(acceptId) !== null;
}

type InMemoryDurableAcceptState = {
  readonly staged: Map<DurableAcceptId, UncommittedDurableAccept>;
  readonly committed: Map<DurableAcceptId, CommittedDurableAccept>;
};

export function createInMemoryDurableAcceptPort(): {
  readonly port: DurableAcceptPort;
  readonly state: InMemoryDurableAcceptState;
} {
  const staged = new Map<DurableAcceptId, UncommittedDurableAccept>();
  const committed = new Map<DurableAcceptId, CommittedDurableAccept>();

  const port: DurableAcceptPort = {
    getCommitted(acceptId) {
      return committed.get(acceptId) ?? null;
    },
    getRecord(acceptId) {
      return committed.get(acceptId) ?? staged.get(acceptId) ?? null;
    },
    stageUncommitted(record) {
      const acceptId = record.payload.accept_id;
      if (committed.has(acceptId)) {
        return err({ code: 'ACCEPT_ALREADY_COMMITTED', accept_id: acceptId });
      }
      staged.set(acceptId, record);
      return ok(undefined);
    },
    commitAtomic(acceptId, committedAt, options = {}) {
      if (committed.has(acceptId)) {
        return err({ code: 'ACCEPT_ALREADY_COMMITTED', accept_id: acceptId });
      }
      const pending = staged.get(acceptId);
      if (pending === undefined) {
        return err({ code: 'ACCEPT_NOT_STAGED', accept_id: acceptId });
      }
      if (options.injectCrashBeforeCommit === true) {
        return err({ code: 'CRASH_BEFORE_COMMIT', accept_id: acceptId });
      }
      const next: CommittedDurableAccept = Object.freeze({
        kind: 'committed',
        payload: pending.payload,
        committed_at: committedAt,
      });
      committed.set(acceptId, next);
      staged.delete(acceptId);
      return ok(next);
    },
  };

  return { port, state: { staged, committed } };
}