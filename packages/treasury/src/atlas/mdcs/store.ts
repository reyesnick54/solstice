import type { AtlasSettlementId } from './ids.ts';
import type { SettlementCoordinationSnapshot, SettlementInstruction } from './types.ts';

export type SettlementCoordinationStore = {
  readonly put: (snapshot: SettlementCoordinationSnapshot) => void;
  readonly get: (settlementId: AtlasSettlementId) => SettlementCoordinationSnapshot | null;
  readonly getByIdempotency: (idempotencyKey: string) => SettlementCoordinationSnapshot | null;
  readonly updateInstruction: (
    settlementId: AtlasSettlementId,
    update: (prior: SettlementInstruction) => SettlementInstruction,
  ) => SettlementCoordinationSnapshot | null;
  readonly list: () => readonly SettlementCoordinationSnapshot[];
};

export class InMemorySettlementCoordinationStore implements SettlementCoordinationStore {
  private readonly byId = new Map<string, SettlementCoordinationSnapshot>();
  private readonly byIdempotency = new Map<string, AtlasSettlementId>();

  put(snapshot: SettlementCoordinationSnapshot): void {
    const existing = this.byId.get(snapshot.instruction.settlementId);
    if (existing && existing.instruction.idempotencyKey === snapshot.instruction.idempotencyKey) {
      if (existing.instruction.settlementId !== snapshot.instruction.settlementId) {
        return;
      }
    }
    const priorIdem = this.byIdempotency.get(snapshot.instruction.idempotencyKey);
    if (priorIdem && priorIdem !== snapshot.instruction.settlementId) {
      const prior = this.byId.get(priorIdem);
      if (prior) {
        return;
      }
    }
    this.byId.set(snapshot.instruction.settlementId, Object.freeze(snapshot));
    this.byIdempotency.set(snapshot.instruction.idempotencyKey, snapshot.instruction.settlementId);
  }

  get(settlementId: AtlasSettlementId): SettlementCoordinationSnapshot | null {
    return this.byId.get(settlementId) ?? null;
  }

  getByIdempotency(idempotencyKey: string): SettlementCoordinationSnapshot | null {
    const id = this.byIdempotency.get(idempotencyKey);
    if (!id) {
      return null;
    }
    return this.get(id);
  }

  updateInstruction(
    settlementId: AtlasSettlementId,
    update: (prior: SettlementInstruction) => SettlementInstruction,
  ): SettlementCoordinationSnapshot | null {
    const prior = this.get(settlementId);
    if (!prior) {
      return null;
    }
    const nextInstruction = Object.freeze(update(prior.instruction));
    const next: SettlementCoordinationSnapshot = Object.freeze({
      ...prior,
      instruction: nextInstruction,
      workflowGeneration: prior.workflowGeneration + 1,
    });
    this.put(next);
    return next;
  }

  list(): readonly SettlementCoordinationSnapshot[] {
    return Object.freeze([...this.byId.values()]);
  }

  /** Recovery helper — returns a snapshot suitable for resumption without duplicate effects. */
  checkpoint(): readonly SettlementCoordinationSnapshot[] {
    return this.list();
  }
}