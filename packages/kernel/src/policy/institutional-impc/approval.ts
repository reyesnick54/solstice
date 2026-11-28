import type { GovernanceApprovalInput } from './types.ts';
import type { GovernanceActorKind } from './taxonomy.ts';

export function rejectAgentSelfAuthorization(input: GovernanceApprovalInput): void {
  if (input.actorId.startsWith('agent_') || input.actorId.startsWith('ai_')) {
    throw new Error('IMPC_AGENT_SELF_AUTHORIZATION');
  }
}

export function assertHumanGovernanceApproval(actorKind: GovernanceActorKind): void {
  if (actorKind !== 'HUMAN_OPERATOR' && actorKind !== 'INSTITUTIONAL_SIGNER' && actorKind !== 'SUNREY_GOVERNANCE') {
    throw new Error('IMPC_UNAUTHORIZED_ACTIVATION');
  }
}