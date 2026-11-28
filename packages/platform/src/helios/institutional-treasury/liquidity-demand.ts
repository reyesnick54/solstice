import type { InstitutionalTreasuryState, LiquidityDemandEstimate } from './types.ts';

function sumOutgoing(state: InstitutionalTreasuryState, currency: string, horizonMs: bigint): bigint {
  const end = Date.parse(state.asOf) + Number(horizonMs);
  let total = 0n;
  for (const row of state.expectedOutgoing) {
    if (row.currency !== currency) continue;
    if (Date.parse(row.dueAt) <= end) total += row.amountMinor;
  }
  return total;
}

function sumPending(state: InstitutionalTreasuryState, currency: string): bigint {
  let total = 0n;
  for (const row of state.pendingObligations) {
    if (row.currency !== currency || row.direction !== 'OUTBOUND') continue;
    total += row.amountMinor;
  }
  return total;
}

export function estimateLiquidityDemand(input: {
  readonly state: InstitutionalTreasuryState;
  readonly currency: string;
  readonly horizonMs: bigint;
  readonly stressOverlayMinor?: bigint;
}): LiquidityDemandEstimate {
  const scheduled = sumOutgoing(input.state, input.currency, input.horizonMs);
  const pending = sumPending(input.state, input.currency);
  const historicalPattern = scheduled / 10n;
  const contractual = pending;
  const customerActivity = (scheduled * 8n) / 100n;
  const providerSettlement = input.state.providerExposure
    .filter((p) => p.currency === input.currency)
    .reduce((acc, p) => acc + (p.stale ? p.reportedAvailableMinor / 20n : p.reportedAvailableMinor / 100n), 0n);
  const stressOverlay = input.stressOverlayMinor ?? 0n;
  const total = scheduled + historicalPattern + contractual + customerActivity + providerSettlement + stressOverlay;

  return Object.freeze({
    currency: input.currency,
    horizonMs: input.horizonMs,
    scheduledPaymentsMinor: scheduled,
    historicalPatternMinor: historicalPattern,
    contractualMinor: contractual,
    pendingWithdrawalsMinor: pending,
    customerActivityMinor: customerActivity,
    providerSettlementMinor: providerSettlement,
    stressOverlayMinor: stressOverlay,
    totalDemandMinor: total,
  });
}