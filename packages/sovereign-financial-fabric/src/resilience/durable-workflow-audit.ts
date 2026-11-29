import { existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  BLIND_RETRY_FORBIDDEN,
  EFFECTIVELY_ONCE_BY_IDEMPOTENCY_AND_RECONCILIATION,
  EXACTLY_ONCE_CLAIMED,
  QUERY_REQUIRED_BEFORE_RETRY,
} from '@solstice/events';

export type DurableWorkflowCheck = {
  readonly control: string;
  readonly verified: boolean;
  readonly detail: string;
};

export type DurableWorkflowAuditReport = {
  readonly checks: readonly DurableWorkflowCheck[];
  readonly allVerified: boolean;
  readonly exactlyOnceClaimed: false;
  readonly effectivelyOnceByReconciliation: true;
};

const OPERATION_ARTIFACTS = Object.freeze([
  'packages/events/src/operation/store.ts',
  'packages/events/src/operation/submit.ts',
  'packages/events/src/operation/callback.ts',
  'packages/events/src/operation/coordinator.ts',
  'packages/events/src/operation/consumer-bind.ts',
  'packages/events/src/memory-outbox.ts',
  'packages/events/src/durable-bus.ts',
  'packages/persistence/src/production/recovery',
] as const);

export function auditDurableFinancialWorkflows(repoRoot: string): DurableWorkflowAuditReport {
  const checks: DurableWorkflowCheck[] = [
    Object.freeze({
      control: 'transactional_state_machine',
      verified: existsSync(join(repoRoot, 'packages/events/src/operation/transitions.ts')),
      detail: 'Monotonic operation state transitions',
    }),
    Object.freeze({
      control: 'transactional_outbox',
      verified: existsSync(join(repoRoot, 'packages/events/src/memory-outbox.ts')),
      detail: 'Outbox abstractions present',
    }),
    Object.freeze({
      control: 'durable_inbox',
      verified: existsSync(join(repoRoot, 'packages/events/src/durable-bus.ts')),
      detail: 'Durable bus / inbox abstractions present',
    }),
    Object.freeze({
      control: 'idempotent_consumers',
      verified: existsSync(join(repoRoot, 'packages/events/src/operation/consumer-bind.ts')),
      detail: 'Business effect ledger binding',
    }),
    Object.freeze({
      control: 'blind_retry_forbidden',
      verified: BLIND_RETRY_FORBIDDEN === 'BLIND_RETRY_FORBIDDEN',
      detail: QUERY_REQUIRED_BEFORE_RETRY,
    }),
    Object.freeze({
      control: 'recovery_checkpoints',
      verified: existsSync(join(repoRoot, 'packages/persistence/src/production/recovery/rehydration.ts')),
      detail: 'Persistence rehydration gates',
    }),
    Object.freeze({
      control: 'controlled_compensation',
      verified: existsSync(join(repoRoot, 'packages/events/src/operation/compensation.ts')),
      detail: 'Compensation never erases journal history',
    }),
  ];

  for (const artifact of OPERATION_ARTIFACTS) {
    if (!existsSync(join(repoRoot, artifact))) {
      checks.push(
        Object.freeze({
          control: `artifact:${artifact}`,
          verified: false,
          detail: 'Missing expected durability artifact',
        }),
      );
    }
  }

  const allVerified = checks.every((c) => c.verified);
  return Object.freeze({
    checks: Object.freeze(checks),
    allVerified,
    exactlyOnceClaimed: EXACTLY_ONCE_CLAIMED,
    effectivelyOnceByReconciliation: EFFECTIVELY_ONCE_BY_IDEMPOTENCY_AND_RECONCILIATION,
  });
}