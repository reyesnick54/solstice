/**
 * SFF3-024 — PRISM Native Asset Fiat On-Ramp shared types.
 * Simulation only. Funding never mints native cryptocurrency.
 */

import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { Money } from '../../../money/src/money.ts';

export const NATIVE_ONRAMP_SCHEMA = 'sunrey.sff3.prism.native-asset-onramp.v1' as const;

export const NATIVE_TARGET_ASSETS = ['SUNREY', 'MOONREY'] as const;
export type NativeTargetAsset = (typeof NATIVE_TARGET_ASSETS)[number];

export const FUNDING_PATHS = [
  'FIAT_ACCOUNT_BALANCE',
  'DOMESTIC_BANK_TRANSFER',
  'INTERNATIONAL_BANK_TRANSFER',
  'CARD_FUNDING',
  'REGULATED_PAYMENT_PROVIDER',
  'EXTERNAL_STABLECOIN_SETTLEMENT',
] as const;
export type FundingPath = (typeof FUNDING_PATHS)[number];

export const FUNDING_LIFECYCLE_STATES = [
  'FUNDING_REQUESTED',
  'FUNDING_INSTRUCTIONS_ISSUED',
  'FUNDS_DETECTED',
  'COMPLIANCE_PENDING',
  'FUNDING_FINALITY_PENDING',
  'FUNDING_VERIFIED',
  'FIAT_CREDIT_AUTHORIZED',
  'FIAT_CREDITED',
  'FUNDING_REJECTED',
  'FUNDING_DISPUTED',
  'FUNDING_EXCEPTION',
] as const;
export type FundingLifecycleState = (typeof FUNDING_LIFECYCLE_STATES)[number];

export const PURCHASE_USER_STATES = [
  'FUNDING_PENDING',
  'FUNDS_AVAILABLE',
  'QUOTE_AVAILABLE',
  'AUTHORIZATION_PENDING',
  'PURCHASE_AUTHORIZED',
  'ORDER_SUBMITTED',
  'PARTIALLY_FILLED',
  'FILLED',
  'SETTLEMENT_PENDING',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
  'REJECTED',
  'EXCEPTION',
] as const;
export type PurchaseUserState = (typeof PURCHASE_USER_STATES)[number];

export const PURCHASE_EXECUTION_PREFERENCES = ['MARKET', 'LIMIT', 'BEST_EFFORT'] as const;
export type PurchaseExecutionPreference = (typeof PURCHASE_EXECUTION_PREFERENCES)[number];

export type ComplianceEvidenceRef = {
  readonly evidenceVaultRef: string;
  readonly sealedAt: UtcInstant;
  readonly kind: string;
};

export type AuthorizationReference = {
  readonly authorizationRef: string;
  readonly kernelDecisionRef: string | null;
  readonly executionAuthorityDigest: string | null;
  readonly authorizedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
};

export type NativeAssetPurchaseIntent = {
  readonly purchaseId: string;
  readonly customerId: string;
  readonly fundingSource: FundingPath;
  readonly fundingCurrency: CurrencyCode;
  readonly requestedFundingAmount: Money;
  readonly targetNativeAsset: NativeTargetAsset;
  readonly targetWalletRef: string;
  readonly purchaseExecutionPreference: PurchaseExecutionPreference;
  readonly maximumFees: Money;
  readonly minimumAcceptableNativeQuantity: bigint;
  readonly quoteReference: string | null;
  readonly complianceEvidence: readonly ComplianceEvidenceRef[];
  readonly authorizationReference: AuthorizationReference | null;
  readonly expiresAt: UtcInstant;
  readonly idempotencyKey: string;
  readonly createdAt: UtcInstant;
  readonly updatedAt: UtcInstant;
  readonly userState: PurchaseUserState;
  readonly fundingState: FundingLifecycleState;
  readonly fundingId: string | null;
  readonly capsuleCommitmentId: string | null;
  readonly atlasCertificateDigest: string | null;
  readonly nativeDeliveredQuantity: bigint;
  readonly fiatReservedMinor: bigint;
  readonly exchangeOrderRef: string | null;
  readonly reversalRiskAccepted: boolean;
  readonly mintsNative: false;
};

export type FundingInstruction = {
  readonly fundingId: string;
  readonly customerId: string;
  readonly path: FundingPath;
  readonly currency: CurrencyCode;
  readonly amount: Money;
  readonly providerRef: string;
  readonly instructions: Record<string, unknown>;
  readonly reversible: boolean;
  readonly createdAt: UtcInstant;
  readonly state: FundingLifecycleState;
  readonly providerConfirmationId: string | null;
  readonly creditedJournalRef: string | null;
  readonly idempotencyKey: string;
};

export type FiatFundingBalance = {
  readonly accountId: string;
  readonly currency: CurrencyCode;
  readonly confirmedMinor: bigint;
  readonly restrictedMinor: bigint;
  readonly availableMinor: bigint;
  readonly reservedForPurchaseMinor: bigint;
  readonly providerFeesMinor: bigint;
};