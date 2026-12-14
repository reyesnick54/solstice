import type {
  ReyBeamAcceptWriteStep,
  ReyBeamAtomicAcceptStorePorts,
  ReyBeamAtomicAcceptTransaction,
} from './accept-atomic-ports.ts';
import type {
  ReyBeamAcceptDedupEntry,
  ReyBeamAcceptInboxCommit,
  ReyBeamAcceptPendingReceipt,
} from './accept-atomic-types.ts';

export class ReyBeamAcceptWriteError extends Error {
  readonly step: ReyBeamAcceptWriteStep;

  constructor(step: ReyBeamAcceptWriteStep) {
    super(`injected ReyBeam accept failure at ${step}`);
    this.name = 'ReyBeamAcceptWriteError';
    this.step = step;
  }
}

export type ReyBeamAcceptPortSnapshot = {
  readonly inbox: readonly ReyBeamAcceptInboxCommit[];
  readonly dedup: readonly ReyBeamAcceptDedupEntry[];
  readonly pendingReceipts: readonly ReyBeamAcceptPendingReceipt[];
};

const EMPTY: ReyBeamAcceptPortSnapshot = Object.freeze({
  inbox: Object.freeze([]),
  dedup: Object.freeze([]),
  pendingReceipts: Object.freeze([]),
});

type StagedTxn = {
  readonly inbox: ReyBeamAcceptInboxCommit[];
  readonly dedup: ReyBeamAcceptDedupEntry[];
  readonly pendingReceipts: ReyBeamAcceptPendingReceipt[];
};

const STAGED_BY_TXN = new WeakMap<ReyBeamAtomicAcceptTransaction, StagedTxn>();

/**
 * In-memory durable ports for tests and simulations. Not used in production
 * adapters (those belong in `packages/persistence`).
 */
export class MemoryReyBeamAtomicAcceptStore implements ReyBeamAtomicAcceptStorePorts {
  private committed: ReyBeamAcceptPortSnapshot = EMPTY;

  /** When set, the matching staged put throws before recording that write. */
  failOnStep: ReyBeamAcceptWriteStep | null = null;

  snapshot(): ReyBeamAcceptPortSnapshot {
    return this.committed;
  }

  beginTransaction(): ReyBeamAtomicAcceptTransaction {
    const staged: StagedTxn = {
      inbox: [],
      dedup: [],
      pendingReceipts: [],
    };
    const failOnStep = () => this.failOnStep;
    const txn: ReyBeamAtomicAcceptTransaction = {
      putInboxCommitted: (record) => {
        const step = failOnStep();
        if (step === 'INBOX') {
          throw new ReyBeamAcceptWriteError('INBOX');
        }
        staged.inbox.push(record);
      },
      putDedupEntry: (entry) => {
        const step = failOnStep();
        if (step === 'DEDUP') {
          throw new ReyBeamAcceptWriteError('DEDUP');
        }
        staged.dedup.push(entry);
      },
      putPendingReceipt: (record) => {
        const step = failOnStep();
        if (step === 'PENDING_RECEIPT') {
          throw new ReyBeamAcceptWriteError('PENDING_RECEIPT');
        }
        staged.pendingReceipts.push(record);
      },
    };
    STAGED_BY_TXN.set(txn, staged);
    return txn;
  }

  commit(transaction: ReyBeamAtomicAcceptTransaction): void {
    const staged = STAGED_BY_TXN.get(transaction);
    if (!staged) {
      throw new TypeError('transaction was not opened by this MemoryReyBeamAtomicAcceptStore');
    }
    if (staged.inbox.length === 0 && staged.dedup.length === 0 && staged.pendingReceipts.length === 0) {
      return;
    }
    this.committed = Object.freeze({
      inbox: Object.freeze([...this.committed.inbox, ...staged.inbox]),
      dedup: Object.freeze([...this.committed.dedup, ...staged.dedup]),
      pendingReceipts: Object.freeze([...this.committed.pendingReceipts, ...staged.pendingReceipts]),
    });
    STAGED_BY_TXN.delete(transaction);
  }

  rollback(transaction: ReyBeamAtomicAcceptTransaction): void {
    STAGED_BY_TXN.delete(transaction);
  }
}