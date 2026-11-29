import { sortBook } from '../matching.ts';
import type { DigitalOrder } from '../types.ts';
import type { OrderBookLevel } from '../../../payments/src/prism-executable-quotes/depth.ts';

/** Bridge canonical exchange order books into PRISM executable depth calculations. */
export function digitalOrdersToBookLevels(
  orders: readonly DigitalOrder[],
  side: 'BUY' | 'SELL',
): readonly OrderBookLevel[] {
  const book = sortBook(orders);
  const levels = side === 'BUY' ? book.asks : book.bids;
  return Object.freeze(
    levels
      .filter((o) => o.limitPrice)
      .map((o) =>
        Object.freeze({
          priceUnits: o.limitPrice!.priceUnits,
          quantityScaled: o.remaining.scaledUnits,
          sequence: BigInt(o.sequence),
        }),
      ),
  );
}