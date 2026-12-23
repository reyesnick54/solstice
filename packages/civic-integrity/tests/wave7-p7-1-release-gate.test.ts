import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
} from '../src/verification/params.ts';
<<<<<<< HEAD
import {
  buildAdversarialReleaseReport,
  evaluateAdversarialFloors,
  runScenario,
} from '../src/verification/simulator/index.ts';
=======
import { buildAdversarialReleaseReport, CI_SCENARIO_MATRIX, runScenario } from '../src/verification/simulator/index.ts';
>>>>>>> 75e32f0fe (Align P7.1 release-gate test with realistic v2 simulator matrix)
import { CI_SCENARIO_MATRIX_V2 } from '../src/verification/simulator/scenarios.ts';

describe('P7.1 Wave 6 adversarial release-gate fix', () => {
  it('keeps skyrey.verification.params.testnet.v1 blocked (replay unchanged)', () => {
    const v1 = buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V1);
    assert.equal(v1.releaseBlocked, true);
  });

<<<<<<< HEAD
  it('brigade_10 on the v2 matrix passes release floors under testnet.v2', () => {
    const def = CI_SCENARIO_MATRIX_V2.find((s) => s.id === 'brigade_10');
    assert.ok(def);
    const v2 = runScenario(def!, SKYREY_VERIFICATION_PARAMS_TESTNET_V2);
    const reasons = evaluateAdversarialFloors([v2]);
    assert.deepEqual(reasons, []);
=======
  it('improves bridged liveness on brigade_10 under testnet.v2', () => {
    const legacy = runScenario(CI_SCENARIO_MATRIX[1]!, SKYREY_VERIFICATION_PARAMS_TESTNET_V1);
    const v2 = runScenario(CI_SCENARIO_MATRIX_V2[2]!, SKYREY_VERIFICATION_PARAMS_TESTNET_V2);
    assert.equal(legacy.metrics.bridgedCorroboratedPerMille.pointPpm, 0);
    assert.ok(v2.metrics.bridgedCorroboratedPerMille.pointPpm >= 500);
    assert.ok(v2.metrics.bridgedCorroboratedPerMille.pointPpm > legacy.metrics.bridgedCorroboratedPerMille.pointPpm);
>>>>>>> 75e32f0fe (Align P7.1 release-gate test with realistic v2 simulator matrix)
  });
});