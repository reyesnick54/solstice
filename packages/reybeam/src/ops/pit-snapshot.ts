import type { ReyBeamDurableSnapshot } from '../durable/types.ts';
import type { ReyBeamRelationalMemorySnapshot } from '../durable/relational/memory-stores.ts';
import type { ReyBeamLedgerFixtureJournal } from './ledger-fixture-invariants.ts';
import type { ReyBeamMailboxSnapshot } from './mailbox-backup.ts';

/** Serializable point-in-time bundle for ReyBeam simulation DR (not production backup format). */
export type ReyBeamPointInTimeSnapshot = Readonly<{
  readonly captured_at_utc: string;
  readonly durable: ReyBeamDurableSnapshot;
  readonly relational: ReyBeamRelationalMemorySnapshot;
  readonly mailbox: ReyBeamMailboxSnapshot | null;
  readonly ledger_fixture: readonly ReyBeamLedgerFixtureJournal[];
}>;