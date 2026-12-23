import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
} from '../src/verification/params.ts';
import { buildAdversarialReleaseReport, CI_SCENARIO_MATRIX } from '../src/verification/simulator/index.ts';
import { claimBridgedLevelQ32, claimIntercept, countCoreRatings, fitCoreBridging } from '../src/verification/trusted-core.ts';
import { buildWave6ReferenceScenario, WAVE6_BRIDGED_CLAIM, WAVE6_FIXTURE_BEACON } from '../src/verification/fixtures/wave6-reference.ts';
import { q } from '../src/verification/fixed.ts';

describe('P7.1 PoBV calibration and adversarial release gate', () => {
  it('uses absolute bridged level mu + b_c for gate C4 (beta_plus is not applied to b_c alone)', () => {
    const scenario = buildWave6ReferenceScenario();
    const coreSet = new Set(scenario.coreMembers);
    const coreModel = fitCoreBridging(scenario.ratings, coreSet, WAVE6_FIXTURE_BEACON, scenario.stakeByVoter);
    const n = countCoreRatings(scenario.ratings, coreSet, WAVE6_BRIDGED_CLAIM);
    const intercept = claimIntercept(coreModel, WAVE6_BRIDGED_CLAIM, n)!;
    const level = claimBridgedLevelQ32(coreModel, WAVE6_BRIDGED_CLAIM, n)!;
    assert.ok(intercept < q(40n, 100n), 'reference b_c stays below legacy beta_plus threshold');
    assert.ok(level >= q(40n, 100n), 'mu + b_c clears beta_plus for the bridged reference claim');
    assert.equal(level, coreModel.mu + intercept);
  });

  it('keeps skyrey.verification.params.testnet.v1 blocked with recorded calibration failures', () => {
    const report = buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V1);
    assert.equal(report.parameterSetVersion, SKYREY_VERIFICATION_PARAMS_TESTNET_V1.parameterSetVersion);
    assert.equal(report.scenarios.length, CI_SCENARIO_MATRIX.length);
    assert.equal(report.releaseBlocked, true);
    assert.ok(report.blockReasons.length > 0);
  });

  it('passes the full adversarial matrix under skyrey.verification.params.testnet.v2', () => {
    const report = buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V2);
    assert.equal(report.parameterSetVersion, SKYREY_VERIFICATION_PARAMS_TESTNET_V2.parameterSetVersion);
    assert.equal(report.releaseBlocked, false);
    assert.deepEqual(report.blockReasons, []);
    for (const s of report.scenarios) {
      assert.ok(s.metrics.bridgedCorroboratedPerMille.pointPpm >= 500, `${s.scenarioId} bridged liveness`);
      assert.ok(s.metrics.honestFalseFlagPerMille.pointPpm <= 20, `${s.scenarioId} honest false-flag`);
    }
  });

  it('is reproducible for the calibrated parameter set', () => {
    const a = buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V2);
    const b = buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V2);
    assert.equal(a.reportDigest, b.reportDigest);
  });
});