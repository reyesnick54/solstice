import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import { ONE, floorDiv } from '../verification/fixed.ts';

export const PUBLICATION_ENABLED = false as const;

export function clipQ32(x: bigint): bigint {
  if (x < 0n) {
    return 0n;
  }
  if (x > ONE) {
    return ONE;
  }
  return x;
}

/** P_k = draws[min(N − 1, floor(N·k / 100))] for k in {5, 50, 95}. */
export function percentileQ32(draws: readonly bigint[], k: 5 | 50 | 95): bigint {
  if (draws.length === 0) {
    throw new RangeError('percentileQ32 requires draws');
  }
  const sorted = [...draws].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const n = BigInt(sorted.length);
  const idx = Number(floorDiv(n * BigInt(k), 100n));
  const clamped = Math.min(sorted.length - 1, Math.max(0, idx));
  return sorted[clamped]!;
}

export function percentilesQ32(draws: readonly bigint[]): Readonly<{ p5: bigint; p50: bigint; p95: bigint }> {
  return Object.freeze({
    p5: percentileQ32(draws, 5),
    p50: percentileQ32(draws, 50),
    p95: percentileQ32(draws, 95),
  });
}

export function drawsDigest(draws: readonly bigint[]): string {
  return civicRecordDigest('sunrey/civic/c2g_draws/v1', {
    count: draws.length,
    samples: draws.map((value) => value.toString(10)),
  });
}

export function c2gSeed(input: {
  readonly subjectNodeId: string;
  readonly domainId: string;
  readonly commitmentNodeId: string;
  readonly lensVersionDigest: string;
  readonly asOf: string;
  readonly graphSnapshotDigest: string;
}): Uint8Array {
  const hex = civicDomainDigest(
    'sunrey/civic/c2g_seed/v1',
    Buffer.from(
      JSON.stringify({
        subjectNodeId: input.subjectNodeId,
        domainId: input.domainId,
        commitmentNodeId: input.commitmentNodeId,
        lensVersionDigest: input.lensVersionDigest,
        asOf: input.asOf,
        graphSnapshotDigest: input.graphSnapshotDigest,
      }),
      'utf8',
    ),
  );
  return Buffer.from(hex, 'hex');
}

export function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}