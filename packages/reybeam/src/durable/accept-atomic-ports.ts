import type {
  ReyBeamAcceptDedupEntry,
  ReyBeamAcceptInboxCommit,
  ReyBeamAcceptPendingReceipt,
} from './accept-atomic-types.ts';

/**
 * Sub-writes performed atomically by {@link acceptReyBeamObject}. Injectable
 * fakes may fail any step to prove rollback semantics.
 */
export type ReyBeamAcceptWriteStep = 'INBOX' | 'DEDUP' | 'PENDING_RECEIPT';

/**
 * Transaction boundary: staged writes become visible only after
 * {@link ReyBeamAtomicAcceptStorePorts.commit}. {@link rollback} discards staging.
 */
export type ReyBeamAtomicAcceptTransaction = {
  putInboxCommitted(record: ReyBeamAcceptInboxCommit): void;
  putDedupEntry(entry: ReyBeamAcceptDedupEntry): void;
  putPendingReceipt(record: ReyBeamAcceptPendingReceipt): void;
};

/**
 * Port contract for atomic accept persistence (adapters live in
 * `packages/persistence`). Domain code never performs I/O directly.
 */
export type ReyBeamAtomicAcceptStorePorts = {
  beginTransaction(): ReyBeamAtomicAcceptTransaction;
  commit(transaction: ReyBeamAtomicAcceptTransaction): void;
  rollback(transaction: ReyBeamAtomicAcceptTransaction): void;
};