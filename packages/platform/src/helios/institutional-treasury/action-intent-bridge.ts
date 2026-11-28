import type { Clock } from '@solstice/config';
import { asAccountId } from '@solstice/domain';
import { Money } from '@solstice/money';
import { asIntentId, type ActionIntent } from '@solstice/permissions';
import { ACTION_TYPES } from '@solstice/permissions';
import type { TreasuryRecommendationId } from './ids.ts';

/**
 * Materializes a non-executable treasury proposal intent for Kernel review.
 * Helios does not submit or execute this intent.
 */
export function buildTreasuryRecommendationIntent(input: {
  readonly actorId: string;
  readonly recommendationId: TreasuryRecommendationId;
  readonly institutionId: string;
  readonly sourceAccountRef: string;
  readonly destinationAccountRef: string;
  readonly amountMinor: bigint;
  readonly currency: string;
  readonly narrative: string;
  readonly requestedAt: ReturnType<Clock['now']>;
}): ActionIntent {
  return Object.freeze({
    id: asIntentId(`intent_helios_treasury_${input.recommendationId}`),
    actionType: ACTION_TYPES.PROPOSE_TREASURY_REBALANCE,
    payload: Object.freeze({
      accountId: asAccountId(input.institutionId),
      proposalId: String(input.recommendationId),
      sourceTreasuryAccountId: input.sourceAccountRef,
      destinationTreasuryAccountId: input.destinationAccountRef,
      amount: Money.fromMinorUnits(input.amountMinor, input.currency),
      narrative: `${input.narrative} [Helios recommendation; human authorization required]`,
    }),
    idempotencyKey: `helios-treasury-rec:${input.recommendationId}`,
    actorId: input.actorId,
    requestedAt: input.requestedAt,
    purpose: 'TREASURY_OPERATIONS',
  });
}