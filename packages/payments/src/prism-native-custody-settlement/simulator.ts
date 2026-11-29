import type { PrismFiatLiquidityPort, PrismNativeDvpPort, Result } from './ports.ts';

function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}
function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

export function createInMemoryPrismNativeDvpPort(
  seed?: ReadonlyMap<string, bigint>,
): PrismNativeDvpPort & { readonly balances: Map<string, bigint>; readonly locks: Map<string, bigint> } {
  const balances = new Map(seed);
  const locks = new Map<string, bigint>();

  const key = (owner: string, assetId: string) => `${owner}::${assetId}`;

  return {
    balances,
    locks,
    hold(input) {
      const k = key(input.owner, input.assetId);
      const available = balances.get(k) ?? 0n;
      if (available < input.quantityScaled) {
        return err({ code: 'INSUFFICIENT_ASSET', message: 'hold exceeds available' });
      }
      balances.set(k, available - input.quantityScaled);
      locks.set(input.lockId, input.quantityScaled);
      return ok({ lockId: input.lockId });
    },
    release(lockId) {
      if (!locks.has(lockId)) {
        return err({ code: 'LOCK_NOT_FOUND', message: 'missing lock' });
      }
      locks.delete(lockId);
      return ok({ released: true });
    },
  transfer(input) {
      const from = key(input.sender, input.assetId);
      const avail = balances.get(from) ?? 0n;
      if (avail < input.quantityScaled) {
        return err({ code: 'INSUFFICIENT_ASSET', message: 'transfer exceeds available' });
      }
      balances.set(from, avail - input.quantityScaled);
      const to = key(input.recipient, input.assetId);
      balances.set(to, (balances.get(to) ?? 0n) + input.quantityScaled);
      return ok({ transferred: true });
    },
    atomicDeliveryVersusPayment(input) {
      const assetFrom = key(input.assetSender, input.assetId);
      const assetAvail = balances.get(assetFrom) ?? 0n;
      if (assetAvail < input.assetQuantity) {
        return err({ code: 'INSUFFICIENT_ASSET', message: 'asset leg insufficient' });
      }
      balances.set(assetFrom, assetAvail - input.assetQuantity);
      balances.set(
        key(input.assetRecipient, input.assetId),
        (balances.get(key(input.assetRecipient, input.assetId)) ?? 0n) + input.assetQuantity,
      );
      const contraFrom = key(input.contraSender, input.contraAssetId);
      const contraAvail = balances.get(contraFrom) ?? 0n;
      if (contraAvail < input.contraQuantity) {
        return err({ code: 'INSUFFICIENT_ASSET', message: 'contra leg insufficient' });
      }
      balances.set(contraFrom, contraAvail - input.contraQuantity);
      balances.set(
        key(input.contraRecipient, input.contraAssetId),
        (balances.get(key(input.contraRecipient, input.contraAssetId)) ?? 0n) + input.contraQuantity,
      );
      return ok({ settled: true });
    },
  };
}

export function createInMemoryPrismFiatLiquidityPort(
  seed?: ReadonlyMap<string, bigint>,
): PrismFiatLiquidityPort & { readonly balances: Map<string, bigint>; readonly reservations: Set<string> } {
  const balances = new Map(seed);
  const reservations = new Set<string>();
  const key = (owner: string, currency: string) => `${owner}::${currency}`;

  return {
    balances,
    reservations,
    reserve(input) {
      const k = key(input.ownerRef, input.currency);
      const avail = balances.get(k) ?? 0n;
      if (avail < input.amountMinor) {
        return err({ code: 'INSUFFICIENT_FIAT', message: 'fiat reserve failed' });
      }
      balances.set(k, avail - input.amountMinor);
      reservations.add(input.reservationId);
      return ok({ reserved: true });
    },
    settle(input) {
      if (!reservations.has(input.reservationId)) {
        return err({ code: 'RESERVATION_MISSING', message: 'reservation not found' });
      }
      reservations.delete(input.reservationId);
      const to = key(input.toRef, 'USD');
      balances.set(to, (balances.get(to) ?? 0n) + input.amountMinor);
      return ok({ settled: true });
    },
  };
}