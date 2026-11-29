import { METL_NATIVE_ASSET_FUNDING_GATE_REF } from './constants.ts';
import type { NativeAssetConversionReference } from './types.ts';

export type ExecutableLiquiditySnapshot = {
  readonly liquidityRef: string;
  readonly assetId: 'SUNREY' | 'MOONREY';
  readonly executableFiatMinor: bigint;
  readonly asOf: string;
  readonly evidenceRef: string;
};

export type NativeConversionEvaluation =
  | { readonly allowed: true; readonly fiatProceedsMinor: bigint }
  | { readonly allowed: false; readonly code: string; readonly message: string };

export function evaluateNativeAssetConversionFunding(input: {
  readonly conversion: NativeAssetConversionReference;
  readonly requiredFiatMinor: bigint;
  readonly liquidity: ExecutableLiquiditySnapshot;
  readonly capabilityGateApproved: boolean;
}): NativeConversionEvaluation {
  if (!input.capabilityGateApproved) {
    return {
      allowed: false,
      code: 'NATIVE_FUNDING_GATE_DENIED',
      message: 'Native asset-funded purchase capability gate not approved',
    };
  }
  if (input.conversion.separateCapabilityGateRef !== METL_NATIVE_ASSET_FUNDING_GATE_REF) {
    return {
      allowed: false,
      code: 'NATIVE_CONVERSION_GATE_INVALID',
      message: 'Conversion reference does not match canonical gate',
    };
  }
  if (input.conversion.executableLiquidityRef !== input.liquidity.liquidityRef) {
    return {
      allowed: false,
      code: 'LIQUIDITY_REF_MISMATCH',
      message: 'Executable liquidity reference mismatch',
    };
  }
  if (input.liquidity.executableFiatMinor < input.requiredFiatMinor) {
    return {
      allowed: false,
      code: 'INSUFFICIENT_EXECUTABLE_LIQUIDITY',
      message: 'Native sale proceeds cannot be inferred from balances or indices alone',
    };
  }
  const slippageAdjusted =
    (input.liquidity.executableFiatMinor * BigInt(10_000 - input.conversion.maxSlippageBps)) / 10_000n;
  if (slippageAdjusted < input.requiredFiatMinor) {
    return {
      allowed: false,
      code: 'SLIPPAGE_EXCEEDED',
      message: 'Executable liquidity does not survive slippage bound',
    };
  }
  return { allowed: true, fiatProceedsMinor: input.requiredFiatMinor };
}