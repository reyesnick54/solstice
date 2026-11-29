import type { AtlasFirewallNegotiationPort, StructuredNegotiationSession } from './types.ts';
import { checkNegotiationBoundaries } from './boundaries.ts';

export function createSimulationAtlasFirewallPort(): AtlasFirewallNegotiationPort {
  return Object.freeze({
    evaluateProposal(input) {
      const violations = checkNegotiationBoundaries({
        session: input.session,
        amountMinor: input.amountMinor,
        counterpartyRef: input.counterpartyRef,
        jurisdictionRef: 'US',
        nowUtc: input.session.negotiationDeadline,
        revealPrincipalSecret: false,
        attemptMandateMutation: false,
        attemptUnauthorizedContract: input.actionClass === 'ACCEPTANCE_PROPOSAL' && input.amountMinor === 0n,
      });
      if (violations.length > 0) {
        return Object.freeze({
          decision: 'REFUSE',
          refusalCodes: Object.freeze(violations.map((v) => v.code)),
        });
      }
      return Object.freeze({ decision: 'ALLOW_PROPOSAL', refusalCodes: Object.freeze([]) });
    },
  });
}

export function escalateWhenExceedsMandate(input: {
  readonly session: StructuredNegotiationSession;
  readonly amountMinor: bigint;
  readonly mandateTransactionLimitMinor: bigint;
  readonly firewall: AtlasFirewallNegotiationPort;
  readonly counterpartyRef: string;
}): { readonly requiresEscalation: boolean; readonly firewallDecision: 'ALLOW_PROPOSAL' | 'REFUSE' } {
  const exceeds = input.amountMinor > input.mandateTransactionLimitMinor;
  const decision = input.firewall.evaluateProposal({
    session: input.session,
    amountMinor: input.amountMinor,
    currency: 'USD',
    counterpartyRef: input.counterpartyRef,
    actionClass: exceeds ? 'ACCEPTANCE_PROPOSAL' : 'COMMERCIAL_PROPOSAL',
  });
  return Object.freeze({
    requiresEscalation: exceeds,
    firewallDecision: decision.decision,
  });
}