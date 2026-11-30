/**
 * Every financially consequential agent tool invocation must pass the ATLAS Agent Financial Firewall gate.
 * This bridge performs a simulation-only pre-check; it never grants Execution Authority.
 */

export type AgentToolInvocationRequest = {
  readonly agentId: string;
  readonly institutionId: string;
  readonly toolName: string;
  readonly mutatesFinancialState: boolean;
  readonly mandateActive: boolean;
  readonly firewallApproved: boolean;
};

export type AgentToolInvocationDecision = {
  readonly permitted: boolean;
  readonly reasonCode: string | null;
  readonly grantsExecutionAuthority: false;
};

export function evaluateAgentToolInvocationFirewall(
  request: AgentToolInvocationRequest,
): AgentToolInvocationDecision {
  if (request.mutatesFinancialState) {
    return Object.freeze({
      permitted: false,
      reasonCode: 'DIRECT_FINANCIAL_MUTATION_FORBIDDEN',
      grantsExecutionAuthority: false,
    });
  }

  if (!request.mandateActive) {
    return Object.freeze({
      permitted: false,
      reasonCode: 'REVOKED_OR_MISSING_MANDATE',
      grantsExecutionAuthority: false,
    });
  }

  if (!request.firewallApproved) {
    return Object.freeze({
      permitted: false,
      reasonCode: 'AGENT_FIREWALL_DENIED',
      grantsExecutionAuthority: false,
    });
  }

  return Object.freeze({
    permitted: true,
    reasonCode: null,
    grantsExecutionAuthority: false,
  });
}