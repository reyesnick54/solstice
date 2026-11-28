/**
 * External settlement instrument registry (metadata). Tickers alone are
 * insufficient. Native stablecoin issuance never flows from this registry.
 */

import { createHash } from 'node:crypto';

export const EXTERNAL_SETTLEMENT_INSTRUMENT_SCHEMA = 'sunrey.external-settlement-instrument.v1' as const;

export const EXTERNAL_SETTLEMENT_RISK_CLASSES = ['LOW', 'MEDIUM', 'HIGH', 'PROHIBITED'] as const;
export type ExternalSettlementRiskClass = (typeof EXTERNAL_SETTLEMENT_RISK_CLASSES)[number];

export const EXTERNAL_SETTLEMENT_ACTIVATION = ['DISABLED', 'SIMULATION_ONLY', 'REVOKED'] as const;
export type ExternalSettlementActivation = (typeof EXTERNAL_SETTLEMENT_ACTIVATION)[number];

export const EXTERNAL_SETTLEMENT_TX_TYPES = [
  'FIAT_INBOUND',
  'FIAT_OUTBOUND',
  'STABLECOIN_INBOUND_PROVIDER',
  'STABLECOIN_OUTBOUND_PROVIDER',
  'PAYMENT_CONFIRMATION',
] as const;
export type ExternalSettlementTxType = (typeof EXTERNAL_SETTLEMENT_TX_TYPES)[number];

export type ExternalSettlementInstrumentRecord = {
  readonly instrumentKey: string;
  readonly issuerIdentity: string;
  readonly externalNetwork: string;
  readonly contractIdentifier: string | null;
  readonly providerIdentity: string;
  readonly supportedJurisdictions: readonly string[];
  readonly permittedTransactionTypes: readonly ExternalSettlementTxType[];
  readonly riskClassification: ExternalSettlementRiskClass;
  readonly activationStatus: ExternalSettlementActivation;
  readonly regulatoryApprovalReferences: readonly string[];
  readonly mintsNativeAsset: false;
  readonly entersNativeCryptoTrading: false;
  readonly altersNativeSupply: false;
};

export function settlementInstrumentKey(input: {
  readonly issuerIdentity: string;
  readonly externalNetwork: string;
  readonly contractIdentifier: string | null;
  readonly providerIdentity: string;
}): string {
  return createHash('sha256')
    .update([input.issuerIdentity, input.externalNetwork, input.contractIdentifier ?? 'native', input.providerIdentity].join('\0'))
    .digest('hex')
    .slice(0, 32);
}

export function simulationExternalSettlementRegistry(): readonly ExternalSettlementInstrumentRecord[] {
  const usdc = Object.freeze({
    instrumentKey: settlementInstrumentKey({
      issuerIdentity: 'circle',
      externalNetwork: 'ethereum-simulation',
      contractIdentifier: '0xsim_usdc',
      providerIdentity: 'prism-settlement-sim',
    }),
    issuerIdentity: 'circle',
    externalNetwork: 'ethereum-simulation',
    contractIdentifier: '0xsim_usdc',
    providerIdentity: 'prism-settlement-sim',
    supportedJurisdictions: Object.freeze(['GB', 'US']),
    permittedTransactionTypes: Object.freeze(['STABLECOIN_INBOUND_PROVIDER', 'STABLECOIN_OUTBOUND_PROVIDER', 'PAYMENT_CONFIRMATION']),
    riskClassification: 'MEDIUM' as const,
    activationStatus: 'SIMULATION_ONLY' as const,
    regulatoryApprovalReferences: Object.freeze(['RESEARCH_REQUIRED:stablecoin-settlement-sim']),
    mintsNativeAsset: false as const,
    entersNativeCryptoTrading: false as const,
    altersNativeSupply: false as const,
  });
  const disabled = Object.freeze({
    ...usdc,
    instrumentKey: settlementInstrumentKey({
      issuerIdentity: 'revoked-issuer',
      externalNetwork: 'ethereum-simulation',
      contractIdentifier: '0xrevoked',
      providerIdentity: 'prism-settlement-revoked',
    }),
    issuerIdentity: 'revoked-issuer',
    contractIdentifier: '0xrevoked',
    providerIdentity: 'prism-settlement-revoked',
    activationStatus: 'REVOKED' as const,
    riskClassification: 'PROHIBITED' as const,
  });
  return Object.freeze([usdc, disabled]) as readonly ExternalSettlementInstrumentRecord[];
}

export function findSettlementInstrument(
  registry: readonly ExternalSettlementInstrumentRecord[],
  key: string,
): ExternalSettlementInstrumentRecord | undefined {
  return registry.find((row) => row.instrumentKey === key);
}

export function settlementInstrumentUsable(record: ExternalSettlementInstrumentRecord): boolean {
  return record.activationStatus === 'SIMULATION_ONLY' && record.riskClassification !== 'PROHIBITED';
}