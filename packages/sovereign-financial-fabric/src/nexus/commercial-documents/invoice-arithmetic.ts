import { assertSafeMinorUnits, Money } from '@solstice/money';

import type { InvoiceDiscountLine, InvoiceLineItem, InvoiceTaxLine } from './types.ts';

export type InvoiceTotals = {
  readonly subtotalMinor: string;
  readonly taxTotalMinor: string;
  readonly discountTotalMinor: string;
  readonly totalPayableMinor: string;
};

function parseQty(qty: string): bigint {
  if (!/^\d+$/.test(qty)) {
    throw new TypeError('invoice quantity must be a non-negative integer string');
  }
  return BigInt(qty);
}

export function computeLineSubtotalMinor(currency: string, quantity: string, unitPriceMinor: string): string {
  const qty = parseQty(quantity);
  const product = BigInt(unitPriceMinor) * qty;
  assertSafeMinorUnits(product, 'invoice line subtotal');
  return Money.fromMinorUnits(product, currency).minorUnits.toString();
}

export function assertLineItemsConsistent(currency: string, lineItems: readonly InvoiceLineItem[]): void {
  for (const line of lineItems) {
    const expected = computeLineSubtotalMinor(currency, line.quantity, line.unitPriceMinor);
    if (line.lineSubtotalMinor !== expected) {
      throw new Error(`line ${line.lineId}: subtotal ${line.lineSubtotalMinor} !== computed ${expected}`);
    }
  }
}

function sumMinor(currency: string, amounts: readonly string[]): bigint {
  let total = Money.fromMinorUnits(0n, currency);
  for (const amt of amounts) {
    total = total.plus(Money.fromMinorUnits(BigInt(amt), currency));
  }
  return total.minorUnits;
}

export function computeInvoiceTotals(
  currency: string,
  lineItems: readonly InvoiceLineItem[],
  taxes: readonly InvoiceTaxLine[],
  discounts: readonly InvoiceDiscountLine[],
): InvoiceTotals {
  assertLineItemsConsistent(currency, lineItems);
  const subtotalMinor = sumMinor(
    currency,
    lineItems.map((l) => l.lineSubtotalMinor),
  );
  const taxTotalMinor = sumMinor(
    currency,
    taxes.map((t) => t.amountMinor),
  );
  const discountTotalMinor = sumMinor(
    currency,
    discounts.map((d) => d.amountMinor),
  );
  const subtotal = Money.fromMinorUnits(subtotalMinor, currency);
  const withTax = subtotal.plus(Money.fromMinorUnits(taxTotalMinor, currency));
  const total = withTax.minus(Money.fromMinorUnits(discountTotalMinor, currency));
  if (total.minorUnits < 0n) {
    throw new Error('invoice total cannot be negative');
  }
  return Object.freeze({
    subtotalMinor: subtotalMinor.toString(),
    taxTotalMinor: taxTotalMinor.toString(),
    discountTotalMinor: discountTotalMinor.toString(),
    totalPayableMinor: total.minorUnits.toString(),
  });
}

export function assertInvoiceTotalsMatch(
  currency: string,
  lineItems: readonly InvoiceLineItem[],
  taxes: readonly InvoiceTaxLine[],
  discounts: readonly InvoiceDiscountLine[],
  declared: { readonly subtotalMinor: string; readonly totalPayableMinor: string },
): boolean {
  try {
    const computed = computeInvoiceTotals(currency, lineItems, taxes, discounts);
    return computed.subtotalMinor === declared.subtotalMinor && computed.totalPayableMinor === declared.totalPayableMinor;
  } catch {
    return false;
  }
}