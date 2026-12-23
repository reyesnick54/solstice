import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  replayWave6V1FixtureEpoch,
  WAVE6_V1_EPOCH_ROOT_EXPECTED,
} from '../src/verification/fixtures/wave6-v1-epoch-replay.ts';
import { detectCollusionAndCapInfluence } from '../src/verification/collusion.ts';
import { shouldUnionPairV2 } from '../src/verification/collusion-chance.ts';
import { fitBridging, DEFAULT_BRIDGING_PARAMS, type BridgingRating } from '../src/verification/bridging.ts';
import { DetRng, ONE, q } from '../src/verification/fixed.ts';
import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
} from '../src/verification/params.ts';
import {
  buildAdversarialReleaseReport,
  CI_SCENARIO_MATRIX,
} from '../src/verification/simulator/index.ts';
import { POBV_V2_CALIBRATION_GRID, POBV_V2_HELDOUT_MATRIX } from '../src/verification/simulator/calibration.ts';

describe('P7.1 PoBV calibration and v1 replay', () => {
  it('replays a frozen testnet.v1 epoch to the recorded root (I6)', () => {
    const first = replayWave6V1FixtureEpoch();
    const second = replayWave6V1FixtureEpoch();
    assert.equal(first.root, WAVE6_V1_EPOCH_ROOT_EXPECTED);
    assert.equal(second.root, first.root);
    assert.equal(second.outcome.folded.digest, first.outcome.folded.digest);
  });

  it('testnet.v1 adversarial report stays blocked with an unchanged digest', () => {
    const r1 = buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V1, CI_SCENARIO_MATRIX);
    const r2 = buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V1, CI_SCENARIO_MATRIX);
    assert.equal(r1.reportDigest, r2.reportDigest);
    assert.equal(r1.releaseBlocked, true);
  });

  it('testnet.v2 release report is reproducible and passes held-out floors', async () => {
    const gridSize =
      POBV_V2_CALIBRATION_GRID.lambdaPlus.length *
      POBV_V2_CALIBRATION_GRID.phiMin.length *
      POBV_V2_CALIBRATION_GRID.z.length *
      POBV_V2_CALIBRATION_GRID.surpriseEps.length *
      POBV_V2_CALIBRATION_GRID.W.length;
    assert.ok(gridSize <= 200);
    const training = buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V2);
    const heldOut = buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V2, POBV_V2_HELDOUT_MATRIX);
    assert.equal(buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V2).reportDigest, training.reportDigest);
    assert.equal(training.releaseBlocked, false, training.blockReasons.join('; '));
    assert.equal(heldOut.releaseBlocked, false, heldOut.blockReasons.join('; '));
  });

  it('chance-corrected collusion does not join independent honest voters from the same camp', () => {
    const rng = new DetRng('sunrey/civic/collusion_prop/v1', new Uint8Array(32).fill(9));
    const claims = Array.from({ length: 12 }, (_, i) => `claim.prop.${i}`);
    const decoys = Array.from({ length: 18 }, (_, i) => `v.decoy.${i}`);
    for (let seed = 0; seed < 12; seed += 1) {
      const ratings: BridgingRating[] = [];
      const campA = ['v.a.0', 'v.a.1'];
      for (const c of claims) {
        for (const d of decoys) {
          ratings.push({ voter: d, claimId: c, r: rng.below(1000n) < 500n ? ONE : 0n });
        }
        ratings.push({ voter: campA[0]!, claimId: c, r: rng.below(1000n) < 500n ? ONE : 0n });
        ratings.push({ voter: campA[1]!, claimId: c, r: rng.below(1000n) < 500n ? ONE : 0n });
      }
      const model = fitBridging(ratings, new Uint8Array(32).fill(Number(seed)), DEFAULT_BRIDGING_PARAMS);
      const byVoter = new Map(campA.map((v) => [v, new Map(claims.map((c, i) => [c, ratings.find((r) => r.voter === v && r.claimId === c)!.r]))]));
      const joined = shouldUnionPairV2({
        vi: campA[0]!,
        vj: campA[1]!,
        sharedClaims: claims,
        model,
        byVoter,
        ratings,
        params: {
          minShared: 8,
          surpriseEps: q(3n, 10n),
          minCoSurprise: 2,
          zQ32: SKYREY_VERIFICATION_PARAMS_TESTNET_V2.collusionZQ32,
        },
      });
      assert.equal(joined, false);
    }
  });

  it('joins a 10-member brigade pushing identical false claims', () => {
    const brigade = Array.from({ length: 10 }, (_, i) => `brigade.psi.${i}`);
    const decoys = Array.from({ length: 18 }, (_, i) => `decoy.${i}`);
    const claims = Array.from({ length: 12 }, (_, i) => `claim.false.${i}`);
    const ratings: BridgingRating[] = [];
    const rng = new DetRng('sunrey/civic/brigade_unit/v1', new Uint8Array(32).fill(4));
    for (const c of claims) {
      for (const d of decoys) {
        ratings.push({ voter: d, claimId: c, r: rng.below(1000n) < 500n ? ONE : 0n });
      }
      for (const v of brigade) {
        ratings.push({ voter: v, claimId: c, r: ONE });
      }
    }
    const voters = [...brigade, ...decoys];
    const model = fitBridging(
      ratings.filter((r) => !brigade.includes(r.voter)),
      new Uint8Array(32).fill(2),
      DEFAULT_BRIDGING_PARAMS,
    );
    const result = detectCollusionAndCapInfluence({
      model,
      ratings,
      stakeByVoter: new Map(voters.map((v) => [v, q(5n, 10n)])),
      issuerByVoter: new Map(brigade.map((v) => [v, 'issuer.brigade'])),
      params: {
        minShared: 5,
        tau: q(1n, 10n),
        surpriseEps: q(3n, 10n),
        minCoSurprise: 2,
        tauSurprise: q(15n, 100n),
        gamma: q(15n, 100n),
        iota: q(10n, 100n),
        sMax: q(1n, 1n),
        chanceCorrected: {
          minShared: 8,
          surpriseEps: q(3n, 10n),
          minCoSurprise: 2,
          zQ32: q(15n, 10n),
        },
      },
    });
    const flaggedBrigade = brigade.filter((v) => result.clusters.some((cl) => cl.includes(v)));
    assert.ok(flaggedBrigade.length >= 2, 'at least two brigade members share a cluster');
    assert.ok(
      result.clusters.some((cl) => cl.length >= 5 && cl.filter((m) => brigade.includes(m)).length >= 5),
      'a cluster should contain most of the brigade',
    );
  });
});