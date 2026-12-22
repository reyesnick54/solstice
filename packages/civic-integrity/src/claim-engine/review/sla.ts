import { asUtcInstant, type UtcInstant } from '@solstice/domain';

/** Default human-review SLA (72 hours). Integer milliseconds only — no floats. */
export const CIP_REVIEW_DEFAULT_SLA_MS = 72 * 60 * 60 * 1000;

export function utcInstantPlusMs(instant: UtcInstant, deltaMs: number): UtcInstant {
  if (!Number.isInteger(deltaMs)) {
    throw new TypeError('deltaMs must be an integer');
  }
  const next = Date.parse(instant) + deltaMs;
  return asUtcInstant(new Date(next).toISOString());
}

export function isPastDue(dueAtUtc: UtcInstant, nowUtc: UtcInstant): boolean {
  return Date.parse(nowUtc) > Date.parse(dueAtUtc);
}