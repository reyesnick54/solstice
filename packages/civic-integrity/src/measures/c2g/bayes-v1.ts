import { DetRng, ONE, qdiv } from '../../verification/fixed.ts';
import type { C2gCommitmentRow } from './commitment-rows.ts';
import { CIP_MEASURES_KAPPA_MIN_Q32 } from './commitment-rows.ts';

function percentileQ32(samples: readonly bigint[], quantileThousandths: number): bigint {
  if (samples.length === 0) {
    return 0n;
  }
  const sorted = [...samples].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  const index = Math.floor(((sorted.length - 1) * quantileThousandths) / 1000);
  return sorted[Math.max(0, Math.min(sorted.length - 1, index))]!;
}

export function runBayesC2gV1(input: {
  readonly rows: readonly C2gCommitmentRow[];
  readonly coverageQ32: bigint;
  readonly alpha0: bigint;
  readonly beta0: bigint;
  readonly s0Q32: bigint;
  readonly drawCount: number;
  readonly rngSeed: Uint8Array;
}): Readonly<{ readonly interval: { readonly p5Q32: bigint; readonly p50Q32: bigint; readonly p95Q32: bigint } | null }> {
  if (input.coverageQ32 < CIP_MEASURES_KAPPA_MIN_Q32) {
    return { interval: null };
  }
  const dueRows = input.rows.filter((row) => row.due);
  if (dueRows.length === 0) {
    return { interval: null };
  }

  const rng = new DetRng('cip.bayes.c2g.v1', input.rngSeed);
  const draws: bigint[] = [];
  for (let draw = 0; draw < input.drawCount; draw += 1) {
    let weightedGap = 0n;
    let totalWeight = 0n;
    for (const row of dueRows) {
      const weight = row.evidenceWeightQ32 > 0n ? row.evidenceWeightQ32 : ONE / 10n;
      const noise = qdiv(rng.below(input.s0Q32 > 0n ? input.s0Q32 : 1n), ONE);
      const gap = row.gapQ32 + noise > ONE ? ONE : row.gapQ32 + noise;
      weightedGap += qdiv(gap * weight, ONE);
      totalWeight += weight;
    }
    const meanGap = totalWeight === 0n ? 0n : qdiv(weightedGap, totalWeight);
    const posterior = qdiv(
      (input.alpha0 << 32n) + meanGap * BigInt(dueRows.length),
      BigInt(dueRows.length) + input.alpha0 + input.beta0,
    );
    draws.push(posterior > ONE ? ONE : posterior);
  }

  return {
    interval: Object.freeze({
      p5Q32: percentileQ32(draws, 50),
      p50Q32: percentileQ32(draws, 500),
      p95Q32: percentileQ32(draws, 950),
    }),
  };
}
