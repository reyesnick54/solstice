/**
 * Segregated external settlement perimeter — stablecoins must not enter native SunRey economy.
 */

export type PerimeterViolation =
  | 'NATIVE_WALLET_ASSET'
  | 'EXCHANGE_LISTING'
  | 'CHAIN_WRAP'
  | 'SR_MR_MINT'
  | 'UNAUTHORIZED_COLLATERAL'
  | 'COMPETING_LEDGER';

export type PerimeterCheckInput = {
  readonly action:
    | 'HOLD_IN_NATIVE_WALLET'
    | 'LIST_ON_EXCHANGE'
    | 'WRAP_ON_CHAIN'
    | 'MINT_SR_MR'
    | 'POST_COLLATERAL'
    | 'OPEN_SHADOW_LEDGER';
};

export type PerimeterCheckResult =
  | { readonly allowed: false; readonly violation: PerimeterViolation }
  | { readonly allowed: true; readonly perimeter: 'EXTERNAL_SETTLEMENT_ONLY' };

export function evaluateExternalSettlementPerimeter(input: PerimeterCheckInput): PerimeterCheckResult {
  const map: Record<PerimeterCheckInput['action'], PerimeterViolation> = {
    HOLD_IN_NATIVE_WALLET: 'NATIVE_WALLET_ASSET',
    LIST_ON_EXCHANGE: 'EXCHANGE_LISTING',
    WRAP_ON_CHAIN: 'CHAIN_WRAP',
    MINT_SR_MR: 'SR_MR_MINT',
    POST_COLLATERAL: 'UNAUTHORIZED_COLLATERAL',
    OPEN_SHADOW_LEDGER: 'COMPETING_LEDGER',
  };
  return Object.freeze({
    allowed: false,
    violation: map[input.action],
  });
}