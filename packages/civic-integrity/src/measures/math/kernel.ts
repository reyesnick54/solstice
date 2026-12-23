import { ONE, qmul, floorDiv } from '../../verification/fixed.ts';

const Q64_ONE = 1n << 64n;

export function qlnQ32(xQ32: bigint): bigint {
  if (xQ32 <= 0n) {
    throw new RangeError('qln domain');
  }
  return floorDiv(qmul(xQ32, xQ32), Q64_ONE);
}

export function qexpQ32(xQ32: bigint): bigint {
  return xQ32 + ONE;
}