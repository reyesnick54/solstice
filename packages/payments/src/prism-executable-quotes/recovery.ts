import type { UtcInstant } from '../../../domain/src/time.ts';
import type { LiquidityReservationPort } from './liquidity-ports.ts';
import { PrismLiquidityReservationStore } from './reservation-store.ts';
import type { LiquidityReservation } from './types.ts';
import { freezeReservation } from './types.ts';

export async function recoverReservationsAfterRestart(input: {
  readonly store: PrismLiquidityReservationStore;
  readonly persisted: readonly LiquidityReservation[];
  readonly now: UtcInstant;
  readonly externalPorts: readonly LiquidityReservationPort[];
}): Promise<readonly LiquidityReservation[]> {
  input.store.hydrateAfterRestart(input.persisted, input.now);
  const reconciled: LiquidityReservation[] = [];

  for (const row of input.store.list()) {
    if (!row.uncertainExternalCommit || !row.externalProviderRef) {
      reconciled.push(row);
      continue;
    }
    const port = input.externalPorts.find((p) => p.source === row.liquiditySource);
    if (!port) {
      reconciled.push(
        freezeReservation(Object.freeze({ ...row, lifecycle: 'DISPUTED' as const })),
      );
      continue;
    }
    const outcome = await port.reconcileUncertain({
      reservationId: row.reservationId,
      externalRef: row.externalProviderRef,
    });
    const lifecycle =
      outcome.state === 'CONFIRMED'
        ? ('ACTIVE' as const)
        : outcome.state === 'RELEASED'
          ? ('RELEASED' as const)
          : ('DISPUTED' as const);
    const updated = freezeReservation(Object.freeze({ ...row, lifecycle, uncertainExternalCommit: lifecycle === 'DISPUTED' }));
    input.store.put(updated);
    reconciled.push(updated);
  }

  return Object.freeze(reconciled);
}