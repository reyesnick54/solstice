import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';

import {
  assertSplitNeverLeaksCalibrationToEvaluation,
  bootstrapRatePpm,
  buildModelReleaseReport,
  buildP53FixtureCalibrationSetManifest,
  buildP53FixtureGoldSetItems,
  buildP53FixturePredictions,
  calibrationSplitBucket,
  computeModelMetricsStrata,
  GoldSetCalibrationSetPort,
  loadEngineCalibrationItems,
  loadEngineEvaluationItems,
  rebuildModelReleaseReport,
  resolvedGoldLabel,
  type EngineModelPredictionV1,
  type GoldSetItemV1,
} from '../src/claim-engine/measurement/index.ts';

describe('P5.3 claim-engine measurement', () => {
  it('hash split never leaks calibration rows into evaluation', () => {
    const manifest = buildP53FixtureCalibrationSetManifest();
    assertSplitNeverLeaksCalibrationToEvaluation(manifest.splitManifest);
    const calibration = new Set(manifest.splitManifest.calibrationItemIds);
    for (const itemId of manifest.splitManifest.evaluationItemIds) {
      assert.equal(calibration.has(itemId), false);
    }
    for (const item of manifest.items) {
      const bucket = calibrationSplitBucket(item.itemId, manifest.goldSetVersion);
      if (bucket === 'CALIBRATION') {
        assert.ok(calibration.has(item.itemId));
      } else {
        assert.ok(manifest.splitManifest.evaluationItemIds.includes(item.itemId));
      }
    }
  });

  it('CalibrationSetPort serves calibration rows only for fitting', () => {
    const port = new GoldSetCalibrationSetPort();
    const calibration = loadEngineCalibrationItems(port);
    const evaluation = loadEngineEvaluationItems(port);
    const calibrationIds = new Set(calibration.map((row) => row.itemId));
    for (const row of evaluation) {
      assert.equal(calibrationIds.has(row.itemId), false);
    }
    assert.ok(calibration.length > 0);
    assert.ok(evaluation.length > 0);
  });

  it('metrics match hand-computed values on a fixture stratum', () => {
    const items = buildP53FixtureGoldSetItems().filter((row) => row.itemId === 'gold.alpina.budget.fact.en');
    const predictions = new Map<string, EngineModelPredictionV1>([
      [
        'gold.alpina.budget.fact.en',
        Object.freeze({
          itemId: 'gold.alpina.budget.fact.en',
          abstained: false,
          predictedClaimType: 'FACT',
          citationsValid: true,
          confidencePpm: '900000',
          matchedGoldClaimType: true,
        }),
      ],
    ]);
    const strata = computeModelMetricsStrata({
      modelId: 'skyrey.claim_engine.fixture',
      modelVersion: 'hand-check',
      tauConfidencePpm: 800_000n,
      evaluationItems: items,
      predictionsByItemId: predictions,
      bootstrapSeed: 'fixture-hand-check',
    });
    assert.equal(strata.length, 1);
    const row = strata[0]!;
    assert.equal(row.precisionAtTau.pointPpm, 1000);
    assert.equal(row.abstentionRate.pointPpm, 0);
    assert.equal(row.citationFailureRate.pointPpm, 0);
    assert.equal(row.factViewMisclassificationRate.pointPpm, 0);
    assert.equal(resolvedGoldLabel(items[0]!).claimType, 'FACT');
  });

  it('bootstrap intervals are reproducible with the seed', () => {
    const outcomes = Object.freeze([true, false, true, true, false]);
    const left = bootstrapRatePpm({ outcomes, seed: '11773119', iterations: 200 });
    const right = bootstrapRatePpm({ outcomes, seed: '11773119', iterations: 200 });
    assert.deepEqual(left, right);
    assert.ok(left.lowerPpm <= left.pointPpm);
    assert.ok(left.pointPpm <= left.upperPpm);
  });

  it('release below a floor is blocked', () => {
    const manifest = buildP53FixtureCalibrationSetManifest();
    const evaluationItems = loadEngineEvaluationItems(new GoldSetCalibrationSetPort());
    const predictions = buildP53FixturePredictions(
      'skyrey.claim_engine.model.bad.v1',
      evaluationItems,
    );
    const report = buildModelReleaseReport({
      reportId: 'report.bad.v1',
      modelId: 'skyrey.claim_engine.fixture',
      modelVersion: 'skyrey.claim_engine.model.bad.v1',
      calibrationSetId: manifest.calibrationSetId,
      goldSetVersion: manifest.goldSetVersion,
      goldSetDigest: manifest.goldSetDigest,
      splitManifest: manifest.splitManifest,
      evaluationItems,
      predictionsByItemId: predictions,
      generatedAtUtc: asUtcInstant('2026-06-02T00:00:00.000Z') as string,
      tauConfidencePpm: 800_000n,
      floors: Object.freeze({
        precisionAtTauMinPpm: 800,
        abstentionRateMaxPpm: 300,
        citationFailureRateMaxPpm: 100,
        factViewMisclassificationRateMaxPpm: 50,
        minStratumSampleCount: 1,
      }),
      bootstrapSeed: 'fixture-blocked',
    });
    assert.equal(report.releaseBlocked, true);
    assert.ok(report.blockReasons.length > 0);
  });

  it('reports rebuild identically', () => {
    const clock = new FrozenClock(asUtcInstant('2026-06-03T00:00:00.000Z'));
    const vault = new EvidenceVault(clock);
    const manifest = buildP53FixtureCalibrationSetManifest();
    const evaluationItems = loadEngineEvaluationItems(new GoldSetCalibrationSetPort());
    const predictions = buildP53FixturePredictions(
      'skyrey.claim_engine.model.hand.v1',
      evaluationItems,
    );
    const report = buildModelReleaseReport({
      reportId: 'report.hand.v1',
      modelId: 'skyrey.claim_engine.fixture',
      modelVersion: 'skyrey.claim_engine.model.hand.v1',
      calibrationSetId: manifest.calibrationSetId,
      goldSetVersion: manifest.goldSetVersion,
      goldSetDigest: manifest.goldSetDigest,
      splitManifest: manifest.splitManifest,
      evaluationItems,
      predictionsByItemId: predictions,
      generatedAtUtc: clock.now() as string,
      tauConfidencePpm: 800_000n,
      floors: Object.freeze({
        precisionAtTauMinPpm: 500,
        abstentionRateMaxPpm: 500,
        citationFailureRateMaxPpm: 500,
        factViewMisclassificationRateMaxPpm: 500,
        minStratumSampleCount: 1,
      }),
      bootstrapSeed: 'fixture-rebuild',
      vault,
    });
    const recomputed = rebuildModelReleaseReport({
      schemaVersion: report.schemaVersion,
      reportId: report.reportId,
      modelId: report.modelId,
      modelVersion: report.modelVersion,
      calibrationSetId: report.calibrationSetId,
      goldSetVersion: report.goldSetVersion,
      goldSetDigest: report.goldSetDigest,
      splitManifestDigest: report.splitManifestDigest,
      generatedAtUtc: report.generatedAtUtc,
      tauConfidencePpm: report.tauConfidencePpm,
      strata: report.strata,
      releaseBlocked: report.releaseBlocked,
      blockReasons: report.blockReasons,
    });
    assert.equal(recomputed, report.reportDigest);
    assert.ok(report.vaultRecordHash);
  });
});