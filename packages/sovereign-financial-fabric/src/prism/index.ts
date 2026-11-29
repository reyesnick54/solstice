export const SFF3_PRISM_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-sff3-prism',
  family: 'PRISM' as const,
  schemaVersion: 'sunrey.sff3.prism.v1',
  environment: 'simulation' as const,
  mayOrchestrateSettlement: true,
  mayQuoteCrossRail: true,
  maySubmitToProviderRuntimes: true,
  mayPostJournal: false,
  mayMoveCustodyWithoutAuthority: false,
  mayActivateLiveRails: false,
  sovereignAssetFirewallRef: 'sunrey-sff3-prism-sovereign-asset-firewall',
  sovereignAssetFirewallOwner: 'packages/payments/src/prism',
  economicSettlementCapsuleRef: 'sunrey-prism-economic-settlement-capsule',
  economicSettlementCapsuleOwner: 'packages/payments/src/prism-economic-settlement-capsule',
});

export type {
  PrismCustodyPort,
  PrismExchangePort,
  PrismFiatConversionReceipt,
  PrismFiatConversionRequest,
  PrismPaymentRuntimePort,
  PrismSettlementQuote,
  PrismSettlementQuoteRequest,
  PrismSettlementRail,
  PrismSettlementReceipt,
  PrismSettlementSubmission,
} from './ports.ts';