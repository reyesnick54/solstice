import { METL_NATIVE_ASSET_FUNDING_GATE_REF, PRISM_METL_POSTURE } from './constants.ts';
import type { FundingComponent, MerchantFundingComposition, MerchantPaymentIntent } from './types.ts';

export type InvariantFailure = { readonly code: string; readonly message: string };

export function assertAccessV1TokenConversionZero(composition: MerchantFundingComposition): InvariantFailure | null {
  if (composition.tokenConversionContributionMinor !== PRISM_METL_POSTURE.tokenConversionContributionAtLaunch) {
    return {
      code: 'TOKEN_CONVERSION_NON_ZERO',
      message: 'Access V1 requires tokenConversionContribution to remain zero',
    };
  }
  return null;
}

export function assertFundingBucketsDistinct(components: readonly FundingComponent[]): InvariantFailure | null {
  const seen = new Set<string>();
  for (const component of components) {
    const key = `${component.kind}:${component.sourceRef}:${component.accountingBucket}`;
    if (seen.has(key)) {
      return {
        code: 'DUPLICATE_FUNDING_APPLICATION',
        message: `duplicate funding application for ${key}`,
      };
    }
    seen.add(key);
  }
  return null;
}

export function assertNoEntitlementAsTransferableCurrency(components: readonly FundingComponent[]): InvariantFailure | null {
  for (const component of components) {
    if (component.kind === 'ACCESS_ENTITLEMENT' && component.accountingBucket !== 'ACCESS_ENTITLEMENT_ALLOCATION') {
      return {
        code: 'ENTITLEMENT_MISCLASSIFIED',
        message: 'Access entitlements must remain in ACCESS_ENTITLEMENT_ALLOCATION accounting',
      };
    }
  }
  return null;
}

export function assertNativeConversionGated(intent: MerchantPaymentIntent): InvariantFailure | null {
  if (!intent.nativeAssetConversionRef) {
    return null;
  }
  if (intent.nativeAssetConversionRef.separateCapabilityGateRef !== METL_NATIVE_ASSET_FUNDING_GATE_REF) {
    return {
      code: 'NATIVE_CONVERSION_GATE_MISSING',
      message: 'Native asset conversion requires approved capability gate reference',
    };
  }
  return null;
}

export function assertAuthorizationPresentForSettlement(intent: MerchantPaymentIntent): InvariantFailure | null {
  if (intent.status === 'AUTHORIZED' || intent.status === 'SETTLEMENT_PENDING' || intent.status === 'SETTLED') {
    if (!intent.authorizationRef) {
      return { code: 'AUTHORIZATION_REQUIRED', message: 'Settlement phases require authorization reference' };
    }
  }
  return null;
}