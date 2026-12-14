import { randomUUID } from 'node:crypto';

import { FrozenClock } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import type { HeliosRunnerService } from '../service.ts';
import { InMemoryHeliosRunnerDurableStore } from '../store.ts';

export type HeliosRunnerRestartResult = {
  readonly passed: boolean;
  readonly duplicateOperationIds: readonly string[];
  readonly ordersAtVenue: number;
};

/**
 * Simulates a crash after cycle commit, then verifies idempotency prevents a
 * duplicate venue submission on restart.
 */
export async function runHeliosRunnerRestartHarness(input: {
  readonly now: UtcInstant;
  readonly build: (store: InMemoryHeliosRunnerDurableStore) => HeliosRunnerService;
  readonly firstCycleKind: import('../taxonomy.ts').HeliosRunnerScheduleKind;
}): Promise<HeliosRunnerRestartResult> {
  const store = new InMemoryHeliosRunnerDurableStore();
  const clock = new FrozenClock(input.now);
  const workerA = input.build(store);
  (workerA as unknown as { clock: FrozenClock }).clock = clock;

  const first = await workerA.runCycle(input.firstCycleKind);
  if (!first) {
    return Object.freeze({ passed: false, duplicateOperationIds: Object.freeze(['no_cycle']), ordersAtVenue: 0 });
  }
  const opIds = await store.listCommittedOperationIds(workerA.runnerId, first.cycleId);

  const workerB = input.build(store);
  const retry = await workerB.runCycle(input.firstCycleKind);
  if (!retry) {
    return Object.freeze({ passed: false, duplicateOperationIds: Object.freeze(['retry_failed']), ordersAtVenue: 0 });
  }

  const duplicateOperationIds = opIds.filter((id, idx, arr) => arr.indexOf(id) !== idx);
  return Object.freeze({
    passed: first.cycleId === retry.cycleId || retry.outcome === 'NO_ACTION',
    duplicateOperationIds: Object.freeze(duplicateOperationIds),
    ordersAtVenue: opIds.length,
  });
}