/**
 * Authoritative monetary amounts for SFF 3.0 protocol objects.
 * Integer minor units only — no floating-point in calculations or commitments.
 */

import {
  assertCurrencyCode,
  assertSafeMinorUnits,
  Money,
} from '@solstice/money';

export type ProtocolMoneyAmount = {
  readonly kind: 'MONEY_MINOR_UNITS';
  readonly currency: string;
  /** Decimal string of signed bigint minor units (no exponent, no decimal point). */
  readonly minorUnits: string;
};

export function protocolMoneyFromMoney(amount: Money): ProtocolMoneyAmount {
  return Object.freeze({
    kind: 'MONEY_MINOR_UNITS',
    currency: amount.currency,
    minorUnits: amount.minorUnits.toString(),
  });
}

export function parseProtocolMoneyAmount(value: ProtocolMoneyAmount): Money {
  if (value.kind !== 'MONEY_MINOR_UNITS') {
    throw new TypeError('expected MONEY_MINOR_UNITS protocol amount');
  }
  assertCurrencyCode(value.currency);
  if (!/^-?\d+$/.test(value.minorUnits)) {
    throw new TypeError('protocol minorUnits must be a signed integer decimal string');
  }
  const minor = BigInt(value.minorUnits);
  assertSafeMinorUnits(minor, 'sff-protocol-money');
  return Money.fromMinorUnits(minor, value.currency);
}

export function assertNoFloatingPointAmount(value: unknown, label: string): void {
  if (typeof value === 'number') {
    throw new TypeError(`${label}: floating-point amounts are forbidden in authoritative protocol records`);
  }
  if (value !== null && typeof value === 'object' && 'minorUnits' in (value as object)) {
    const minorUnits = (value as { minorUnits: unknown }).minorUnits;
    if (typeof minorUnits === 'number') {
      throw new TypeError(`${label}: minorUnits must be bigint or integer string, never number`);
    }
  }
}