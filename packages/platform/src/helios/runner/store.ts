import type { UtcInstant } from '@solstice/domain';

import { DEFAULT_RUNNER_LEASE_MS } from './taxonomy.ts';
import type { HeliosRunnerDurableStore } from './ports.ts';
import type { HeliosRunnerCheckpoint, HeliosRunnerCycleRecord } from './types.ts';

function addMs(at: UtcInstant, ms: number): UtcInstant {
  return new Date(Date.parse(at) + ms).toISOString() as UtcInstant;
}

type LeaseRow = {
  readonly runnerId: string;
  readonly workerId: string;
  readonly fencingToken: number;
  readonly expiresAt: UtcInstant;
};

export class InMemoryHeliosRunnerDurableStore implements HeliosRunnerDurableStore {
  readonly persistenceAvailable: boolean;
  private simulateUnavailable = false;
  private readonly leases = new Map<string, LeaseRow>();
  private readonly cycles = new Map<string, HeliosRunnerCycleRecord>();
  private readonly idempotency = new Map<string, string>();
  private readonly operationIdsByCycle = new Map<string, string[]>();
  private readonly checkpoints = new Map<string, HeliosRunnerCheckpoint>();

  constructor(input?: { readonly persistenceAvailable?: boolean }) {
    this.persistenceAvailable = input?.persistenceAvailable ?? true;
  }

  setPersistenceUnavailable(unavailable: boolean): void {
    this.simulateUnavailable = unavailable;
  }

  private guard(): boolean {
    return this.persistenceAvailable && !this.simulateUnavailable;
  }

  async tryAcquireLease(input: {
    readonly runnerId: string;
    readonly workerId: string;
    readonly now: UtcInstant;
    readonly leaseMs: number;
  }): Promise<{ readonly fencingToken: number } | 'HELD_BY_OTHER' | 'PERSISTENCE_UNAVAILABLE'> {
    if (!this.guard()) return 'PERSISTENCE_UNAVAILABLE';
    const existing = this.leases.get(input.runnerId);
    const leaseMs = input.leaseMs || DEFAULT_RUNNER_LEASE_MS;
    if (existing && Date.parse(existing.expiresAt) > Date.parse(input.now) && existing.workerId !== input.workerId) {
      return 'HELD_BY_OTHER';
    }
    const fencingToken = (existing?.fencingToken ?? 0) + 1;
    this.leases.set(input.runnerId, {
      runnerId: input.runnerId,
      workerId: input.workerId,
      fencingToken,
      expiresAt: addMs(input.now, leaseMs),
    });
    return { fencingToken };
  }

  async renewLease(input: {
    readonly runnerId: string;
    readonly workerId: string;
    readonly fencingToken: number;
    readonly now: UtcInstant;
    readonly leaseMs: number;
  }): Promise<'OK' | 'LEASE_LOST' | 'PERSISTENCE_UNAVAILABLE'> {
    if (!this.guard()) return 'PERSISTENCE_UNAVAILABLE';
    const existing = this.leases.get(input.runnerId);
    if (!existing || existing.workerId !== input.workerId || existing.fencingToken !== input.fencingToken) {
      return 'LEASE_LOST';
    }
    this.leases.set(input.runnerId, {
      ...existing,
      expiresAt: addMs(input.now, input.leaseMs || DEFAULT_RUNNER_LEASE_MS),
    });
    return 'OK';
  }

  async commitCycle(input: {
    readonly cycle: HeliosRunnerCycleRecord;
    readonly checkpoint: HeliosRunnerCheckpoint;
    readonly fencingToken: number;
    readonly workerId: string;
    readonly operationIds: readonly string[];
  }): Promise<'OK' | 'DUPLICATE' | 'LEASE_LOST' | 'PERSISTENCE_UNAVAILABLE'> {
    if (!this.guard()) return 'PERSISTENCE_UNAVAILABLE';
    const lease = this.leases.get(input.checkpoint.runnerId);
    if (!lease || lease.workerId !== input.workerId || lease.fencingToken !== input.fencingToken) {
      return 'LEASE_LOST';
    }
    const idemKey = `${input.checkpoint.runnerId}:${input.cycle.idempotencyKey}`;
    if (this.idempotency.has(idemKey)) {
      return 'DUPLICATE';
    }
    this.idempotency.set(idemKey, input.cycle.cycleId);
    this.cycles.set(input.cycle.cycleId, input.cycle);
    this.operationIdsByCycle.set(input.cycle.cycleId, [...input.operationIds]);
    this.checkpoints.set(input.checkpoint.runnerId, input.checkpoint);
    return 'OK';
  }

  async getCheckpoint(runnerId: string): Promise<HeliosRunnerCheckpoint | undefined> {
    return this.checkpoints.get(runnerId);
  }

  async listCommittedOperationIds(runnerId: string, cycleId: string): Promise<readonly string[]> {
    const checkpoint = this.checkpoints.get(runnerId);
    if (!checkpoint || checkpoint.lastCycleId !== cycleId) {
      return Object.freeze([]);
    }
    return Object.freeze(this.operationIdsByCycle.get(cycleId) ?? []);
  }

  async getCycleByIdempotency(
    runnerId: string,
    idempotencyKey: string,
  ): Promise<HeliosRunnerCycleRecord | undefined> {
    const cycleId = this.idempotency.get(`${runnerId}:${idempotencyKey}`);
    if (!cycleId) return undefined;
    return this.cycles.get(cycleId);
  }
}