/**
 * Versioned-share API over the one Shamir implementation in `./shamir/shamir.ts`.
 *
 * Shamir (1979) over GF(2^8) with reduction polynomial x^8+x^4+x^3+x+1 (0x11B), field layout as
 * SLIP-0039 and HashiCorp Vault. Wave 10 merged two parallel copies of this code; Wave 11 keeps the
 * field arithmetic and the split/combine algorithm in `./shamir/` only, and this module adapts it to
 * the `security.shamir.share.v1` share type that the testimony vault and share renewal use.
 * Output is byte-identical to the earlier copy for the same coefficient stream.
 */

import type { SecurityResult } from './errors.ts';
import { securityErr, securityOk } from './errors.ts';
import { gf256Add, gf256Mul, gf256Pow } from './shamir/gf256.ts';
import { shamirCombineShares, shamirSplitSecret } from './shamir/shamir.ts';

export { gf256Add, gf256Mul };

/** GF(2^8) inverse as a result value (the throwing form is `gf256Inv` in `./shamir/gf256.ts`). */
export function gf256Inv(a: number): SecurityResult<number> {
  const value = a & 0xff;
  if (value === 0) {
    return securityErr('INVALID_INPUT', 'GF256 inverse of zero');
  }
  return securityOk(gf256Pow(value, 254));
}

/** GF(2^8) division as a result value. */
export function gf256Div(a: number, b: number): SecurityResult<number> {
  if ((b & 0xff) === 0) {
    return securityErr('INVALID_INPUT', 'GF256 division by zero');
  }
  if ((a & 0xff) === 0) {
    return securityOk(0);
  }
  const inv = gf256Inv(b);
  return inv.ok ? securityOk(gf256Mul(a, inv.value)) : inv;
}

export type ShamirShareV1 = Readonly<{
  readonly schemaVersion: 'security.shamir.share.v1';
  readonly shareIndex: number;
  readonly shareBytes: Uint8Array;
}>;

export type ShamirSplitInput = Readonly<{
  readonly threshold: number;
  readonly shareCount: number;
  readonly secret: Uint8Array;
  /** Returns `byteLength` random bytes; called once per secret byte with `threshold - 1`. */
  readonly randomCoefficient: (byteLength: number) => Uint8Array;
}>;

function assertThreshold(threshold: number, shareCount: number): SecurityResult<void> {
  if (!Number.isInteger(threshold) || threshold < 2 || threshold > 255) {
    return securityErr('INVALID_INPUT', 'threshold must be an integer in [2, 255]');
  }
  if (!Number.isInteger(shareCount) || shareCount < threshold || shareCount > 255) {
    return securityErr('INVALID_INPUT', 'shareCount must be an integer in [threshold, 255]');
  }
  return securityOk(undefined);
}

/** Split `secret` into `shareCount` shares requiring `threshold` to reconstruct. Share indices are 1..shareCount. */
export function shamirSplitGf256(input: ShamirSplitInput): SecurityResult<readonly ShamirShareV1[]> {
  const checked = assertThreshold(input.threshold, input.shareCount);
  if (!checked.ok) {
    return checked;
  }
  if (input.secret.length === 0) {
    return securityErr('INVALID_INPUT', 'secret must be non-empty');
  }
  // The shared implementation draws the threshold-1 coefficients of each secret byte one at a time,
  // in order; serve them from one randomCoefficient(threshold - 1) call per byte so the coefficient
  // stream is the same as before.
  let buffer: Uint8Array = new Uint8Array(0);
  let cursor = 0;
  const randomBytes = {
    randomBytes: (n: number): Uint8Array => {
      const out = new Uint8Array(n);
      for (let i = 0; i < n; i += 1) {
        if (cursor >= buffer.length) {
          buffer = input.randomCoefficient(input.threshold - 1);
          cursor = 0;
        }
        out[i] = buffer[cursor]!;
        cursor += 1;
      }
      return out;
    },
  };
  const shareIndexes = Array.from({ length: input.shareCount }, (_, i) => i + 1);
  const split = shamirSplitSecret({ secret: input.secret, threshold: input.threshold, shareIndexes, randomBytes });
  if (!split.ok) {
    return securityErr('INVALID_INPUT', split.error.message);
  }
  return securityOk(
    Object.freeze(
      split.value.shares.map((share) =>
        Object.freeze({ schemaVersion: 'security.shamir.share.v1' as const, shareIndex: share.x, shareBytes: share.y }),
      ),
    ),
  );
}

export function shamirCombineGf256(threshold: number, shares: readonly ShamirShareV1[]): SecurityResult<Uint8Array> {
  if (!Number.isInteger(threshold) || threshold < 2) {
    return securityErr('INVALID_INPUT', 'threshold must be at least 2');
  }
  if (shares.length < threshold) {
    return securityErr('INVALID_INPUT', 'insufficient shares');
  }
  const used = shares.slice(0, threshold);
  const len = used[0]!.shareBytes.length;
  for (const share of used) {
    if (share.shareBytes.length !== len) {
      return securityErr('INVALID_INPUT', 'share length mismatch');
    }
    if (!Number.isInteger(share.shareIndex) || share.shareIndex < 1 || share.shareIndex > 255) {
      return securityErr('INVALID_INPUT', 'invalid share index');
    }
  }
  const combined = shamirCombineShares({
    threshold,
    shares: used.map((share) => ({ x: share.shareIndex, y: share.shareBytes })),
  });
  return combined.ok ? combined : securityErr('INVALID_INPUT', combined.error.message);
}
