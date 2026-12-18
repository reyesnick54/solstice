/**
 * Device-held offline reserve purse (posture only — not a ledger balance).
 * Tracks spendable vs reserved minor units for outbound offline beams.
 */

export type ReyBeamOfflineReservePurseSnapshot = Readonly<{
  readonly currency: string;
  readonly spendable_minor: string;
  readonly reserved_minor: string;
  /** Monotonic allocation epoch; increments on each successful reserve. */
  readonly purse_epoch: string;
}>;

export type ReyBeamOfflineReserveAllocateOutcome =
  | Readonly<{ readonly kind: 'allocated'; readonly purse_epoch: bigint }>
  | Readonly<{ readonly kind: 'insufficient'; readonly available_minor: bigint }>
  | Readonly<{ readonly kind: 'concurrent'; readonly message: string }>;

export type ReyBeamOfflineReservePurse = Readonly<{
  readonly snapshot: () => ReyBeamOfflineReservePurseSnapshot;
  /** Reserve funds for an outbound offline spend (moves spendable → reserved). */
  readonly allocateForOutboundSpend: (amount_minor: bigint) => Promise<ReyBeamOfflineReserveAllocateOutcome>;
}>;

export function offlineReserveConservationHolds(input: Readonly<{
  readonly initial_spendable_minor: bigint;
  readonly initial_reserved_minor: bigint;
  readonly spendable_minor: bigint;
  readonly reserved_minor: bigint;
}>): boolean {
  return (
    input.spendable_minor + input.reserved_minor ===
    input.initial_spendable_minor + input.initial_reserved_minor
  );
}

export function createReyBeamOfflineReservePurse(input: Readonly<{
  readonly currency: string;
  readonly spendable_minor: bigint;
  readonly reserved_minor: bigint;
}>): ReyBeamOfflineReservePurse {
  if (input.spendable_minor < 0n || input.reserved_minor < 0n) {
    throw new TypeError('offline reserve amounts must be non-negative bigint minor units');
  }
  const currency = input.currency.trim();
  if (!currency) {
    throw new TypeError('currency is required');
  }

  const initialTotal = input.spendable_minor + input.reserved_minor;
  let spendable = input.spendable_minor;
  let reserved = input.reserved_minor;
  let purseEpoch = 0n;
  let chain: Promise<unknown> = Promise.resolve();

  return Object.freeze({
    snapshot(): ReyBeamOfflineReservePurseSnapshot {
      return Object.freeze({
        currency,
        spendable_minor: spendable.toString(),
        reserved_minor: reserved.toString(),
        purse_epoch: purseEpoch.toString(),
      });
    },

    allocateForOutboundSpend(amount_minor: bigint): Promise<ReyBeamOfflineReserveAllocateOutcome> {
      if (amount_minor <= 0n) {
        throw new TypeError('allocate amount must be positive bigint minor units');
      }
      const work = async (): Promise<ReyBeamOfflineReserveAllocateOutcome> => {
        await chain;
        await Promise.resolve();
        if (spendable < amount_minor) {
          return Object.freeze({ kind: 'insufficient', available_minor: spendable });
        }
        spendable -= amount_minor;
        reserved += amount_minor;
        if (spendable + reserved !== initialTotal) {
          throw new Error('offline reserve conservation invariant violated');
        }
        purseEpoch += 1n;
        return Object.freeze({ kind: 'allocated', purse_epoch: purseEpoch });
      };
      const next = work();
      chain = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    },
  });
}