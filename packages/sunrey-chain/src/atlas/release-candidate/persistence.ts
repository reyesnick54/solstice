/**
 * Simulation persistence snapshots for restart qualification (not canonical ledger).
 */

import type { AtlasHarness } from '../harness.ts';
import { SIM_BANK_NORTH_ID, SIM_BANK_SOUTH_ID, SIM_BANK_WEST_ID } from '../simulator/fixtures.ts';

export type AtlasSimulatorPersistenceSnapshot = {
  readonly schemaVersion: 'atlas-simulator-snapshot-v1';
  readonly capturedAt: string;
  readonly institutions: readonly string[];
  readonly accountBalances: readonly {
    readonly institutionId: string;
    readonly accountId: string;
    readonly currency: string;
    readonly ledgerMinorUnits: string;
    readonly holdsMinorUnits: string;
  }[];
  readonly settlementIds: readonly string[];
};

export function captureSimulatorSnapshot(harness: AtlasHarness): AtlasSimulatorPersistenceSnapshot {
  const { simulators } = harness;
  const states = [simulators.north.state, simulators.south.state, simulators.west.state];
  const accountBalances = states.flatMap((state) =>
  [...state.accounts.values()].map((account) =>
    Object.freeze({
      institutionId: account.ref.institutionId,
      accountId: account.ref.accountId,
      currency: account.ref.currency,
      ledgerMinorUnits: account.ledgerBalanceMinorUnits.toString(),
      holdsMinorUnits: account.holdsMinorUnits.toString(),
    }),
  ),
);
  return Object.freeze({
    schemaVersion: 'atlas-simulator-snapshot-v1',
    capturedAt: new Date().toISOString(),
    institutions: Object.freeze([SIM_BANK_NORTH_ID, SIM_BANK_SOUTH_ID, SIM_BANK_WEST_ID]),
    accountBalances: Object.freeze(accountBalances),
    settlementIds: Object.freeze([]),
  });
}

export function restoreSimulatorSnapshot(
  harness: AtlasHarness,
  snapshot: AtlasSimulatorPersistenceSnapshot,
): void {
  const byKey = new Map(
    snapshot.accountBalances.map((row) => [`${row.institutionId}:${row.accountId}:${row.currency}`, row]),
  );
  const states = [
    { id: SIM_BANK_NORTH_ID, state: harness.simulators.north.state },
    { id: SIM_BANK_SOUTH_ID, state: harness.simulators.south.state },
    { id: SIM_BANK_WEST_ID, state: harness.simulators.west.state },
  ];
  for (const { state } of states) {
    for (const account of state.accounts.values()) {
      const key = `${account.ref.institutionId}:${account.ref.accountId}:${account.ref.currency}`;
      const row = byKey.get(key);
      if (!row) {
        continue;
      }
      const restored: typeof account = Object.freeze({
        ...account,
        ledgerBalanceMinorUnits: BigInt(row.ledgerMinorUnits),
        holdsMinorUnits: BigInt(row.holdsMinorUnits),
      });
      state.accounts.set(state.accountKey(account.ref), restored);
    }
  }
}