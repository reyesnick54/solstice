export const SFF3_NEXUS_050_REFERENCE = 'SFF3-050' as const;

export const NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-nexus-prism-economic-messaging-payment',
  schemaVersion: 'sunrey.sff3.nexus-prism-economic-messaging-payment.v1',
  family: 'NEXUS' as const,
  environment: 'simulation' as const,
  productionActivated: false,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayBypassKernel: false,
  mayTranslateMessageToPayment: true,
  integratesFamilies: Object.freeze(['NEXUS', 'PRISM', 'ATLAS'] as const),
});

export const NEXUS_PRISM_INTEGRATION_POSTURE = Object.freeze({
  ordinaryTextCannotAuthorizeExecution: true,
  privateConversationCannotAuthorizeAlone: true,
  fixedNativeRedemptionPriceForbidden: true,
  automaticNativeSpendForbidden: true,
  externalCryptoMarketsOutsideBoundariesOnly: true,
  communicationStatusDistinctFromFinancialStatus: true,
});

export const ECONOMIC_CONVERSATION_STATUS_VALUES = [
  'PAYMENT_REQUEST_RECEIVED',
  'VERIFICATION_REQUIRED',
  'QUOTE_AVAILABLE',
  'AUTHORIZATION_PENDING',
  'AUTHORIZED',
  'FUNDS_RESERVED',
  'PAYMENT_SUBMITTED',
  'SETTLEMENT_PENDING',
  'PARTIALLY_SETTLED',
  'SETTLEMENT_VERIFIED',
  'RECONCILED',
  'REJECTED',
  'EXPIRED',
  'EXCEPTION',
  'REFUNDED',
] as const;

export type EconomicConversationFinancialStatus = (typeof ECONOMIC_CONVERSATION_STATUS_VALUES)[number];

export const COMMUNICATION_ONLY_LIFECYCLE = Object.freeze({
  DELIVERED: 'DELIVERED',
  READ: 'READ',
} as const);