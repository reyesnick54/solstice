import { asUtcInstant } from '../../../domain/src/time.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import { PRISM_EXECUTABLE_QUOTATIONS_CAPABILITY } from './capability.ts';
import { PrismLiquidityReservationService } from './reservation-service.ts';
import { PrismLiquidityReservationStore } from './reservation-store.ts';
import type { InMemoryLiquidityPool } from './liquidity-ports.ts';
import type { ExecutableEconomicQuote } from './types.ts';

export type PrismExecutableQuotesRuntime = {
  readonly capability: typeof PRISM_EXECUTABLE_QUOTATIONS_CAPABILITY;
  readonly store: PrismLiquidityReservationStore;
  readonly reservations: PrismLiquidityReservationService;
  readonly quotes: ExecutableEconomicQuote[];
  readonly now: () => UtcInstant;
};

const DEFAULT_NOW = asUtcInstant('2026-11-29T04:00:00.000Z');

export function createPrismExecutableQuotesRuntime(input?: {
  readonly now?: () => UtcInstant;
  readonly pools?: readonly InMemoryLiquidityPool[];
}): PrismExecutableQuotesRuntime {
  const store = new PrismLiquidityReservationStore();
  for (const pool of input?.pools ?? []) {
    store.registerPool(pool);
  }
  const now = input?.now ?? (() => DEFAULT_NOW);
  return Object.freeze({
    capability: PRISM_EXECUTABLE_QUOTATIONS_CAPABILITY,
    store,
    reservations: new PrismLiquidityReservationService(store, now),
    quotes: [],
    now,
  });
}