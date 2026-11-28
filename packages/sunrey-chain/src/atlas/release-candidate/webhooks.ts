/**
 * Institution-scoped webhook subscriptions with replay protection (simulation).
 */

import { hmacSha256Hex } from '../../../../security/src/hmac.ts';

export const ATLAS_WEBHOOK_EVENT_TYPES = [
  'SETTLEMENT_REQUESTED',
  'SETTLEMENT_FINALIZED',
  'SETTLEMENT_FAILED',
  'RECONCILIATION_COMPLETED',
  'INSTITUTION_DEGRADED',
  'AGENT_INSTRUCTION_REJECTED',
] as const;
export type AtlasWebhookEventType = (typeof ATLAS_WEBHOOK_EVENT_TYPES)[number];

export type AtlasWebhookSubscription = {
  readonly subscriptionId: string;
  readonly institutionId: string;
  readonly endpointUrl: string;
  readonly eventTypes: readonly AtlasWebhookEventType[];
  readonly signingSecretRef: string;
  readonly active: boolean;
};

export type AtlasWebhookDelivery = {
  readonly deliveryId: string;
  readonly subscriptionId: string;
  readonly institutionId: string;
  readonly eventType: AtlasWebhookEventType;
  readonly payloadDigest: string;
  readonly issuedAt: string;
  readonly signature: string;
  readonly replayNonce: string;
};

export class AtlasWebhookHub {
  readonly #subscriptions = new Map<string, AtlasWebhookSubscription>();
  readonly #deliveredNonces = new Set<string>();
  readonly #deliveryLog: AtlasWebhookDelivery[] = [];
  readonly #signingKey: string;

  constructor(signingKey = 'simulation-atlas-webhook-hmac') {
    this.#signingKey = signingKey;
  }

  register(subscription: AtlasWebhookSubscription): void {
    this.#subscriptions.set(subscription.subscriptionId, Object.freeze({ ...subscription }));
  }

  listForInstitution(institutionId: string): readonly AtlasWebhookSubscription[] {
    return Object.freeze(
      [...this.#subscriptions.values()].filter((row) => row.institutionId === institutionId && row.active),
    );
  }

  emit(input: {
    readonly institutionId: string;
    readonly eventType: AtlasWebhookEventType;
    readonly payloadDigest: string;
    readonly issuedAt: string;
    readonly replayNonce: string;
  }): readonly AtlasWebhookDelivery[] {
    if (this.#deliveredNonces.has(input.replayNonce)) {
      return Object.freeze([]);
    }
    this.#deliveredNonces.add(input.replayNonce);
    const deliveries: AtlasWebhookDelivery[] = [];
    for (const subscription of this.listForInstitution(input.institutionId)) {
      if (!subscription.eventTypes.includes(input.eventType)) {
        continue;
      }
      const material = [
        subscription.subscriptionId,
        input.eventType,
        input.payloadDigest,
        input.issuedAt,
        input.replayNonce,
      ].join('|');
      const signature = hmacSha256Hex(this.#signingKey, material);
      const delivery: AtlasWebhookDelivery = Object.freeze({
        deliveryId: `whd:${input.replayNonce}:${subscription.subscriptionId}`,
        subscriptionId: subscription.subscriptionId,
        institutionId: input.institutionId,
        eventType: input.eventType,
        payloadDigest: input.payloadDigest,
        issuedAt: input.issuedAt,
        signature,
        replayNonce: input.replayNonce,
      });
      deliveries.push(delivery);
      this.#deliveryLog.push(delivery);
    }
    return Object.freeze(deliveries);
  }

  verifyDelivery(delivery: AtlasWebhookDelivery): boolean {
    const subscription = this.#subscriptions.get(delivery.subscriptionId);
    if (!subscription || subscription.institutionId !== delivery.institutionId) {
      return false;
    }
    const material = [
      delivery.subscriptionId,
      delivery.eventType,
      delivery.payloadDigest,
      delivery.issuedAt,
      delivery.replayNonce,
    ].join('|');
    const expected = hmacSha256Hex(this.#signingKey, material);
    return expected === delivery.signature;
  }

  deliveries(): readonly AtlasWebhookDelivery[] {
    return Object.freeze([...this.#deliveryLog]);
  }
}