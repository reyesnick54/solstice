import type { UtcInstant } from '@solstice/domain';

import type { HeliosRunnerScheduleKind } from './taxonomy.ts';

export type HeliosRunnerCycleOutcome =
  | 'COMPLETED'
  | 'NO_ACTION'
  | 'SKIPPED_SCHEDULE'
  | 'KILL_SWITCH'
  | 'RECONCILIATION_PAUSE'
  | 'PERSISTENCE_UNAVAILABLE'
  | 'LEASE_LOST'
  | 'BLOCKED';

export type HeliosRunnerCycleRecord = {
  readonly cycleId: string;
  readonly idempotencyKey: string;
  readonly scheduleKind: HeliosRunnerScheduleKind;
  readonly startedAt: UtcInstant;
  readonly completedAt: UtcInstant | null;
  readonly outcome: HeliosRunnerCycleOutcome | null;
  readonly ordersSubmitted: number;
  readonly evidenceRef: string | null;
};

export type HeliosRunnerCheckpoint = {
  readonly runnerId: string;
  readonly lastCycleId: string | null;
  readonly fencingToken: number;
  readonly tradingPaused: boolean;
  readonly pauseReason: string | null;
  readonly updatedAt: UtcInstant;
};

export type HeliosRunnerMetrics = {
  readonly cyclesCompleted: number;
  readonly ordersSubmitted: number;
  readonly reconciliationPauses: number;
  readonly killSwitchEngagements: number;
  readonly leaseCollisions: number;
  readonly persistenceFailures: number;
};

export type HeliosRunnerHealth = {
  readonly schema: string;
  readonly healthy: boolean;
  readonly persistenceAvailable: boolean;
  readonly tradingPaused: boolean;
  readonly notes: readonly string[];
};

export type HeliosRunnerReadiness = {
  readonly ready: boolean;
  readonly blockers: readonly string[];
};