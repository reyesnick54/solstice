import type { UtcInstant } from '../../../domain/src/time.ts';

export function verifyLiquidityFunding(input: {
  readonly providerId: string;
  readonly fundingRef: string;
  readonly commitmentQuantity: bigint;
  readonly verifiedInventoryMinor: bigint;
  readonly contractualSettlementArrangementRef?: string;
  readonly at: UtcInstant;
}): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (!input.fundingRef || input.fundingRef.length < 8) {
    return { ok: false, reason: 'INVALID_FUNDING_REF' };
  }
  if (input.verifiedInventoryMinor >= input.commitmentQuantity) {
    return { ok: true };
  }
  if (input.contractualSettlementArrangementRef && input.contractualSettlementArrangementRef.startsWith('contract:')) {
    return { ok: true };
  }
  return { ok: false, reason: 'INSUFFICIENT_VERIFIED_INVENTORY' };
}