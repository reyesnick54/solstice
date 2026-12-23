import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
} from '../src/verification/params.ts';
import {
  buildAdversarialReleaseReport,
  CI_SCENARIO_MATRIX,
  evaluateAdversarialFloors,
  runScenario,
} from '../src/verification/simulator/index.ts';
import { WAVE7_RELEASE_COLLUSION_PARAMS } from '../src/verification/collusion.ts';

describe('P7.1 Wave 6 adversarial release-gate fix', () => {
  it('keeps skyrey.verification.params.testnet.v1 blocked (replay unchanged)', () => {
    const v1 = buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V1);
    assert.equal(v1.releaseBlocked, true);
  });

  it('improves bridged liveness on brigade_10 under testnet.v2', () => {
    const v1 = runScenario(CI_SCENARIO_MATRIX[1]!, SKYREY_VERIFICATION_PARAMS_TESTNET_V1);
    const v2 = runScenario(CI_SCENARIO_MATRIX[1]!, SKYREY_VERIFICATION_PARAMS_TESTNET_V2, WAVE7_RELEASE_COLLUSION_PARAMS);
    assert.ok(v2.metrics.bridgedCorroboratedPerMille.pointPpm > v1.metrics.bridgedCorroboratedPerMille.pointPpm);
    assert.equal(v2.metrics.bridgedCorroboratedPerMille.pointPpm, 1000);
    assert.equal(v2.metrics.honestFalseFlagPerMille.pointPpm, 0);
    const reasons = evaluateAdversarialFloors([v2]);
    assert.deepEqual(reasons, []);
  });
});