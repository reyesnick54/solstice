import type { SolsticeIdentityId } from '@solstice/identity';

import type { NexusGroupState } from './group-state.ts';
import type { NexusMessagingResult, ParticipantRole } from './types.ts';

export type HeliosProcessingGrant = {
  readonly agentIdentityId: SolsticeIdentityId;
  readonly purpose: string;
  readonly dataUseAuthorized: boolean;
  readonly modelProviderAllowed: boolean;
  readonly userDelegated: boolean;
  readonly expiresAt: string;
};

export function authorizeHeliosPlaintextAccess(input: {
  group: NexusGroupState;
  grant: HeliosProcessingGrant | null;
  agentRole: ParticipantRole;
  nowIso: string;
}): NexusMessagingResult<{ readonly permitted: true }> {
  const active = input.group.members.some(
    (m) => m.identityId === input.grant?.agentIdentityId && !m.removed,
  );
  if (!active) {
    return {
      outcome: 'REFUSE',
      code: 'AI_PLAINTEXT_DENIED',
      reason: 'agent is not an authorized group participant',
    };
  }
  if (input.agentRole !== 'AI_AGENT') {
    return { outcome: 'REFUSE', code: 'AI_PLAINTEXT_DENIED', reason: 'endpoint is not an AI agent session' };
  }
  if (!input.grant) {
    return { outcome: 'REFUSE', code: 'AI_PLAINTEXT_DENIED', reason: 'explicit processing grant required' };
  }
  if (!input.grant.userDelegated) {
    return { outcome: 'REFUSE', code: 'AI_PLAINTEXT_DENIED', reason: 'user delegation missing' };
  }
  if (!input.grant.dataUseAuthorized) {
    return { outcome: 'REFUSE', code: 'AI_PLAINTEXT_DENIED', reason: 'data-use purpose not authorized' };
  }
  if (!input.grant.modelProviderAllowed) {
    return {
      outcome: 'REFUSE',
      code: 'AI_PLAINTEXT_DENIED',
      reason: 'external model provider restriction not satisfied',
    };
  }
  if (input.grant.expiresAt <= input.nowIso) {
    return { outcome: 'REFUSE', code: 'EXPIRED_CREDENTIAL', reason: 'helios grant expired' };
  }
  return { outcome: 'OK', value: { permitted: true } };
}