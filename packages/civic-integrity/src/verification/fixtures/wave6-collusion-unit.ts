import type { BridgingRating } from '../bridging.ts';
import { ONE, q } from '../fixed.ts';
import { verifierPseudonymFromSecret, fixtureSecret } from '../identity.ts';
import { fitBridging } from '../bridging.ts';
import { WAVE6_FIXTURE_BEACON } from './wave6-reference.ts';

export function buildWave6CollusionUnitFixture(): Readonly<{
  readonly ratings: readonly BridgingRating[];
  readonly model: ReturnType<typeof fitBridging>;
  readonly brigade: readonly string[];
  readonly honest: readonly string[];
  readonly stakeByVoter: ReadonlyMap<string, bigint>;
  readonly issuerByVoter: ReadonlyMap<string, string>;
}> {
  const brigade = Array.from({ length: 10 }, (_, i) => verifierPseudonymFromSecret(fixtureSecret(`unit-brigade-${i}`)));
  const honest = Array.from({ length: 20 }, (_, i) => verifierPseudonymFromSecret(fixtureSecret(`unit-honest-${i}`)));
  const sharedClaims = Array.from({ length: 6 }, (_, i) => `claim:unit:brigade-only-${i}`);
  const ratings: BridgingRating[] = [];
  for (const v of brigade) {
    for (const c of sharedClaims) {
      ratings.push({ voter: v, claimId: c, r: ONE });
    }
  }
  for (let i = 0; i < honest.length; i += 1) {
    const v = honest[i]!;
    for (let j = 0; j < 4; j += 1) {
      ratings.push({
        voter: v,
        claimId: `claim:unit:honest-${i}-${j}`,
        r: j % 2 === 0 ? ONE : 0n,
      });
    }
  }
  const model = fitBridging(ratings, WAVE6_FIXTURE_BEACON);
  const stake = q(70n, 100n);
  const stakeByVoter = new Map([...brigade, ...honest].map((v) => [v, stake]));
  const issuerByVoter = new Map<string, string>();
  for (const v of brigade) {
    issuerByVoter.set(v, 'issuer:unit:brigade');
  }
  for (const v of honest) {
    issuerByVoter.set(v, `issuer:unit:honest:${v.slice(0, 8)}`);
  }
  return Object.freeze({
    ratings: Object.freeze(ratings),
    model,
    brigade: Object.freeze(brigade),
    honest: Object.freeze(honest),
    stakeByVoter,
    issuerByVoter,
  });
}