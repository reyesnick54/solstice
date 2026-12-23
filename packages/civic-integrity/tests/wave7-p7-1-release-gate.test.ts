import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
} from '../src/verification/params.ts';
import {
  buildAdversarialReleaseReport,
  CI_SCENARIO_MATRIX,
  evaluateAdversarialFloorsV2,
  runScenario,
  runScenarioV2,
} from '../src/verification/simulator/index.ts';
import { CI_SCENARIO_MATRIX_V2 } from '../src/verification/simulator/scenarios-v2.ts';

describe('P7.1 Wave 6 adversarial release-gate fix', () => {
  it('keeps skyrey.verification.params.testnet.v1 blocked (replay unchanged)', () => {
    const v1 = buildAdversarialReleaseReport(SKYREY_VERIFICATION_PARAMS_TESTNET_V1);
    assert.equal(v1.releaseBlocked, true);
  });

  it('improves bridged liveness on brigade_10 under testnet.v2', () => {
    const v1Def = CI_SCENARIO_MATRIX.find((s) => s.id === 'brigade_10')!;
    const v2Def = CI_SCENARIO_MATRIX_V2.find((s) => s.id === 'brigade_10')!;
    const v1 = runScenario(v1Def, SKYREY_VERIFICATION_PARAMS_TESTNET_V1);
    const v2 = runScenarioV2(v2Def, SKYREY_VERIFICATION_PARAMS_TESTNET_V2);
    assert.ok(v2.metrics.bridgedCorroboratedPerMille.pointPpm > v1.metrics.bridgedCorroboratedPerMille.pointPpm);
    assert.ok(v2.metrics.bridgedCorroboratedPerMille.pointPpm >= 500);
    assert.ok(v2.metrics.honestFalseFlagPerMille.pointPpm <= 20);
    const reasons = evaluateAdversarialFloorsV2([v2]);
    assert.ok(reasons.every((r) => !r.startsWith('brigade_10: only')));
  });
});