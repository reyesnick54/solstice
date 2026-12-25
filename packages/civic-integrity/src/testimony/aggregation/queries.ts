import type { MonthBucket } from '../types.ts';

export const TESTIMONY_AGGREGATION_QUERY_SCHEMA = 'sunrey.civic_integrity.testimony.aggregation_query.v1' as const;

export type TestimonyAggregationQueryV1 = Readonly<{
  readonly schemaId: typeof TESTIMONY_AGGREGATION_QUERY_SCHEMA;
  readonly queryId: string;
  readonly monthBucket: MonthBucket;
  readonly regionIso3166_2: string | null;
  readonly categoryCodes: readonly string[];
  readonly minimumCellCount: number;
  readonly boardDecisionId: string;
  readonly methodDigest: string;
}>;