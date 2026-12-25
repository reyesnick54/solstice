/**
 * GF(2^8) with reduction polynomial x^8+x^4+x^3+x+1 (0x11B), as in AES, SLIP-0039, and HashiCorp Vault Shamir.
 * Shamir (1979).
 */

export const GF256_IRREDUCIBLE = 0x11b;

export function gf256Add(a: number, b: number): number {
  return (a ^ b) & 0xff;
}

export function gf256Sub(a: number, b: number): number {
  return gf256Add(a, b);
}

export function gf256Mul(a: number, b: number): number {
  let aa = a & 0xff;
  let bb = b & 0xff;
  let product = 0;
  for (let bit = 0; bit < 8; bit += 1) {
    if (bb & 1) {
      product ^= aa;
    }
    const high = aa & 0x80;
    aa = (aa << 1) & 0xff;
    if (high !== 0) {
      aa ^= 0x1b;
    }
    bb >>= 1;
  }
  return product & 0xff;
}

export function gf256Pow(base: number, exp: number): number {
  let b = base & 0xff;
  let e = exp;
  let out = 1;
  while (e > 0) {
    if (e & 1) {
      out = gf256Mul(out, b);
    }
    b = gf256Mul(b, b);
    e >>= 1;
  }
  return out & 0xff;
}

export function gf256Inv(a: number): number {
  const x = a & 0xff;
  if (x === 0) {
    throw new Error('GF256 inverse of zero');
  }
  return gf256Pow(x, 254);
}

export function gf256Div(a: number, b: number): number {
  const divisor = b & 0xff;
  if (divisor === 0) {
    throw new Error('GF256 division by zero');
  }
  return gf256Mul(a, gf256Inv(divisor));
}