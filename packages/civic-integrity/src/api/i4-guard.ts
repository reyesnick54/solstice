import { CivicPlatformApiError } from './access.ts';

/** Query parameters that imply ranking, sorting, or cross-subject comparison (I4). */
export const I4_FORBIDDEN_QUERY_PARAMS = Object.freeze([
  'sort',
  'order',
  'top',
  'rank',
  'filter',
  'compare',
  'leaderboard',
  'score',
  'rating',
  'best',
  'worst',
  'highest',
  'lowest',
] as const);

/** Response field names that must never appear on public civic API payloads (I4). */
export const I4_FORBIDDEN_RESPONSE_FIELD_NAMES = Object.freeze([
  'rank',
  'ranking',
  'leaderboard',
  'compositeScore',
  'institutionRank',
  'institutionRanking',
  'institutionScore',
  'topInstitutions',
  'sortedSubjects',
] as const);

export function assertNoI4QueryParams(searchParams: URLSearchParams | Readonly<Record<string, string>>): void {
  const keys =
    searchParams instanceof URLSearchParams
      ? [...searchParams.keys()]
      : Object.keys(searchParams as Record<string, string>);
  for (const key of keys) {
    const normalized = key.toLowerCase();
    if ((I4_FORBIDDEN_QUERY_PARAMS as readonly string[]).includes(normalized)) {
      throw new CivicPlatformApiError({
        code: 'I4_FORBIDDEN_QUERY',
        message: `query parameter ${key} is not permitted on civic read APIs`,
        httpStatus: 400,
      });
    }
  }
}

export function assertNoI4ResponseFields(value: unknown, path = 'response'): void {
  if (value === null || typeof value !== 'object') {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertNoI4ResponseFields(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if ((I4_FORBIDDEN_RESPONSE_FIELD_NAMES as readonly string[]).includes(key)) {
      throw new CivicPlatformApiError({
        code: 'I4_FORBIDDEN_QUERY',
        message: `forbidden response field ${key} at ${path}`,
        httpStatus: 500,
      });
    }
    assertNoI4ResponseFields(child, `${path}.${key}`);
  }
}