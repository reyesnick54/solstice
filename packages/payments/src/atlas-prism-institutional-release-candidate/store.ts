import type { InstitutionalSettlementContext, IntegratedRecoveryOwnershipRecord } from './types.ts';
import type { UnifiedReservationRecord } from './reservation-coordinator.ts';

export type AtlasPrismIntegrationSnapshot = {
  readonly contexts: readonly InstitutionalSettlementContext[];
  readonly reservations: readonly UnifiedReservationRecord[];
  readonly recoveryOwnership: readonly IntegratedRecoveryOwnershipRecord[];
};

export type AtlasPrismIntegrationStore = {
  putContext(context: InstitutionalSettlementContext): void;
  getContext(correlationId: string): InstitutionalSettlementContext | null;
  putRecoveryOwnership(record: IntegratedRecoveryOwnershipRecord): void;
  getRecoveryOwnership(transactionRef: string): IntegratedRecoveryOwnershipRecord | null;
  snapshot(): AtlasPrismIntegrationSnapshot;
  restore(snapshot: AtlasPrismIntegrationSnapshot): void;
};

export class InMemoryAtlasPrismIntegrationStore implements AtlasPrismIntegrationStore {
  readonly #contexts = new Map<string, InstitutionalSettlementContext>();
  readonly #recovery = new Map<string, IntegratedRecoveryOwnershipRecord>();

  putContext(context: InstitutionalSettlementContext): void {
    this.#contexts.set(context.correlationId, context);
  }

  getContext(correlationId: string): InstitutionalSettlementContext | null {
    return this.#contexts.get(correlationId) ?? null;
  }

  putRecoveryOwnership(record: IntegratedRecoveryOwnershipRecord): void {
    this.#recovery.set(record.transactionRef, record);
  }

  getRecoveryOwnership(transactionRef: string): IntegratedRecoveryOwnershipRecord | null {
    return this.#recovery.get(transactionRef) ?? null;
  }

  snapshot(): AtlasPrismIntegrationSnapshot {
    return Object.freeze({
      contexts: Object.freeze([...this.#contexts.values()]),
      reservations: Object.freeze([]),
      recoveryOwnership: Object.freeze([...this.#recovery.values()]),
    });
  }

  restore(snapshot: AtlasPrismIntegrationSnapshot): void {
    this.#contexts.clear();
    this.#recovery.clear();
    for (const row of snapshot.contexts) {
      this.#contexts.set(row.correlationId, row);
    }
    for (const row of snapshot.recoveryOwnership) {
      this.#recovery.set(row.transactionRef, row);
    }
  }
}