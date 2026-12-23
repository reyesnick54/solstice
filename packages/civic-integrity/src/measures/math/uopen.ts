import { DetRng, ONE } from '../../verification/fixed.ts';

/** Uniform draw on the open unit interval (0,1) in Q32, never exactly 0 or 1. */
export function uOpen(rng: DetRng): bigint {
  if (ONE <= 2n) {
    throw new RangeError('uOpen requires Q32 span');
  }
  return rng.below(ONE - 2n) + 1n;
}