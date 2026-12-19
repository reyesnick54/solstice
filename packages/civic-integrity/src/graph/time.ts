import { asUtcInstant, isUtcInstant, type UtcInstant } from '@solstice/domain';

/** Monotonic revision counter for append-only CEG nodes and edges. */
export type CegVersion = bigint;

export function asCegVersion(value: bigint | number): CegVersion {
  const n = typeof value === 'bigint' ? value : BigInt(value);
  if (n < 0n) {
    throw new TypeError(`CEG version must be non-negative: ${value}`);
  }
  return n;
}

export type CegBitemporalTimes = {
  /** When the fact was true in the world (UTC). */
  readonly validTime: UtcInstant;
  /** When the fact was first officially published (UTC). */
  readonly knowableAt: UtcInstant;
  /** When SunRey recorded the fact (UTC). */
  readonly recordedAt: UtcInstant;
};

export type CegRevisionMetadata = CegBitemporalTimes & {
  readonly version: CegVersion;
  /** Prior node or edge id superseded by this revision, if any. */
  readonly supersedes?: string;
};

export function parseCegBitemporalTimes(input: {
  valid_time: string;
  knowable_at: string;
  recorded_at: string;
}): CegBitemporalTimes {
  return Object.freeze({
    validTime: asUtcInstant(input.valid_time),
    knowableAt: asUtcInstant(input.knowable_at),
    recordedAt: asUtcInstant(input.recorded_at),
  });
}

export function compareUtcInstant(a: UtcInstant, b: UtcInstant): -1 | 0 | 1 {
  const ams = Date.parse(a);
  const bms = Date.parse(b);
  if (ams < bms) return -1;
  if (ams > bms) return 1;
  return 0;
}

export function recordedAtNotBeforeKnowableAt(times: CegBitemporalTimes): boolean {
  return compareUtcInstant(times.recordedAt, times.knowableAt) >= 0;
}

export function isPlainBitemporalRecord(value: unknown): value is {
  valid_time?: unknown;
  knowable_at?: unknown;
  recorded_at?: unknown;
  validTime?: unknown;
  knowableAt?: unknown;
  recordedAt?: unknown;
} {
  return typeof value === 'object' && value !== null;
}

export function extractBitemporalTimes(
  value: {
    valid_time?: unknown;
    knowable_at?: unknown;
    recorded_at?: unknown;
    validTime?: unknown;
    knowableAt?: unknown;
    recordedAt?: unknown;
  },
): CegBitemporalTimes | null {
  const validRaw = value.validTime ?? value.valid_time;
  const knowableRaw = value.knowableAt ?? value.knowable_at;
  const recordedRaw = value.recordedAt ?? value.recorded_at;
  if (!isUtcInstant(validRaw) || !isUtcInstant(knowableRaw) || !isUtcInstant(recordedRaw)) {
    return null;
  }
  return Object.freeze({
    validTime: validRaw,
    knowableAt: knowableRaw,
    recordedAt: recordedRaw,
  });
}