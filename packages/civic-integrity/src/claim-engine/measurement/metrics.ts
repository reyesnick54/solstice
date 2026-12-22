import type { GoldSetItemV1 } from './types.ts';
import type { CivicEngineClaimType, EngineModelPredictionV1, ModelMetricsStratumV1 } from './types.ts';
import { resolvedGoldLabel } from './gold-set.ts';
import { bootstrapRatePpm } from './bootstrap.ts';

export type MetricsStratumKey = `${string}\t${string}\t${string}\t${string}`;

export function metricsStratumKey(input: {
  readonly modelVersion: string;
  readonly claimType: CivicEngineClaimType;
  readonly language: string;
  readonly region: string;
}): MetricsStratumKey {
  return `${input.modelVersion}\t${input.claimType}\t${input.language}\t${input.region}`;
}

export function computeModelMetricsStrata(input: {
  readonly modelId: string;
  readonly modelVersion: string;
  readonly tauConfidencePpm: bigint;
  readonly evaluationItems: readonly GoldSetItemV1[];
  readonly predictionsByItemId: ReadonlyMap<string, EngineModelPredictionV1>;
  readonly bootstrapSeed: string;
}): readonly ModelMetricsStratumV1[] {
  type Acc = {
    precisionAtTau: boolean[];
    abstention: boolean[];
    citationFailure: boolean[];
    factViewMisclass: boolean[];
  };
  const buckets = new Map<MetricsStratumKey, Acc>();

  for (const item of input.evaluationItems) {
    const gold = resolvedGoldLabel(item);
    const prediction = input.predictionsByItemId.get(item.itemId);
    if (!prediction) {
      throw new Error(`missing prediction for gold item ${item.itemId}`);
    }
    const key = metricsStratumKey({
      modelVersion: input.modelVersion,
      claimType: gold.claimType,
      language: item.language,
      region: item.region,
    });
    const acc = buckets.get(key) ?? {
      precisionAtTau: [],
      abstention: [],
      citationFailure: [],
      factViewMisclass: [],
    };
    const confidence = BigInt(prediction.confidencePpm);
    const atTau = !prediction.abstained && confidence >= input.tauConfidencePpm;
    const precisionHit =
      atTau && prediction.predictedClaimType === gold.claimType && prediction.matchedGoldClaimType;
    acc.precisionAtTau.push(precisionHit);
    acc.abstention.push(prediction.abstained);
    acc.citationFailure.push(!prediction.citationsValid);
    const factViewError =
      !prediction.abstained &&
      ((gold.claimType === 'FACT' && prediction.predictedClaimType === 'VIEW') ||
        (gold.claimType === 'VIEW' && prediction.predictedClaimType === 'FACT'));
    acc.factViewMisclass.push(factViewError);
    buckets.set(key, acc);
  }

  const strata: ModelMetricsStratumV1[] = [];
  for (const [key, acc] of buckets.entries()) {
    const parts = key.split('\t');
    const claimType = parts[1] as CivicEngineClaimType;
    const language = parts[2];
    const region = parts[3];
    if (!claimType || !language || !region) {
      throw new Error(`invalid metrics stratum key ${key}`);
    }
    const bootstrapSeed = `${input.bootstrapSeed}:${key}`;
    strata.push(
      Object.freeze({
        schemaVersion: 'cip.model_metrics_stratum.v1',
        modelId: input.modelId,
        modelVersion: input.modelVersion,
        claimType,
        language,
        region,
        sampleCount: acc.precisionAtTau.length,
        precisionAtTau: bootstrapRatePpm({
          outcomes: acc.precisionAtTau,
          seed: `${bootstrapSeed}:precisionAtTau`,
        }),
        abstentionRate: bootstrapRatePpm({
          outcomes: acc.abstention,
          seed: `${bootstrapSeed}:abstention`,
        }),
        citationFailureRate: bootstrapRatePpm({
          outcomes: acc.citationFailure,
          seed: `${bootstrapSeed}:citation`,
        }),
        factViewMisclassificationRate: bootstrapRatePpm({
          outcomes: acc.factViewMisclass,
          seed: `${bootstrapSeed}:factView`,
        }),
      }),
    );
  }
  strata.sort((left, right) =>
    `${left.claimType}:${left.language}:${left.region}`.localeCompare(
      `${right.claimType}:${right.language}:${right.region}`,
    ),
  );
  return Object.freeze(strata);
}