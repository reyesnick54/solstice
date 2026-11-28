import { freezeSettlementException, type SettlementException } from './types.ts';

export type SettlementExceptionStore = {
  put(exception: SettlementException): Promise<SettlementException>;
  get(exceptionId: string): Promise<SettlementException | undefined>;
  listUnresolved(): Promise<readonly SettlementException[]>;
  listAll(): Promise<readonly SettlementException[]>;
  claimLease(input: {
    readonly exceptionId: string;
    readonly workerId: string;
    readonly now: string;
    readonly leaseMs: number;
  }): Promise<'acquired' | 'held'>;
  releaseLease(exceptionId: string, workerId: string): Promise<void>;
};

export class InMemorySettlementExceptionStore implements SettlementExceptionStore {
  private readonly byId = new Map<string, SettlementException>();

  async put(exception: SettlementException): Promise<SettlementException> {
    const existing = this.byId.get(exception.exceptionId);
    const next = freezeSettlementException({
      ...exception,
      revision: (existing?.revision ?? 0) + 1,
    });
    this.byId.set(next.exceptionId, next);
    return next;
  }

  async get(exceptionId: string): Promise<SettlementException | undefined> {
    return this.byId.get(exceptionId);
  }

  async listUnresolved(): Promise<readonly SettlementException[]> {
    return [...this.byId.values()].filter((row) => row.recoveryState !== 'RESOLVED');
  }

  async listAll(): Promise<readonly SettlementException[]> {
    return [...this.byId.values()];
  }

  async claimLease(input: {
    readonly exceptionId: string;
    readonly workerId: string;
    readonly now: string;
    readonly leaseMs: number;
  }): Promise<'acquired' | 'held'> {
    const row = this.byId.get(input.exceptionId);
    if (!row) {
      return 'held';
    }
    const leaseUntilMs = Date.parse(input.now) + input.leaseMs;
    if (row.leaseOwner && row.leaseUntil && row.leaseOwner !== input.workerId) {
      if (Date.parse(row.leaseUntil) > Date.parse(input.now)) {
        return 'held';
      }
    }
    const next = freezeSettlementException({
      ...row,
      leaseOwner: input.workerId,
      leaseUntil: new Date(leaseUntilMs).toISOString(),
    });
    this.byId.set(next.exceptionId, next);
    return 'acquired';
  }

  async releaseLease(exceptionId: string, workerId: string): Promise<void> {
    const row = this.byId.get(exceptionId);
    if (!row || row.leaseOwner !== workerId) {
      return;
    }
    const next = freezeSettlementException({
      ...row,
      leaseOwner: null,
      leaseUntil: null,
    });
    this.byId.set(next.exceptionId, next);
  }
}