import { asUtcInstant } from '@solstice/domain';

import type { CoverageQuery, MeasureTraceQuery, SubjectDomainMeasureQuery } from './read-models.ts';

/**
 * Compile-time guard: measure read queries must not accept sort, filter, or threshold parameters on gaps.
 */
type RejectGapSortParams<T> = T extends { readonly sortByGap?: unknown }
  ? never
  : T extends { readonly minCoverage?: unknown }
    ? never
    : T extends { readonly maxGapQ32?: unknown }
      ? never
      : T;

type IllegalGapSortQuery = SubjectDomainMeasureQuery & { readonly sortByGap: string };
type GapSortMustBeRejected = RejectGapSortParams<IllegalGapSortQuery> extends never ? true : never;

const _gapSortParamsBlocked: GapSortMustBeRejected = true;

function acceptMeasureQuery<T extends SubjectDomainMeasureQuery>(_query: RejectGapSortParams<T> & T): void {
  void _query;
}

function _allowsCanonicalQuery(): void {
  acceptMeasureQuery({
    subjectNodeId: 'subject.a',
    policyDomainId: 'policy.a',
    mode: 'asPublished',
    at: asUtcInstant('2026-01-01T00:00:00.000Z'),
  });
}

function _coverageQuery(_query: CoverageQuery): void {
  void _query;
}

function _traceQuery(_query: MeasureTraceQuery): void {
  void _traceQuery;
}

void _gapSortParamsBlocked;
void _allowsCanonicalQuery;
void _coverageQuery;
void _traceQuery;