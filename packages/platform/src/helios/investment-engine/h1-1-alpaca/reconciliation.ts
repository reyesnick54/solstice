import type { UtcInstant } from '@solstice/domain';

import { HELIOS_INVESTMENT_ENGINE_SCHEMA } from '../taxonomy.ts';
import type { AlpacaAccountSnapshot, AlpacaOptionLifecycleEvent } from './types.ts';
import type { AlpacaTransport } from './transport.ts';

export type ReconciledOptionAccountState = {
  readonly schema: typeof HELIOS_INVESTMENT_ENGINE_SCHEMA;
  readonly cashMinorUnits: string;
  readonly equityPositions: Readonly<Record<string, string>>;
  readonly shortOptionContracts: Readonly<Record<string, string>>;
  readonly appliedEvents: readonly AlpacaOptionLifecycleEvent[];
  readonly reconciledAt: UtcInstant;
};

/**
 * Merge broker account snapshot with option assignment / expiry events
 * into a single reconciled view (simulation — not ledger authority).
 */
export async function reconcileAlpacaOptionLifecycle(input: {
  readonly transport: AlpacaTransport;
  readonly since: UtcInstant;
  readonly now: UtcInstant;
}): Promise<ReconciledOptionAccountState> {
  const [snapshot, events] = await Promise.all([
    input.transport.getAccountSnapshot(),
    input.transport.pullOptionLifecycleEvents({ since: input.since }),
  ]);

  let cash = BigInt(snapshot.cashMinorUnits);
  const equity: Record<string, bigint> = {};
  for (const [sym, qty] of Object.entries(snapshot.equityPositions)) {
    equity[sym] = BigInt(qty);
  }
  const shorts: Record<string, bigint> = {};
  for (const [id, qty] of Object.entries(snapshot.shortOptionContracts)) {
    shorts[id] = BigInt(qty);
  }

  const applied: AlpacaOptionLifecycleEvent[] = [];
  for (const event of events) {
    cash += BigInt(event.cashDeltaMinorUnits);
    const shareDelta = BigInt(event.shareDeltaUnits);
    if (shareDelta !== 0n) {
      const prev = equity[event.underlyingSymbol] ?? 0n;
      equity[event.underlyingSymbol] = prev + shareDelta;
    }
    if (event.kind === 'EXPIRED_WORTHLESS' || event.kind === 'ASSIGNED') {
      shorts[event.contractId] = 0n;
    }
    applied.push(event);
  }

  const equityPositions: Record<string, string> = {};
  for (const [k, v] of Object.entries(equity)) {
    if (v !== 0n) equityPositions[k] = v.toString();
  }
  const shortOptionContracts: Record<string, string> = {};
  for (const [k, v] of Object.entries(shorts)) {
    if (v !== 0n) shortOptionContracts[k] = v.toString();
  }

  return Object.freeze({
    schema: HELIOS_INVESTMENT_ENGINE_SCHEMA,
    cashMinorUnits: cash.toString(),
    equityPositions,
    shortOptionContracts,
    appliedEvents: Object.freeze(applied),
    reconciledAt: input.now,
  });
}

export function brokerSnapshotFromReconciled(state: ReconciledOptionAccountState): AlpacaAccountSnapshot {
  return Object.freeze({
    schema: HELIOS_INVESTMENT_ENGINE_SCHEMA,
    cashMinorUnits: state.cashMinorUnits,
    currency: 'USD',
    equityPositions: state.equityPositions,
    shortOptionContracts: state.shortOptionContracts,
    asOf: state.reconciledAt,
    simulation: true,
  });
}