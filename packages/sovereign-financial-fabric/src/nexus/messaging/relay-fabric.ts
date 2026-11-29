import type { NexusMessagingResult } from './types.ts';
import { privacyAwareEnvelope } from './privacy.ts';

export type NexusRelayStoredEnvelope = {
  readonly messageRef: string;
  readonly opaqueConversationRef: string;
  readonly epoch: number;
  readonly ciphertext: string;
  readonly paddedCiphertextExport: string;
  readonly iv: string;
  readonly mac: string;
  readonly relayDeliveredAt: string;
};

export class NexusRelayFabric {
  readonly #store = new Map<string, NexusRelayStoredEnvelope>();

  deliver(input: {
    messageRef: string;
    conversationRef: string;
    epoch: number;
    ciphertext: string;
    iv: string;
    mac: string;
    nowIso: string;
  }): NexusMessagingResult<NexusRelayStoredEnvelope> {
    const privacy = privacyAwareEnvelope({
      conversationRef: input.conversationRef,
      epoch: input.epoch,
      ciphertext: input.ciphertext,
      iv: input.iv,
    });
    const stored: NexusRelayStoredEnvelope = {
      messageRef: input.messageRef,
      opaqueConversationRef: privacy.opaqueConversationRef,
      epoch: privacy.epoch,
      ciphertext: input.ciphertext,
      paddedCiphertextExport: privacy.paddedCiphertext,
      iv: privacy.iv,
      mac: input.mac,
      relayDeliveredAt: input.nowIso,
    };
    this.#store.set(input.messageRef, stored);
    return { outcome: 'OK', value: stored };
  }

  fetch(messageRef: string): NexusRelayStoredEnvelope | null {
    return this.#store.get(messageRef) ?? null;
  }

  /** Relays must not recover plaintext; only return opaque storage. */
  attemptDecryptAtRelay(): NexusMessagingResult<never> {
    return {
      outcome: 'REFUSE',
      code: 'DECRYPTION_FAILED',
      reason: 'relay layer does not hold epoch secrets',
    };
  }
}