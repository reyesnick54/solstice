import { randomUUID } from 'node:crypto';

import type { Clock } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import { runHeliosRunnerCycle } from './cycle.ts';
import {
  createRunnerKillSwitchView,
  engageGlobalKill,
  engageStrategyKill,
  engageVenueKill,
  readEnvKillEngaged,
  runnerKillBlocksTrading,
  type HeliosRunnerKillSwitchView,
} from './kill-switches.ts';
import type { HeliosRunnerCyclePorts, HeliosRunnerDurableStore, HeliosRunnerKernelGate, HeliosRunnerRiskGate, HeliosRunnerVenueLane } from './ports.ts';
import { scheduleDue } from './scheduler.ts';
import { DEFAULT_RUNNER_LEASE_MS, HELIOS_RUNNER_SCHEDULE_KINDS, type HeliosRunnerScheduleKind } from './taxonomy.ts';
import type { HeliosRunnerCheckpoint, HeliosRunnerCycleRecord, HeliosRunnerMetrics } from './types.ts';

export type HeliosRunnerServiceConfig = {
  readonly runnerId: string;
  readonly clock: Clock;
  readonly store: HeliosRunnerDurableStore;
  readonly lanes: readonly HeliosRunnerVenueLane[];
  readonly cyclePorts: HeliosRunnerCyclePorts;
  readonly kernelGate: HeliosRunnerKernelGate;
  readonly riskGate: HeliosRunnerRiskGate;
  readonly workerId?: string;
  readonly kill?: HeliosRunnerKillSwitchView;
};

export class HeliosRunnerService {
  readonly runnerId: string;
  private readonly clock: Clock;
  readonly store: HeliosRunnerDurableStore;
  private readonly lanes: readonly HeliosRunnerVenueLane[];
  private readonly cyclePorts: HeliosRunnerCyclePorts;
  private readonly kernelGate: HeliosRunnerKernelGate;
  private readonly riskGate: HeliosRunnerRiskGate;
  private readonly workerId: string;
  readonly kill: HeliosRunnerKillSwitchView;
  private shuttingDown = false;
  private readonly lastRun = new Map<HeliosRunnerScheduleKind, UtcInstant>();
  private cyclesCompleted = 0;
  private ordersSubmitted = 0;
  private reconciliationPauses = 0;
  private killSwitchEngagements = 0;
  private leaseCollisions = 0;
  private persistenceFailures = 0;

  constructor(config: HeliosRunnerServiceConfig) {
    this.runnerId = config.runnerId;
    this.clock = config.clock;
    this.store = config.store;
    this.lanes = config.lanes;
    this.cyclePorts = config.cyclePorts;
    this.kernelGate = config.kernelGate;
    this.riskGate = config.riskGate;
    this.workerId = config.workerId ?? `helios-runner-${randomUUID().slice(0, 8)}`;
    this.kill = config.kill ?? createRunnerKillSwitchView();
  }

  now(): UtcInstant {
    return this.clock.now();
  }

  requestGracefulShutdown(): void {
    this.shuttingDown = true;
  }

  isShuttingDown(): boolean {
    return this.shuttingDown;
  }

  engageEnvKill(): void {
    engageGlobalKill(this.kill, this.now(), 'SUNREY_HELIOS_KILL');
    this.killSwitchEngagements += 1;
  }

  activateGlobalKill(reason: string): void {
    engageGlobalKill(this.kill, this.now(), reason);
    this.killSwitchEngagements += 1;
  }

  activateStrategyKill(strategyId: string, reason: string): void {
    engageStrategyKill(this.kill, strategyId, this.now(), reason);
    this.killSwitchEngagements += 1;
  }

  activateVenueKill(venueId: string, reason: string): void {
    engageVenueKill(this.kill, venueId, this.now(), reason);
    this.killSwitchEngagements += 1;
  }

  clearTradingPause(): void {
    void this.store.getCheckpoint(this.runnerId);
  }

  collectMetrics(): HeliosRunnerMetrics {
    return Object.freeze({
      cyclesCompleted: this.cyclesCompleted,
      ordersSubmitted: this.ordersSubmitted,
      reconciliationPauses: this.reconciliationPauses,
      killSwitchEngagements: this.killSwitchEngagements,
      leaseCollisions: this.leaseCollisions,
      persistenceFailures: this.persistenceFailures,
    });
  }

  async runDueCycles(): Promise<readonly HeliosRunnerCycleRecord[]> {
    const out: HeliosRunnerCycleRecord[] = [];
    const checkpoint = (await this.store.getCheckpoint(this.runnerId)) ?? defaultCheckpoint(this.runnerId, this.now());
    const tradingPaused = checkpoint.tradingPaused;

    for (const kind of HELIOS_RUNNER_SCHEDULE_KINDS) {
      if (!scheduleDue({ kind, now: this.now(), lastRunAt: this.lastRun.get(kind) ?? null })) {
        continue;
      }
      const record = await this.runCycle(kind, tradingPaused);
      if (record) out.push(record);
    }
    return Object.freeze(out);
  }

  async runCycle(
    scheduleKind: HeliosRunnerScheduleKind,
    tradingPaused = false,
  ): Promise<HeliosRunnerCycleRecord | null> {
    const idempotencyKey = `${scheduleKind}:${this.now()}`;
    const existing = await this.store.getCycleByIdempotency(this.runnerId, idempotencyKey);
    if (existing?.completedAt) {
      return existing;
    }

    if (this.shuttingDown) return null;

    const lease = await this.store.tryAcquireLease({
      runnerId: this.runnerId,
      workerId: this.workerId,
      now: this.now(),
      leaseMs: DEFAULT_RUNNER_LEASE_MS,
    });
    if (lease === 'HELD_BY_OTHER') {
      this.leaseCollisions += 1;
      return null;
    }
    if (lease === 'PERSISTENCE_UNAVAILABLE') {
      this.persistenceFailures += 1;
      return null;
    }

    const checkpoint = (await this.store.getCheckpoint(this.runnerId)) ?? defaultCheckpoint(this.runnerId, this.now());
    const paused = tradingPaused || checkpoint.tradingPaused;

    if (readEnvKillEngaged() || runnerKillBlocksTrading(this.kill, { venueId: 'global', strategyId: 'any' }).blocked) {
      for (const lane of this.lanes) {
        await lane.cancelOpenOrders('env-kill');
      }
    }

    const result = await runHeliosRunnerCycle({
      scheduleKind,
      now: this.now(),
      idempotencyKey,
      kill: this.kill,
      tradingPaused: paused,
      ports: this.cyclePorts,
      lanes: this.lanes,
      kernelGate: this.kernelGate,
      riskGate: this.riskGate,
    });

    const newCheckpoint: HeliosRunnerCheckpoint = Object.freeze({
      runnerId: this.runnerId,
      lastCycleId: result.record.cycleId,
      fencingToken: lease.fencingToken,
      tradingPaused: result.tradingPaused,
      pauseReason: result.pauseReason,
      updatedAt: this.now(),
    });

    const commit = await this.store.commitCycle({
      cycle: result.record,
      checkpoint: newCheckpoint,
      fencingToken: lease.fencingToken,
      workerId: this.workerId,
      operationIds: result.operationIds,
    });
    if (commit === 'OK') {
      this.cyclesCompleted += 1;
      this.ordersSubmitted += result.record.ordersSubmitted;
      if (result.record.outcome === 'RECONCILIATION_PAUSE') {
        this.reconciliationPauses += 1;
      }
      this.lastRun.set(scheduleKind, this.now());
      return result.record;
    }
    if (commit === 'DUPLICATE') {
      const prior = await this.store.getCycleByIdempotency(this.runnerId, idempotencyKey);
      return prior ?? result.record;
    }
    if (commit === 'PERSISTENCE_UNAVAILABLE') {
      this.persistenceFailures += 1;
      return null;
    }
    if (commit === 'LEASE_LOST') {
      this.leaseCollisions += 1;
      return null;
    }

    return null;
  }
}

function defaultCheckpoint(runnerId: string, now: UtcInstant): HeliosRunnerCheckpoint {
  return Object.freeze({
    runnerId,
    lastCycleId: null,
    fencingToken: 0,
    tradingPaused: false,
    pauseReason: null,
    updatedAt: now,
  });
}