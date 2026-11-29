export const PRISM_NATIVE_CUSTODY_SETTLEMENT_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-prism-native-custody-settlement',
  schemaVersion: 'sunrey.sff3.prism.native-custody-settlement.v1',
  environment: 'simulation' as const,
  productionActivated: false,
  mayPostLedger: false,
  mayMutateNativeSupply: false,
  mayIssueExecutionAuthority: false,
  mayActivateLiveProviders: false,
});

export const NATIVE_ASSET_SETTLEMENT_INSTRUCTION_SCHEMA =
  'sunrey.prism.native-asset-settlement-instruction.v1' as const;

export const PRISM_NATIVE_SETTLEMENT_EVIDENCE_KIND = 'PRISM_NATIVE_ASSET_SETTLEMENT' as const;

export const NATIVE_SETTLEMENT_MODES = [
  'INTERNAL_CUSTODIAL_ENTITLEMENT',
  'NATIVE_ON_CHAIN_WALLET',
  'CUSTODY_TO_WALLET_WITHDRAWAL',
  'WALLET_TO_CUSTODY_DEPOSIT',
  'INSTITUTIONAL_CUSTODY',
] as const;

export type NativeSettlementMode = (typeof NATIVE_SETTLEMENT_MODES)[number];

export const NATIVE_SETTLEMENT_STATUSES = [
  'PENDING',
  'RESERVED',
  'SETTLING',
  'DELIVERED',
  'COMPLETED',
  'FAILED',
  'REQUIRES_RECOVERY',
  'RECONCILIATION_MISMATCH',
] as const;

export type NativeSettlementStatus = (typeof NATIVE_SETTLEMENT_STATUSES)[number];

export const RECONCILIATION_STATUSES = ['MATCHED', 'PENDING_TX', 'SHORTFALL', 'SEGREGATION_BREACH'] as const;
export type ReconciliationStatus = (typeof RECONCILIATION_STATUSES)[number];

export const REQUIRED_CHAIN_FINALITY = 'BFT_FINALIZED' as const;