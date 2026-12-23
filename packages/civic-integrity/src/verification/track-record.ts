import { civicRecordDigest } from '../codec/hash.ts';
import { compareCodeUnits, ONE, q, qdiv, qmul, qsqrt } from './fixed.ts';

const Z2 = q(38416n, 10000n);
const Z = q(196n, 100n);

export type TrackRecordCounters = Readonly<{
  readonly correct: bigint;
  readonly total: bigint;
}>;

export type TrackRecordEpochUpdate = Readonly<{
  readonly pseudonym: string;
  readonly claimId: string;
  readonly epoch: string;
  readonly correct: boolean;
  readonly updateDigest: string;
}>;

/** Wilson lower bound in Q32.32 (conservative accuracy estimate). */
export function wilsonLower(correct: bigint, total: bigint): bigint {
  if (total === 0n) {
    return 0n;
  }
  const n = q(total, 1n);
  const phat = q(correct, total);
  const denom = ONE + qdiv(Z2, n);
  const centre = phat + qdiv(Z2, 2n * n);
  const spread = qsqrt(qdiv(qmul(phat, ONE - phat), n) + qdiv(Z2, 4n * qmul(n, n)));
  const raw = qdiv(centre - qmul(Z, spread), denom);
  return raw < 0n ? 0n : raw;
}

export function ballotCorrectForOutcome(rating: bigint, outcome: 'CORROBORATED' | 'DISPUTED'): boolean {
  if (outcome === 'CORROBORATED') {
    return rating >= ONE / 2n;
  }
  return rating < ONE / 2n;
}

export class TrackRecordStore {
  private readonly seen = new Set<string>();
  private readonly gold = new Map<string, TrackRecordCounters>();
  private readonly live = new Map<string, TrackRecordCounters>();

  private key(pseudonym: string, claimId: string): string {
    return `${pseudonym}\0${claimId}`;
  }

  private bump(map: Map<string, TrackRecordCounters>, pseudonym: string, correct: boolean): TrackRecordEpochUpdate {
    const prev = map.get(pseudonym) ?? { correct: 0n, total: 0n };
    const next = Object.freeze({
      correct: prev.correct + (correct ? 1n : 0n),
      total: prev.total + 1n,
    });
    map.set(pseudonym, next);
    return Object.freeze({
      pseudonym,
      claimId: '',
      epoch: '',
      correct,
      updateDigest: civicRecordDigest('sunrey/civic/track_record/v1', {
        pseudonym,
        correct: next.correct.toString(),
        total: next.total.toString(),
      }),
    });
  }

  applyGold(input: Readonly<{ readonly pseudonym: string; readonly claimId: string; readonly epoch: string; readonly rating: bigint; readonly outcome: 'CORROBORATED' | 'DISPUTED' }>): TrackRecordEpochUpdate {
    const dedupe = this.key(input.pseudonym, input.claimId);
    if (this.seen.has(dedupe)) {
      throw new Error(`duplicate track-record update for ${dedupe}`);
    }
    this.seen.add(dedupe);
    const correct = ballotCorrectForOutcome(input.rating, input.outcome);
    const counters = this.bump(this.gold, input.pseudonym, correct);
    return Object.freeze({
      pseudonym: input.pseudonym,
      claimId: input.claimId,
      epoch: input.epoch,
      correct,
      updateDigest: counters.updateDigest,
    });
  }

  applyLive(input: Readonly<{ readonly pseudonym: string; readonly claimId: string; readonly epoch: string; readonly rating: bigint; readonly outcome: 'CORROBORATED' | 'DISPUTED' }>): TrackRecordEpochUpdate {
    const dedupe = `live:${this.key(input.pseudonym, input.claimId)}`;
    if (this.seen.has(dedupe)) {
      throw new Error(`duplicate live track-record update for ${dedupe}`);
    }
    this.seen.add(dedupe);
    const correct = ballotCorrectForOutcome(input.rating, input.outcome);
    const counters = this.bump(this.live, input.pseudonym, correct);
    return Object.freeze({
      pseudonym: input.pseudonym,
      claimId: input.claimId,
      epoch: input.epoch,
      correct,
      updateDigest: counters.updateDigest,
    });
  }

  counters(pseudonym: string): TrackRecordCounters {
    const g = this.gold.get(pseudonym) ?? { correct: 0n, total: 0n };
    const l = this.live.get(pseudonym) ?? { correct: 0n, total: 0n };
    return Object.freeze({ correct: g.correct + l.correct, total: g.total + l.total });
  }

  weight(pseudonym: string): bigint {
    const c = this.counters(pseudonym);
    return wilsonLower(c.correct, c.total);
  }

  sortedPseudonyms(): readonly string[] {
    const keys = new Set([...this.gold.keys(), ...this.live.keys()]);
    return [...keys].sort(compareCodeUnits);
  }
}