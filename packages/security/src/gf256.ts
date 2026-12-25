/**
 * GF(2^8) with reduction polynomial x^8 + x^4 + x^3 + x + 1 (0x11B), AES field.
 * Shamir 1979 / SLIP-0039 / HashiCorp Vault shard arithmetic.
 */

export const GF256_PRIMITIVE_POLY = 0x11b as const;

export function gf256Add(a: number, b: number): number {
  return (a ^ b) & 0xff;
}

export function gf256Mul(a: number, b: number): number {
  let aa = a & 0xff;
  let bb = b & 0xff;
  let p = 0;
  for (let i = 0; i < 8; i += 1) {
    if (bb & 1) {
      p ^= aa;
    }
    const hi = aa & 0x80;
    aa = (aa << 1) & 0xff;
    if (hi) {
      aa ^= 0x1b;
    }
    bb >>= 1;
  }
  return p & 0xff;
}

export function gf256Pow(a: number, exp: number): number {
  let base = a & 0xff;
  let e = exp;
  let out = 1;
  while (e > 0) {
    if (e & 1) {
      out = gf256Mul(out, base);
    }
    base = gf256Mul(base, base);
    e >>= 1;
  }
  return out;
}

/** Multiplicative inverse; 0 has no inverse. */
export function gf256Inv(a: number): number {
  const x = a & 0xff;
  if (x === 0) {
    throw new RangeError('gf256Inv(0)');
  }
  return gf256Pow(x, 254);
}

export function gf256Div(a: number, b: number): number {
  return gf256Mul(a, gf256Inv(b));
}

/** f(x) = coeffs[0] + coeffs[1]*x + ... in GF(256). */
export function gf256EvalPoly(coeffs: readonly number[], x: number): number {
  const xx = x & 0xff;
  let acc = 0;
  let xp = 1;
  for (const c of coeffs) {
    acc = gf256Add(acc, gf256Mul(c & 0xff, xp));
    xp = gf256Mul(xp, xx);
  }
  return acc & 0xff;
}