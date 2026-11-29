import { sffObjectSchema, SFF_PROTOCOL_VERSION } from '@solstice/sff-shared-foundations';

export const VER_CAPABILITY_ID = 'sunrey-nexus-verified-economic-receipt' as const;
export const VER_REFERENCE = 'SFF3-043' as const;
export const VER_SCHEMA_VERSION = 'sunrey.nexus.verified-economic-receipt.v1' as const;
export const VER_PROTOCOL_VERSION = `${VER_REFERENCE}/${SFF_PROTOCOL_VERSION.split('/').pop() ?? '1'}`;
export const VER_OBJECT_SCHEMA = sffObjectSchema('verified-economic-receipt');

export const VER_SIGNATURE_ALGORITHM = 'HMAC-SHA256-SIMULATION' as const;
export const VER_SIGNATURE_DOMAIN = 'SFF_ECONOMIC_RECEIPT_V1' as const;
export const VER_BINDING_DOMAIN = 'SFF_ECONOMIC_RECEIPT_V1' as const;
export const VER_CORRELATION_GRAPH_DOMAIN = 'SFF_CORRELATION_BUNDLE_V1' as const;
export const VER_DISCLOSURE_DOMAIN = 'SFF_ECONOMIC_RECEIPT_V1' as const;
export const VER_HIDING_DOMAIN = 'SFF_PROOF_OF_ECONOMIC_INTENT_V1' as const;

export const VER_EVIDENCE_KIND = 'NEXUS_VERIFIED_ECONOMIC_RECEIPT' as const;
export const VER_DELIVERY_EVIDENCE_KIND = 'NEXUS_VERIFIED_RECEIPT_DELIVERY' as const;
export const VER_LIFECYCLE_EVIDENCE_KIND = 'NEXUS_VERIFIED_RECEIPT_LIFECYCLE' as const;

/** Receipt lifecycle classification — not interchangeable with verified completed payment. */
export const VER_RECEIPT_CLASSIFICATIONS = Object.freeze([
  'REQUEST_ACKNOWLEDGEMENT',
  'AUTHORIZATION_CONFIRMED',
  'PAYMENT_SUBMITTED',
  'SETTLEMENT_PENDING',
  'PARTIALLY_SETTLED',
  'SETTLEMENT_VERIFIED',
  'RECONCILED',
  'REFUNDED',
  'DISPUTED',
  'SUPERSEDED',
] as const);

export type VerReceiptClassification = (typeof VER_RECEIPT_CLASSIFICATIONS)[number];

export const VER_SETTLEMENT_CLASSIFICATIONS = Object.freeze([
  'NOT_SETTLED',
  'PAYMENT_SUBMITTED_ONLY',
  'PROVISIONAL',
  'PARTIAL',
  'VERIFIED_COMPLETE',
  'RECONCILED_COMPLETE',
  'REFUNDED',
  'DISPUTED',
] as const);

export type VerSettlementClassification = (typeof VER_SETTLEMENT_CLASSIFICATIONS)[number];

export const VER_RECONCILIATION_CLASSIFICATIONS = Object.freeze([
  'NOT_APPLICABLE',
  'PENDING',
  'PARTIAL',
  'COMPLETE',
  'DISPUTED',
] as const);

export type VerReconciliationClassification = (typeof VER_RECONCILIATION_CLASSIFICATIONS)[number];

/** Classifications that must never be presented as verified completed payment. */
export const VER_NON_FINAL_PAYMENT_CLASSIFICATIONS = Object.freeze([
  'REQUEST_ACKNOWLEDGEMENT',
  'AUTHORIZATION_CONFIRMED',
  'PAYMENT_SUBMITTED',
  'SETTLEMENT_PENDING',
] as const);

export const VER_TRUTH_SETTLEMENT_FOR_RECEIPT = Object.freeze({
  REQUEST_ACKNOWLEDGEMENT: Object.freeze(['NOT_SETTLED'] as const),
  AUTHORIZATION_CONFIRMED: Object.freeze(['NOT_SETTLED'] as const),
  PAYMENT_SUBMITTED: Object.freeze(['PAYMENT_SUBMITTED_ONLY', 'NOT_SETTLED'] as const),
  SETTLEMENT_PENDING: Object.freeze(['PROVISIONAL', 'NOT_SETTLED'] as const),
  PARTIALLY_SETTLED: Object.freeze(['PARTIAL'] as const),
  SETTLEMENT_VERIFIED: Object.freeze(['VERIFIED_COMPLETE'] as const),
  RECONCILED: Object.freeze(['RECONCILED_COMPLETE'] as const),
  REFUNDED: Object.freeze(['REFUNDED'] as const),
  DISPUTED: Object.freeze(['DISPUTED'] as const),
  SUPERSEDED: Object.freeze([
    'NOT_SETTLED',
    'PAYMENT_SUBMITTED_ONLY',
    'PROVISIONAL',
    'PARTIAL',
    'VERIFIED_COMPLETE',
    'RECONCILED_COMPLETE',
    'REFUNDED',
    'DISPUTED',
  ] as const),
}) satisfies Readonly<Record<VerReceiptClassification, readonly VerSettlementClassification[]>>;

export const VER_DISCLOSURE_PROFILES = Object.freeze([
  'PAYER',
  'RECIPIENT',
  'MERCHANT',
  'INSTITUTIONAL_COUNTERPARTY',
  'AUDITOR',
  'APPROVED_REGULATORY_AUTHORITY',
  'AUTHORIZED_EXTERNAL_VERIFICATION_SERVICE',
] as const);

export type VerDisclosureProfile = (typeof VER_DISCLOSURE_PROFILES)[number];

export const VER_DISCLOSURE_FIELDS: Readonly<Record<VerDisclosureProfile, readonly string[]>> = Object.freeze({
  PAYER: Object.freeze([
    'receiptId',
    'receiptClassification',
    'settlementClassification',
    'amountMinor',
    'assetId',
    'createdAt',
    'issuerIdentityRef',
    'economicMessageRef',
    'invoiceRef',
    'paymentRequestRef',
    'evidenceCommitment',
  ]),
  RECIPIENT: Object.freeze([
    'receiptId',
    'receiptClassification',
    'settlementClassification',
    'reconciliationClassification',
    'amountMinor',
    'assetId',
    'createdAt',
    'issuerIdentityRef',
    'economicMessageRef',
    'commercialAgreementRef',
    'invoiceRef',
    'settlementCertificateRef',
    'evidenceCommitment',
  ]),
  MERCHANT: Object.freeze([
    'receiptId',
    'receiptClassification',
    'settlementClassification',
    'amountMinor',
    'assetId',
    'invoiceRef',
    'commercialAgreementRef',
    'deliveryEvidenceRefs',
    'createdAt',
    'issuerIdentityRef',
    'evidenceCommitment',
  ]),
  INSTITUTIONAL_COUNTERPARTY: Object.freeze([
    'receiptId',
    'receiptClassification',
    'settlementClassification',
    'reconciliationClassification',
    'amountMinor',
    'assetId',
    'proofOfEconomicIntentRef',
    'actionIntentRef',
    'executionAuthorizationRef',
    'settlementCapsuleRef',
    'settlementCertificateRef',
    'financialTransactionRef',
    'evidenceCommitment',
    'issuerIdentityRef',
    'createdAt',
  ]),
  AUDITOR: Object.freeze([
    'receiptId',
    'receiptClassification',
    'settlementClassification',
    'reconciliationClassification',
    'correlationGraphCommitment',
    'evidenceCommitment',
    'settlementCertificateRef',
    'reconciliationClassification',
    'issuerIdentityRef',
    'issuerSignatureHex',
    'createdAt',
  ]),
  APPROVED_REGULATORY_AUTHORITY: Object.freeze([
    'receiptId',
    'receiptClassification',
    'settlementClassification',
    'reconciliationClassification',
    'correlationGraphCommitment',
    'settlementCertificateRef',
    'issuerIdentityRef',
    'evidenceCommitment',
    'createdAt',
  ]),
  AUTHORIZED_EXTERNAL_VERIFICATION_SERVICE: Object.freeze([
    'receiptId',
    'receiptClassification',
    'settlementClassification',
    'correlationGraphCommitment',
    'evidenceCommitment',
    'issuerSignatureHex',
    'protocolVersion',
    'createdAt',
  ]),
});

export const VER_FORBIDDEN_DISCLOSURE_KEYS = Object.freeze([
  'privateCommercialTermsUtf8',
  'rawInvoicePayload',
  'customerLegalName',
  'paymentCredentials',
  'fullPrincipalIdentifier',
] as const);

/** Evidence retention (days) distinct from ordinary messaging retention in simulation. */
export const VER_EVIDENCE_RETENTION_DAYS_SIMULATION = 2555 as const;

export const VER_SUPPORTED_SIGNATURE_ALGORITHMS = Object.freeze([VER_SIGNATURE_ALGORITHM] as const);