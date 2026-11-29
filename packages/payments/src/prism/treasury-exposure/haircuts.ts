export function applyLiquidityHaircutBps(eligibleMinor: bigint, haircutBps: number, stressSeverityBps: number): bigint {
  const combined = Math.min(10_000, haircutBps + stressSeverityBps);
  const retained = eligibleMinor * BigInt(10_000 - combined);
  return retained / 10_000n;
}

export function uncertaintyRangeBps(pointBps: number, modelUncertaintyBps: number): { readonly lowBps: number; readonly highBps: number } {
  const low = Math.max(0, pointBps - modelUncertaintyBps);
  const high = Math.min(100_000, pointBps + modelUncertaintyBps);
  return Object.freeze({ lowBps: low, highBps: high });
}