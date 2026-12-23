import { ONE, q, qmul, qsqrt, compareCodeUnit } from './fixed.ts';
import { WILSON_Z_Q32 } from './params.ts';

export type VerifierTrackRecord = Readonly<{
  readonly pseudonym: string;
  readonly successes: bigint;
  readonly trials: bigint;
}>;

/** Wilson score lower bound on a binomial proportion, Q32.32 floor. */
export function wilsonLowerQ32(successes: bigint, trials: bigint, zQ32: bigint = WILSON_Z_Q32): bigint {
  if (trials <= 0n) {
    return 0n;
  }
  if (successes < 0n || successes > trials) {
    throw new RangeError('invalid successes/trials');
  }
  const pHat = q(successes, trials);
  const z2 = qmul(zQ32, zQ32);
  const denom = ONE + z2 / trials;
  const center = ((pHat + z2 / (trials * 2n)) * ONE) / denom;
  const ppOverN = qmul(pHat, ONE - pHat) / (trials * ONE);
  const z2Over4n2 = z2 / (trials * trials * 4n);
  const underSqrt = ppOverN + z2Over4n2;
  const spread = (qmul(zQ32, qsqrt(underSqrt)) * ONE) / denom;
  const lower = center - spread;
  return lower < 0n ? 0n : lower;
}

export function wilsonLowerForVerifier(record: VerifierTrackRecord, zQ32: bigint = WILSON_Z_Q32): bigint {
  return wilsonLowerQ32(record.successes, record.trials, zQ32);
}

export function buildWilsonWeightMap(records: readonly VerifierTrackRecord[]): ReadonlyMap<string, bigint> {
  const sorted = [...records].sort((a, b) => compareCodeUnit(a.pseudonym, b.pseudonym));
  const out = new Map<string, bigint>();
  for (const row of sorted) {
    out.set(row.pseudonym, wilsonLowerForVerifier(row));
  }
  return out;
}