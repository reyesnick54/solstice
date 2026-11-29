import type { UtcInstant } from '@solstice/domain';
import type { InstitutionalFinancialRecommendation } from './types.ts';

export type MaterialRecommendationEvidenceRecord = {
  readonly recordId: string;
  readonly recommendationId: string;
  readonly institutionId: string;
  readonly sealedAt: UtcInstant;
  readonly contentHash: string;
  readonly retentionUntil: UtcInstant;
  readonly evidenceRefs: readonly string[];
  readonly intentCandidateId: string | null;
};

function simpleHash(parts: readonly string[]): string {
  let h = 0;
  for (const p of parts) {
    for (let i = 0; i < p.length; i += 1) {
      h = (h * 31 + p.charCodeAt(i)) >>> 0;
    }
  }
  return `evret:${h.toString(16)}`;
}

export function sealMaterialRecommendationEvidence(input: {
  readonly recommendation: InstitutionalFinancialRecommendation;
  readonly at: UtcInstant;
  readonly retentionDays: number;
}): MaterialRecommendationEvidenceRecord {
  const until = new Date(Date.parse(input.at) + input.retentionDays * 86_400_000).toISOString() as UtcInstant;
  const parts = [
    input.recommendation.recommendationId,
    input.recommendation.institutionId,
    input.recommendation.proposedAction,
    String(input.recommendation.financialAmountMinor),
    input.recommendation.currency,
  ];
  return Object.freeze({
    recordId: `mre:${input.recommendation.recommendationId}`,
    recommendationId: input.recommendation.recommendationId,
    institutionId: input.recommendation.institutionId,
    sealedAt: input.at,
    contentHash: simpleHash(parts),
    retentionUntil: until,
    evidenceRefs: Object.freeze([...input.recommendation.supportingEvidence.sourceFinancialRefs]),
    intentCandidateId: input.recommendation.intentCandidate?.id ?? null,
  });
}