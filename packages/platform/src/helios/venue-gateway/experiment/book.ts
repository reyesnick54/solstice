import { mulDivHalfUp } from '../decimal.ts';

export type BookFill = {
  readonly fillId: string;
  readonly instrumentId: string;
  readonly side: 'BUY' | 'SELL';
  readonly quantityUnits: string;
  readonly notionalMinorUnits: string;
  readonly feeMinorUnits: string;
};

type Position = { units: bigint; costMinorUnits: bigint };

export type BookPosition = {
  readonly instrumentId: string;
  readonly units: string;
  readonly costMinorUnits: string;
  readonly markMinorUnits: string | null;
  readonly valueMinorUnits: string | null;
};

/**
 * The experiment's own record of cash, holdings, fees and realized P&L, built
 * only from venue fills. It is compared against venue balances on every sync.
 * Integer minor units throughout.
 */
export class ExperimentBook {
  private cash: bigint;
  private readonly startingCash: bigint;
  private fees = 0n;
  private realized = 0n;
  private readonly positions = new Map<string, Position>();
  private readonly applied = new Set<string>();
  private readonly lotDecimals: (instrumentId: string) => number;

  constructor(input: { readonly startingCashMinorUnits: bigint; readonly lotDecimals: (instrumentId: string) => number }) {
    this.cash = input.startingCashMinorUnits;
    this.startingCash = input.startingCashMinorUnits;
    this.lotDecimals = input.lotDecimals;
  }

  /** Applies a fill once. Returns false for a fill already applied. */
  apply(fill: BookFill): boolean {
    if (this.applied.has(fill.fillId)) return false;
    this.applied.add(fill.fillId);
    const qty = BigInt(fill.quantityUnits);
    const notional = BigInt(fill.notionalMinorUnits);
    const fee = BigInt(fill.feeMinorUnits);
    const pos = this.positions.get(fill.instrumentId) ?? { units: 0n, costMinorUnits: 0n };
    this.fees += fee;
    if (fill.side === 'BUY') {
      this.cash -= notional + fee;
      pos.units += qty;
      pos.costMinorUnits += notional;
    } else {
      const costOut = pos.units === 0n ? 0n : (pos.costMinorUnits * qty) / pos.units;
      this.cash += notional - fee;
      this.realized += notional - costOut;
      pos.units -= qty;
      pos.costMinorUnits -= costOut;
      if (pos.units <= 0n) {
        pos.units = 0n;
        pos.costMinorUnits = 0n;
      }
    }
    this.positions.set(fill.instrumentId, pos);
    return true;
  }

  cashMinorUnits(): bigint {
    return this.cash;
  }
  startingCashMinorUnits(): bigint {
    return this.startingCash;
  }
  feesMinorUnits(): bigint {
    return this.fees;
  }
  /** Realized gain or loss on sells, before fees. */
  realizedMinorUnits(): bigint {
    return this.realized;
  }
  held(instrumentId: string): bigint {
    return this.positions.get(instrumentId)?.units ?? 0n;
  }
  instrumentsHeld(): string[] {
    return [...this.positions.entries()].filter(([, p]) => p.units > 0n).map(([id]) => id);
  }

  /** Cash plus holdings valued at the given marks (cents per whole unit). Null if a held instrument has no mark. */
  equity(marks: ReadonlyMap<string, bigint>): bigint | null {
    let total = this.cash;
    for (const [instrumentId, pos] of this.positions) {
      if (pos.units === 0n) continue;
      const mark = marks.get(instrumentId);
      if (mark === undefined) return null;
      total += mulDivHalfUp(pos.units, mark, this.lotDecimals(instrumentId));
    }
    return total;
  }

  positionsView(marks: ReadonlyMap<string, bigint>): BookPosition[] {
    return [...this.positions.entries()]
      .filter(([, p]) => p.units > 0n)
      .map(([instrumentId, p]) => {
        const mark = marks.get(instrumentId);
        return {
          instrumentId,
          units: p.units.toString(),
          costMinorUnits: p.costMinorUnits.toString(),
          markMinorUnits: mark === undefined ? null : mark.toString(),
          valueMinorUnits: mark === undefined ? null : mulDivHalfUp(p.units, mark, this.lotDecimals(instrumentId)).toString(),
        };
      });
  }
}
