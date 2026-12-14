import { resumeAcceptOperation, type AcceptPorts } from './accept.ts';
import type { DurableAcceptStore } from './accept-store.ts';
import { isTerminalAcceptState, type AcceptOperationRecord, type RecoveryStats } from './accept-types.ts';

export type RecoverAcceptPorts = Omit<AcceptPorts, 'crashAt'>;

async function loadReceiptForAccept(
  store: DurableAcceptStore,
  record: AcceptOperationRecord,
) {
  return store.getStagedReceipt(record.acceptId);
}

/**
 * Replays pending or partially-applied accept operations after a crash.
 * Each operation either reaches APPLIED or ROLLED_BACK without double-applying.
 */
export async function recoverAcceptOperationsOnRestart(
  ports: RecoverAcceptPorts,
  now: string,
): Promise<{ readonly stats: RecoveryStats; readonly records: readonly AcceptOperationRecord[] }> {
  const pending = await ports.store.listIncompleteAccepts();
  let resumed = 0;
  let completed = 0;
  let rolledBack = 0;
  let alreadyTerminal = 0;
  const finished: AcceptOperationRecord[] = [];

  for (const row of pending) {
    const latest = (await ports.store.getAccept(row.acceptId)) ?? row;
    if (isTerminalAcceptState(latest.state)) {
      alreadyTerminal += 1;
      finished.push(latest);
      continue;
    }

    const receipt = await loadReceiptForAccept(ports.store, latest);
    if (receipt === undefined) {
      const rolled = await ports.store.updateAccept({
        ...latest,
        state: 'ROLLED_BACK',
        rollbackReason: 'STAGED_RECEIPT_MISSING',
        lastUpdatedAt: now,
      });
      rolledBack += 1;
      finished.push(rolled);
      continue;
    }

    resumed += 1;
    const outcome = await resumeAcceptOperation(ports, latest, receipt, now);
    if (outcome.ok) {
      if (outcome.record.state === 'APPLIED') {
        completed += 1;
      } else {
        alreadyTerminal += 1;
      }
      finished.push(outcome.record);
      continue;
    }
    if (outcome.failure.code === 'ACCEPT_INGEST_FAILED') {
      rolledBack += 1;
      const rolled = (await ports.store.getAccept(latest.acceptId)) ?? latest;
      finished.push(rolled);
      continue;
    }
    const current = (await ports.store.getAccept(latest.acceptId)) ?? latest;
    finished.push(current);
  }

  const stats: RecoveryStats = {
    resumed,
    completed,
    rolledBack,
    alreadyTerminal,
  };
  return { stats, records: finished };
}

export function countReceiptIdsInAggregate(
  aggregate: { readonly receipts_by_id: ReadonlyMap<string, unknown> },
  receiptId: string,
): number {
  return aggregate.receipts_by_id.has(receiptId) ? 1 : 0;
}