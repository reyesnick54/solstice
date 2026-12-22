import { civicRecordDigest } from '../codec/hash.ts';

/** Bonded challenge metadata (Wave 5) — bond is recorded, not settled (Wave 6+). */
export type CivicChallengeBondV1 = Readonly<{
  readonly schemaVersion: 'cip.claim_challenge_bond.v1';
  readonly challengeId: string;
  readonly claimId: string;
  readonly bondMinor: bigint;
  readonly bondAssetId: 'SKYREY_COIN';
  readonly challengerPseudonymRef: string;
  readonly filedAtUtc: string;
}>;

export function digestChallengeBond(bond: CivicChallengeBondV1): string {
  return civicRecordDigest('sunrey/civic/claim_challenge_bond/v1', {
    schemaVersion: bond.schemaVersion,
    challengeId: bond.challengeId,
    claimId: bond.claimId,
    bondMinor: bond.bondMinor.toString(),
    bondAssetId: bond.bondAssetId,
    challengerPseudonymRef: bond.challengerPseudonymRef,
    filedAtUtc: bond.filedAtUtc,
  });
}

export const CIP_MIN_CHALLENGE_BOND_MINOR = 1_000_000n; // 1 SKY scaled unit (6 dp simulation)