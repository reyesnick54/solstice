/** Claim-engine measurement types (P5.3 — L2 evaluation, score-blind). */

export const CIVIC_ENGINE_CLAIM_TYPES = ['FACT', 'VIEW', 'COMMITMENT', 'OBLIGATION'] as const;
export type CivicEngineClaimType = (typeof CIVIC_ENGINE_CLAIM_TYPES)[number];

export type CivicEngineAssertion = Readonly<Record<string, string>>;

export type GoldSetByteSpanRef = Readonly<{
  readonly offset: string;
  readonly length: string;
  readonly contentSha256: string;
}>;

export type GoldSetCuratorLabel = Readonly<{
  readonly curatorId: string;
  readonly claimType: CivicEngineClaimType;
  readonly assertion: CivicEngineAssertion;
}>;

export type GoldSetItemV1 = Readonly<{
  readonly schemaVersion: 'cip.gold_set_item.v1';
  readonly itemId: string;
  readonly goldSetVersion: string;
  readonly snapshotDigest: string;
  readonly span: GoldSetByteSpanRef;
  readonly language: string;
  readonly region: string;
  readonly curatorALabel: GoldSetCuratorLabel;
  readonly curatorBLabel: GoldSetCuratorLabel;
  readonly adjudicatedLabel: GoldSetCuratorLabel | null;
  readonly itemDigest: string;
}>;

export type GoldSetReleaseV1 = Readonly<{
  readonly schemaVersion: 'cip.gold_set_release.v1';
  readonly goldSetVersion: string;
  readonly goldSetDigest: string;
  readonly itemCount: number;
  readonly releasedAtUtc: string;
  readonly anchorPurpose: string;
  readonly vaultRecordHash: string | null;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
}>;

export const CALIBRATION_SPLIT_DOMAIN = 'sunrey/civic/calibration_eval_split/v1' as const;
export const CALIBRATION_BUCKET_FRACTION_PPM = 300_000n; // 30% calibration, fixed forever for a gold set version

export type CalibrationSplitBucket = 'CALIBRATION' | 'EVALUATION';

export type CalibrationSplitManifestV1 = Readonly<{
  readonly schemaVersion: 'cip.calibration_split_manifest.v1';
  readonly goldSetVersion: string;
  readonly goldSetDigest: string;
  readonly splitDomain: typeof CALIBRATION_SPLIT_DOMAIN;
  readonly calibrationFractionPpm: string;
  readonly calibrationItemIds: readonly string[];
  readonly evaluationItemIds: readonly string[];
  readonly manifestDigest: string;
}>;

/** Integer rate in parts per thousand (0–1000). */
export type PerMilleRate = number;

export type BootstrapIntervalPpm = Readonly<{
  readonly lowerPpm: PerMilleRate;
  readonly pointPpm: PerMilleRate;
  readonly upperPpm: PerMilleRate;
  readonly bootstrapSeed: string;
  readonly bootstrapIterations: number;
}>;

export type ModelMetricsStratumV1 = Readonly<{
  readonly schemaVersion: 'cip.model_metrics_stratum.v1';
  readonly modelId: string;
  readonly modelVersion: string;
  readonly claimType: CivicEngineClaimType;
  readonly language: string;
  readonly region: string;
  readonly sampleCount: number;
  readonly precisionAtTau: BootstrapIntervalPpm;
  readonly abstentionRate: BootstrapIntervalPpm;
  readonly citationFailureRate: BootstrapIntervalPpm;
  readonly factViewMisclassificationRate: BootstrapIntervalPpm;
}>;

export type ModelReleaseMetricFloorsV1 = Readonly<{
  readonly precisionAtTauMinPpm: PerMilleRate;
  readonly abstentionRateMaxPpm: PerMilleRate;
  readonly citationFailureRateMaxPpm: PerMilleRate;
  readonly factViewMisclassificationRateMaxPpm: PerMilleRate;
  readonly minStratumSampleCount: number;
}>;

export type ModelReleaseReportV1 = Readonly<{
  readonly schemaVersion: 'cip.model_release_report.v1';
  readonly reportId: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly calibrationSetId: string;
  readonly goldSetVersion: string;
  readonly goldSetDigest: string;
  readonly splitManifestDigest: string;
  readonly generatedAtUtc: string;
  readonly tauConfidencePpm: string;
  readonly strata: readonly ModelMetricsStratumV1[];
  readonly releaseBlocked: boolean;
  readonly blockReasons: readonly string[];
  readonly reportDigest: string;
  readonly vaultRecordHash: string | null;
}>;

export type EngineModelPredictionV1 = Readonly<{
  readonly itemId: string;
  readonly abstained: boolean;
  readonly predictedClaimType: CivicEngineClaimType;
  readonly citationsValid: boolean;
  readonly confidencePpm: string;
  readonly matchedGoldClaimType: boolean;
}>;