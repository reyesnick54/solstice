/** SFF3-012 — ATLAS Settlement Certificate (ASC) protocol. */

import type { SettlementFinalityClassification } from '../settlement-lifecycle/constants.ts';

export const ATLAS_SETTLEMENT_CERTIFICATE_CAPABILITY_ID = 'sunrey-atlas-settlement-certificate' as const;

export const ASC_SCHEMA_VERSION = 'atlas.settlement-certificate.v1' as const;
export const ASC_PROTOCOL_VERSION = 'SFF3-012/1' as const;

export const ASC_BINDING_DOMAIN = 'sunrey.atlas.asc.binding.v1' as const;
export const ASC_CERTIFICATE_DOMAIN = 'sunrey.atlas.asc.certificate.v1' as const;
export const ASC_SIGNATURE_DOMAIN = 'sunrey.atlas.asc.signature.v1' as const;
export const ASC_DISCLOSURE_DOMAIN = 'sunrey.atlas.asc.disclosure.v1' as const;
export const ASC_DISPUTE_DOMAIN = 'sunrey.atlas.asc.dispute.v1' as const;

export const ASC_DOMAIN_ECONOMIC_INSTRUCTION = 'sunrey.atlas.asc.domain.economic-instruction.v1' as const;
export const ASC_DOMAIN_AUTHORIZATION = 'sunrey.atlas.asc.domain.authorization.v1' as const;
export const ASC_DOMAIN_POLICY = 'sunrey.atlas.asc.domain.policy.v1' as const;
export const ASC_DOMAIN_FINANCIAL_RESERVATION = 'sunrey.atlas.asc.domain.financial-reservation.v1' as const;
export const ASC_DOMAIN_EXECUTION_EVIDENCE = 'sunrey.atlas.asc.domain.execution-evidence.v1' as const;
export const ASC_DOMAIN_SETTLEMENT_FINALITY = 'sunrey.atlas.asc.domain.settlement-finality.v1' as const;
export const ASC_DOMAIN_RECONCILIATION_OUTCOME = 'sunrey.atlas.asc.domain.reconciliation-outcome.v1' as const;

export const ASC_CERTIFICATE_STATUSES = Object.freeze([
  'PROVISIONAL',
  'PARTIALLY_SETTLED',
  'FINALITY_VERIFIED',
  'RECONCILED',
  'DISPUTED',
  'SUPERSEDED',
  'INVALIDATED',
] as const);

export type AscCertificateStatus = (typeof ASC_CERTIFICATE_STATUSES)[number];

export const ASC_STATUS_RANK: Readonly<Record<AscCertificateStatus, number>> = Object.freeze({
  PROVISIONAL: 10,
  PARTIALLY_SETTLED: 30,
  FINALITY_VERIFIED: 60,
  RECONCILED: 80,
  DISPUTED: 50,
  SUPERSEDED: 90,
  INVALIDATED: 95,
});

/** A certificate cannot present provisional finality as institutionally final. */
export const ASC_FINALITY_TRUTH_FOR_STATUS = Object.freeze({
  PROVISIONAL: Object.freeze(['PROVISIONAL', 'UNKNOWN']),
  PARTIALLY_SETTLED: Object.freeze(['PROVISIONAL', 'PROVIDER_ACKNOWLEDGED', 'UNKNOWN']),
  FINALITY_VERIFIED: Object.freeze(['INSTITUTIONALLY_FINAL']),
  RECONCILED: Object.freeze(['RECONCILED_FINAL']),
  DISPUTED: Object.freeze(['DISPUTED', 'UNKNOWN', 'PROVIDER_ACKNOWLEDGED']),
  SUPERSEDED: Object.freeze([
    'PROVISIONAL',
    'PROVIDER_ACKNOWLEDGED',
    'INSTITUTIONALLY_FINAL',
    'RECONCILED_FINAL',
    'DISPUTED',
    'UNKNOWN',
  ]),
  INVALIDATED: Object.freeze([
    'PROVISIONAL',
    'PROVIDER_ACKNOWLEDGED',
    'INSTITUTIONALLY_FINAL',
    'RECONCILED_FINAL',
    'DISPUTED',
    'UNKNOWN',
  ]),
}) as Readonly<Record<AscCertificateStatus, readonly SettlementFinalityClassification[]>>;

export const ASC_DISCLOSURE_PROFILES = Object.freeze([
  'TRANSACTION_PARTICIPANT',
  'INSTITUTIONAL_COUNTERPARTY',
  'INTERNAL_COMPLIANCE',
  'AUDITOR',
  'REGULATOR',
  'EXTERNAL_VERIFICATION',
] as const);

export type AscDisclosureProfile = (typeof ASC_DISCLOSURE_PROFILES)[number];

export const ASC_DISCLOSURE_FIELDS = Object.freeze({
  TRANSACTION_PARTICIPANT: Object.freeze([
    'certificateId',
    'certificateStatus',
    'finalityClassification',
    'certificateBindingCommitment',
    'settlementInstructionId',
    'sourceAssetId',
    'destinationAssetId',
    'issuerCredentialId',
    'createdAt',
  ]),
  INSTITUTIONAL_COUNTERPARTY: Object.freeze([
    'certificateId',
    'certificateStatus',
    'finalityClassification',
    'certificateBindingCommitment',
    'domainBindings',
    'settlementInstructionId',
    'legEvidenceRoot',
    'ledgerPostingCommitments',
    'institutionalEvidenceCommitments',
    'createdAt',
  ]),
  INTERNAL_COMPLIANCE: Object.freeze([
    'certificateId',
    'certificateStatus',
    'finalityClassification',
    'certificateBindingCommitment',
    'domainBindings',
    'authorizationEvidenceCommitment',
    'policyCommitment',
    'reconciliationEvidenceCommitment',
    'disputeRef',
    'supersededByCertificateId',
    'createdAt',
  ]),
  AUDITOR: Object.freeze([
    'certificateId',
    'certificateStatus',
    'finalityClassification',
    'certificateBindingCommitment',
    'domainBindings',
    'evidenceBundleRoot',
    'ledgerPostingCommitments',
    'chainTransactionRefs',
    'externalProviderTransactionRefs',
    'issuerSignatureHex',
    'createdAt',
  ]),
  REGULATOR: Object.freeze([
    'certificateId',
    'certificateStatus',
    'finalityClassification',
    'certificateBindingCommitment',
    'policyCommitment',
    'reconciliationEvidenceCommitment',
    'chainAnchorRef',
    'createdAt',
  ]),
  EXTERNAL_VERIFICATION: Object.freeze([
    'certificateId',
    'protocolVersion',
    'certificateStatus',
    'finalityClassification',
    'certificateBindingCommitment',
    'issuerCredentialId',
    'issuerSignatureHex',
    'commitmentAlgorithmId',
    'createdAt',
  ]),
} as const satisfies Record<AscDisclosureProfile, readonly string[]>);

export const ASC_SUPPORTED_SIGNATURE_ALGORITHMS = Object.freeze([
  'HMAC_SHA256_SIM_V1',
  'HMAC_SHA256_SIM_V1_PQ_READY',
] as const);

export type AscSignatureAlgorithmId = (typeof ASC_SUPPORTED_SIGNATURE_ALGORITHMS)[number];

export const ASC_CRYPTOGRAPHIC_AGILITY_NOTICE =
  'ASC algorithm identifiers describe simulation signing and commitment hashing only. PQ_READY labels reserve version slots; they do not activate post-quantum security.' as const;

export const ASC_ISSUANCE_DISCLAIMER =
  'Certificate issuance seals evidence only. It does not create funds, move assets, or independently declare external provider finality.' as const;

export const ASC_FORBIDDEN_DISCLOSURE_KEYS = Object.freeze([
  'iban',
  'rawAccountNumber',
  'customerName',
  'privateBalance',
  'confidentialTerms',
  'totalMinor',
  'classBreakdownMinor',
] as const);