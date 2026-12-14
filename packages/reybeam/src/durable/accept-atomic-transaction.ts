import type {
  ReyBeamAtomicAcceptStorePorts,
  ReyBeamAtomicAcceptTransaction,
} from './accept-atomic-ports.ts';

/**
 * Single-call transaction unit equivalent to begin → work → commit/rollback.
 */
export function runReyBeamAtomicAcceptTransaction<T>(
  ports: ReyBeamAtomicAcceptStorePorts,
  fn: (transaction: ReyBeamAtomicAcceptTransaction) => T,
): T {
  const transaction = ports.beginTransaction();
  try {
    const result = fn(transaction);
    ports.commit(transaction);
    return result;
  } catch (error) {
    ports.rollback(transaction);
    throw error;
  }
}

/** @deprecated Use {@link runReyBeamAtomicAcceptTransaction}. */
export const runReyBeamStoreTransaction = runReyBeamAtomicAcceptTransaction;