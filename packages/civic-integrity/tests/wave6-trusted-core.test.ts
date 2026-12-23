import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  bridgingRatingFromMinor,
  foldBridgingModel,
  type BridgingRating,
} from '../src/verification/bridging.ts';
import { POV_INTERCEPT_SIGNAL_FLOOR_Q32 } from '../src/verification/params.ts';
import { buildWilsonWeightMap, type VerifierTrackRecord } from '../src/verification/track-record.ts';
import {
  countCoreRatingsForClaim,
  createGenesisCoreRecord,
  fitTrustedCoreBridgingModel,
  genesisBootstrapRetired,
  genesisCoreRecordDigest,
  selectTrustedCoreForEpoch,
  trustedCoreClaimIntercept,
  trustedCoreEpochLeafDigest,
} from '../src/verification/trusted-core.ts';
import { gateClaimInterceptFromTrustedCore } from '../src/verification/gate-inputs.ts';

const TRUE = 1_000_000n;
const FALSE = 0n;

function coreTrack(pseudonym: string): VerifierTrackRecord {
  return Object.freeze({ pseudonym, successes: 82n, trials: 100n });
}

function newcomerTrack(pseudonym: string): VerifierTrackRecord {
  return Object.freeze({ pseudonym, successes: 45n, trials: 100n });
}

function campACoreIds(): string[] {
  return Array.from({ length: 15 }, (_, i) => `camp-a-${String(i).padStart(2, '0')}`);
}

function campBCoreIds(): string[] {
  return Array.from({ length: 15 }, (_, i) => `camp-b-${String(i).padStart(2, '0')}`);
}

function newcomerIds(): string[] {
  return Array.from({ length: 10 }, (_, i) => `new-${String(i).padStart(2, '0')}`);
}

function buildReferenceScenario(): {
  readonly corePseudonyms: Set<string>;
  readonly coreRatings: BridgingRating[];
  readonly newcomerCoopRatings: BridgingRating[];
  readonly attackRatings: BridgingRating[];
  readonly trackRecords: VerifierTrackRecord[];
} {
  const campA = campACoreIds();
  const campB = campBCoreIds();
  const newcomers = newcomerIds();
  const coreIds = [...campA, ...campB];
  const partisan = ['partisan-a-1', 'partisan-a-2', 'partisan-a-3'] as const;
  const bridged = 'bridged-neutral';

  const coreRatings: BridgingRating[] = [];
  for (const claim of partisan) {
    for (const voter of campA) {
      coreRatings.push(bridgingRatingFromMinor({ voter, claimId: claim, ratingMinorUnits: TRUE }));
    }
    for (const voter of campB) {
      coreRatings.push(bridgingRatingFromMinor({ voter, claimId: claim, ratingMinorUnits: FALSE }));
    }
  }
  for (const voter of coreIds) {
    coreRatings.push(bridgingRatingFromMinor({ voter, claimId: bridged, ratingMinorUnits: TRUE }));
  }

  const newcomerCoopRatings: BridgingRating[] = [];
  for (const voter of newcomers) {
    for (const claim of partisan) {
      newcomerCoopRatings.push(bridgingRatingFromMinor({ voter, claimId: claim, ratingMinorUnits: TRUE }));
    }
  }

  const attackRatings = newcomerCoopRatings.map((row) =>
    bridgingRatingFromMinor({ voter: row.voter, claimId: row.claimId, ratingMinorUnits: TRUE }),
  );

  const trackRecords = [
    ...coreIds.map(coreTrack),
    ...newcomers.map(newcomerTrack),
  ];

  return {
    corePseudonyms: new Set(coreIds),
    coreRatings,
    newcomerCoopRatings,
    attackRatings,
    trackRecords,
  };
}

describe('wave6 trusted core (P6.6)', () => {
  it('reference scenario: partisan intercepts stay low; bridged claim stays high after fold-in', () => {
    const scenario = buildReferenceScenario();
    const { model, digest } = fitTrustedCoreBridgingModel({
      corePseudonyms: scenario.corePseudonyms,
      ratings: scenario.coreRatings,
      trackRecords: scenario.trackRecords,
    });
    const { digest: digestReplay } = fitTrustedCoreBridgingModel({
      corePseudonyms: scenario.corePseudonyms,
      ratings: scenario.coreRatings,
      trackRecords: scenario.trackRecords,
    });
    assert.equal(digest, digestReplay);

    const partisan = ['partisan-a-1', 'partisan-a-2', 'partisan-a-3'] as const;
    for (const claimId of partisan) {
      const intercept = trustedCoreClaimIntercept({
        coreModel: model,
        claimId,
        coreRatingCount: countCoreRatingsForClaim(scenario.coreRatings, scenario.corePseudonyms, claimId),
      });
      assert.ok(intercept !== null);
      assert.ok(
        intercept < POV_INTERCEPT_SIGNAL_FLOOR_Q32,
        `expected low intercept for ${claimId}, got ${intercept}`,
      );
    }

    const bridgedCount = countCoreRatingsForClaim(
      scenario.coreRatings,
      scenario.corePseudonyms,
      'bridged-neutral',
    );
    const bridgedIntercept = gateClaimInterceptFromTrustedCore({
      coreModel: model,
      claimId: 'bridged-neutral',
      coreRatingCount: bridgedCount,
    });
    assert.ok(bridgedIntercept !== null);
    assert.ok(bridgedIntercept >= POV_INTERCEPT_SIGNAL_FLOOR_Q32);

    const weights = buildWilsonWeightMap(scenario.trackRecords);
    const folded = foldBridgingModel({
      coreModel: model,
      ratings: [...scenario.coreRatings, ...scenario.attackRatings],
      coreVoters: scenario.corePseudonyms,
      voterWeights: weights,
    });

    for (const claimId of partisan) {
      const after = trustedCoreClaimIntercept({
        coreModel: model,
        claimId,
        coreRatingCount: countCoreRatingsForClaim(
          [...scenario.coreRatings, ...scenario.attackRatings],
          scenario.corePseudonyms,
          claimId,
        ),
      });
      assert.equal(after, model.claims.get(claimId)?.bCQ32);
      assert.ok(after !== null && after < POV_INTERCEPT_SIGNAL_FLOOR_Q32);
    }
    assert.equal(folded.coreDigest, digest);
  });

  it('promotion happens only at epoch boundaries', () => {
    const records = campACoreIds().map(coreTrack);
    const epoch1 = selectTrustedCoreForEpoch({ epochSequence: 1n, trackRecords: records });
    assert.throws(
      () =>
        selectTrustedCoreForEpoch({
          epochSequence: 1n,
          trackRecords: records,
          previousMembership: epoch1,
        }),
      /epoch boundaries/,
    );
    const epoch2 = selectTrustedCoreForEpoch({
      epochSequence: 2n,
      trackRecords: records,
      previousMembership: epoch1,
    });
    assert.equal(epoch2.epochSequence, 2n);
  });

  it('claims with too few core ratings expose no intercept', () => {
    const scenario = buildReferenceScenario();
    const { model } = fitTrustedCoreBridgingModel({
      corePseudonyms: scenario.corePseudonyms,
      ratings: scenario.coreRatings,
      trackRecords: scenario.trackRecords,
    });
    const intercept = trustedCoreClaimIntercept({
      coreModel: model,
      claimId: 'partisan-a-1',
      coreRatingCount: 3,
    });
    assert.equal(intercept, null);
  });

  it('genesis bootstrap requires two approvers and retires when enough qualify', () => {
    const genesis = createGenesisCoreRecord({
      pseudonyms: campACoreIds(),
      approvals: [
        { approverId: 'gov-a', approvedAtUtc: '2026-01-01T00:00:00.000Z', pseudonyms: campACoreIds() },
        { approverId: 'gov-b', approvedAtUtc: '2026-01-01T00:00:00.000Z', pseudonyms: campACoreIds() },
      ],
    });
    const digestA = genesisCoreRecordDigest(genesis);
    const digestB = genesisCoreRecordDigest(genesis);
    assert.equal(digestA, digestB);

    const lowRecords = campACoreIds()
      .slice(0, 5)
      .map((pseudonym) => Object.freeze({ pseudonym, successes: 10n, trials: 100n }));
    const boot = selectTrustedCoreForEpoch({
      epochSequence: 0n,
      trackRecords: lowRecords,
      genesis,
    });
    assert.equal(boot.usedGenesisBootstrap, true);

    const retired = genesisBootstrapRetired({
      membership: boot,
      trackRecords: [...campACoreIds(), ...campBCoreIds()].map(coreTrack),
    });
    assert.equal(retired, true);

    const natural = selectTrustedCoreForEpoch({
      epochSequence: 1n,
      trackRecords: [...campACoreIds(), ...campBCoreIds()].map(coreTrack),
      previousMembership: boot,
    });
    assert.equal(natural.usedGenesisBootstrap, false);
    assert.ok(natural.pseudonyms.length >= 30);
  });

  it('epoch trusted-core leaf digests replay', () => {
    const pseudonyms = campACoreIds();
    const a = trustedCoreEpochLeafDigest({ epochId: 'e-1', epochSequence: 7n, pseudonyms });
    const b = trustedCoreEpochLeafDigest({ epochId: 'e-1', epochSequence: 7n, pseudonyms: [...pseudonyms].reverse() });
    assert.equal(a, b);
  });
});