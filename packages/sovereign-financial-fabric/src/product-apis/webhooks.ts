/**
 * SFF3 product webhook event taxonomy. Delivery is notification-only — no Execution Authority.
 */

import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export const SFF3_WEBHOOK_EVENT_TYPES = Object.freeze([
  'financial.transaction.status',
  'settlement.finality',
  'reconciliation.completed',
  'institutional.risk.alert',
  'agent.mandate.changed',
  'commercial.agreement.status',
  'productive.capacity.reservation',
  'delivery.verified',
] as const);

export type Sff3WebhookEventType = (typeof SFF3_WEBHOOK_EVENT_TYPES)[number];

export type Sff3WebhookEnvelopeV1 = {
  readonly schema: 'sunrey.sff3.webhook.v1';
  readonly eventId: string;
  readonly eventType: Sff3WebhookEventType;
  readonly occurredAt: string;
  readonly correlationId: string;
  readonly tenantId: string;
  readonly simulationOnly: true;
  readonly createsExecutionAuthority: false;
  readonly payload: Readonly<Record<string, unknown>>;
};

export function buildSff3WebhookEnvelope(input: {
  readonly eventType: Sff3WebhookEventType;
  readonly tenantId: string;
  readonly correlationId: string;
  readonly occurredAt: string;
  readonly payload: Readonly<Record<string, unknown>>;
}): Sff3WebhookEnvelopeV1 {
  return Object.freeze({
    schema: 'sunrey.sff3.webhook.v1',
    eventId: randomUUID(),
    eventType: input.eventType,
    occurredAt: input.occurredAt,
    correlationId: input.correlationId,
    tenantId: input.tenantId,
    simulationOnly: true,
    createsExecutionAuthority: false,
    payload: Object.freeze({ ...input.payload }),
  });
}

export function signSff3WebhookBody(secretUtf8: string, bodyUtf8: string, timestamp: string): string {
  const digest = createHmac('sha256', secretUtf8).update(`${timestamp}.${bodyUtf8}`).digest('hex');
  return `v1=${digest}`;
}

export function verifySff3WebhookSignature(
  secretUtf8: string,
  bodyUtf8: string,
  timestamp: string,
  signature: string,
): boolean {
  const expected = signSff3WebhookBody(secretUtf8, bodyUtf8, timestamp);
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}