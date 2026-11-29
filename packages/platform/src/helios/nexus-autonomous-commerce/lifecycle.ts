import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';

import type { CommerceTaskLifecycleState, HeliosAutonomousCommerceTask } from './types.ts';

const TRANSITIONS: Readonly<Record<CommerceTaskLifecycleState, readonly CommerceTaskLifecycleState[]>> =
  Object.freeze({
    CREATED: ['DISCOVERY_PENDING', 'CANCELLED', 'EXCEPTION'],
    DISCOVERY_PENDING: ['NEGOTIATING', 'CANCELLED', 'EXPIRED', 'EXCEPTION'],
    NEGOTIATING: ['PROPOSAL_READY', 'CANCELLED', 'EXPIRED', 'EXCEPTION'],
    PROPOSAL_READY: ['AUTHORIZATION_PENDING', 'CANCELLED', 'EXCEPTION'],
    AUTHORIZATION_PENDING: ['APPROVED', 'CANCELLED', 'EXCEPTION'],
    APPROVED: ['RESOURCE_RESERVED', 'CANCELLED', 'EXCEPTION'],
    RESOURCE_RESERVED: ['DELIVERY_PENDING', 'CANCELLED', 'EXCEPTION'],
    DELIVERY_PENDING: ['SETTLEMENT_PENDING', 'EXCEPTION', 'CANCELLED'],
    SETTLEMENT_PENDING: ['COMPLETED', 'EXCEPTION'],
    COMPLETED: [],
    CANCELLED: [],
    EXPIRED: [],
    EXCEPTION: [],
  });

export function createCommerceTask(input: {
  readonly agentRef: string;
  readonly principalRef: string;
  readonly objective: string;
  readonly createdAt: UtcInstant;
  readonly financialBudgetMinor: bigint;
  readonly computationalBudgetUnits: number;
}): HeliosAutonomousCommerceTask {
  return Object.freeze({
    taskId: `hact_${randomUUID()}`,
    agentRef: input.agentRef,
    principalRef: input.principalRef,
    objective: input.objective,
    lifecycleState: 'CREATED',
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
    computationalBudgetUnits: input.computationalBudgetUnits,
    computationalUnitsConsumed: 0,
    financialBudgetMinor: input.financialBudgetMinor,
    financialCommittedMinor: 0n,
    selectedProviderRef: null,
    performanceDigest: null,
  });
}

export function transitionCommerceTask(
  task: HeliosAutonomousCommerceTask,
  next: CommerceTaskLifecycleState,
  nowUtc: UtcInstant,
): HeliosAutonomousCommerceTask | null {
  const allowed = TRANSITIONS[task.lifecycleState] ?? [];
  if (!allowed.includes(next)) {
    return null;
  }
  return Object.freeze({
    ...task,
    lifecycleState: next,
    updatedAt: nowUtc,
  });
}

export function consumeComputationalBudget(
  task: HeliosAutonomousCommerceTask,
  units: number,
): { readonly task: HeliosAutonomousCommerceTask; readonly ok: boolean } {
  const nextConsumed = task.computationalUnitsConsumed + units;
  if (nextConsumed > task.computationalBudgetUnits) {
    return { task, ok: false };
  }
  return {
    ok: true,
    task: Object.freeze({ ...task, computationalUnitsConsumed: nextConsumed }),
  };
}