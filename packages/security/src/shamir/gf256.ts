/**
 * Shamir secret sharing over GF(2^8) with reduction polynomial 0x11B (SLIP-0039).
 * @see Shamir, "How to Share a Secret", CACM 1979.
 */

/** x^8 + x^4 + x^3 + x + 1 */
export const GF256_IRREDUCIBLE = 0x11b as const;

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

/** Carry-less multiply in GF(2^8) without log tables (AES / SLIP-0039 field). */
function gfMulSlow(a: number, b: number): number {
  let p = 0;
  for (let i = 0; i < 8; i += 1) {
    if (b & 1) {
      p ^= a;
    }
    const high = a & 0x80;
    a = (a << 1) & 0xff;
    if (high !== 0) {
      a ^= GF256_IRREDUCIBLE & 0xff;
    }
    b >>= 1;
  }
  return p;
}

(function initTables() {
  LOG.fill(255);
  /** Generator 0x03 matches AES / SLIP-0039 log/antilog tables. */
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x = gfMulSlow(x, 0x03);
  }
  for (let i = 255; i < 512; i += 1) {
    EXP[i] = EXP[i - 255]!;
  }
  LOG[0] = 255;
})();

export function gfAdd(a: number, b: number): number {
  return a ^ b;
}

export function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) {
    return 0;
  }
  if (a === 1) {
    return b;
  }
  if (b === 1) {
    return a;
  }
  const la = LOG[a]!;
  const lb = LOG[b]!;
  if (la === 255 || lb === 255) {
    throw new RangeError('gfMul operand is not in the field table');
  }
  return EXP[la + lb]!;
}

export function gfDiv(a: number, b: number): number {
  if (b === 0) {
    throw new RangeError('division by zero in GF(256)');
  }
  if (a === 0) {
    return 0;
  }
  return EXP[(LOG[a] - LOG[b] + 255) % 255];
}

export type ShamirShare = Readonly<{
  readonly x: number;
  readonly y: Uint8Array;
}>;

export type ShamirSplitOptions = Readonly<{
  readonly threshold: number;
  readonly shareCount: number;
  readonly randomByte: (index: number) => number;
}>;

/** Split secret bytes with per-byte polynomials; default simulation uses injectable random. */
export function shamirSplit(secret: Uint8Array, options: ShamirSplitOptions): readonly ShamirShare[] {
  const { threshold, shareCount, randomByte } = options;
  if (threshold < 2 || threshold > shareCount || shareCount > 255) {
    throw new RangeError('invalid Shamir parameters');
  }
  const shares: ShamirShare[] = [];
  for (let xi = 1; xi <= shareCount; xi += 1) {
    shares.push({ x: xi, y: new Uint8Array(secret.length) });
  }
  let rnd = 0;
  for (let i = 0; i < secret.length; i += 1) {
    const coeffs = new Uint8Array(threshold);
    coeffs[0] = secret[i]!;
    for (let k = 1; k < threshold; k += 1) {
      coeffs[k] = randomByte(rnd++);
    }
    for (let s = 0; s < shareCount; s += 1) {
      const x = shares[s]!.x;
      let y = 0;
      let xPow = 1;
      for (let k = 0; k < threshold; k += 1) {
        y = gfAdd(y, gfMul(coeffs[k]!, xPow));
        xPow = gfMul(xPow, x);
      }
      shares[s]!.y[i] = y;
    }
  }
  return Object.freeze(shares.map((row) => Object.freeze({ x: row.x, y: row.y })));
}

export function shamirCombine(shares: readonly ShamirShare[]): Uint8Array {
  if (shares.length === 0) {
    throw new RangeError('no shares');
  }
  const len = shares[0]!.y.length;
  for (const share of shares) {
    if (share.y.length !== len) {
      throw new RangeError('share length mismatch');
    }
  }
  const secret = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    let value = 0;
    for (let j = 0; j < shares.length; j += 1) {
      const xj = shares[j]!.x;
      let numerator = 1;
      let denominator = 1;
      for (let k = 0; k < shares.length; k += 1) {
        if (k === j) {
          continue;
        }
        const xk = shares[k]!.x;
        numerator = gfMul(numerator, xk);
        denominator = gfMul(denominator, gfAdd(xj, xk));
      }
      const lagrange = gfDiv(numerator, denominator);
      value = gfAdd(value, gfMul(shares[j]!.y[i]!, lagrange));
    }
    secret[i] = value;
  }
  return secret;
}