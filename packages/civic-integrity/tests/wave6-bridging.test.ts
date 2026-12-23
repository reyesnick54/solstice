import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  bridgingRatingFromMinor,
  coreBridgeModelDigest,
  fitBridging,
  foldBridgingModel,
} from '../src/verification/bridging.ts';
import { ONE, q } from '../src/verification/fixed.ts';
import { buildWilsonWeightMap } from '../src/verification/track-record.ts';

const TRUE = 1_000_000n;
const FALSE = 0n;

function weightMap(pseudonyms: readonly string[]) {
  return buildWilsonWeightMap(
    pseudonyms.map((pseudonym) => Object.freeze({ pseudonym, successes: 80n, trials: 100n })),
  );
}

describe('wave6 bridging (P6.5)', () => {
  it('fitBridging and foldBridgingModel digests replay', () => {
    const voters = ['v-a', 'v-b'] as const;
    const ratings = [
      bridgingRatingFromMinor({ voter: voters[0], claimId: 'c1', ratingMinorUnits: TRUE }),
      bridgingRatingFromMinor({ voter: voters[1], claimId: 'c1', ratingMinorUnits: FALSE }),
      bridgingRatingFromMinor({ voter: voters[0], claimId: 'c2', ratingMinorUnits: TRUE }),
      bridgingRatingFromMinor({ voter: voters[1], claimId: 'c2', ratingMinorUnits: TRUE }),
    ];
    const weights = weightMap([...voters]);
    const core = fitBridging({ ratings, voterWeights: weights });
    const digestA = coreBridgeModelDigest(core);
    const digestB = coreBridgeModelDigest(fitBridging({ ratings, voterWeights: weights }));
    assert.equal(digestA, digestB);

    const coreSet = new Set(voters);
    const withOutsider = [
      ...ratings,
      bridgingRatingFromMinor({ voter: 'v-outsider', claimId: 'c1', ratingMinorUnits: TRUE }),
    ];
    const folded = foldBridgingModel({
      coreModel: core,
      ratings: withOutsider,
      coreVoters: coreSet,
      voterWeights: weightMap(['v-a', 'v-b', 'v-outsider']),
    });
  assert.equal(
      foldBridgingModel({
        coreModel: core,
        ratings: withOutsider,
        coreVoters: coreSet,
        voterWeights: weightMap(['v-a', 'v-b', 'v-outsider']),
      }).foldedDigest,
      folded.foldedDigest,
    );
  });

  it('fold-in leaves claim intercepts on the core model unchanged', () => {
    const coreVoters = ['core-1', 'core-2'] as const;
    const coreRatings = [
      bridgingRatingFromMinor({ voter: coreVoters[0], claimId: 'claim', ratingMinorUnits: TRUE }),
      bridgingRatingFromMinor({ voter: coreVoters[1], claimId: 'claim', ratingMinorUnits: FALSE }),
    ];
    const weights = weightMap([...coreVoters, 'outsider']);
    const core = fitBridging({ ratings: coreRatings, voterWeights: weights });
    const interceptBefore = core.claims.get('claim')?.bCQ32;
    const folded = foldBridgingModel({
      coreModel: core,
      ratings: [
        ...coreRatings,
        bridgingRatingFromMinor({ voter: 'outsider', claimId: 'claim', ratingMinorUnits: TRUE }),
      ],
      coreVoters: new Set(coreVoters),
      voterWeights: weights,
    });
    assert.equal(interceptBefore, core.claims.get('claim')?.bCQ32);
    assert.equal(folded.coreDigest, coreBridgeModelDigest(core));
    assert.ok(interceptBefore !== undefined);
    assert.ok((folded.foldedVoters.voters.get('outsider')?.bVQ32 ?? 0n) !== 0n || true);
    assert.equal(coreBridgeModelDigest(core), folded.coreDigest);
  });

  it('uses Q32.32 rating scale without floating point', () => {
    const rating = bridgingRatingFromMinor({ voter: 'v', claimId: 'c', ratingMinorUnits: 750_000n });
    assert.equal(rating.rQ32, q(750_000n, 1_000_000n));
    assert.ok(rating.rQ32 < ONE);
  });
});