import type { Clock } from '../../../config/src/clock.ts';
import type { ComplianceKernel } from '../../../kernel/src/kernel.ts';
import type { KernelFacts } from '../../../kernel/src/proofs.ts';
import { asIntentId, type ActionIntent } from '../../../permissions/src/action-intent.ts';
import type { AuthorizationDecision } from '../../../permissions/src/decision.ts';

export const SPENDABILITY_PRE_EXECUTION_ACTION = 'ATLAS_SPENDABILITY_PRE_EXECUTION' as const;

export function spendabilityPreExecutionIntent(input: {
  readonly actorId: string;
  readonly decisionId: string;
  readonly accountRef: string;
  readonly amountMinor: bigint;
  readonly currency: string;
  readonly clock: Clock;
}): ActionIntent {
  const now = input.clock.now();
  return Object.freeze({
    id: asIntentId(`intent_atlas_${input.decisionId}`),
    actionType: SPENDABILITY_PRE_EXECUTION_ACTION,
    payload: Object.freeze({
      decisionId: input.decisionId,
      /** Scoped account for Execution Authority (ComplianceKernel `scopedAccountId`). */
      accountId: input.accountRef,
      accountRef: input.accountRef,
      amountMinor: input.amountMinor.toString(),
      currency: input.currency,
    }),
    idempotencyKey: `atlas-pre-exec:${input.decisionId}`,
    actorId: input.actorId,
    requestedAt: now,
    purpose: 'TREASURY_OPERATIONS',
  });
}

export function gateSpendabilityExecution(
  kernel: ComplianceKernel,
  intent: ActionIntent,
  facts: KernelFacts,
): AuthorizationDecision {
  return kernel.submit(intent, facts);
}