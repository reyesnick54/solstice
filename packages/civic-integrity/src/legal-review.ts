/** Legal / regulatory confidence for CIP artifacts (repository-wide: never CONFIRMED_BY_COUNSEL here). */
export const CIP_LEGAL_REVIEW_STATES = ['RESEARCH_REQUIRED'] as const;

export type CipLegalReviewState = (typeof CIP_LEGAL_REVIEW_STATES)[number];

export type CipLegalReviewEnvelope = Readonly<{
  legalReviewState: CipLegalReviewState;
}>;

export const DEFAULT_CIP_LEGAL_REVIEW: CipLegalReviewEnvelope = Object.freeze({
  legalReviewState: 'RESEARCH_REQUIRED',
});

export function defaultCipLegalReview(): CipLegalReviewEnvelope {
  return DEFAULT_CIP_LEGAL_REVIEW;
}