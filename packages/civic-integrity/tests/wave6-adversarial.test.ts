import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildParameterSetReleaseReport,
  CI_SCENARIO_MATRIX,
  CI_SCENARIO_TIME_BUDGET_MS,
  DetRng,
  ONE,
  qmul,
  runCiScenarioMatrix,
  runScenario,
  weakenedPobvFloorsForTest,
} from '../src/verification/index.ts';
import { digestPobvParameterSet, POBV_DEFAULT_PARAMS_TESTNET_V1 } from '../src/verification/params.ts';

describe('P6.10 adversarial PoBV simulator', () => {
  it('DetRng is reproducible and unbiased below', () => {
    const left = new DetRng('tag', 'seed');
    const right = new DetRng('tag', 'seed');
    for (let i = 0; i < 5; i += 1) {
      assert.equal(left.nextU64(), right.nextU64());
      const drawLeft = left.below(7n);
      const drawRight = right.below(7n);
      assert.equal(drawLeft, drawRight);
      assert.ok(drawLeft < 7n);
    }
    assert.equal(qmul(ONE, ONE), ONE);
  });

  it('each scenario report digest is seed-stable', () => {
    for (const def of CI_SCENARIO_MATRIX) {
      const a = runScenario(def);
      const b = runScenario(def);
      assert.equal(a.reportDigest, b.reportDigest);
    }
  });

  it('runs the scenario matrix within the documented CI time budget', () => {
    const start = Date.now();
    const summaries = runCiScenarioMatrix();
    const elapsed = Date.now() - start;
    assert.ok(summaries.length === CI_SCENARIO_MATRIX.length);
    assert.ok(elapsed < CI_SCENARIO_TIME_BUDGET_MS, `matrix took ${elapsed}ms`);
  });

  it('blocks a deliberately weakened parameter-set floor configuration', () => {
    const row = runScenario(CI_SCENARIO_MATRIX[0]!).scenarioRow;
    const poisoned = Object.freeze({
      ...row,
      metrics: Object.freeze({
        ...row.metrics,
        honestFalseFlagPpm: Object.freeze({
          lowerPpm: 50,
          pointPpm: 50,
          upperPpm: 50,
          bootstrapSeed: 'poisoned',
          bootstrapIterations: 1,
        }),
      }),
    });
    const report = buildParameterSetReleaseReport({
      reportId: 'pobv.adversarial.weakened',
      params: POBV_DEFAULT_PARAMS_TESTNET_V1,
      scenarioRows: Object.freeze([poisoned]),
      floors: weakenedPobvFloorsForTest(),
    });
    assert.equal(report.releaseBlocked, true);
    assert.ok(report.blockReasons.length > 0);
  });

  it('ships a release report digest bound to the parameter set', () => {
    const summaries = runCiScenarioMatrix();
    const report = buildParameterSetReleaseReport({
      reportId: 'pobv.adversarial.testnet.v1',
      params: POBV_DEFAULT_PARAMS_TESTNET_V1,
      scenarioRows: summaries.map((s) => s.scenarioRow),
      floors: Object.freeze({
        maxFalseCorroborationBrigade10Ppm: 1000,
        maxFalseCorroborationBrigade20Ppm: 1000,
        maxHonestFalseFlagPpm: 1000,
        maxAttackerEmissionOverHonestWorkPpmAtBrigade30: 1000,
      }),
    });
    assert.equal(report.parameterSetDigest, digestPobvParameterSet(POBV_DEFAULT_PARAMS_TESTNET_V1));
    assert.ok(report.reportDigest.length === 64);
  });
});