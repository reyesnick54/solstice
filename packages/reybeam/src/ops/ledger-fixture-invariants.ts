/**
 * Integer minor-unit ledger fixture checks for ReyBeam DR drills.
 * Does not import packages/ledger; canonical posting remains Ledger.postJournal.
 */

export type ReyBeamLedgerFixturePosting = Readonly<{
  readonly direction: 'DEBIT' | 'CREDIT';
  readonly minorUnits: bigint;
}>;

export type ReyBeamLedgerFixtureJournal = Readonly<{
  readonly journalId: string;
  readonly idempotencyKey: string;
  readonly postings: readonly ReyBeamLedgerFixturePosting[];
}>;

export function reybeamFixtureJournalsBalanced(journals: readonly ReyBeamLedgerFixtureJournal[]): boolean {
  if (journals.length === 0) {
    return false;
  }
  for (const journal of journals) {
    if (journal.idempotencyKey.trim().length === 0) {
      return false;
    }
    if (journal.postings.length < 2) {
      return false;
    }
    let debits = 0n;
    let credits = 0n;
    for (const posting of journal.postings) {
      if (typeof posting.minorUnits !== 'bigint' || posting.minorUnits <= 0n) {
        return false;
      }
      if (posting.direction === 'DEBIT') {
        debits += posting.minorUnits;
      } else if (posting.direction === 'CREDIT') {
        credits += posting.minorUnits;
      } else {
        return false;
      }
    }
    if (debits !== credits) {
      return false;
    }
  }
  return true;
}

export function reybeamLedgerConservationHolds(journals: readonly ReyBeamLedgerFixtureJournal[]): boolean {
  const netByAsset = new Map<string, bigint>();
  for (const journal of journals) {
    let debits = 0n;
    let credits = 0n;
    for (const posting of journal.postings) {
      if (posting.direction === 'DEBIT') {
        debits += posting.minorUnits;
      } else {
        credits += posting.minorUnits;
      }
    }
    const delta = debits - credits;
    const prev = netByAsset.get('PRIMARY') ?? 0n;
    netByAsset.set('PRIMARY', prev + delta);
  }
  for (const delta of netByAsset.values()) {
    if (delta !== 0n) {
      return false;
    }
  }
  return reybeamFixtureJournalsBalanced(journals);
}