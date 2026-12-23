import { asUtcInstant } from '@solstice/domain';

/** Matches Wave 8 fixture as-of (see measures fixtures); duplicated here to keep api/ score-blind. */
export const CIVIC_API_DEFAULT_AS_OF = asUtcInstant('2026-05-31T00:00:00.000Z');

export const CIVIC_API_FIXTURE_CLOCK_ISO = '2026-07-02T12:00:00.000Z' as const;