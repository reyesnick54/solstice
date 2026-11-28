/**
 * SFF3-019 — PRISM Sovereign Asset Firewall canonical decision vocabulary.
 */

import type { MonetaryAssetClassification } from '@solstice/sunrey-chain/closed-native-economy';

export const PRISM_SOVEREIGN_FIREWALL_SCHEMA = 'sunrey.prism.sovereign-asset-firewall.v1' as const;
export const PRISM_SFF3_019_REFERENCE = 'SFF3-019' as const;

export const ASSET_ADMISSION_POLICY_VERSION = Object.freeze({
  closedNativeEconomy: 'sunrey.closed-native-economy.v1',
  prismSettlement: 'sunrey.prism.settlement-boundary.v1',
  sovereignFirewall: PRISM_SOVEREIGN_FIREWALL_SCHEMA,
} as const);

export const ASSET_ADMISSION_SUBSYSTEMS = [
  'API_ADMISSION',
  'EXCHANGE_LISTING',
  'TRADING_PAIR',
  'ORDER_VALIDATION',
  'CUSTODY_ADMISSION',
  'WALLET_CREATION',
  'EXTERNAL_DEPOSIT',
  'PAYMENT_PROVIDER',
  'SETTLEMENT_INSTRUMENT',
  'CHAIN_REGISTRATION',
  'PROVIDER_RUNTIME',
  'LEDGER_POSTING',
] as const;
export type AssetAdmissionSubsystem = (typeof ASSET_ADMISSION_SUBSYSTEMS)[number];

export const ASSET_ADMISSION_ACTIONS = [
  'NATIVE_LIST',
  'LIST_EXTERNAL_CRYPTO',
  'ADD_EXTERNAL_TRADING_PAIR',
  'PLACE_ORDER',
  'CREATE_WALLET',
  'CREDIT_NATIVE_WALLET',
  'EXTERNAL_STABLECOIN_FUNDING',
  'SELECT_SETTLEMENT_INSTRUMENT',
  'REGISTER_CHAIN_CURRENCY',
  'WRAP_OR_BRIDGE',
  'COLLATERALIZE',
  'LEGACY_CONFIG_BYPASS',
] as const;
export type AssetAdmissionAction = (typeof ASSET_ADMISSION_ACTIONS)[number];

export type AssetAdmissionAuthorizationStatus = 'AUTHORIZED' | 'DENIED' | 'ESCALATE_OPERATIONS';

export type AssetAdmissionRequestedIdentity = {
  readonly issuerId?: string;
  readonly externalNetwork?: string;
  readonly contractIdentifier?: string | null;
  readonly declaredSymbol?: string;
  readonly nativeAssetId?: string;
  readonly instrumentId?: string;
  readonly marketFamily?: string;
  readonly providerReference?: string;
  readonly actionHintsDepositClaim?: boolean;
};

export type AssetAdmissionDecision = {
  readonly schema: typeof PRISM_SOVEREIGN_FIREWALL_SCHEMA;
  readonly reference: typeof PRISM_SFF3_019_REFERENCE;
  readonly decisionId: string;
  readonly requestedIdentity: AssetAdmissionRequestedIdentity;
  readonly assetClassification: MonetaryAssetClassification;
  readonly requestedAction: AssetAdmissionAction;
  readonly subsystem: AssetAdmissionSubsystem;
  readonly providerReference: string | null;
  readonly policyVersion: typeof ASSET_ADMISSION_POLICY_VERSION;
  readonly authorizationStatus: AssetAdmissionAuthorizationStatus;
  readonly decisionReason: string;
  readonly reasonCodes: readonly string[];
  readonly evidenceRef: string;
  readonly decisionExpiresAtUtc: string;
  readonly kernelCorrelationRequired: boolean;
  readonly executionAuthorityRequired: boolean;
  readonly mintsNative: false;
  readonly altersNativeSupply: false;
};

export type FirewallBypassSignal = {
  readonly observedAtUtc: string;
  readonly subsystem: AssetAdmissionSubsystem;
  readonly action: AssetAdmissionAction;
  readonly reasonCodes: readonly string[];
  readonly identityFingerprint: string;
  readonly evidenceRef: string;
};