import type { RelayEnvelope } from './envelope.ts';
import { envelopeIdempotencyKey as idempotencyKey } from './envelope.ts';
import type { DeliveryAcknowledgement, NexusRelayFailure } from './types.ts';
import type { EncryptedPendingMessageStore, PendingRelayMessage } from './store.ts';
import type { NexusRelayDuplicateTracker } from './duplicate-tracker.ts';

export type DeliveryResult =
  | { readonly kind: 'ONLINE_DELIVERED'; readonly ack: DeliveryAcknowledgement }
  | { readonly kind: 'STORED_OFFLINE'; readonly pending: PendingRelayMessage }
  | { readonly kind: 'DUPLICATE_SUPPRESSED'; readonly envelopeId: string }
  | { readonly failure: NexusRelayFailure };

export class NexusRelayDeliveryEngine {
  private readonly delivered = new Set<string>();
  private readonly store: EncryptedPendingMessageStore;
  private readonly relayId: string;
  private readonly crossRelayTracker: NexusRelayDuplicateTracker | null;

  constructor(
    store: EncryptedPendingMessageStore,
    relayId: string,
    crossRelayTracker: NexusRelayDuplicateTracker | null = null,
  ) {
    this.store = store;
    this.relayId = relayId;
    this.crossRelayTracker = crossRelayTracker;
  }

  acceptForDelivery(input: {
    readonly envelope: RelayEnvelope;
    readonly nowIso: string;
    readonly recipientOnline: boolean;
    readonly ciphertextBytes: number;
    readonly priorEnvelopeId?: string;
  }): DeliveryResult {
    const key = idempotencyKey(input.envelope);
    if (this.delivered.has(key) || this.crossRelayTracker?.has(key)) {
      return Object.freeze({ kind: 'DUPLICATE_SUPPRESSED', envelopeId: input.envelope.envelopeId });
    }

    if (input.priorEnvelopeId && input.priorEnvelopeId !== input.envelope.envelopeId) {
      return Object.freeze({
        kind: 'DUPLICATE_SUPPRESSED',
        envelopeId: input.envelope.envelopeId,
      });
    }

    if (input.recipientOnline) {
      const ack: DeliveryAcknowledgement = Object.freeze({
        envelopeId: input.envelope.envelopeId,
        relayId: this.relayId,
        deliveredAt: input.nowIso,
        financialAuthorization: false,
      });
      this.delivered.add(key);
      this.crossRelayTracker?.add(key);
      return Object.freeze({ kind: 'ONLINE_DELIVERED', ack });
    }

    const pending: PendingRelayMessage = Object.freeze({
      envelope: input.envelope,
      storedAt: input.nowIso,
      ciphertextBytes: input.ciphertextBytes,
    });
    if (!this.store.put(pending)) {
      const failure: NexusRelayFailure = Object.freeze({
        code: 'STORAGE_FULL',
        message: 'pending store quota exceeded',
      });
      return Object.freeze({ failure });
    }
    this.crossRelayTracker?.add(key);
    return Object.freeze({ kind: 'STORED_OFFLINE', pending });
  }

  collectOffline(recipientServiceRef: string, nowIso: string): readonly PendingRelayMessage[] {
    const rows = this.store.listForRecipient(recipientServiceRef);
    const deliverable: PendingRelayMessage[] = [];
    for (const row of rows) {
      if (row.envelope.expiresAt <= nowIso) {
        this.store.remove(row.envelope.envelopeId);
        continue;
      }
      deliverable.push(row);
      this.delivered.add(idempotencyKey(row.envelope));
      this.store.remove(row.envelope.envelopeId);
    }
    return Object.freeze(deliverable);
  }

  acknowledgeDelivery(envelope: RelayEnvelope, nowIso: string): DeliveryAcknowledgement {
    this.delivered.add(idempotencyKey(envelope));
    return Object.freeze({
      envelopeId: envelope.envelopeId,
      relayId: this.relayId,
      deliveredAt: nowIso,
      financialAuthorization: false,
    });
  }
}