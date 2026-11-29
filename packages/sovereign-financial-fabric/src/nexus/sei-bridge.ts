import type { UtcInstant } from '@solstice/domain';
import {
  createSeiVerificationApi,
  SeiRevocationRegistry,
  type PortableCommunicationCredential,
  type SovereignEconomicIdentity,
} from '../../../identity/src/nexus/index.ts';

import type { Sff3CorrelationId } from '../correlation/index.ts';
import type { NexusActorAttestation, NexusIdentityPort } from './ports.ts';

/**
 * NEXUS relay port — verifies SEI credentials via canonical identity owner.
 * Does not issue Execution Authority.
 */
export function createNexusSeiIdentityPort(input: {
  readonly correlationId: Sff3CorrelationId;
  readonly signingSecretUtf8: string;
  readonly revocations?: SeiRevocationRegistry;
}): NexusIdentityPort & {
  verifyPortableCredential(portInput: {
    readonly credential: PortableCommunicationCredential;
    readonly sei: SovereignEconomicIdentity;
    readonly now: UtcInstant;
    readonly relayId: string;
  }): ReturnType<ReturnType<typeof createSeiVerificationApi>['verifyParticipant']>;
} {
  const revocations = input.revocations ?? new SeiRevocationRegistry();
  const verifier = createSeiVerificationApi(revocations);
  return Object.freeze({
    correlationId: input.correlationId,
    async verifyEconomicActor(actorInput: {
      readonly actorRef: string;
      readonly purpose: string;
    }): Promise<NexusActorAttestation> {
      return Object.freeze({
        actorRef: actorInput.actorRef,
        authenticated: actorInput.actorRef.startsWith('comm_'),
        jurisdictionRef: undefined,
      });
    },
    verifyPortableCredential(portInput) {
      return verifier.verifyParticipant({
        credential: portInput.credential,
        sei: portInput.sei,
        now: portInput.now,
        signingSecretUtf8: input.signingSecretUtf8,
        relayId: portInput.relayId,
      });
    },
  });
}