import { createHash } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';

import { FinancialRailEventStore, type IngestProviderEventInput } from '../prism-universal-rail/events.ts';
import type { FinancialRailResponseClassification } from '../prism-universal-rail/types.ts';

export type StablecoinWebhookEnvelope = {
  readonly webhookId: string;
  readonly providerId: string;
  readonly eventType:
    | 'FUNDING_DETECTED'
    | 'FINALITY_CONFIRMED'
    | 'FIAT_CONVERSION_COMPLETE'
    | 'SETTLEMENT_DISPUTED'
    | 'REFUND_INITIATED'
    | 'UNKNOWN';
  readonly transactionId: string;
  readonly fundingId: string | null;
  readonly classification: FinancialRailResponseClassification;
  readonly observedAt: UtcInstant;
  readonly correlationId: string;
};

export type StablecoinWebhookIngestInput = {
  readonly signatureValid: boolean;
  readonly schemaValid: boolean;
  readonly timestampSkewSeconds: number;
  readonly idempotencyKey: string;
  readonly envelope: StablecoinWebhookEnvelope & { readonly rawPayload: string };
};

export type StablecoinWebhookIngestResult =
  | { readonly ok: true; readonly duplicate: boolean; readonly persisted: StablecoinWebhookEnvelope }
  | {
      readonly ok: false;
      readonly reason:
        | 'AUTHENTICATION_FAILED'
        | 'SCHEMA_INVALID'
        | 'TIMESTAMP_SKEW'
        | 'REPLAY_DETECTED'
        | 'CONFLICTING_EVENT'
        | 'UNKNOWN_RESULT_QUARANTINED';
    };

export class StablecoinSettlementWebhookStore {
  private readonly railEvents = new FinancialRailEventStore();
  private readonly unknownQuarantine = new Set<string>();

  ingest(input: StablecoinWebhookIngestInput): StablecoinWebhookIngestResult {
    if (!input.signatureValid) {
      return { ok: false, reason: 'AUTHENTICATION_FAILED' };
    }
    if (!input.schemaValid) {
      return { ok: false, reason: 'SCHEMA_INVALID' };
    }
  const railInput: IngestProviderEventInput = {
      authenticated: input.signatureValid,
      schemaValid: input.schemaValid,
      timestampSkewSeconds: input.timestampSkewSeconds,
      idempotencyKey: input.idempotencyKey,
      envelope: {
        eventId: input.envelope.webhookId,
        providerId: input.envelope.providerId,
        transactionId: input.envelope.transactionId,
        classification: input.envelope.classification,
        observedAt: input.envelope.observedAt,
        correlationId: input.envelope.correlationId,
        sequence: null,
        rawPayload: input.envelope.rawPayload,
      },
    };
    const persisted = this.railEvents.ingest(railInput);
    if (!persisted.ok) {
      return { ok: false, reason: persisted.reason };
    }
    if (input.envelope.classification === 'UNKNOWN') {
      this.unknownQuarantine.add(input.envelope.webhookId);
      return { ok: false, reason: 'UNKNOWN_RESULT_QUARANTINED' };
    }
    const { rawPayload: _raw, ...envelope } = input.envelope;
    void _raw;
    return Object.freeze({
      ok: true,
      duplicate: persisted.duplicate,
      persisted: Object.freeze({
        ...envelope,
      }),
    });
  }

  payloadDigest(rawPayload: string): string {
    return createHash('sha256').update(rawPayload).digest('hex');
  }

  isQuarantined(webhookId: string): boolean {
    return this.unknownQuarantine.has(webhookId);
  }

  eventsForTransaction(transactionId: string) {
    return this.railEvents.listForTransaction(transactionId);
  }
}