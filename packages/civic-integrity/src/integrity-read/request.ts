import { I4_FORBIDDEN_QUERY_PARAMS } from '../api/i4-guard.ts';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import type { CegGraphQueryMode } from '../graph/query.ts';
import type { MeasureReadMode } from '../measures/store-types.ts';
import type { CivicIntegrityPlatformEnvironment } from '../api/envelope.ts';

export const DEFAULT_INTEGRITY_AS_OF = '2026-06-15T12:00:00.000Z' as const;

export type IntegrityRequestContext = Readonly<{
  readonly asOf: UtcInstant;
  readonly graphMode: CegGraphQueryMode;
  readonly measureMode: MeasureReadMode;
}>;

export function parseIntegrityAsOf(raw: string | undefined): UtcInstant {
  if (!raw) {
    return asUtcInstant(DEFAULT_INTEGRITY_AS_OF);
  }
  return asUtcInstant(raw);
}

export function parseGraphMode(raw: string | undefined): CegGraphQueryMode {
  if (raw === 'asPublished') {
    return 'asPublished';
  }
  if (raw === 'validAt') {
    return 'validAt';
  }
  return 'asKnown';
}

export function parseMeasureMode(raw: string | undefined): MeasureReadMode {
  return raw === 'asKnown' ? 'asKnown' : 'asPublished';
}

export function parseIntegrityRequestContext(query: Readonly<Record<string, string>>): IntegrityRequestContext {
  return Object.freeze({
    asOf: parseIntegrityAsOf(query.asOf),
    graphMode: parseGraphMode(query.mode),
    measureMode: parseMeasureMode(query.mode),
  });
}

export type MeasureRouteAccess =
  | Readonly<{ readonly allowed: true; readonly publicationLabel: 'UNPUBLISHED_MEASURE'; readonly notARanking: true }>
  | Readonly<{ readonly allowed: false; readonly code: 'PUBLICATION_DISABLED' }>;

export function measureRouteAccess(platformEnvironment: CivicIntegrityPlatformEnvironment): MeasureRouteAccess {
  if (platformEnvironment === 'SIMULATION' || platformEnvironment === 'SANDBOX') {
    return Object.freeze({
      allowed: true,
      publicationLabel: 'UNPUBLISHED_MEASURE',
      notARanking: true,
    });
  }
  return Object.freeze({ allowed: false, code: 'PUBLICATION_DISABLED' });
}

export function rejectMeasureRankingQuery(query: Readonly<Record<string, string>>): string | null {
  for (const key of Object.keys(query)) {
    if ((I4_FORBIDDEN_QUERY_PARAMS as readonly string[]).includes(key.toLowerCase())) {
      return 'INVALID_REQUEST';
    }
  }
  return null;
}