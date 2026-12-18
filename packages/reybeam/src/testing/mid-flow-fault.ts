import type { ReyBeamCommandIdempotencyStore } from '../api/idempotency.ts';
import {
  createInMemoryReyBeamCommandIdempotencyStore,
  isReyBeamCommandIdempotencyPending,
} from '../api/idempotency.ts';
import type {
  ReyBeamOfflineSettlementPhase,
  ReyBeamOfflineTransferSettlementPorts,
} from '../settlement/offline-transfer.ts';

export type ReyBeamSettlementFaultPhase = ReyBeamOfflineSettlementPhase | 'after_complete';

export type ReyBeamLedgerMonotonicCheck = Readonly<{
  readonly journal_count: number;
  readonly debits_equal_credits: boolean;
  readonly conservation_held: boolean;
}>;

export type ReyBeamLedgerJournalListPort = Readonly<{
  listJournals: () => readonly {
    readonly postings: readonly {
      readonly direction: 'DEBIT' | 'CREDIT';
      readonly amount: Readonly<{ readonly minorUnits?: bigint; readonly scaledUnits?: bigint }>;
    }[];
  }[];
}>;

/** Count journals and verify debits equal credits after fault-injection drills. */
export function checkReyBeamLedgerMonotonic(ledger: ReyBeamLedgerJournalListPort): ReyBeamLedgerMonotonicCheck {
  const journals = ledger.listJournals();
  let debits = 0n;
  let credits = 0n;
  for (const journal of journals) {
    for (const posting of journal.postings) {
      const minor = posting.amount.minorUnits ?? posting.amount.scaledUnits ?? 0n;
      if (posting.direction === 'DEBIT') {
        debits += minor;
      } else {
        credits += minor;
      }
    }
  }
  return Object.freeze({
    journal_count: journals.length,
    debits_equal_credits: debits === credits,
    conservation_held: debits === credits && journals.length >= 0,
  });
}

export function wrapSettlementPortsWithPhaseFault(input: {
  readonly inner: ReyBeamOfflineTransferSettlementPorts;
  readonly throwOnPhase: ReyBeamSettlementFaultPhase;
  readonly onPhase?: (phase: ReyBeamOfflineSettlementPhase) => void;
}): ReyBeamOfflineTransferSettlementPorts {
  return Object.freeze({
    submitOfflineTransferSettlement: (payload) => {
      input.onPhase?.('action_intent');
      const decision = input.inner.submitOfflineTransferSettlement(payload);
      input.onPhase?.('kernel_authorization');
      if (input.throwOnPhase === 'kernel_authorization') {
        throw new Error('injected fault at kernel_authorization');
      }
      input.onPhase?.('evidence_seal');
      if (input.throwOnPhase === 'evidence_seal') {
        throw new Error('injected fault at evidence_seal');
      }
      return decision;
    },
    verifyExecutionAuthority: (payload) => {
      input.onPhase?.('execution_authority');
      if (input.throwOnPhase === 'execution_authority') {
        throw new Error('injected fault at execution_authority');
      }
      return input.inner.verifyExecutionAuthority(payload);
    },
    postSettlementJournal: (payload) => {
      input.onPhase?.('ledger_post');
      if (input.throwOnPhase === 'ledger_post') {
        throw new Error('injected fault at ledger_post');
      }
      const journal = input.inner.postSettlementJournal(payload);
      return journal;
    },
  });
}

export type ReyBeamFaultInjectingIdempotencyStore = ReyBeamCommandIdempotencyStore & {
  readonly disableFault: () => void;
};

/**
 * Command idempotency store that can throw before persisting the completion record
 * (simulates crash after settlement but before durable idempotency commit).
 */
export function createFaultInjectingCommandIdempotencyStore(input?: {
  readonly throwBeforeResultPut?: boolean;
}): ReyBeamFaultInjectingIdempotencyStore {
  const inner = createInMemoryReyBeamCommandIdempotencyStore();
  let throwBeforeResultPut = input?.throwBeforeResultPut === true;
  return Object.freeze({
    disableFault: () => {
      throwBeforeResultPut = false;
    },
    get(record) {
      return inner.get(record);
    },
    put(record) {
      if (throwBeforeResultPut && !isReyBeamCommandIdempotencyPending(record.result)) {
        throw new Error('injected storage fault before idempotency result put');
      }
      inner.put(record);
    },
    begin(beginInput) {
      return inner.begin(beginInput);
    },
    complete(record) {
      if (throwBeforeResultPut && !isReyBeamCommandIdempotencyPending(record.result)) {
        throw new Error('injected storage fault before idempotency result put');
      }
      return inner.complete(record);
    },
    abortInProgress(abortInput) {
      return inner.abortInProgress(abortInput);
    },
  });
}