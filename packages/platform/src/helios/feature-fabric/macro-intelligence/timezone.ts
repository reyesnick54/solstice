/**
 * Normalize macro release timestamps to UTC for point-in-time joins.
 */

import { asUtcInstant, type UtcInstant } from '@solstice/domain';

/** BLS headline releases are commonly quoted in US/Eastern; fixtures pass explicit offsets. */
export function normalizeMacroReleaseInstant(
  localIso: string,
  offsetMinutesEastOfUtc: number,
): UtcInstant {
  // A wall-clock time with no zone must be read as UTC here; Date.parse would use the host zone.
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(localIso)) {
    throw new Error(`macro release local time must not carry a zone: ${localIso}`);
  }
  const localMs = Date.parse(`${localIso}Z`);
  if (!Number.isFinite(localMs)) {
    throw new Error(`invalid macro release timestamp: ${localIso}`);
  }
  const utcMs = localMs + offsetMinutesEastOfUtc * 60_000;
  return asUtcInstant(new Date(utcMs).toISOString());
}

export function assertUtcInstant(value: UtcInstant): UtcInstant {
  if (!value.endsWith('Z')) {
    throw new Error('macro intelligence requires UTC Zulu timestamps');
  }
  return value;
}
