/**
 * Exact decimal <-> integer-unit conversion for venue wire formats.
 * Venues speak decimal strings; SunRey speaks integer minor units. Never floats.
 */

export type RoundingMode = 'EXACT' | 'HALF_UP' | 'UP' | 'DOWN';

const DECIMAL_RE = /^-?\d+(\.\d+)?$/;

/** Integer units (at `decimals` places) to a plain decimal string, e.g. (10000n, 8) -> "0.00010000". */
export function unitsToDecimal(units: bigint | string, decimals: number): string {
  const value = typeof units === 'string' ? BigInt(units) : units;
  const negative = value < 0n;
  const abs = negative ? -value : value;
  if (decimals === 0) return `${negative ? '-' : ''}${abs.toString()}`;
  const scale = 10n ** BigInt(decimals);
  const whole = abs / scale;
  const frac = (abs % scale).toString().padStart(decimals, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`;
}

/**
 * Decimal string to integer units at `decimals` places.
 * EXACT throws when the input carries more precision than `decimals`.
 */
export function decimalToUnits(input: string, decimals: number, rounding: RoundingMode = 'EXACT'): bigint {
  const text = input.trim();
  if (!DECIMAL_RE.test(text)) {
    throw new TypeError(`not a decimal string: ${input}`);
  }
  const negative = text.startsWith('-');
  const body = negative ? text.slice(1) : text;
  const [wholePart = '0', fracPart = ''] = body.split('.');
  const kept = fracPart.slice(0, decimals).padEnd(decimals, '0');
  const dropped = fracPart.slice(decimals);
  let units = BigInt(wholePart) * 10n ** BigInt(decimals) + BigInt(kept === '' ? '0' : kept);

  const droppedNonZero = /[1-9]/.test(dropped);
  if (droppedNonZero) {
    if (rounding === 'EXACT') {
      throw new RangeError(`${input} has more than ${decimals} decimal places`);
    }
    if (rounding === 'UP') {
      units += 1n;
    } else if (rounding === 'HALF_UP') {
      const firstDropped = Number(dropped[0]);
      if (firstDropped >= 5) units += 1n;
    }
  }
  return negative ? -units : units;
}

/** a * b / 10^scaleDecimals, rounded half-up. Used for quantity x price -> notional. */
export function mulDivHalfUp(a: bigint, b: bigint, scaleDecimals: number): bigint {
  const scale = 10n ** BigInt(scaleDecimals);
  const product = a * b;
  const negative = product < 0n;
  const abs = negative ? -product : product;
  const q = abs / scale;
  const r = abs % scale;
  const rounded = r * 2n >= scale ? q + 1n : q;
  return negative ? -rounded : rounded;
}
