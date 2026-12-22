import { resolvedGoldLabel } from './gold-set.ts';
import type { CivicEngineClaimType, EngineModelPredictionV1, GoldSetItemV1 } from './types.ts';

/** Deterministic fixture predictions for simulation-only release measurement. */
export function buildP53FixturePredictions(
  modelVersion: string,
  evaluationItems: readonly GoldSetItemV1[],
): ReadonlyMap<string, EngineModelPredictionV1> {
  const out = new Map<string, EngineModelPredictionV1>();
  for (const item of evaluationItems) {
    const goldType = resolvedGoldLabel(item).claimType;
    if (modelVersion === 'skyrey.claim_engine.model.bad.v1') {
      const predicted: CivicEngineClaimType =
        goldType === 'FACT' || goldType === 'COMMITMENT' ? 'VIEW' : goldType;
      out.set(
        item.itemId,
        prediction(
          item.itemId,
          goldType === 'OBLIGATION',
          predicted,
          goldType !== 'COMMITMENT',
          goldType === 'OBLIGATION' ? '0' : '950000',
          predicted === goldType,
        ),
      );
      continue;
    }
    if (modelVersion === 'skyrey.claim_engine.model.hand.v1') {
      out.set(
        item.itemId,
        prediction(item.itemId, false, goldType, true, '900000', true),
      );
      continue;
    }
    throw new Error(`unknown fixture model version ${modelVersion}`);
  }
  return out;
}

function prediction(
  itemId: string,
  abstained: boolean,
  predictedClaimType: EngineModelPredictionV1['predictedClaimType'],
  citationsValid: boolean,
  confidencePpm: string,
  matchedGoldClaimType: boolean,
): EngineModelPredictionV1 {
  return Object.freeze({
    itemId,
    abstained,
    predictedClaimType,
    citationsValid,
    confidencePpm,
    matchedGoldClaimType,
  });
}