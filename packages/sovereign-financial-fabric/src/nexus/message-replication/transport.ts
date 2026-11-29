import type { DeliveryStateRecord, EncryptedMessageObject } from './types.ts';

export type EndpointDeliveryEvent = {
  readonly encryptedMessageRef: string;
  readonly transportArrivalOrder: string;
  readonly deliveredAt: string;
  readonly relayRef: string;
};

export class TransportDeduplicator {
  private readonly seenTransportRefs = new Set<string>();
  private readonly seenEconomicKeys = new Set<string>();
  private arrivalCounter = 0;

  deliver(message: EncryptedMessageObject, relayRef: string, deliveredAt: string): {
    readonly accepted: boolean;
    readonly duplicate: boolean;
    readonly event: EndpointDeliveryEvent | null;
    readonly state: DeliveryStateRecord;
  } {
    const transportKey = `${relayRef}:${message.encryptedMessageRef}:${message.transportNonce}`;
    const transportDuplicate = this.seenTransportRefs.has(transportKey);
    const economicDuplicate =
      message.economicDedupKey !== null && this.seenEconomicKeys.has(message.economicDedupKey);
  const duplicate = transportDuplicate || economicDuplicate;
    if (duplicate) {
      return {
        accepted: false,
        duplicate: true,
        event: null,
        state: this.buildState(message, deliveredAt, true),
      };
    }
    this.seenTransportRefs.add(transportKey);
    if (message.economicDedupKey) {
      this.seenEconomicKeys.add(message.economicDedupKey);
    }
    this.arrivalCounter += 1;
    const event: EndpointDeliveryEvent = Object.freeze({
      encryptedMessageRef: message.encryptedMessageRef,
      transportArrivalOrder: String(this.arrivalCounter),
      deliveredAt,
      relayRef,
    });
    return {
      accepted: true,
      duplicate: false,
      event,
      state: this.buildState(message, deliveredAt, false),
    };
  }

  private buildState(message: EncryptedMessageObject, deliveredAt: string, wasDuplicate: boolean): DeliveryStateRecord {
    const priorCount = wasDuplicate ? 1 : 0;
    return Object.freeze({
      deliveryStateRef: message.deliveryStateRef,
      encryptedMessageRef: message.encryptedMessageRef,
      transportArrivalOrder: String(this.arrivalCounter),
      senderLocalSequence: message.senderSequence,
      conversationCausalRef: message.routing.conversationRef,
      mlsEpochOrder: message.routing.mlsEpochRef,
      economicLifecycleRef: message.economicDedupKey,
      deduplicatedDeliveryCount: priorCount + (wasDuplicate ? 1 : 0),
      lastDeliveredAt: wasDuplicate ? null : deliveredAt,
    });
  }
}

/** At-least-once across independent relays; not exactly-once globally. */
export const TRANSPORT_SEMANTICS = Object.freeze({
  delivery: 'AT_LEAST_ONCE' as const,
  globalExactlyOnce: false as const,
  endpointDedup: true as const,
});