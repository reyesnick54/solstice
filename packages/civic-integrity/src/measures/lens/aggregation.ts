import type { LensSpecV1 } from './spec.ts';

export const LENS_AGGREGATION_RESULT_SCHEMA = 'cip.lens_aggregation_result.v1' as const;

export type LensAggregationResult = Readonly<{
  readonly schema: typeof LENS_AGGREGATION_RESULT_SCHEMA;
  readonly type: 'LENS_DECLARED_AGGREGATION';
  readonly label: string;
  readonly lensId: string;
  readonly lensVersion: string;
}>;

export function lensDeclaredAggregationLabel(spec: LensSpecV1): string | null {
  const agg = spec.crossDomainAggregation;
  if (agg.mode !== 'DECLARED') {
    return null;
  }
  return `aggregation declared by lens ${spec.lensId}@${spec.version}; not a CIP measure`;
}

export function buildLensAggregationResult(spec: LensSpecV1): LensAggregationResult | null {
  const label = lensDeclaredAggregationLabel(spec);
  if (!label) {
    return null;
  }
  return Object.freeze({
    schema: LENS_AGGREGATION_RESULT_SCHEMA,
    type: 'LENS_DECLARED_AGGREGATION',
    label,
    lensId: spec.lensId,
    lensVersion: spec.version,
  });
}