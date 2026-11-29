import { objectCommitmentId } from '@solstice/sff-shared-foundations';

import type { NegotiationDecisionEvidence, ScoredCommercialOffer } from './types.ts';

export function recordNegotiationDecisionEvidence(input: {
  readonly sessionId: string;
  readonly modelVersion: string;
  readonly policyVersion: string;
  readonly selected: ScoredCommercialOffer | null;
  readonly strategyId: NegotiationDecisionEvidence['strategyId'];
  readonly inputs: Record<string, unknown>;
  readonly decisionAt: string;
}): NegotiationDecisionEvidence {
  const inputCommitmentId = objectCommitmentId('SFF_PROOF_OF_ECONOMIC_INTENT_V1', input.inputs);
  return Object.freeze({
    sessionId: input.sessionId,
    modelVersion: input.modelVersion,
    policyVersion: input.policyVersion,
    selectedOfferQuoteId: input.selected?.quote.quoteId ?? null,
    strategyId: input.strategyId,
    inputCommitmentId,
    decisionAt: input.decisionAt,
  });
}

export function replayNegotiationDecision(evidence: NegotiationDecisionEvidence): string {
  return objectCommitmentId('SFF_CORRELATION_BUNDLE_V1', {
    sessionId: evidence.sessionId,
    selectedOfferQuoteId: evidence.selectedOfferQuoteId,
    strategyId: evidence.strategyId,
    inputCommitmentId: evidence.inputCommitmentId,
    modelVersion: evidence.modelVersion,
    policyVersion: evidence.policyVersion,
  });
}