import { asUtcInstant } from '@solstice/domain';
import { asIntentId, type ActionIntent } from '@solstice/permissions';

import { validateCanonicalEconomicTerms } from './economic-terms.ts';
import { verifyProofOfEconomicIntent } from './verification.ts';
import type { CanonicalEconomicTerms, PeiSigningCredential, PeiVerificationContext, ProofOfEconomicIntent } from './types.ts';

export type PeiToActionIntentResult =
  | {
      readonly ok: true;
      readonly candidateIntent: ActionIntent;
      readonly proofId: string;
      readonly economicTermsCommitment: string;
    }
  | { readonly ok: false; readonly reasons: readonly string[] };

export function translateProofToActionIntent(input: {
  readonly proof: ProofOfEconomicIntent;
  readonly economicTerms: CanonicalEconomicTerms;
  readonly credential: PeiSigningCredential;
  readonly context: PeiVerificationContext;
  readonly actorId: string;
  readonly requestedAt: string | import('@solstice/domain').UtcInstant;
}): PeiToActionIntentResult {
  const termReasons = validateCanonicalEconomicTerms(input.economicTerms);
  if (termReasons.length > 0) {
    return Object.freeze({ ok: false, reasons: termReasons });
  }

  const verification = verifyProofOfEconomicIntent({
    proof: input.proof,
    credential: input.credential,
    context: input.context,
    economicTerms: input.economicTerms,
  });

  if (!verification.executionEligible) {
    return Object.freeze({
      ok: false,
      reasons: verification.reasons.length > 0 ? verification.reasons : Object.freeze(['EXECUTION_INELIGIBLE']),
    });
  }

  const intentId = asIntentId(input.proof.actionIntentRef ?? `pei-intent:${input.proof.proofId}`);
  const idempotencyKey = `pei:${input.proof.proofId}:${input.proof.replay.nonce}`;

  const candidateIntent: ActionIntent = Object.freeze({
    id: intentId,
    actionType: input.economicTerms.actionType,
    payload: Object.freeze({
      sourceAccountRef: input.economicTerms.sourceAccountRef,
      destinationAccountRef: input.economicTerms.destinationAccountRef,
      amountMinor: input.economicTerms.amountMinor,
      currency: input.economicTerms.currency,
      maximumFeesMinor: input.economicTerms.maximumFeesMinor,
      proofOfEconomicIntentId: input.proof.proofId,
      economicMessageRef: input.proof.economicMessageRef,
      intentCommitmentId: input.proof.intentCommitmentId,
      policyCommitment: input.proof.policyCommitment,
      isExecutionAuthority: false,
    }),
    idempotencyKey,
    actorId: input.actorId,
    requestedAt: typeof input.requestedAt === 'string' ? asUtcInstant(input.requestedAt) : input.requestedAt,
    purpose: 'CUSTOMER_TRANSFER',
  });

  return Object.freeze({
    ok: true,
    candidateIntent,
    proofId: input.proof.proofId,
    economicTermsCommitment: input.proof.economicTermsCommitment,
  });
}