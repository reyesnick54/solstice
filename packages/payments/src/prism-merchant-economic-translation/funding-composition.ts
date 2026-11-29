import { createHash } from 'node:crypto';

import { PRISM_METL_POSTURE } from './constants.ts';
import {
  assertAccessV1TokenConversionZero,
  assertFundingBucketsDistinct,
  assertNoEntitlementAsTransferableCurrency,
} from './invariants.ts';
import type { FundingComponent, MerchantFundingComposition, MerchantPaymentIntent } from './types.ts';
import type { AccountingBucket, FundingSourceKind } from './taxonomy.ts';

export type ComposeFundingInput = {
  readonly intent: MerchantPaymentIntent;
  readonly availableCustomerFiatMinor: bigint;
  readonly accessEntitlementFundedMinor: bigint;
  readonly corporateTreasuryMinor: bigint;
  readonly srSaleProceedsMinor: bigint;
  readonly mrSaleProceedsMinor: bigint;
  readonly externalFiatFundingMinor: bigint;
  readonly priorEntitlementConsumptions: ReadonlySet<string>;
};

const BUCKET_BY_KIND: Record<FundingSourceKind, AccountingBucket> = {
  CUSTOMER_FIAT_BALANCE: 'CUSTOMER_FIAT',
  EXTERNAL_FIAT_FUNDING: 'CUSTOMER_FIAT',
  ACCESS_ENTITLEMENT: 'ACCESS_ENTITLEMENT_ALLOCATION',
  CORPORATE_INSTITUTIONAL: 'CORPORATE_TREASURY',
  SR_SALE_PROCEEDS: 'NATIVE_SALE_PROCEEDS',
  MR_SALE_PROCEEDS: 'NATIVE_SALE_PROCEEDS',
};

function digestForDuplicateGuard(intentId: string, entitlementRef: string | null): string {
  return createHash('sha256').update(`${intentId}:${entitlementRef ?? 'none'}`).digest('hex');
}

function pickAvailableMinor(kind: FundingSourceKind, input: ComposeFundingInput): bigint {
  switch (kind) {
    case 'CUSTOMER_FIAT_BALANCE':
      return input.availableCustomerFiatMinor;
    case 'EXTERNAL_FIAT_FUNDING':
      return input.externalFiatFundingMinor;
    case 'ACCESS_ENTITLEMENT':
      return input.accessEntitlementFundedMinor;
    case 'CORPORATE_INSTITUTIONAL':
      return input.corporateTreasuryMinor;
    case 'SR_SALE_PROCEEDS':
      return input.srSaleProceedsMinor;
    case 'MR_SALE_PROCEEDS':
      return input.mrSaleProceedsMinor;
    default:
      return 0n;
  }
}

export function composeMerchantFunding(
  input: ComposeFundingInput,
): { readonly composition: MerchantFundingComposition | null; readonly failure: { code: string; message: string } | null } {
  const intent = input.intent;
  const needed = intent.purchaseAmountMinor;

  if (intent.accessEntitlementRef && input.priorEntitlementConsumptions.has(intent.accessEntitlementRef)) {
    return {
      composition: null,
      failure: { code: 'DUPLICATE_ENTITLEMENT_CONSUMPTION', message: 'Access entitlement already consumed' },
    };
  }

  const primaryMinor = pickAvailableMinor(intent.selectedFundingSource, input);
  const components: FundingComponent[] = [];

  if (primaryMinor >= needed) {
    components.push(
      Object.freeze({
        componentId: `fund:${intent.paymentIntentId}:primary`,
        kind: intent.selectedFundingSource,
        amountMinor: needed,
        currency: intent.currency,
        accountingBucket: BUCKET_BY_KIND[intent.selectedFundingSource],
        sourceRef:
          intent.selectedFundingSource === 'ACCESS_ENTITLEMENT'
            ? (intent.accessEntitlementRef ?? 'missing-entitlement')
            : intent.customerRef,
        authorizationRef: intent.authorizationRef,
        consumed: false,
      }),
    );
  } else {
    return {
      composition: null,
      failure: {
        code: 'INSUFFICIENT_FUNDING',
        message: `selected funding source cannot cover ${needed.toString()} minor units`,
      },
    };
  }

  const distinct = assertFundingBucketsDistinct(components);
  if (distinct) {
    return { composition: null, failure: distinct };
  }
  const entitlement = assertNoEntitlementAsTransferableCurrency(components);
  if (entitlement) {
    return { composition: null, failure: entitlement };
  }

  const composition: MerchantFundingComposition = Object.freeze({
    schemaVersion: 'prism.merchant-funding-composition.v1',
    compositionId: `mfc:${intent.paymentIntentId}`,
    paymentIntentId: intent.paymentIntentId,
    totalMinor: needed,
    currency: intent.currency,
    components: Object.freeze(components),
    tokenConversionContributionMinor: PRISM_METL_POSTURE.tokenConversionContributionAtLaunch,
    duplicateGuardDigest: digestForDuplicateGuard(intent.paymentIntentId, intent.accessEntitlementRef),
  });

  const zero = assertAccessV1TokenConversionZero(composition);
  if (zero) {
    return { composition: null, failure: zero };
  }

  return { composition, failure: null };
}