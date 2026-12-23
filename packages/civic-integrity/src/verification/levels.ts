/**
 * Verifier levels L0–L3 (P6.9). Levels come from Wilson lower-bound track records only, never from
 * coin balances. They change only at epoch boundaries and set the settlement multiplier rho.
 */

import type { UtcInstant } from '@solstice/domain';

import type { VerifierLevelChangedPayloadV1 } from '../events/types.ts';
import { compareCodeUnits, q } from './fixed.ts';
import { type TrackRecordCounters, wilsonLower } from './track-record.ts';

export const VERIFIER_LEVELS = ['L0', 'L1', 'L2', 'L3'] as const;
export type VerifierLevel = (typeof VERIFIER_LEVELS)[number];

export type VerifierLevelThresholds = Readonly<{
  readonly parameterSetVersion: string;
  readonly minTotal: Readonly<Record<VerifierLevel, bigint>>;
  readonly minWilsonQ32: Readonly<Record<VerifierLevel, bigint>>;
  readonly rhoQ32: Readonly<Record<VerifierLevel, bigint>>;
}>;

/** Testnet defaults: L2 matches the trusted-core bar (0.60 over at least 50 resolved answers). */
export const CIP_VERIFIER_LEVELS_TESTNET_V1: VerifierLevelThresholds = Object.freeze({
  parameterSetVersion: 'cip.verifier.levels.testnet.v1',
  minTotal: Object.freeze({ L0: 0n, L1: 10n, L2: 50n, L3: 200n }),
  minWilsonQ32: Object.freeze({ L0: 0n, L1: q(40n, 100n), L2: q(60n, 100n), L3: q(75n, 100n) }),
  rhoQ32: Object.freeze({ L0: q(50n, 100n), L1: q(75n, 100n), L2: q(100n, 100n), L3: q(125n, 100n) }),
});

export function verifierLevelFor(counters: TrackRecordCounters, t: VerifierLevelThresholds = CIP_VERIFIER_LEVELS_TESTNET_V1): VerifierLevel {
  const lower = wilsonLower(counters.correct, counters.total);
  let level: VerifierLevel = 'L0';
  for (const candidate of VERIFIER_LEVELS) {
    if (counters.total >= t.minTotal[candidate] && lower >= t.minWilsonQ32[candidate]) {
      level = candidate;
    }
  }
  return level;
}

export function rhoForLevel(level: VerifierLevel, t: VerifierLevelThresholds = CIP_VERIFIER_LEVELS_TESTNET_V1): bigint {
  return t.rhoQ32[level];
}

/**
 * Level changes at an epoch boundary, keyed by recordPseudonym (the cross-epoch track-record key).
 * One verifier_level_changed payload per change, in code-unit order.
 */
export function levelChangesAtEpochBoundary(input: Readonly<{
  readonly previous: ReadonlyMap<string, VerifierLevel>;
  readonly counters: ReadonlyMap<string, TrackRecordCounters>;
  readonly changedAtUtc: UtcInstant;
  readonly thresholds?: VerifierLevelThresholds;
}>): Readonly<{ readonly levels: ReadonlyMap<string, VerifierLevel>; readonly events: readonly VerifierLevelChangedPayloadV1[] }> {
  const levels = new Map<string, VerifierLevel>();
  const events: VerifierLevelChangedPayloadV1[] = [];
  for (const record of [...input.counters.keys()].sort(compareCodeUnits)) {
    const toLevel = verifierLevelFor(input.counters.get(record)!, input.thresholds);
    const fromLevel = input.previous.get(record) ?? 'L0';
    levels.set(record, toLevel);
    if (toLevel !== fromLevel) {
      events.push(
        Object.freeze({
          verifierId: Object.freeze({ kind: 'EPOCH_PSEUDONYM' as const, epochPseudonym: record }),
          fromLevel,
          toLevel,
          changedAtUtc: input.changedAtUtc,
          legalReviewState: 'RESEARCH_REQUIRED' as const,
        }) as VerifierLevelChangedPayloadV1,
      );
    }
  }
  return Object.freeze({ levels, events: Object.freeze(events) });
}
