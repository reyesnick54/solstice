import type {
  ReyBeamAcceptDedupEntry,
  ReyBeamAcceptInboxCommit,
  ReyBeamAcceptPendingReceipt,
} from './accept-atomic-types.ts';
import type { ReyBeamAtomicAcceptTransaction } from './accept-atomic-ports.ts';

export type AcceptReyBeamObjectInput = {
  readonly inbox: ReyBeamAcceptInboxCommit;
  readonly dedup: ReyBeamAcceptDedupEntry;
  readonly pendingReceipt: ReyBeamAcceptPendingReceipt;
};

/**
 * Commits the inbox record, deduplication entry, and pending receipt as one
 * logical unit on the supplied transaction. The caller must commit or roll back
 * the boundary; partial progress inside an uncommitted transaction is discarded
 * on rollback.
 */
export function acceptReyBeamObject(
  transaction: ReyBeamAtomicAcceptTransaction,
  input: AcceptReyBeamObjectInput,
): void {
  transaction.putInboxCommitted(input.inbox);
  transaction.putDedupEntry(input.dedup);
  transaction.putPendingReceipt(input.pendingReceipt);
}