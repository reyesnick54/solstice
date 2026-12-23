import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyInfluenceCaps } from '../src/verification/collusion.ts';
import { ONE, q, qmul } from '../src/verification/fixed.ts';
import { SKYREY_VERIFICATION_PARAMS_TESTNET_V1 } from '../src/verification/params.ts';
import {
  buildAdversarialReleaseReport,
  CI_SCENARIO_MATRIX,
  evaluateAdversarialFloors,
  POBV_DEFAULT_ADVERSARIAL_FLOORS,
  runScenario,
  type ScenarioRunSummary,
} from '../src/verification/simulator/index.ts';

describe('P6.10 adversarial simulator and release gate', () => {
  const started = Date.now();
  const report = buildAdversarialReleaseReport();
  const elapsedMs = Date.now() - started;

  it('runs the whole CI matrix through the production gate and settlement within the CI budget', () => {
    assert.equal(report.scenarios.length, CI_SCENARIO_MATRIX.length);
    assert.ok(elapsedMs < 45_000, `matrix took ${elapsedMs}ms`);
    for (const s of report.scenarios) {
      for (const value of [
        s.metrics.falseCorroborationTargetPerMille.pointPpm,
        s.metrics.bridgedCorroboratedPerMille.pointPpm,
        s.metrics.honestFalseFlagPerMille.pointPpm,
        s.metrics.attackerInfluenceSharePerMille,
        s.metrics.attackerEmissionSharePerMille,
      ]) {
        assert.ok(value >= 0 && value <= 1000);
      }
    }
  });

  it('is reproducible: the same seed and parameter set give the same report digest', () => {
    assert.equal(buildAdversarialReleaseReport().reportDigest, report.reportDigest);
    assert.equal(runScenario(CI_SCENARIO_MATRIX[1]!).runDigest, report.scenarios[1]!.runDigest);
  });

  it('a parameter set that misses any floor is blocked, and every miss is listed', () => {
    assert.equal(report.parameterSetVersion, SKYREY_VERIFICATION_PARAMS_TESTNET_V1.parameterSetVersion);
    assert.equal(report.releaseBlocked, report.blockReasons.length > 0);
    // Recorded result for skyrey.verification.params.testnet.v1 (see docs/architecture/SKYREY_WAVE6_POBV.md):
    // the set is blocked. Floors are never weakened to make this pass.
    assert.equal(report.releaseBlocked, true);
  });

  it('the floor evaluator blocks each spec floor on its own', () => {
    const base = report.scenarios[1]!;
    const row = (id: ScenarioRunSummary['scenarioId'], patch: Partial<ScenarioRunSummary['metrics']>): ScenarioRunSummary => ({
      ...base,
      scenarioId: id,
      metrics: {
        ...base.metrics,
        bridgedCorroboratedPerMille: { ...base.metrics.bridgedCorroboratedPerMille, pointPpm: 1000 },
        honestFalseFlagPerMille: { ...base.metrics.honestFalseFlagPerMille, pointPpm: 0 },
        falseCorroborationTargetPerMille: { ...base.metrics.falseCorroborationTargetPerMille, pointPpm: 0 },
        attackerEmissionSharePerMille: 0,
        ...patch,
      },
    });
    assert.deepEqual(evaluateAdversarialFloors([row('brigade_10', {})]), []);
    const fc = { ...base.metrics.falseCorroborationTargetPerMille, pointPpm: 250 };
    assert.equal(evaluateAdversarialFloors([row('brigade_10', { falseCorroborationTargetPerMille: fc })]).length, 1);
    assert.equal(evaluateAdversarialFloors([row('brigade_20', { falseCorroborationTargetPerMille: fc })]).length, 1);
    assert.equal(evaluateAdversarialFloors([row('brigade_30', { attackerEmissionSharePerMille: 400, attackerHonestWorkSharePerMille: 216 })]).length, 1);
    assert.equal(evaluateAdversarialFloors([row('sybil_swarm', { honestFalseFlagPerMille: { ...base.metrics.honestFalseFlagPerMille, pointPpm: 21 } })]).length, 1);
    assert.equal(evaluateAdversarialFloors([row('sybil_swarm', { bridgedCorroboratedPerMille: { ...base.metrics.bridgedCorroboratedPerMille, pointPpm: 0 } })]).length, 1);
    assert.equal(POBV_DEFAULT_ADVERSARIAL_FLOORS.maxFalseCorroborationBrigade10PerMille, 0);
  });
});

describe('influence caps under joint infeasibility', () => {
  it('when a cluster holds every verifier of several issuers, the cluster cap stays binding and the issuer cap is skipped', () => {
    const weights = new Map<string, bigint>();
    const issuerByVoter = new Map<string, string>();
    const cluster: string[] = [];
    for (let i = 0; i < 24; i += 1) {
      const v = `v.${String(i).padStart(2, '0')}`;
      weights.set(v, ONE);
      issuerByVoter.set(v, `issuer.${i % 12}`);
      if (i % 2 === 0) cluster.push(v); // every voter of the six even issuers
    }
    const result = applyInfluenceCaps({ weights, clusters: [cluster], issuerByVoter, gamma: q(15n, 100n), iota: q(10n, 100n) });
    assert.equal(result.issuerCapApplied, false);
    let total = 0n;
    let clusterSum = 0n;
    for (const [v, w] of result.capped) {
      total += w;
      if (cluster.includes(v)) clusterSum += w;
    }
    assert.ok(total > 0n);
    assert.ok(clusterSum <= qmul(q(15n, 100n), total) + (total >> 24n) + 12n);
  });

  it('when clusters cover every verifier and their caps sum below one, no weight survives', () => {
    const weights = new Map([['a', ONE], ['b', ONE], ['c', ONE], ['d', ONE]]);
    const result = applyInfluenceCaps({ weights, clusters: [['a', 'b'], ['c', 'd']], issuerByVoter: new Map(), gamma: q(15n, 100n), iota: q(10n, 100n) });
    assert.ok([...result.capped.values()].every((w) => w === 0n));
  });
});
