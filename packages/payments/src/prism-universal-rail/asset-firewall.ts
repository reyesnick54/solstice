import { evaluatePrismProviderSettlement } from '../prism/boundary.ts';

/**
 * Sovereign Asset Firewall gate for PRISM funding methods.
 * External cryptocurrency funding is rejected; stablecoin settlement
 * must pass the PRISM provider boundary without minting native assets.
 */
export type AssetFirewallDecision =
  | { readonly allowed: true; readonly code: 'FIAT_OR_APPROVED_PROVIDER' }
  | { readonly allowed: false; readonly code: 'NATIVE_CRYPTO_FUNDING_FORBIDDEN' | 'PRISM_BOUNDARY_REFUSED' };

export function evaluateFundingAssetFirewall(input: {
  readonly fundingMethod: string;
  readonly declaredAssetSymbol?: string;
  readonly issuerIdentity?: string;
  readonly externalNetwork?: string;
  readonly contractIdentifier?: string | null;
  readonly providerIdentity?: string;
}): AssetFirewallDecision {
  if (input.fundingMethod === 'STABLECOIN_PROVIDER') {
    const decision = evaluatePrismProviderSettlement({
      issuerIdentity: input.issuerIdentity ?? 'circle',
      externalNetwork: input.externalNetwork ?? 'ethereum-simulation',
      contractIdentifier: input.contractIdentifier ?? '0xsim_usdc',
      providerIdentity: input.providerIdentity ?? 'prism-settlement-sim',
      transactionType: 'STABLECOIN_INBOUND_PROVIDER',
      confirmationId: 'firewall-eval',
    });
    if (!decision.ok) {
      return { allowed: false, code: 'PRISM_BOUNDARY_REFUSED' };
    }
    return { allowed: true, code: 'FIAT_OR_APPROVED_PROVIDER' };
  }

  const sym = (input.declaredAssetSymbol ?? '').toUpperCase();
  const cryptoFunding =
    input.fundingMethod === 'WALLET' &&
    (sym === 'BTC' ||
      sym === 'ETH' ||
      sym === 'USDC' ||
      sym === 'USDT' ||
      sym.endsWith('_COIN') ||
      sym === 'SR' ||
      sym === 'MR');

  if (cryptoFunding) {
    return { allowed: false, code: 'NATIVE_CRYPTO_FUNDING_FORBIDDEN' };
  }

  return { allowed: true, code: 'FIAT_OR_APPROVED_PROVIDER' };
}