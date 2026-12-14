import { OPTION_CONTRACT_SHARE_MULTIPLIER } from '../taxonomy.ts';
import type { AlpacaOptionContract } from '../h1-1-alpaca/types.ts';

export type CollateralReservation = {
  readonly reservationId: string;
  readonly lockedCashMinor: bigint;
  readonly lockedShares: Readonly<Record<string, bigint>>;
  readonly contractId: string;
  readonly contracts: bigint;
};

/**
 * Mandate-scoped collateral ledger. Locks cash or shares before the broker adapter sends an order.
 */
export class HeliosInvestmentCollateralLedger {
  private readonly reservations = new Map<string, CollateralReservation>();
  private lockedCashMinor = 0n;
  private readonly lockedShares = new Map<string, bigint>();

  activeLocks(): { readonly lockedCashMinor: bigint; readonly lockedShares: Readonly<Record<string, bigint>> } {
    const lockedShares: Record<string, bigint> = {};
    for (const [sym, qty] of this.lockedShares.entries()) {
      lockedShares[sym] = qty;
    }
    return Object.freeze({ lockedCashMinor: this.lockedCashMinor, lockedShares });
  }

  lockForOrder(input: {
    readonly reservationId: string;
    readonly contract: AlpacaOptionContract;
    readonly side: 'sell_to_open' | 'buy_to_close';
    readonly contracts: string;
  }): { readonly ok: true; readonly lockedCashMinor: bigint; readonly lockedShares: Readonly<Record<string, bigint>> } | { readonly ok: false; readonly message: string } {
    if (this.reservations.has(input.reservationId)) {
      const existing = this.reservations.get(input.reservationId)!;
      return {
        ok: true,
        lockedCashMinor: existing.lockedCashMinor,
        lockedShares: existing.lockedShares,
      };
    }

    const contracts = BigInt(input.contracts);
    if (contracts <= 0n) {
      return { ok: false, message: 'contracts must be positive' };
    }

    if (input.side === 'buy_to_close') {
      const emptyShares = Object.freeze({});
      this.reservations.set(input.reservationId, {
        reservationId: input.reservationId,
        lockedCashMinor: 0n,
        lockedShares: emptyShares,
        contractId: input.contract.contractId,
        contracts,
      });
      return { ok: true, lockedCashMinor: 0n, lockedShares: emptyShares };
    }

    if (input.contract.optionType === 'CALL') {
      const shares = contracts * OPTION_CONTRACT_SHARE_MULTIPLIER;
      const sym = input.contract.underlyingSymbol;
      const prev = this.lockedShares.get(sym) ?? 0n;
      this.lockedShares.set(sym, prev + shares);
      const lockedShares = Object.freeze({ [sym]: shares });
      this.reservations.set(input.reservationId, {
        reservationId: input.reservationId,
        lockedCashMinor: 0n,
        lockedShares,
        contractId: input.contract.contractId,
        contracts,
      });
      return { ok: true, lockedCashMinor: 0n, lockedShares };
    }

    const strike = BigInt(input.contract.strikeMinorUnits);
    const cash = strike * OPTION_CONTRACT_SHARE_MULTIPLIER * contracts;
    this.lockedCashMinor += cash;
    this.reservations.set(input.reservationId, {
      reservationId: input.reservationId,
      lockedCashMinor: cash,
      lockedShares: Object.freeze({}),
      contractId: input.contract.contractId,
      contracts,
    });
    return { ok: true, lockedCashMinor: cash, lockedShares: Object.freeze({}) };
  }

  release(reservationId: string, _reason: string): void {
    const row = this.reservations.get(reservationId);
    if (!row) return;
    this.lockedCashMinor -= row.lockedCashMinor;
    for (const [sym, qty] of Object.entries(row.lockedShares)) {
      const prev = this.lockedShares.get(sym) ?? 0n;
      const next = prev - qty;
      if (next <= 0n) {
        this.lockedShares.delete(sym);
      } else {
        this.lockedShares.set(sym, next);
      }
    }
    this.reservations.delete(reservationId);
  }
}