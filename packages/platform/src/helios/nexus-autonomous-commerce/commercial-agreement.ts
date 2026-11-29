import type { ProposedCommercialTerms } from './types.ts';

export type AgreementAuthorizationGateResult =
  | { readonly mayFormBindingCommitment: false; readonly reason: string }
  | { readonly mayFormBindingCommitment: true; readonly principalApprovalRef: string };

export function evaluateNegotiationToCommercialAgreement(input: {
  readonly terms: ProposedCommercialTerms;
  readonly principalApprovalRef: string | null;
  readonly agentMayBind: boolean;
}): AgreementAuthorizationGateResult {
  if (input.agentMayBind) {
    return { mayFormBindingCommitment: false, reason: 'AGENT_CANNOT_BIND' };
  }
  if (!input.principalApprovalRef) {
    return { mayFormBindingCommitment: false, reason: 'PRINCIPAL_APPROVAL_REQUIRED' };
  }
  return {
    mayFormBindingCommitment: true,
    principalApprovalRef: input.principalApprovalRef,
  };
}