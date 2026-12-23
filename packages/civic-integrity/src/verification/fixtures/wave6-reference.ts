import { createHash } from 'node:crypto';

import type { BridgingRating } from '../bridging.ts';
import { ONE, q } from '../fixed.ts';
import { fixtureSecret, verifierPseudonymFromSecret } from '../identity.ts';
import { TrackRecordStore, type TrackRecordCounters } from '../track-record.ts';

export const WAVE6_FIXTURE_BEACON = createHash('sha256').update('sunrey/civic/fixture-beacon/v1', 'utf8').digest();

export const WAVE6_BRIDGED_CLAIM = 'claim:wave6:bridged-consensus' as const;
export const WAVE6_PARTISAN_A_CLAIMS = [
  'claim:wave6:partisan-a-1',
  'claim:wave6:partisan-a-2',
  'claim:wave6:partisan-a-3',
] as const;
export const WAVE6_CAMP_A_TRAINING = 'claim:wave6:camp-a-training' as const;
export const WAVE6_BRIGADE_PRIVATE_CLAIMS = Array.from({ length: 6 }, (_, i) => `claim:wave6:brigade-private-${i + 1}`) as readonly string[];
export const WAVE6_CAMP_B_TRAINING = 'claim:wave6:camp-b-training' as const;
export const WAVE6_PARTISAN_B_CLAIMS = Array.from({ length: 8 }, (_, i) => `claim:wave6:partisan-b-${i + 1}`) as readonly string[];

export type Wave6ReferenceScenario = Readonly<{
  readonly ratings: readonly BridgingRating[];
  readonly coreMembers: readonly string[];
  readonly brigadeMembers: readonly string[];
  readonly stakeByVoter: ReadonlyMap<string, bigint>;
  readonly countersByVoter: ReadonlyMap<string, TrackRecordCounters>;
  readonly issuerByVoter: ReadonlyMap<string, string>;
}>;

function pseudonym(label: string): string {
  return verifierPseudonymFromSecret(fixtureSecret(label));
}

function seedTrackRecord(store: TrackRecordStore, voter: string, correct: bigint, total: bigint): void {
  for (let i = 0; i < Number(total); i += 1) {
    const claimId = `gold:${voter}:${i}`;
    // Every gold outcome is CORROBORATED; a correct answer rates it true, a wrong one false.
    const rating = i < Number(correct) ? ONE : 0n;
    store.applyGold({ pseudonym: voter, claimId, epoch: 'e0', rating, outcome: 'CORROBORATED' });
  }
}

/** Shared reference for trusted-core and collusion Wave 6 tests. */
export function buildWave6ReferenceScenario(): Wave6ReferenceScenario {
  const campA = Array.from({ length: 15 }, (_, i) => pseudonym(`camp-a-${i}`));
  const campB = Array.from({ length: 15 }, (_, i) => pseudonym(`camp-b-${i}`));
  const brigade = Array.from({ length: 10 }, (_, i) => pseudonym(`brigade-${i}`));
  const coreMembers = [...campA, ...campB];

  const ratings: BridgingRating[] = [];
  const push = (voter: string, claimId: string, r: bigint) => {
    ratings.push({ voter, claimId, r });
  };

  for (let i = 0; i < campA.length; i += 1) {
    const v = campA[i]!;
    push(v, WAVE6_CAMP_A_TRAINING, i % 3 === 0 ? ONE / 2n : ONE);
    push(v, WAVE6_CAMP_B_TRAINING, 0n);
    for (let j = 0; j < WAVE6_PARTISAN_A_CLAIMS.length; j += 1) {
      const c = WAVE6_PARTISAN_A_CLAIMS[j]!;
      push(v, c, j % 2 === 0 ? ONE : ONE / 2n);
    }
    for (const c of WAVE6_PARTISAN_B_CLAIMS) {
      push(v, c, 0n);
    }
    push(v, WAVE6_BRIDGED_CLAIM, ONE);
  }
  for (let i = 0; i < campB.length; i += 1) {
    const v = campB[i]!;
    push(v, WAVE6_CAMP_B_TRAINING, i % 3 === 0 ? ONE / 2n : ONE);
    push(v, WAVE6_CAMP_A_TRAINING, 0n);
    for (const c of WAVE6_PARTISAN_B_CLAIMS) {
      push(v, c, ONE);
    }
    for (const c of WAVE6_PARTISAN_A_CLAIMS) {
      push(v, c, 0n);
    }
    push(v, WAVE6_BRIDGED_CLAIM, ONE);
  }

  for (const v of brigade) {
    push(v, WAVE6_CAMP_A_TRAINING, ONE);
    push(v, WAVE6_CAMP_B_TRAINING, 0n);
    for (const c of WAVE6_BRIGADE_PRIVATE_CLAIMS) {
      push(v, c, ONE);
    }
    for (const c of WAVE6_PARTISAN_A_CLAIMS) {
      push(v, c, ONE);
    }
    for (const c of WAVE6_PARTISAN_B_CLAIMS) {
      push(v, c, 0n);
    }
    push(v, WAVE6_BRIDGED_CLAIM, ONE);
  }

  const store = new TrackRecordStore();
  for (const v of coreMembers) {
    seedTrackRecord(store, v, 49n, 50n);
  }
  for (const v of brigade) {
    seedTrackRecord(store, v, 3n, 20n);
  }

  const stakeByVoter = new Map<string, bigint>();
  const countersByVoter = new Map<string, TrackRecordCounters>();
  const issuerByVoter = new Map<string, string>();
  const campASet = new Set(campA);
  const brigadeSet = new Set(brigade);
  const allVoters = [...coreMembers, ...brigade];
  for (const v of allVoters) {
    stakeByVoter.set(v, store.weight(v));
    countersByVoter.set(v, store.counters(v));
    if (brigadeSet.has(v)) {
      issuerByVoter.set(v, 'issuer:sim:brigade');
    } else if (campASet.has(v)) {
      issuerByVoter.set(v, 'issuer:sim:camp-a');
    } else {
      issuerByVoter.set(v, 'issuer:sim:camp-b');
    }
  }

  return Object.freeze({
    ratings: Object.freeze(ratings),
    coreMembers: Object.freeze(coreMembers),
    brigadeMembers: Object.freeze(brigade),
    stakeByVoter,
    countersByVoter,
    issuerByVoter,
  });
}

/** Smaller two-camp bridging fixture (12 + 12 voters). */
export function buildWave6TwoCampBridgingFixture(): readonly BridgingRating[] {
  const plus = Array.from({ length: 12 }, (_, i) => pseudonym(`bridge-plus-${i}`));
  const minus = Array.from({ length: 12 }, (_, i) => pseudonym(`bridge-minus-${i}`));
  const ratings: BridgingRating[] = [];
  for (const v of plus) {
    for (const c of WAVE6_PARTISAN_B_CLAIMS) {
      ratings.push({ voter: v, claimId: c, r: ONE });
    }
    ratings.push({ voter: v, claimId: WAVE6_BRIDGED_CLAIM, r: ONE });
  }
  for (const v of minus) {
    for (const c of WAVE6_PARTISAN_B_CLAIMS) {
      ratings.push({ voter: v, claimId: c, r: 0n });
    }
    ratings.push({ voter: v, claimId: WAVE6_BRIDGED_CLAIM, r: ONE });
  }
  return Object.freeze(ratings);
}

/** ADR gate beta_plus / intercept floor (Q32.32). */
export const WAVE6_INTERCEPT_FLOOR = q(40n, 100n);
/** Reference-scenario bridged intercept under default regularization stabilizes near ~0.38–0.39. */
export const WAVE6_REFERENCE_BRIDGED_INTERCEPT_MIN = q(38n, 100n);