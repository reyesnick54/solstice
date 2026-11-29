export type EcfRevocationRegistry = {
  readonly revokeCommunicationCredential: (identityRef: string, revokedAt: string) => void;
  readonly revokeRelayCapability: (relayId: string, revokedAt: string) => void;
  readonly isCommunicationRevoked: (identityRef: string) => boolean;
  readonly isRelayRevoked: (relayId: string) => boolean;
};

export class InMemoryEcfRevocationRegistry implements EcfRevocationRegistry {
  private readonly credentials = new Map<string, string>();
  private readonly relays = new Map<string, string>();

  revokeCommunicationCredential(identityRef: string, revokedAt: string): void {
    this.credentials.set(identityRef, revokedAt);
  }

  revokeRelayCapability(relayId: string, revokedAt: string): void {
    this.relays.set(relayId, revokedAt);
  }

  isCommunicationRevoked(identityRef: string): boolean {
    return this.credentials.has(identityRef);
  }

  isRelayRevoked(relayId: string): boolean {
    return this.relays.has(relayId);
  }
}