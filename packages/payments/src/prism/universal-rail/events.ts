import { createHash } from 'node:crypto';

import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { FinancialRailResponseClassification } from './types.ts';

export type ProviderEventEnvelope = {
  readonly eventId: string;
  readonly providerId: string;
  readonly transactionId: string;
  readonly classification: FinancialRailResponseClassification;
  readonly observedAt: UtcInstant;
  readonly payloadHash: string;
  readonly correlationId: string;
  readonly sequence: number | null;
};

export type IngestProviderEventInput = {
  readonly authenticated: boolean;
  readonly schemaValid: boolean;
  readonly timestampSkewSeconds: number;
  readonly idempotencyKey: string;
  readonly envelope: Omit<ProviderEventEnvelope, 'payloadHash'> & { readonly rawPayload: string };
};

export type IngestProviderEventResult =
  | { readonly ok: true; readonly persisted: ProviderEventEnvelope; readonly duplicate: boolean }
  | {
      readonly ok: false;
      readonly reason:
        | 'AUTHENTICATION_FAILED'
        | 'SCHEMA_INVALID'
        | 'TIMESTAMP_SKEW'
        | 'REPLAY_DETECTED'
        | 'CONFLICTING_EVENT';
    };

const MAX_SKEW_SECONDS = 300;

export class FinancialRailEventStore {
  private readonly byIdempotency = new Map<string, ProviderEventEnvelope>();
  private readonly byTransaction = new Map<string, ProviderEventEnvelope[]>();
  private readonly seenEventIds = new Set<string>();

  ingest(input: IngestProviderEventInput): IngestProviderEventResult {
    if (!input.authenticated) {
      return { ok: false, reason: 'AUTHENTICATION_FAILED' };
    }
    if (!input.schemaValid) {
      return { ok: false, reason: 'SCHEMA_INVALID' };
    }
    if (Math.abs(input.timestampSkewSeconds) > MAX_SKEW_SECONDS) {
      return { ok: false, reason: 'TIMESTAMP_SKEW' };
    }
    const existing = this.byIdempotency.get(input.idempotencyKey);
    if (existing) {
      return { ok: true, persisted: existing, duplicate: true };
    }
    if (this.seenEventIds.has(input.envelope.eventId)) {
      return { ok: false, reason: 'REPLAY_DETECTED' };
    }

    const prior = this.byTransaction.get(input.envelope.transactionId) ?? [];
    const conflicting = prior.find(
      (row) =>
        row.classification === 'FINALIZED' &&
        input.envelope.classification === 'RETURNED' &&
        row.eventId !== input.envelope.eventId,
    );
    if (conflicting && input.envelope.classification === 'FINALIZED') {
      return { ok: false, reason: 'CONFLICTING_EVENT' };
    }

    const payloadHash = createHash('sha256').update(input.envelope.rawPayload).digest('hex');
    const persisted = Object.freeze({
      ...input.envelope,
      payloadHash,
    });
    this.byIdempotency.set(input.idempotencyKey, persisted);
    this.seenEventIds.add(persisted.eventId);
    const next = [...prior, persisted];
    this.byTransaction.set(persisted.transactionId, next);
    return { ok: true, persisted, duplicate: false };
  }

  listForTransaction(transactionId: string): readonly ProviderEventEnvelope[] {
    return Object.freeze([...(this.byTransaction.get(transactionId) ?? [])]);
  }
}