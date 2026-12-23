/**
 * Challenge bond resolution (P6.9). Third-party challenge bonds are locked on chain by the challenger
 * with the existing native-asset lock (LockPurpose::Escrow); fileThirdPartyChallenge
 * (src/claim-engine/challenge.ts) already refuses a challenge without that lock.
 *
 * On a final gate outcome the bond is resolved by a fixed rule, never by any score (I1):
 * - challenge succeeded → RELEASE: the escrow lock is unlocked to the challenger (NATIVE_ASSET_UNLOCK);
 * - challenge failed → FORFEIT: the bond is burned and never paid to verifiers.
 *
 * The chain has no protocol-authorised burn of a member's escrow lock yet (adding one is a new
 * native-asset rule, outside this wave). Until it exists, FORFEIT keeps the lock in place and is
 * recorded as FORFEIT_PENDING_CHAIN_RULE, so nothing is released and nothing is paid out.
 */

import { civicRecordDigest } from '../codec/hash.ts';

export type ChallengeBondOutcome = 'CHALLENGE_SUCCEEDED' | 'CHALLENGE_FAILED';

export type ChallengeBondResolution = Readonly<{
  readonly challengeId: string;
  readonly bondLockId: string;
  readonly bondAmountMinor: bigint;
  readonly outcome: ChallengeBondOutcome;
  readonly action: 'RELEASE_ESCROW_LOCK' | 'FORFEIT_PENDING_CHAIN_RULE';
  readonly resolutionDigest: string;
}>;

export function resolveChallengeBond(input: Readonly<{
  readonly challengeId: string;
  readonly bondLockId: string;
  readonly bondAmountMinor: bigint;
  readonly outcome: ChallengeBondOutcome;
}>): ChallengeBondResolution {
  const action = input.outcome === 'CHALLENGE_SUCCEEDED' ? 'RELEASE_ESCROW_LOCK' : 'FORFEIT_PENDING_CHAIN_RULE';
  return Object.freeze({
    ...input,
    action,
    resolutionDigest: civicRecordDigest('sunrey/civic/challenge_bond_resolution/v1', {
      challengeId: input.challengeId,
      bondLockId: input.bondLockId,
      bondAmountMinor: input.bondAmountMinor.toString(),
      outcome: input.outcome,
      action,
    }),
  });
}
