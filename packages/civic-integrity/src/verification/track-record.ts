import { civicRecordDigest } from '../codec/hash.ts';
import { ONE, qdiv, qmul, qsqrt, compareCodeUnits, q } from './fixed.ts';
import type { VerifierPseudonym } from './identity.ts';

export type GateOutcomeLabel = 'CORROBORATED' | 'DISPUTED';

export type TrackRecordCounters = Readonly<{
  readonly goldCorrect: number;
  readonly goldTotal: number;
  readonly liveCorrect: number;
  readonly liveTotal: number;
}>;

export type TrackRecordEpochLeaf = Readonly<{
  readonly epoch: string;
  readonly pseudonym: VerifierPseudonym;
  readonly counters: TrackRecordCounters;
  readonly wilsonLowerQ32: bigint;
  readonly leafDigest: string;
}>;

const emptyCounters = (): TrackRecordCounters =>
  Object.freeze({ goldCorrect: 0, goldTotal: 0, liveCorrect: 0, liveTotal: 0 });

export function ballotIsCorrect(rating: bigint, outcome: GateOutcomeLabel): boolean {
  if (outcome === 'CORROBORATED') {
    return rating >= ONE / 2n;
  }
  return rating < ONE / 2n;
}

/** Wilson lower bound at z≈1.96 (Z2 = q(38416, 10000)), Q32.32 floor. */
export function wilsonLower(correct: number, total: number): bigint {
  if (total === 0) {
    return 0n;
  }
  const n = q(BigInt(total), 1n);
  const phat = q(BigInt(correct), BigInt(total));
  const Z2 = q(38416n, 10000n);
  const denom = ONE + qdiv(Z2, n);
  const centre = phat + qdiv(Z2, 2n * n);
  const spread = qsqrt(qdiv(qmul(phat, ONE - phat), n) + qdiv(Z2, 4n * qmul(n, n)));
  const raw = qdiv(centre - qmul(q(196n, 100n), spread), denom);
  return raw < 0n ? 0n : raw;
}

export function aggregateCounters(left: TrackRecordCounters, right: TrackRecordCounters): TrackRecordCounters {
  return Object.freeze({
    goldCorrect: left.goldCorrect + right.goldCorrect,
    goldTotal: left.goldTotal + right.goldTotal,
    liveCorrect: left.liveCorrect + right.liveCorrect,
    liveTotal: left.liveTotal + right.liveTotal,
  });
}

export function countersWilson(counters: TrackRecordCounters): bigint {
  const correct = counters.goldCorrect + counters.liveCorrect;
  const total = counters.goldTotal + counters.liveTotal;
  return wilsonLower(correct, total);
}

export type TrackRecordUpdate = Readonly<{
  readonly epoch: string;
  readonly pseudonym: VerifierPseudonym;
  readonly claimId: string;
  readonly isGold: boolean;
  readonly correct: boolean;
}>;

export class TrackRecordLedger {
  private readonly byPseudonym = new Map<string, TrackRecordCounters>();
  private readonly applied = new Set<string>();
  private readonly epochLeaves: TrackRecordEpochLeaf[] = [];

  counters(pseudonym: VerifierPseudonym): TrackRecordCounters {
    return this.byPseudonym.get(pseudonym) ?? emptyCounters();
  }

  apply(update: TrackRecordUpdate): TrackRecordCounters {
    const key = `${update.pseudonym}|${update.claimId}`;
    if (this.applied.has(key)) {
      throw new Error('duplicate track-record update for pseudonym and claim');
    }
    this.applied.add(key);
    const prev = this.counters(update.pseudonym);
    const next: TrackRecordCounters = update.isGold
      ? Object.freeze({
          ...prev,
          goldCorrect: prev.goldCorrect + (update.correct ? 1 : 0),
          goldTotal: prev.goldTotal + 1,
        })
      : Object.freeze({
          ...prev,
          liveCorrect: prev.liveCorrect + (update.correct ? 1 : 0),
          liveTotal: prev.liveTotal + 1,
        });
    this.byPseudonym.set(update.pseudonym, next);
    return next;
  }

  sealEpoch(epoch: string, pseudonyms: readonly VerifierPseudonym[]): readonly TrackRecordEpochLeaf[] {
    const leaves: TrackRecordEpochLeaf[] = [];
    for (const pseudonym of [...pseudonyms].sort(compareCodeUnits)) {
      const counters = this.counters(pseudonym);
      const wilsonLowerQ32 = countersWilson(counters);
      const leafDigest = civicRecordDigest('sunrey/civic/track_record_epoch/v1', {
        epoch,
        pseudonym,
        counters,
        wilsonLowerQ32: wilsonLowerQ32.toString(),
      });
      const leaf: TrackRecordEpochLeaf = Object.freeze({
        epoch,
        pseudonym,
        counters,
        wilsonLowerQ32,
        leafDigest,
      });
      leaves.push(leaf);
      this.epochLeaves.push(leaf);
    }
    return Object.freeze(leaves);
  }

  readonly leaves = (): readonly TrackRecordEpochLeaf[] => Object.freeze([...this.epochLeaves]);
}