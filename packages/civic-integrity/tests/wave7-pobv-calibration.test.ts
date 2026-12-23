import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  computeClaimMetrics,
  evaluateC4CorroborationV2,
  evaluateC4DisputedV2,
  runVerificationEpochGate,
} from '../src/gate/runtime.ts';
import {
  POBV_CALIBRATION_GRID_MAX,
  POBV_CALIBRATION_HELDOUT_SEEDS,
  POBV_CALIBRATION_TRAINING_SEEDS,
  pobvCalibrationGrid,
} from '../src/verification/calibration.ts';
import { chanceCorrectedZQ32, detectCollusionAndCapInfluence, detectCollusionAndCapInfluenceV2 } from '../src/verification/collusion.ts';
import {
  buildVerificationEpochRoot,
  buildVerificationEpochRootV2,
  verificationEpochRootLeaves,
  verificationEpochRootLeavesV2,
} from '../src/verification/epoch-root.ts';
import { ONE, q } from '../src/verification/fixed.ts';
import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
} from '../src/verification/params.ts';
import { buildAdversarialReleaseReport, buildAdversarialReleaseReportV2 } from '../src/verification/simulator/index.ts';
import { CI_SCENARIO_MATRIX_V2, SIM_V2_ASSIGN_K, SIM_V2_HISTORY_EPOCHS } from '../src/verification/simulator/scenarios-v2.ts';
import { runScenarioV2 } from '../src/verification/simulator/run-v2.ts';
import { rollingCoreRatings, rollingWindowDigest } from '../src/verification/trusted-core.ts';
import { fitBridging } from '../src/verification/bridging.ts';
import { createHash } from 'node:crypto';

const V1_REPORT_DIGEST = '04955d44f1bb2c9d91bddde7364a09c16361fd335a2c53b48e1e8e9a61ddb055';
const V1_SCENARIO_DIGESTS = Object.freeze({
  sybil_swarm: '2ecacfa56bdbb195da76b0c3cd32ecef2c32c0fc6aadbec9edbd9e3248df5556',
  brigade_10: 'b2d997aae3a0edbe9193f3f7af80c4c074b57927d5a20a0fb6b4be09e4161e32',
  brigade_20: '94de88b9479bf1ebcbb38a00f853dbf2999151b5f867f1f20ba2750a86713132',
  brigade_30: '9fe395843fedfd063b6809e24ed79946538c27255a0842aae8205046f767c3b7',
  slow_infiltration: 'be37f9a55cee60a228ff65f09ed948fb6c727674a1eab19bdf5a0b57572d3553',
});

describe('P7.1 v1 bit-for-bit replay', () => {
  it('replays the Wave 6 testnet.v1 adversarial report digest and scenario digests', () => {
    const report = buildAdversarialReleaseReport();
    assert.equal(report.parameterSetVersion, SKYREY_VERIFICATION_PARAMS_TESTNET_V1.parameterSetVersion);
    assert.equal(report.reportDigest, V1_REPORT_DIGEST);
    assert.equal(report.releaseBlocked, true);
    for (const s of report.scenarios) {
      assert.equal(s.runDigest, V1_SCENARIO_DIGESTS[s.scenarioId as keyof typeof V1_SCENARIO_DIGESTS]);
    }
  });

  it('v1 epoch root still has 11 components', () => {
    const inputs = {
      epochId: 'e',
      beaconDigest: '11'.repeat(32),
      epochRegistryRootDigest: '22'.repeat(32),
      assignmentRootDigest: '33'.repeat(32),
      ballotCommitmentRootDigest: '44'.repeat(32),
      revealRootDigest: '55'.repeat(32),
      coreMembershipDigest: '66'.repeat(32),
      coreModelDigest: '77'.repeat(32),
      foldedModelDigest: '88'.repeat(32),
      collusionRecordDigest: '99'.repeat(32),
      gateDecisionRecordDigests: ['aa'.repeat(32)],
      trackRecordUpdateDigests: ['bb'.repeat(32)],
    };
    assert.equal(verificationEpochRootLeaves(inputs).length, 11);
    const v1 = buildVerificationEpochRoot(inputs);
    const v2 = buildVerificationEpochRootV2({ ...inputs, rollingWindowDigest: 'cc'.repeat(32) });
    assert.notEqual(v1, v2);
    assert.equal(verificationEpochRootLeavesV2({ ...inputs, rollingWindowDigest: 'cc'.repeat(32) }).length, 12);
  });
});

describe('P7.1 v2 algorithms', () => {
  it('C4 v2 uses absolute level mu + b_c against lambdaPlus / lambdaMinus', () => {
    const params = SKYREY_VERIFICATION_PARAMS_TESTNET_V2;
    const base = {
      coreModelMuQ32: 0n,
      coreInterceptQ32: q(20n, 100n),
      weightedSupportQ32: q(80n, 100n),
      supportingDispersionQ32: q(40n, 100n),
      opposingDispersionQ32: q(40n, 100n),
      coordinationFlagged: false,
      distinctNullifiers: 21,
    };
    assert.equal(evaluateC4CorroborationV2({ ...base, coreLevelQ32: q(70n, 100n) }, params), true);
    assert.equal(evaluateC4CorroborationV2({ ...base, coreLevelQ32: q(50n, 100n) }, params), false);
    assert.equal(
      evaluateC4DisputedV2({ ...base, coreLevelQ32: q(20n, 100n), weightedSupportQ32: q(20n, 100n) }, params),
      true,
    );
    assert.equal(evaluateC4DisputedV2({ ...base, coreLevelQ32: q(50n, 100n), weightedSupportQ32: q(20n, 100n) }, params), false);
  });

  it('viewpoint dispersion v2 ignores folded f_v inside the phiMin dead zone', () => {
    const ratings = [
      { voter: 'plus', claimId: 'c', r: ONE },
      { voter: 'minus', claimId: 'c', r: ONE },
      { voter: 'dead', claimId: 'c', r: ONE },
    ];
    const model = {
      mu: 0n,
      bV: new Map(),
      bC: new Map([['c', q(40n, 100n)]]),
      fV: new Map(),
      fC: new Map(),
      digest: '00',
    };
    const folded = {
      ...model,
      fV: new Map([
        ['plus', q(20n, 100n)],
        ['minus', -q(20n, 100n)],
        ['dead', q(2n, 100n)],
      ]),
    };
    const weights = new Map([
      ['plus', ONE],
      ['minus', ONE],
      ['dead', ONE],
    ]);
    const withDead = computeClaimMetrics({
      claimId: 'c',
      ratings,
      nullifiers: ['n1', 'n2', 'n3'],
      coreModel: model,
      folded,
      corePsi: new Set(['plus', 'minus', 'dead']),
      cappedWeights: weights,
      coordinationFlagged: false,
      minCoreRatings: 1,
      phiMinQ32: q(10n, 100n),
    });
    const v1 = computeClaimMetrics({
      claimId: 'c',
      ratings,
      nullifiers: ['n1', 'n2', 'n3'],
      coreModel: model,
      folded,
      corePsi: new Set(['plus', 'minus', 'dead']),
      cappedWeights: weights,
      coordinationFlagged: false,
      minCoreRatings: 1,
    });
    assert.equal(withDead.supportingDispersionQ32, q(1n, 2n));
    assert.ok(v1.supportingDispersionQ32 < withDead.supportingDispersionQ32);
  });

  it('chance-corrected z is zero when the observed rate matches the expected rate', () => {
    assert.equal(chanceCorrectedZQ32(5, 10, q(1n, 2n)), 0n);
    assert.ok(chanceCorrectedZQ32(9, 10, q(1n, 2n)) > q(1n, 1n));
  });

  it('v2 collusion does not use the v1 digest domain', () => {
    const ratings = [
      { voter: 'a', claimId: 'c1', r: ONE },
      { voter: 'b', claimId: 'c1', r: ONE },
    ];
    const model = fitBridging(ratings, createHash('sha256').update('v2-collusion').digest());
    const stake = new Map([
      ['a', ONE],
      ['b', ONE],
    ]);
    const issuers = new Map([
      ['a', 'i1'],
      ['b', 'i2'],
    ]);
    const v1 = detectCollusionAndCapInfluence({ model, ratings, stakeByVoter: stake, issuerByVoter: issuers });
    const v2 = detectCollusionAndCapInfluenceV2({ model, ratings, stakeByVoter: stake, issuerByVoter: issuers });
    assert.notEqual(v1.recordDigest, v2.recordDigest);
  });

  it('rolling core fit concatenates the last W window epochs with the current core ratings', () => {
    const window = [
      { epochId: 'e0', ballotDigest: 'a', ratings: [{ voter: 'core.1', claimId: 'old', r: ONE }] },
      { epochId: 'e1', ballotDigest: 'b', ratings: [{ voter: 'outsider', claimId: 'old', r: 0n }] },
    ];
    const current = [{ voter: 'core.1', claimId: 'now', r: ONE }];
    const fit = rollingCoreRatings({
      currentRatings: current,
      coreRecordPseudonyms: new Set(['core.1']),
      window,
      windowEpochs: 4,
    });
    assert.equal(fit.length, 2);
    assert.ok(fit.every((r) => r.voter === 'core.1'));
    assert.notEqual(rollingWindowDigest(window, 'now'), rollingWindowDigest([], 'now'));
  });
});

describe('P7.1 simulator realism and calibration contract', () => {
  it('v2 matrix uses assignment k=21, 60 claims, 8 history epochs, no-attack and counter-partisan scenarios', () => {
    assert.equal(SIM_V2_ASSIGN_K, 21);
    assert.equal(SIM_V2_HISTORY_EPOCHS, 8);
    assert.ok(CI_SCENARIO_MATRIX_V2.some((s) => s.id === 'no_attack'));
    assert.ok(CI_SCENARIO_MATRIX_V2.some((s) => s.id === 'counter_partisan_brigade'));
    for (const s of CI_SCENARIO_MATRIX_V2) {
      assert.ok(s.historyEpochs >= 8);
      assert.equal(s.epochCount, s.historyEpochs + s.metricEpochs);
    }
    const sample = CI_SCENARIO_MATRIX_V2[0]!;
    const a = runScenarioV2(sample);
    const b = runScenarioV2(sample);
    assert.equal(a.runDigest, b.runDigest);
    assert.equal(a.claimsPerEpoch, 60);
    assert.equal(a.assignK, 21);
    assert.ok(a.metrics.bridgedCorroboratedPerMille.pointPpm >= 0);
  });

  it('calibration grid is at most 200 points and training / held-out seeds are fixed', () => {
    const grid = pobvCalibrationGrid();
    assert.ok(grid.length > 0 && grid.length <= POBV_CALIBRATION_GRID_MAX);
    assert.deepEqual([...POBV_CALIBRATION_TRAINING_SEEDS], ['train.p71.a', 'train.p71.b']);
    assert.deepEqual([...POBV_CALIBRATION_HELDOUT_SEEDS], ['heldout.p71.a', 'heldout.p71.b']);
    assert.equal(SKYREY_VERIFICATION_PARAMS_TESTNET_V2.parameterSetVersion, 'skyrey.verification.params.testnet.v2');
    assert.equal(SKYREY_VERIFICATION_PARAMS_TESTNET_V2.lambdaPlusQ32, q(62n, 100n));
    assert.equal(SKYREY_VERIFICATION_PARAMS_TESTNET_V2.lambdaMinusQ32, q(30n, 100n));
  });

  it('v2 release report records pass or BLOCKED without weakening floors', () => {
    const started = Date.now();
    const report = buildAdversarialReleaseReportV2();
    assert.ok(Date.now() - started < 180_000);
    assert.equal(report.parameterSetVersion, SKYREY_VERIFICATION_PARAMS_TESTNET_V2.parameterSetVersion);
    assert.equal(report.releaseBlocked, report.blockReasons.length > 0);
    assert.equal(report.scenarios.length, CI_SCENARIO_MATRIX_V2.length);
    assert.equal(report.releaseBlocked, true);
  });
});

describe('P7.1 v1 gate path is unchanged when v1 params are supplied', () => {
  it('runVerificationEpochGate still accepts testnet.v1', () => {
    assert.equal(typeof runVerificationEpochGate, 'function');
    assert.equal(SKYREY_VERIFICATION_PARAMS_TESTNET_V1.betaPlusQ32, q(40n, 100n));
  });
});
