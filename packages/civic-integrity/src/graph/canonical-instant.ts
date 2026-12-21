import { asUtcInstant, type UtcInstant } from '@solstice/domain';

/** CEG persistence and query instants use UTC with exactly millisecond precision. */
export const CEG_CANONICAL_INSTANT_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function pad3(value: number): string {
  return String(value).padStart(3, '0');
}

export function canonicalizeCegUtcInstant(value: string): UtcInstant {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) {
    throw new TypeError(`Invalid UTC instant: ${value}`);
  }
  const date = new Date(ms);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const hour = String(date.getUTCHours()).padStart(2, '0');
  const minute = String(date.getUTCMinutes()).padStart(2, '0');
  const second = String(date.getUTCSeconds()).padStart(2, '0');
  const milli = pad3(date.getUTCMilliseconds());
  const canonical = `${year}-${month}-${day}T${hour}:${minute}:${second}.${milli}Z`;
  return asUtcInstant(canonical);
}

export function isCanonicalCegUtcInstant(value: string): value is UtcInstant {
  if (!CEG_CANONICAL_INSTANT_PATTERN.test(value)) {
    return false;
  }
  try {
    return canonicalizeCegUtcInstant(value) === value;
  } catch {
    return false;
  }
}

/** Reject wire or caller input that is not already in CEG canonical instant form. */
export function requireCanonicalCegUtcInstant(value: UtcInstant): UtcInstant {
  if (!isCanonicalCegUtcInstant(value)) {
    throw new TypeError(`CEG instant must be canonical UTC with .mmmZ precision: ${value}`);
  }
  return value;
}