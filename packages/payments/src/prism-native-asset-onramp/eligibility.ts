import { NATIVE_TARGET_ASSETS, type FundingPath, type NativeAssetPurchaseIntent } from './types.ts';

export type PurchaseEligibilityInput = {
  readonly intent: NativeAssetPurchaseIntent;
  readonly identityVerified: boolean;
  readonly jurisdictionAllowed: boolean;
  readonly accountActive: boolean;
  readonly sanctionsClear: boolean;
  readonly fundingFinal: boolean;
  readonly availableFundsMinor: bigint;
  readonly exchangeCapable: boolean;
  readonly walletReady: boolean;
  readonly customerAuthorized: boolean;
  readonly dailyLimitRemainingMinor: bigint;
  readonly institutionalPolicyAllowed: boolean;
};

export type PurchaseEligibilityDecision = {
  readonly eligible: boolean;
  readonly reasonCodes: readonly string[];
};

export function assertNativeTargetOnly(asset: string): asset is 'SUNREY' | 'MOONREY' {
  return (NATIVE_TARGET_ASSETS as readonly string[]).includes(asset);
}

export function evaluatePurchaseEligibility(input: PurchaseEligibilityInput): PurchaseEligibilityDecision {
  const reasons: string[] = [];
  if (!assertNativeTargetOnly(input.intent.targetNativeAsset)) {
    reasons.push('PROHIBITED_NATIVE_ASSET');
  }
  if (!input.identityVerified) reasons.push('IDENTITY_REQUIRED');
  if (!input.jurisdictionAllowed) reasons.push('JURISDICTION_BLOCKED');
  if (!input.accountActive) reasons.push('ACCOUNT_INACTIVE');
  if (!input.sanctionsClear) reasons.push('SANCTIONS_BLOCKED');
  if (!input.fundingFinal && !input.intent.reversalRiskAccepted) {
    reasons.push('FUNDING_FINALITY_REQUIRED');
  }
  if (input.availableFundsMinor < input.intent.requestedFundingAmount.minorUnits) {
    reasons.push('INSUFFICIENT_FUNDS');
  }
  if (!input.exchangeCapable) reasons.push('EXCHANGE_UNAVAILABLE');
  if (!input.walletReady) reasons.push('WALLET_NOT_READY');
  if (!input.customerAuthorized) reasons.push('AUTHORIZATION_REQUIRED');
  if (input.dailyLimitRemainingMinor < input.intent.requestedFundingAmount.minorUnits) {
    reasons.push('LIMIT_EXCEEDED');
  }
  if (!input.institutionalPolicyAllowed) reasons.push('INSTITUTIONAL_POLICY_DENIED');
  return Object.freeze({ eligible: reasons.length === 0, reasonCodes: Object.freeze(reasons) });
}

export function fundingPathReversible(path: FundingPath): boolean {
  switch (path) {
    case 'CARD_FUNDING':
      return true;
    case 'EXTERNAL_STABLECOIN_SETTLEMENT':
      return false;
    default:
      return path === 'DOMESTIC_BANK_TRANSFER' ? false : false;
  }
}