import type { NexusRelayFailure } from './types.ts';

export type NexusRelayIdentityAttestation = {
  readonly actorRef: string;
  readonly authenticated: boolean;
  readonly jurisdictionRef: string;
  readonly revoked: boolean;
  readonly chainEvidenceAvailable: boolean;
  readonly attestedAt: string;
};

export type NexusRelayIdentityPort = {
  verifyParticipant(actorRef: string, nowIso: string): Promise<NexusRelayIdentityAttestation>;
  verifyOperator(operatorIdentityRef: string, nowIso: string): Promise<NexusRelayIdentityAttestation>;
};

export type SimulationIdentityFixture = {
  readonly participants: ReadonlyMap<string, NexusRelayIdentityAttestation>;
  readonly operators: ReadonlyMap<string, NexusRelayIdentityAttestation>;
  readonly blockchainAvailable: boolean;
};

export function createSimulationIdentityPort(fixture: SimulationIdentityFixture): NexusRelayIdentityPort {
  return Object.freeze({
    async verifyParticipant(actorRef, nowIso) {
      const row = fixture.participants.get(actorRef);
      if (!row) {
        return Object.freeze({
          actorRef,
          authenticated: false,
          jurisdictionRef: 'UNSPECIFIED',
          revoked: true,
          chainEvidenceAvailable: fixture.blockchainAvailable,
          attestedAt: nowIso,
        });
      }
      return Object.freeze({ ...row, attestedAt: nowIso });
    },
    async verifyOperator(operatorIdentityRef, nowIso) {
      const row = fixture.operators.get(operatorIdentityRef);
      if (!row) {
        return Object.freeze({
          actorRef: operatorIdentityRef,
          authenticated: false,
          jurisdictionRef: 'UNSPECIFIED',
          revoked: true,
          chainEvidenceAvailable: fixture.blockchainAvailable,
          attestedAt: nowIso,
        });
      }
      return Object.freeze({ ...row, attestedAt: nowIso });
    },
  });
}

export function identityRefusal(attestation: NexusRelayIdentityAttestation): NexusRelayFailure | null {
  if (attestation.revoked || !attestation.authenticated) {
    return { code: 'UNAUTHORIZED', message: 'participant identity refused' };
  }
  return null;
}

export function allowCachedIdentityWhenChainUnavailable(
  attestation: NexusRelayIdentityAttestation,
): NexusRelayFailure | null {
  if (attestation.chainEvidenceAvailable) {
    return null;
  }
  if (!attestation.authenticated || attestation.revoked) {
    return { code: 'UNAUTHORIZED', message: 'cached identity invalid' };
  }
  return null;
}