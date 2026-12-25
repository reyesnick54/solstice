import { asMonthBucket } from './brands.ts';
import {
  TESTIMONY_AGGREGATION_QUERY_SCHEMA,
  type TestimonyAggregationQueryV1,
} from './queries.ts';

export const TESTIMONY_BOARD_METHOD_DIGEST_PREFIX = 'sunrey.civic.testimony.aggregation.v1' as const;

/** Board authorization reference — mirrors Wave 8 decision ids without importing measures. */
export type TestimonyAggregationBoardRef = Readonly<{
  readonly decisionId: string;
  readonly methodDigest: string;
}>;

export type TestimonyAggregationRequest = Readonly<{
  readonly query: TestimonyAggregationQueryV1;
  readonly boardDecision: TestimonyAggregationBoardRef;
}>;

export function buildTestimonyAggregationRequest(input: {
  readonly queryId: string;
  readonly monthBucket: string;
  readonly regionIso3166_2: string | null;
  readonly categoryCodes: readonly string[];
  readonly minimumCellCount: number;
  readonly boardDecision: TestimonyAggregationBoardRef;
}): TestimonyAggregationRequest {
  if (!input.boardDecision.methodDigest.startsWith(TESTIMONY_BOARD_METHOD_DIGEST_PREFIX)) {
    throw new TypeError('board decision methodDigest must authorize testimony aggregation');
  }
  const query: TestimonyAggregationQueryV1 = Object.freeze({
    schemaId: TESTIMONY_AGGREGATION_QUERY_SCHEMA,
    queryId: input.queryId,
    monthBucket: asMonthBucket(input.monthBucket),
    regionIso3166_2: input.regionIso3166_2,
    categoryCodes: Object.freeze([...input.categoryCodes]),
    minimumCellCount: input.minimumCellCount,
    boardDecisionId: input.boardDecision.decisionId,
    methodDigest: input.boardDecision.methodDigest,
  });
  return Object.freeze({ query, boardDecision: input.boardDecision });
}