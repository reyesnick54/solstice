/**
 * Challenge bond lifecycle (Wave 6) — uses chain `LockPurpose::Escrow` for simulation locks.
 * Production path uses `ChallengeHold` on ledger; civic layer records intents only.
 */

export type ChallengeBondOutcome = 'SUCCESS' | 'FAILURE';

export type ChallengeBondLockIntent = Readonly<{
  readonly bondLockId: string;
  readonly challengerPseudonymRef: string;
  readonly bondMinor: bigint;
  readonly assetId: 'SKYREY_COIN';
  /** Maps to `LockPurpose::Escrow` on chain (see native-assets transaction encoder). */
  readonly lockPurpose: 'ESCROW';
}>;

export type ChallengeBondResolution = Readonly<{
  readonly bondLockId: string;
  readonly outcome: ChallengeBondOutcome;
  /** Released to challenger on success; burned on failure (never paid to verifiers). */
  readonly action: 'RELEASE' | 'BURN';
}>;

export function resolveChallengeBond(lock: ChallengeBondLockIntent, outcome: ChallengeBondOutcome): ChallengeBondResolution {
  return Object.freeze({
    bondLockId: lock.bondLockId,
    outcome,
    action: outcome === 'SUCCESS' ? 'RELEASE' : 'BURN',
  });
}