/**
 * AI Agent Financial Firewall — mandate-bound institutional agent gate (simulation).
 */

import type { SimulatedTreasuryAgent } from '../simulator/multi-institution.ts';

export type AgentFirewallDecision = {
  readonly allowed: boolean;
  readonly reasonCode: string;
  readonly agentId: string;
  readonly institutionId: string;
  readonly mandateRef: string;
};

export type AgentInstruction = {
  readonly agentId: string;
  readonly institutionId: string;
  readonly mandateRef: string;
  readonly amountMinorUnits: bigint;
  readonly economicActionType: string;
};

export function evaluateAgentFirewall(
  agents: readonly SimulatedTreasuryAgent[],
  instruction: AgentInstruction,
): AgentFirewallDecision {
  const agent = agents.find(
    (row) =>
      row.agentId === instruction.agentId &&
      row.institutionId === instruction.institutionId &&
      row.mandateRef === instruction.mandateRef,
  );
  if (!agent) {
    return Object.freeze({
      allowed: false,
      reasonCode: 'AGENT_NOT_REGISTERED',
      agentId: instruction.agentId,
      institutionId: instruction.institutionId,
      mandateRef: instruction.mandateRef,
    });
  }
  if (instruction.amountMinorUnits > agent.transactionLimitMinorUnits) {
    return Object.freeze({
      allowed: false,
      reasonCode: 'MANDATE_TRANSACTION_LIMIT',
      agentId: agent.agentId,
      institutionId: agent.institutionId,
      mandateRef: agent.mandateRef,
    });
  }
  if (instruction.amountMinorUnits > agent.dailyRemainingMinorUnits) {
    return Object.freeze({
      allowed: false,
      reasonCode: 'MANDATE_DAILY_LIMIT',
      agentId: agent.agentId,
      institutionId: agent.institutionId,
      mandateRef: agent.mandateRef,
    });
  }
  return Object.freeze({
    allowed: true,
    reasonCode: 'ALLOWED_FOR_HUMAN_CONSIDERATION',
    agentId: agent.agentId,
    institutionId: agent.institutionId,
    mandateRef: agent.mandateRef,
  });
}