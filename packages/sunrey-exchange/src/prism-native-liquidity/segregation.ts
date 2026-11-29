import type { LiquiditySegregationBucket } from './taxonomy.ts';

const ALLOWED_FLOWS: ReadonlyMap<LiquiditySegregationBucket, readonly LiquiditySegregationBucket[]> = new Map([
  ['CUSTOMER_NATIVE', ['EXCHANGE_FEES', 'INSTITUTIONAL_SETTLEMENT']],
  ['CUSTOMER_FIAT', ['EXCHANGE_FEES', 'INSTITUTIONAL_SETTLEMENT']],
  ['CORPORATE_TREASURY', ['MARKET_MAKER_INVENTORY']],
  ['MARKET_MAKER_INVENTORY', ['INSTITUTIONAL_SETTLEMENT']],
  ['EXCHANGE_FEES', []],
  ['INSTITUTIONAL_SETTLEMENT', []],
  ['NATIVE_MONETARY_ISSUANCE', []],
]);

export function assertSegregationFlow(
  from: LiquiditySegregationBucket,
  to: LiquiditySegregationBucket,
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (from === 'CUSTOMER_NATIVE' && to === 'MARKET_MAKER_INVENTORY') {
    return { ok: false, reason: 'CUSTOMER_ASSETS_CANNOT_FUND_MARKET_MAKING' };
  }
  if (from === 'CUSTOMER_FIAT' && to === 'MARKET_MAKER_INVENTORY') {
    return { ok: false, reason: 'CUSTOMER_FIAT_CANNOT_FUND_MARKET_MAKING' };
  }
  if (from === 'NATIVE_MONETARY_ISSUANCE' && to === 'MARKET_MAKER_INVENTORY') {
    return { ok: false, reason: 'ISSUANCE_CANNOT_BACKSTOP_MM_LOSSES' };
  }
  const allowed = ALLOWED_FLOWS.get(from) ?? [];
  if (!allowed.includes(to) && from !== to) {
    return { ok: false, reason: 'DISALLOWED_SEGREGATION_FLOW' };
  }
  return { ok: true };
}