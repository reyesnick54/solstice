import type { EvidenceVault } from '@solstice/evidence';

import { civicRecordDigest } from '../../codec/hash.ts';
import type {
  CalibrationSplitManifestV1,
  GoldSetItemV1,
  ModelReleaseMetricFloorsV1,
  ModelReleaseReportV1,
} from './types.ts';
import { computeModelMetricsStrata } from './metrics.ts';
import type { EngineModelPredictionV1 } from './types.ts';

export const MODEL_RELEASE_REPORT_KIND = 'sunrey.civic_integrity.model_release_report.v1' as const;

export function digestModelReleaseReport(
  report: Omit<ModelReleaseReportV1, 'reportDigest' | 'vaultRecordHash'>,
): string {
  return civicRecordDigest('sunrey/civic/model_release_report/v1', {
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
}

export function evaluateReleaseFloors(input: {
  readonly floors: ModelReleaseMetricFloorsV1;
  readonly strata: readonly import('./types.ts').ModelMetricsStratumV1[];
}): readonly string[] {
  const blockReasons: string[] = [];
  for (const stratum of input.strata) {
    if (stratum.sampleCount < input.floors.minStratumSampleCount) {
      blockReasons.push(
        `stratum ${stratum.claimType}/${stratum.language}/${stratum.region} below min sample count (${stratum.sampleCount} < ${input.floors.minStratumSampleCount})`,
      );
    }
    if (stratum.precisionAtTau.pointPpm < input.floors.precisionAtTauMinPpm) {
      blockReasons.push(
        `stratum ${stratum.claimType}/${stratum.language}/${stratum.region} precision@${stratum.precisionAtTau.pointPpm}ppm below floor ${input.floors.precisionAtTauMinPpm}ppm`,
      );
    }
    if (stratum.abstentionRate.pointPpm > input.floors.abstentionRateMaxPpm) {
      blockReasons.push(
        `stratum ${stratum.claimType}/${stratum.language}/${stratum.region} abstention ${stratum.abstentionRate.pointPpm}ppm above ceiling ${input.floors.abstentionRateMaxPpm}ppm`,
      );
    }
    if (stratum.citationFailureRate.pointPpm > input.floors.citationFailureRateMaxPpm) {
      blockReasons.push(
        `stratum ${stratum.claimType}/${stratum.language}/${stratum.region} citation failure ${stratum.citationFailureRate.pointPpm}ppm above ceiling ${input.floors.citationFailureRateMaxPpm}ppm`,
      );
    }
    if (stratum.factViewMisclassificationRate.pointPpm > input.floors.factViewMisclassificationRateMaxPpm) {
      blockReasons.push(
        `stratum ${stratum.claimType}/${stratum.language}/${stratum.region} fact/view error ${stratum.factViewMisclassificationRate.pointPpm}ppm above ceiling ${input.floors.factViewMisclassificationRateMaxPpm}ppm`,
      );
    }
  }
  return Object.freeze(blockReasons);
}

export function buildModelReleaseReport(input: {
  readonly reportId: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly calibrationSetId: string;
  readonly goldSetVersion: string;
  readonly goldSetDigest: string;
  readonly splitManifest: CalibrationSplitManifestV1;
  readonly evaluationItems: readonly GoldSetItemV1[];
  readonly predictionsByItemId: ReadonlyMap<string, EngineModelPredictionV1>;
  readonly generatedAtUtc: string;
  readonly tauConfidencePpm: bigint;
  readonly floors: ModelReleaseMetricFloorsV1;
  readonly bootstrapSeed: string;
  readonly vault?: EvidenceVault;
}): ModelReleaseReportV1 {
  const strata = computeModelMetricsStrata({
    modelId: input.modelId,
    modelVersion: input.modelVersion,
    tauConfidencePpm: input.tauConfidencePpm,
    evaluationItems: input.evaluationItems,
    predictionsByItemId: input.predictionsByItemId,
    bootstrapSeed: input.bootstrapSeed,
  });
  const blockReasons = evaluateReleaseFloors({ floors: input.floors, strata });
  const base = {
    schemaVersion: 'cip.model_release_report.v1' as const,
    reportId: input.reportId,
    modelId: input.modelId,
    modelVersion: input.modelVersion,
    calibrationSetId: input.calibrationSetId,
    goldSetVersion: input.goldSetVersion,
    goldSetDigest: input.goldSetDigest,
    splitManifestDigest: input.splitManifest.manifestDigest,
    generatedAtUtc: input.generatedAtUtc,
    tauConfidencePpm: input.tauConfidencePpm.toString(),
    strata,
    releaseBlocked: blockReasons.length > 0,
    blockReasons,
  };
  const reportDigest = digestModelReleaseReport(base);
  let vaultRecordHash: string | null = null;
  if (input.vault) {
    const sealed = input.vault.seal(MODEL_RELEASE_REPORT_KIND, {
      ...base,
      reportDigest,
    });
    vaultRecordHash = sealed.recordSha256;
  }
  return Object.freeze({
    ...base,
    reportDigest,
    vaultRecordHash,
  });
}

export function rebuildModelReleaseReport(
  sealedPayload: Omit<ModelReleaseReportV1, 'reportDigest' | 'vaultRecordHash'>,
): string {
  return digestModelReleaseReport(sealedPayload);
}