import type { ConcentrationDimension } from './taxonomy.ts';
import type { ConcentrationSlice, RawExposureLine } from './types.ts';

export type ConcentrationBucketInput = {
  readonly dimension: ConcentrationDimension;
  readonly bucketId: string;
  readonly currency: string;
  readonly exposureMinor: bigint;
};

export function measureConcentration(buckets: readonly ConcentrationBucketInput[]): readonly ConcentrationSlice[] {
  const totals = new Map<string, bigint>();
  let grand = 0n;
  for (const row of buckets) {
    grand += row.exposureMinor;
    totals.set(row.currency, (totals.get(row.currency) ?? 0n) + row.exposureMinor);
  }
  return Object.freeze(
    buckets.map((row) => {
      const denom = totals.get(row.currency) ?? grand;
      const shareBps = denom > 0n ? Number((row.exposureMinor * 10_000n) / denom) : 0;
      return Object.freeze({
        dimension: row.dimension,
        bucketId: row.bucketId,
        currency: row.currency,
        exposureMinor: row.exposureMinor,
        shareBps,
      });
    }),
  );
}

export function concentrationFromExposureLines(
  lines: readonly RawExposureLine[],
  mapDimension: (line: RawExposureLine) => ConcentrationBucketInput | null,
): readonly ConcentrationSlice[] {
  const buckets: ConcentrationBucketInput[] = [];
  for (const line of lines) {
    const mapped = mapDimension(line);
    if (mapped) {
      buckets.push(mapped);
    }
  }
  return measureConcentration(buckets);
}