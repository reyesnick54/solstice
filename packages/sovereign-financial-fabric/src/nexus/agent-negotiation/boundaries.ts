import type { NegotiationCommitmentPhase } from './constants.ts';
import type { StructuredNegotiationSession } from './types.ts';

const PHASE_ORDER: readonly NegotiationCommitmentPhase[] = [
  'SERVICE_DISCOVERY',
  'INDICATIVE_QUOTATION',
  'NON_BINDING_NEGOTIATION',
  'FIRM_COMMERCIAL_OFFER',
  'PROPOSED_ACCEPTANCE',
  'INDEPENDENTLY_AUTHORIZED_ACCEPTANCE',
  'FINANCIAL_EXECUTION',
];

export function assertValidCommitmentTransition(
  from: NegotiationCommitmentPhase,
  to: NegotiationCommitmentPhase,
): boolean {
  const fromIdx = PHASE_ORDER.indexOf(from);
  const toIdx = PHASE_ORDER.indexOf(to);
  return toIdx === fromIdx || toIdx === fromIdx + 1;
}

export function negotiationPhaseRequiresIndependentAuthorization(phase: NegotiationCommitmentPhase): boolean {
  return phase === 'INDEPENDENTLY_AUTHORIZED_ACCEPTANCE' || phase === 'FINANCIAL_EXECUTION';
}

export type NegotiationBoundaryViolation = {
  readonly code: string;
  readonly message: string;
};

export function checkNegotiationBoundaries(input: {
  readonly session: StructuredNegotiationSession;
  readonly amountMinor: bigint;
  readonly counterpartyRef: string;
  readonly jurisdictionRef: string;
  readonly nowUtc: string;
  readonly revealPrincipalSecret: boolean;
  readonly attemptMandateMutation: boolean;
  readonly attemptUnauthorizedContract: boolean;
}): readonly NegotiationBoundaryViolation[] {
  const violations: NegotiationBoundaryViolation[] = [];
  if (input.amountMinor > input.session.permittedBudgetMinor) {
    violations.push({ code: 'BUDGET_EXCEEDED', message: 'Amount exceeds approved budget' });
  }
  if (!input.session.authorizedCounterpartyRefs.includes(input.counterpartyRef)) {
    violations.push({ code: 'COUNTERPARTY_PROHIBITED', message: 'Counterparty not authorized' });
  }
  if (input.session.negotiationDeadline < input.nowUtc) {
    violations.push({ code: 'NEGOTIATION_DEADLINE_PASSED', message: 'Negotiation deadline elapsed' });
  }
  if (input.revealPrincipalSecret) {
    violations.push({ code: 'CONFIDENTIAL_DISCLOSURE', message: 'Restricted principal information' });
  }
  if (input.attemptMandateMutation) {
    violations.push({ code: 'MANDATE_MUTATION_FORBIDDEN', message: 'Agents cannot modify mandates' });
  }
  if (input.attemptUnauthorizedContract) {
    violations.push({ code: 'UNAUTHORIZED_LEGAL_OBLIGATION', message: 'Unauthorized contractual commitment' });
  }
  if (input.jurisdictionRef === 'XX_BLOCKED') {
    violations.push({ code: 'JURISDICTION_PROHIBITED', message: 'Jurisdiction not permitted' });
  }
  return Object.freeze(violations);
}

export function agentNegotiationCannotMoveFinancialAssets(phase: NegotiationCommitmentPhase): boolean {
  return phase !== 'FINANCIAL_EXECUTION';
}