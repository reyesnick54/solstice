import type { InternationalPaymentOrchestrationRecord } from './types.ts';

export type InternationalPaymentStore = {
  get(orchestrationId: string): InternationalPaymentOrchestrationRecord | null;
  getByIdempotencyKey(key: string): InternationalPaymentOrchestrationRecord | null;
  put(record: InternationalPaymentOrchestrationRecord): InternationalPaymentOrchestrationRecord;
};

export class InMemoryInternationalPaymentStore implements InternationalPaymentStore {
  private readonly byId = new Map<string, InternationalPaymentOrchestrationRecord>();
  private readonly byIdempotency = new Map<string, string>();

  get(orchestrationId: string): InternationalPaymentOrchestrationRecord | null {
    return this.byId.get(orchestrationId) ?? null;
  }

  getByIdempotencyKey(key: string): InternationalPaymentOrchestrationRecord | null {
    const id = this.byIdempotency.get(key);
    if (!id) return null;
    return this.byId.get(id) ?? null;
  }

  put(record: InternationalPaymentOrchestrationRecord): InternationalPaymentOrchestrationRecord {
    const existingId = this.byIdempotency.get(record.idempotencyKey);
    if (existingId && existingId !== record.orchestrationId) {
      throw new Error('idempotency_key_collision');
    }
    this.byId.set(record.orchestrationId, record);
    this.byIdempotency.set(record.idempotencyKey, record.orchestrationId);
    return record;
  }
}