/**
 * Bind PRISM on-ramp / off-ramp quotations to executable native market liquidity.
 * Indicative PRISM rail quotes without verified depth are not treated as liquidity.
 */
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { NativeLiquidityState } from './types.ts';

export type PrismRampQuoteView = {
  readonly quoteId: string;
  readonly classification: 'INDICATIVE' | 'EXECUTABLE';
  readonly ramp: 'ON_RAMP' | 'OFF_RAMP';
  readonly at: UtcInstant;
};

export function bindPrismQuotationToLiquidity(input: {
  readonly prismQuote: PrismRampQuoteView;
  readonly liquidity: NativeLiquidityState;
  readonly requiredQuantity: bigint;
}): {
  readonly executable: boolean;
  readonly disclosedInsufficientLiquidity: boolean;
  readonly bestExecutablePrice: bigint | null;
  readonly availableQuantity: bigint;
} {
  if (input.prismQuote.classification !== 'EXECUTABLE') {
    return Object.freeze({
      executable: false,
      disclosedInsufficientLiquidity: true,
      bestExecutablePrice: null,
      availableQuantity: 0n,
    });
  }
  const sideDepth = input.prismQuote.ramp === 'ON_RAMP' ? input.liquidity.executableAskDepth : input.liquidity.executableBidDepth;
  const best = input.prismQuote.ramp === 'ON_RAMP' ? input.liquidity.bestAsk : input.liquidity.bestBid;
  const sufficient = sideDepth >= input.requiredQuantity;
  return Object.freeze({
    executable: sufficient && best !== null,
    disclosedInsufficientLiquidity: !sufficient,
    bestExecutablePrice: best,
    availableQuantity: sideDepth,
  });
}