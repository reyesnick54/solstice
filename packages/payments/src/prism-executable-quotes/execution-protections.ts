import type { OrderBookDepthResult } from './depth.ts';
import type { ExecutionProtectionPolicy } from './types.ts';

export type ProtectionEvaluation = {
  readonly ok: boolean;
  readonly reasons: readonly string[];
};

export function evaluateExecutionProtections(
  depth: OrderBookDepthResult,
  policy: ExecutionProtectionPolicy,
  quoteCurrency: string,
): ProtectionEvaluation {
  const reasons: string[] = [];
  if (policy.minimumReceivedMinor !== null && depth.executableQuantity < policy.minimumReceivedMinor) {
    reasons.push('MINIMUM_RECEIVED_NOT_MET');
  }
  if (policy.maximumTotalCostMinor !== null && depth.netConsideration > policy.maximumTotalCostMinor) {
    reasons.push('MAXIMUM_TOTAL_COST_EXCEEDED');
  }
  if (
    policy.maximumSlippageBps !== null &&
    depth.estimatedSlippageBps !== null &&
    depth.estimatedSlippageBps > policy.maximumSlippageBps
  ) {
    reasons.push('MAX_SLIPPAGE_EXCEEDED');
  }
  if (!policy.partialFillAllowed && depth.remainingUnfilledQuantity > 0n) {
    reasons.push('PARTIAL_FILL_NOT_PERMITTED');
  }
  if (policy.timeInForce === 'FOK' && depth.remainingUnfilledQuantity > 0n) {
    reasons.push('FOK_NOT_FULLY_FILLABLE');
  }
  if (quoteCurrency.length === 0) {
    reasons.push('QUOTE_CURRENCY_REQUIRED');
  }
  return Object.freeze({ ok: reasons.length === 0, reasons: Object.freeze(reasons) });
}