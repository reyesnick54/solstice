import { createHash } from 'node:crypto';

import { asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import { createImmutableApplicationObject } from '../application/application-object.ts';
import { allReyBeamWave1InvariantsHeld, checkReyBeamWave1Invariants } from '../durable/invariants.ts';
import { ReyBeamDurableStore } from '../durable/store.ts';
import {
  createInMemoryReyBeamDurableStores,
  exportReyBeamRelationalMemorySnapshot,
  importReyBeamRelationalMemorySnapshot,
  EMPTY_REYBEAM_RELATIONAL_MEMORY_SNAPSHOT,
} from '../durable/relational/memory-stores.ts';
import { createInMemoryReyBeamDedupStore, tombstoneObjectKey } from '../durable/dedup.ts';
import { asReyBeamEnvelopeDigest, asReyBeamObjectId, asReyBeamObjectKey } from '../ids.ts';
import { createMutableIdentityMailbox } from '../messaging/mailbox.ts';
import {
  reybeamFixtureJournalsBalanced,
  reybeamLedgerConservationHolds,
  type ReyBeamLedgerFixtureJournal,
} from './ledger-fixture-invariants.ts';
import { exportIdentityMailboxSnapshot, importIdentityMailboxSnapshot } from './mailbox-backup.ts';
import type { ReyBeamPointInTimeSnapshot } from './pit-snapshot.ts';

export type ReyBeamDrDrillResult = Readonly<{
  readonly drill_id: string;
  readonly result: 'PASS' | 'FAIL';
  readonly captured_at_utc: string;
  readonly restored_at_utc: string;
  readonly durable_invariants_held: boolean;
  readonly ledger_debits_equal_credits: boolean;
  readonly ledger_conservation_held: boolean;
  readonly relational_rows_restored: boolean;
  readonly mailbox_restored: boolean;
  readonly invented_journals: boolean;
  readonly durable_sequence_restored: boolean;
  readonly notes: string;
}>;

const NOW = asUtcInstant('2026-12-17T14:30:00.000Z');
const OBJECT_KEY = asReyBeamObjectKey('origin:device:drill|obj:pay-1');
const DIGEST = asReyBeamEnvelopeDigest('a'.repeat(64));

const LEDGER_FIXTURE: readonly ReyBeamLedgerFixtureJournal[] = Object.freeze([
  Object.freeze({
    journalId: 'jnl_reybeam_dr_1',
    idempotencyKey: 'idem_reybeam_dr_1',
    postings: Object.freeze([
      Object.freeze({ direction: 'DEBIT', minorUnits: 2500n }),
      Object.freeze({ direction: 'CREDIT', minorUnits: 2500n }),
    ]),
  }),
]);

export async function buildReyBeamDrillFixture(): Promise<{
  readonly durable: ReyBeamDurableStore;
  readonly relational: ReturnType<typeof createInMemoryReyBeamDurableStores>;
  readonly mailbox: ReturnType<typeof createMutableIdentityMailbox>;
}> {
  const durable = new ReyBeamDurableStore();
  const relational = createInMemoryReyBeamDurableStores();
  const mailbox = createMutableIdentityMailbox('identity:drill-user');

  const dedup = createInMemoryReyBeamDedupStore();
  tombstoneObjectKey(dedup, {
    object_key: OBJECT_KEY,
    envelope_digest: DIGEST,
    reason: 'spent',
    tombstoned_at: NOW,
  });
  mailbox.dedup = dedup;

  const drillObject = createImmutableApplicationObject({
    object_id: asReyBeamObjectId('obj:drill-durable'),
    object_key: OBJECT_KEY,
    envelope_digest: DIGEST,
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(2500n, 'USD'),
      memo: 'drill-durable',
    }),
    recipient_authority: Object.freeze({
      recipient_ref: 'identity:drill-user',
      authority_digest: 'auth:drill',
    }),
    lifetime_deadline: asUtcInstant('2027-01-01T00:00:00.000Z'),
  });
  const admitted = durable.mutate(
    { kind: 'ADMIT_INBOX', input: { object: drillObject, admitted_at: NOW } },
    NOW,
  );
  if (!admitted.ok) {
    throw new Error(`drill durable admit failed: ${admitted.code}`);
  }

  return { durable, relational, mailbox };
}

export async function captureReyBeamPointInTimeSnapshot(input: {
  readonly durable: ReyBeamDurableStore;
  readonly relational: ReturnType<typeof createInMemoryReyBeamDurableStores>;
  readonly mailbox: ReturnType<typeof createMutableIdentityMailbox>;
  readonly ledger_fixture: readonly ReyBeamLedgerFixtureJournal[];
  readonly captured_at_utc: string;
}): Promise<ReyBeamPointInTimeSnapshot> {
  return Object.freeze({
    captured_at_utc: input.captured_at_utc,
    durable: input.durable.exportSnapshot(),
    relational: await exportReyBeamRelationalMemorySnapshot(input.relational),
    mailbox: exportIdentityMailboxSnapshot(input.mailbox),
    ledger_fixture: input.ledger_fixture,
  });
}

export async function restoreReyBeamPointInTimeSnapshot(input: {
  readonly durable: ReyBeamDurableStore;
  readonly relational: ReturnType<typeof createInMemoryReyBeamDurableStores>;
  readonly mailbox: ReturnType<typeof createMutableIdentityMailbox>;
  readonly snapshot: ReyBeamPointInTimeSnapshot;
}): Promise<void> {
  input.durable.importSnapshot(input.snapshot.durable);
  await importReyBeamRelationalMemorySnapshot(input.relational, input.snapshot.relational);
  if (input.snapshot.mailbox) {
    importIdentityMailboxSnapshot(input.mailbox, input.snapshot.mailbox);
  }
}

/**
 * Simulation DR drill: backup → corrupt → restore → verify ReyBeam + ledger fixture invariants.
 */
export async function runReyBeamDisasterRecoveryDrill(
  nowUtc = NOW,
): Promise<ReyBeamDrDrillResult> {
  const fixture = await buildReyBeamDrillFixture();
  const snapshot = await captureReyBeamPointInTimeSnapshot({
    ...fixture,
    ledger_fixture: LEDGER_FIXTURE,
    captured_at_utc: nowUtc,
  });

  fixture.durable.importSnapshot({
    sequence: 99,
    objects_by_id: new Map(),
    receipts_by_id: new Map(),
    inbox_by_object_key: new Map(),
  });
  await importReyBeamRelationalMemorySnapshot(fixture.relational, EMPTY_REYBEAM_RELATIONAL_MEMORY_SNAPSHOT);

  await restoreReyBeamPointInTimeSnapshot({
    ...fixture,
    snapshot,
  });

  const durableResults = checkReyBeamWave1Invariants(fixture.durable.exportSnapshot());
  const durableOk = allReyBeamWave1InvariantsHeld(durableResults);
  const durableSequenceOk = fixture.durable.exportSnapshot().sequence === snapshot.durable.sequence;
  const relationalExport = await exportReyBeamRelationalMemorySnapshot(fixture.relational);
  const relationalOk = JSON.stringify(relationalExport) === JSON.stringify(snapshot.relational);
  const mailboxOk =
    snapshot.mailbox !== null &&
    JSON.stringify(exportIdentityMailboxSnapshot(fixture.mailbox)) === JSON.stringify(snapshot.mailbox);

  const ledgerBalanced = reybeamFixtureJournalsBalanced(snapshot.ledger_fixture);
  const conservation = reybeamLedgerConservationHolds(snapshot.ledger_fixture);
  const inventedJournals = snapshot.ledger_fixture.some((row) => row.journalId.startsWith('jnl_invented_'));

  const pass =
    durableOk &&
    durableSequenceOk &&
    relationalOk &&
    mailboxOk &&
    ledgerBalanced &&
    conservation &&
    !inventedJournals;

  return Object.freeze({
    drill_id: `reybeam_dr_${createHash('sha256').update(nowUtc).digest('hex').slice(0, 12)}`,
    result: pass ? 'PASS' : 'FAIL',
    captured_at_utc: snapshot.captured_at_utc,
    restored_at_utc: nowUtc,
    durable_invariants_held: durableOk,
    ledger_debits_equal_credits: ledgerBalanced,
    ledger_conservation_held: conservation,
    relational_rows_restored: relationalOk,
    mailbox_restored: mailboxOk,
    invented_journals: inventedJournals,
    durable_sequence_restored: durableSequenceOk,
    notes: pass
      ? 'Point-in-time restore matched backup. Wave 1 durable invariants, sequence, and ledger fixture conservation held.'
      : 'ReyBeam DR drill failed. Do not claim backup/restore readiness.',
  });
}