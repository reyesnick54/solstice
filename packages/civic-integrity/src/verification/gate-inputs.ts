import type { BridgeModel } from './bridging.ts';
import { trustedCoreClaimIntercept } from './trusted-core.ts';

export type GateBridgingInterceptInput = Readonly<{
  readonly claimId: string;
  readonly coreModel: BridgeModel;
  readonly coreRatingCount: number;
  readonly minCoreRatings?: number;
}>;

/** Trusted-core claim intercept exposed for `src/gate` (P6.8). */
export function gateClaimInterceptFromTrustedCore(input: GateBridgingInterceptInput): bigint | null {
  return trustedCoreClaimIntercept(
    input.minCoreRatings === undefined
      ? {
          coreModel: input.coreModel,
          claimId: input.claimId,
          coreRatingCount: input.coreRatingCount,
        }
      : {
          coreModel: input.coreModel,
          claimId: input.claimId,
          coreRatingCount: input.coreRatingCount,
          minCoreRatings: input.minCoreRatings,
        },
  );
}