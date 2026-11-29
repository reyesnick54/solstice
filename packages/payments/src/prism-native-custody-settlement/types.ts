import type {
  NATIVE_ASSET_SETTLEMENT_INSTRUCTION_SCHEMA,
  NativeSettlementMode,
  NativeSettlementStatus,
  ReconciliationStatus,
} from './constants.ts';

export type FeeObligation = {
  readonly feeAssetId: string;
  readonly feeMinorUnits: bigint;
  readonly payeeRef: string;
};

export type NativeAssetReservation = {
  readonly reservationId: string;
  readonly assetId: string;
  readonly quantityScaled: bigint;
  readonly ownerRef: string;
  readonly purpose: 'EXCHANGE_FILL' | 'WITHDRAWAL' | 'SETTLEMENT';
};

export type FiatReservation = {
  readonly reservationId: string;
  readonly currency: string;
  readonly amountMinor: bigint;
  readonly ownerRef: string;
};

export type CustodyAuthorizationRef = {
  readonly authorizationId: string;
  readonly custodyVaultRef: string;
  readonly signingBoundary: 'QUALIFIED_KMS_OR_HSM' | 'CUSTODY_APPROVAL_REQUIRED';
  readonly unrestrictedPrivateKeyAccess: false;
};

export type NativeAssetSettlementInstruction = {
  readonly schemaVersion: typeof NATIVE_ASSET_SETTLEMENT_INSTRUCTION_SCHEMA;
  readonly settlementId: string;
  readonly orderRef: string;
  readonly fillRef: string;
  readonly settlementCapsuleRef: string;
  readonly buyerRef: string;
  readonly sellerRef: string;
  readonly nativeAssetId: string;
  readonly executedNativeQuantity: bigint;
  readonly fiatConsiderationMinor: bigint;
  readonly settlementCurrency: string;
  readonly feeObligations: readonly FeeObligation[];
  readonly nativeReservation: NativeAssetReservation;
  readonly fiatReservation: FiatReservation;
  readonly custodyAuthorization: CustodyAuthorizationRef;
  readonly applicablePolicyRef: string;
  readonly finalityRequirement: 'BFT_FINALIZED' | 'CUSTODY_CONFIRMED' | 'INTERNAL_ENTITLEMENT';
  readonly evidenceRefs: readonly string[];
  readonly settlementMode: NativeSettlementMode;
  readonly instructionCommitment: string;
};

export type PerFillFinancialSettlement = {
  readonly fillRef: string;
  readonly settlementId: string;
  readonly quantityDelivered: bigint;
  readonly considerationSettledMinor: bigint;
  readonly feesSettledMinor: bigint;
  readonly remainingOrderQuantity: bigint;
  readonly remainingNativeReservation: bigint;
  readonly remainingFiatReservation: bigint;
  readonly settlementStatus: NativeSettlementStatus;
  readonly reconciliationStatus: ReconciliationStatus;
  readonly duplicateFillBlocked: boolean;
};

export type NativeSettlementRecoveryCase = {
  readonly recoveryId: string;
  readonly settlementId: string;
  readonly classification:
    | 'FIAT_COMPLETE_NATIVE_PENDING'
    | 'NATIVE_RESERVATION_FAILURE'
    | 'CHAIN_SUBMISSION_TIMEOUT'
    | 'UNKNOWN_TX_RESULT'
    | 'WORKER_CRASH'
    | 'RECONCILIATION_MISMATCH'
    | 'DUPLICATE_FILL'
    | 'CHAIN_UNAVAILABLE';
  readonly resumable: boolean;
  readonly evidenceRefs: readonly string[];
};