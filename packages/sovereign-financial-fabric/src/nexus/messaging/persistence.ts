import { createSimulationKeyProvider, SecretValue, unwrapSecurity } from '@solstice/security';

export type NexusPersistedMessagingState = {
  readonly conversationId: string;
  readonly epoch: number;
  readonly rootSecretEnvelope: string;
  readonly pendingProposalIds: readonly string[];
};

export class NexusMessagingStateVault {
  readonly #keys = createSimulationKeyProvider();

  sealState(state: {
    conversationId: string;
    epoch: number;
    rootSecret: SecretValue;
    pendingProposalIds: readonly string[];
  }): NexusPersistedMessagingState {
    const plaintext = JSON.stringify({
      rootSecret: state.rootSecret.reveal().toString('base64'),
      pendingProposalIds: state.pendingProposalIds,
    });
    const envelope = unwrapSecurity(this.#keys.encrypt('DATA_ENCRYPTION', Buffer.from(plaintext, 'utf8')));
    return {
      conversationId: state.conversationId,
      epoch: state.epoch,
      rootSecretEnvelope: JSON.stringify(envelope),
      pendingProposalIds: state.pendingProposalIds,
    };
  }

  openState(
    persisted: NexusPersistedMessagingState,
  ): { rootSecret: SecretValue; pendingProposalIds: readonly string[] } {
    const envelope = JSON.parse(persisted.rootSecretEnvelope);
    const opened = unwrapSecurity(this.#keys.decrypt(envelope));
    const parsed = JSON.parse(opened.toString('utf8')) as {
      rootSecret: string;
      pendingProposalIds: string[];
    };
    return {
      rootSecret: new SecretValue(Buffer.from(parsed.rootSecret, 'base64')),
      pendingProposalIds: parsed.pendingProposalIds,
    };
  }
}