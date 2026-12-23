import type { UtcInstant } from '@solstice/domain';

import { q } from './fixed.ts';

export const VERIFIER_LEVELS = ['L0', 'L1', 'L2', 'L3'] as const;
export type VerifierLevel = (typeof VERIFIER_LEVELS)[number];

export type VerifierLevelThresholds = Readonly<{
  readonly parameterSetVersion: string;
  /** Minimum resolved ballots for each level (strictly increasing). */
  readonly minResolvedBallots: Readonly<Record<VerifierLevel, bigint>>;
  /** Maximum mean Brier (Q32.32) allowed for each level. */
  readonly maxMeanBrierQ32: Readonly<Record<VerifierLevel, bigint>>;
}>;

export const CIP_VERIFIER_LEVEL_THRESHOLDS_TESTNET: VerifierLevelThresholds = Object.freeze({
  parameterSetVersion: 'cip.verifier.levels.testnet.v1',
  minResolvedBallots: Object.freeze({
    L0: 0n,
    L1: 10n,
    L2: 50n,
    L3: 200n,
  }),
  maxMeanBrierQ32: Object.freeze({
    L0: q(1n, 1n),
    L1: q(3n, 10n),
    L2: q(2n, 10n),
    L3: q(1n, 10n),
  }),
});

const RHO_BY_LEVEL: Readonly<Record<VerifierLevel, bigint>> = Object.freeze({
  L0: q(50n, 100n),
  L1: q(75n, 100n),
  L2: q(100n, 100n),
  L3: q(125n, 100n),
});

export function verifierLevelForRecord(input: {
  readonly resolvedBallots: bigint;
  readonly meanBrierQ32: bigint;
  readonly thresholds: VerifierLevelThresholds;
}): VerifierLevel {
  let level: VerifierLevel = 'L0';
  for (const candidate of VERIFIER_LEVELS) {
    if (
      input.resolvedBallots >= input.thresholds.minResolvedBallots[candidate] &&
      input.meanBrierQ32 <= input.thresholds.maxMeanBrierQ32[candidate]
    ) {
      level = candidate;
    }
  }
  return level;
}

export function rhoForLevel(level: VerifierLevel): bigint {
  return RHO_BY_LEVEL[level];
}

export type VerifierLevelChangedEvent = Readonly<{
  readonly verifierId:
    | { readonly kind: 'EPOCH_PSEUDONYM'; readonly epochPseudonym: string }
    | { readonly kind: 'NULLIFIER'; readonly nullifier: string };
  readonly fromLevel: VerifierLevel;
  readonly toLevel: VerifierLevel;
  readonly changedAtUtc: UtcInstant;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
}>;

export function computeLevelTransitionsAtEpochBoundary(input: {
  readonly records: readonly {
    readonly epochPseudonym: string;
    readonly resolvedBallots: bigint;
    readonly meanBrierQ32: bigint;
    readonly currentLevel: VerifierLevel;
  }[];
  readonly thresholds: VerifierLevelThresholds;
  readonly changedAtUtc: UtcInstant;
}): readonly VerifierLevelChangedEvent[] {
  const events: VerifierLevelChangedEvent[] = [];
  const sorted = [...input.records].sort((a, b) => a.epochPseudonym.localeCompare(b.epochPseudonym));
  for (const row of sorted) {
    const toLevel = verifierLevelForRecord({
      resolvedBallots: row.resolvedBallots,
      meanBrierQ32: row.meanBrierQ32,
      thresholds: input.thresholds,
    });
    if (toLevel === row.currentLevel) {
      continue;
    }
    events.push(
      Object.freeze({
        verifierId: Object.freeze({ kind: 'EPOCH_PSEUDONYM', epochPseudonym: row.epochPseudonym }),
        fromLevel: row.currentLevel,
        toLevel,
        changedAtUtc: input.changedAtUtc,
        legalReviewState: 'RESEARCH_REQUIRED' as const,
      }),
    );
  }
  return Object.freeze(events);
}