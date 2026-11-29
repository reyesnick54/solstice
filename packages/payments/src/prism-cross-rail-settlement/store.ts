import type { CrossRailOrchestrationRecord } from './types.ts';

export type CrossRailOrchestrationStore = {
  get(orchestrationId: string): CrossRailOrchestrationRecord | null;
  getByIdempotencyKey(key: string): CrossRailOrchestrationRecord | null;
  put(record: CrossRailOrchestrationRecord): CrossRailOrchestrationRecord;
  list(): readonly CrossRailOrchestrationRecord[];
};

export class InMemoryCrossRailOrchestrationStore implements CrossRailOrchestrationStore {
  private readonly byId = new Map<string, CrossRailOrchestrationRecord>();
  private readonly byIdempotency = new Map<string, string>();

  get(orchestrationId: string): CrossRailOrchestrationRecord | null {
    return this.byId.get(orchestrationId) ?? null;
  }

  getByIdempotencyKey(key: string): CrossRailOrchestrationRecord | null {
    const id = this.byIdempotency.get(key);
    if (!id) {
      return null;
    }
    return this.byId.get(id) ?? null;
  }

  put(record: CrossRailOrchestrationRecord): CrossRailOrchestrationRecord {
    const existing = this.byIdempotency.get(record.idempotencyKey);
    if (existing && existing !== record.orchestrationId) {
      throw new Error('idempotency_key_collision');
    }
    this.byId.set(record.orchestrationId, record);
    this.byIdempotency.set(record.idempotencyKey, record.orchestrationId);
    return record;
  }

  list(): readonly CrossRailOrchestrationRecord[] {
    return Object.freeze([...this.byId.values()]);
  }
}