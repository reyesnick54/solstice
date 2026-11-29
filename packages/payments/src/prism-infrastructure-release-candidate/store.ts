import type { RecoveryActionRecord, RefundAndReturnInstruction } from './types.ts';

export interface PrismInfrastructureStore {
  putRefund(instruction: RefundAndReturnInstruction): Promise<RefundAndReturnInstruction>;
  getRefundByIdempotency(key: string): Promise<RefundAndReturnInstruction | null>;
  putRecovery(action: RecoveryActionRecord): Promise<RecoveryActionRecord>;
  listRecoveries(): Promise<readonly RecoveryActionRecord[]>;
  snapshot(): PrismInfrastructureSnapshot;
  restore(snapshot: PrismInfrastructureSnapshot): void;
}

export type PrismInfrastructureSnapshot = {
  readonly refunds: readonly RefundAndReturnInstruction[];
  readonly recoveries: readonly RecoveryActionRecord[];
};

export class InMemoryPrismInfrastructureStore implements PrismInfrastructureStore {
  private refunds = new Map<string, RefundAndReturnInstruction>();
  private byIdempotency = new Map<string, string>();
  private recoveries = new Map<string, RecoveryActionRecord>();

  async putRefund(instruction: RefundAndReturnInstruction): Promise<RefundAndReturnInstruction> {
    const existing = this.byIdempotency.get(instruction.idempotencyKey);
    if (existing) {
      const prior = this.refunds.get(existing);
      if (prior) {
        return prior;
      }
    }
    this.refunds.set(instruction.instructionId, instruction);
    this.byIdempotency.set(instruction.idempotencyKey, instruction.instructionId);
    return instruction;
  }

  async getRefundByIdempotency(key: string): Promise<RefundAndReturnInstruction | null> {
    const id = this.byIdempotency.get(key);
    if (!id) {
      return null;
    }
    return this.refunds.get(id) ?? null;
  }

  async putRecovery(action: RecoveryActionRecord): Promise<RecoveryActionRecord> {
    this.recoveries.set(action.actionId, action);
    return action;
  }

  async listRecoveries(): Promise<readonly RecoveryActionRecord[]> {
    return Object.freeze([...this.recoveries.values()]);
  }

  snapshot(): PrismInfrastructureSnapshot {
    return Object.freeze({
      refunds: Object.freeze([...this.refunds.values()]),
      recoveries: Object.freeze([...this.recoveries.values()]),
    });
  }

  restore(snapshot: PrismInfrastructureSnapshot): void {
    this.refunds = new Map(snapshot.refunds.map((r) => [r.instructionId, r]));
    this.byIdempotency = new Map(snapshot.refunds.map((r) => [r.idempotencyKey, r.instructionId]));
    this.recoveries = new Map(snapshot.recoveries.map((r) => [r.actionId, r]));
  }
}