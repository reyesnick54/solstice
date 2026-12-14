import type { UtcInstant } from '@solstice/domain';

import type { HeliosRunnerCycleRecord, HeliosRunnerCheckpoint } from './types.ts';
import type { HeliosRunnerScheduleKind } from './taxonomy.ts';

export type HeliosRunnerDurableStore = {
  readonly persistenceAvailable: boolean;

  tryAcquireLease(input: {
    readonly runnerId: string;
    readonly workerId: string;
    readonly now: UtcInstant;
    readonly leaseMs: number;
  }): Promise<{ readonly fencingToken: number } | 'HELD_BY_OTHER' | 'PERSISTENCE_UNAVAILABLE'>;

  renewLease(input: {
    readonly runnerId: string;
    readonly workerId: string;
    readonly fencingToken: number;
    readonly now: UtcInstant;
    readonly leaseMs: number;
  }): Promise<'OK' | 'LEASE_LOST' | 'PERSISTENCE_UNAVAILABLE'>;

  commitCycle(input: {
    readonly cycle: HeliosRunnerCycleRecord;
    readonly checkpoint: HeliosRunnerCheckpoint;
    readonly fencingToken: number;
    readonly workerId: string;
    readonly operationIds: readonly string[];
  }): Promise<'OK' | 'DUPLICATE' | 'LEASE_LOST' | 'PERSISTENCE_UNAVAILABLE'>;

  getCheckpoint(runnerId: string): Promise<HeliosRunnerCheckpoint | undefined>;

  listCommittedOperationIds(runnerId: string, cycleId: string): Promise<readonly string[]>;

  getCycleByIdempotency(
    runnerId: string,
    idempotencyKey: string,
  ): Promise<HeliosRunnerCycleRecord | undefined>;
};

export type HeliosRunnerKernelGateResult =
  | { readonly permitted: true; readonly authorityReference: string }
  | { readonly permitted: false; readonly reason: string };

export type HeliosRunnerKernelGate = (input: {
  readonly customerId: string;
  readonly workOrderId: string;
  readonly proposalId: string;
  readonly venueId: string;
  readonly instrumentId: string;
  readonly side: 'BUY' | 'SELL';
  readonly quantityUnits: string;
  readonly now: UtcInstant;
}) => HeliosRunnerKernelGateResult;

export type HeliosRunnerRiskGate = (input: {
  readonly venueId: string;
  readonly strategyId: string;
  readonly now: UtcInstant;
}) => { readonly permits: boolean; readonly reason: string | null };

export type HeliosRunnerCyclePorts = {
  readonly ingestMarketData: (input: { readonly scheduleKind: HeliosRunnerScheduleKind; readonly now: UtcInstant }) => Promise<void>;
  readonly updateFeatures: (input: { readonly scheduleKind: HeliosRunnerScheduleKind; readonly now: UtcInstant }) => Promise<void>;
  readonly runStrategies: (input: { readonly scheduleKind: HeliosRunnerScheduleKind; readonly now: UtcInstant }) => Promise<
    readonly {
      readonly strategyId: string;
      readonly venueId: string;
      readonly instrumentId: string;
      readonly side: 'BUY' | 'SELL';
      readonly quantityUnits: string;
      readonly rationale: string;
    }[]
  >;
  readonly applyAiOverlay: (input: {
    readonly proposals: HeliosRunnerCyclePorts['runStrategies'] extends (...args: infer _) => Promise<infer R> ? R : never;
    readonly now: UtcInstant;
  }) => Promise<
    readonly {
      readonly strategyId: string;
      readonly venueId: string;
      readonly instrumentId: string;
      readonly side: 'BUY' | 'SELL';
      readonly quantityUnits: string;
      readonly rationale: string;
    }[]
  >;
  readonly metaAllocate: (input: {
    readonly proposals: readonly {
      readonly strategyId: string;
      readonly venueId: string;
      readonly instrumentId: string;
      readonly side: 'BUY' | 'SELL';
      readonly quantityUnits: string;
      readonly rationale: string;
    }[];
    readonly now: UtcInstant;
  }) => Promise<
    readonly {
      readonly strategyId: string;
      readonly venueId: string;
      readonly instrumentId: string;
      readonly side: 'BUY' | 'SELL';
      readonly quantityUnits: string;
      readonly rationale: string;
    }[]
  >;
  readonly writeEvidenceAndBook: (input: {
    readonly cycleId: string;
    readonly scheduleKind: HeliosRunnerScheduleKind;
    readonly now: UtcInstant;
    readonly ordersSubmitted: number;
  }) => Promise<void>;
};

export type HeliosRunnerVenueLane = {
  readonly venueId: string;
  readonly pumpAndReconcile: (input: { readonly now: UtcInstant }) => Promise<{
    readonly ordersSubmitted: number;
    readonly operationIds: readonly string[];
    readonly reconciliationMismatch: boolean;
    readonly mismatchDetail: string | null;
  }>;
  readonly proposeOrder: (input: {
    readonly proposalId: string;
    readonly instrumentId: string;
    readonly side: 'BUY' | 'SELL';
    readonly quantityUnits: string;
    readonly rationale: string;
    readonly kernel: HeliosRunnerKernelGate;
    readonly risk: HeliosRunnerRiskGate;
    readonly strategyId: string;
    readonly now: UtcInstant;
  }) => Promise<'SUBMITTED' | 'BLOCKED' | 'SKIPPED'>;
  readonly cancelOpenOrders: (actor: string) => Promise<void>;
};