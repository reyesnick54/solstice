import { sffObjectSchema, SFF_PROTOCOL_VERSION } from '@solstice/sff-shared-foundations';

export const PCD_CAPABILITY_ID = 'sunrey-nexus-commercial-documents' as const;
export const PCD_REFERENCE = 'SFF3-042' as const;
export const PCD_SCHEMA_VERSION = 'sunrey.nexus.commercial-documents.v1' as const;
export const PCD_PROTOCOL_VERSION = SFF_PROTOCOL_VERSION;
export const PCD_OBJECT_SCHEMA = sffObjectSchema('commercial-documents');

export const PCD_SIGNATURE_ALGORITHM = 'HMAC-SHA256-SIMULATION' as const;
export const PCD_SIGNATURE_DOMAIN = 'SFF_NEXUS_COMMERCIAL_DOCUMENT_SIGNATURE_V1' as const;
export const PCD_INVOICE_TERMS_DOMAIN = 'SFF_NEXUS_SIGNED_INVOICE_V1' as const;
export const PCD_AGREEMENT_TERMS_DOMAIN = 'SFF_NEXUS_COMMERCIAL_AGREEMENT_V1' as const;
export const PCD_PAYMENT_REQUEST_DOMAIN = 'SFF_NEXUS_SIGNED_PAYMENT_REQUEST_V1' as const;
export const PCD_ATTACHMENT_DOMAIN = 'SFF_NEXUS_COMMERCIAL_ATTACHMENT_V1' as const;

export const PCD_EVIDENCE_KIND = 'NEXUS_COMMERCIAL_DOCUMENT' as const;

export const INVOICE_LIFECYCLE_STATES = [
  'DRAFT',
  'ISSUED',
  'DELIVERED',
  'ACKNOWLEDGED',
  'DISPUTED',
  'PAYMENT_PENDING',
  'PARTIALLY_PAID',
  'PAID',
  'OVERDUE',
  'CANCELLED',
  'SUPERSEDED',
] as const;

export type InvoiceLifecycleStatus = (typeof INVOICE_LIFECYCLE_STATES)[number];

export const AGREEMENT_LIFECYCLE_STATES = [
  'DRAFT',
  'OFFERED',
  'COUNTEROFFERED',
  'ACCEPTANCE_PENDING',
  'ACCEPTED',
  'ACTIVE',
  'PERFORMANCE_PENDING',
  'PARTIALLY_FULFILLED',
  'FULFILLED',
  'DISPUTED',
  'TERMINATED',
  'EXPIRED',
] as const;

export type AgreementLifecycleStatus = (typeof AGREEMENT_LIFECYCLE_STATES)[number];

export const PCD_DISCLOSURE_PROFILES = [
  'ORIGINAL_PARTIES',
  'AUTHORIZED_FINANCIAL_INSTITUTION',
  'MERCHANT_COUNTERPARTY',
  'APPROVED_AUDITOR',
  'REGULATOR',
  'EXTERNAL_VERIFIER',
] as const;

export type PcdDisclosureProfile = (typeof PCD_DISCLOSURE_PROFILES)[number];

export const MILESTONE_PAYMENT_KINDS = [
  'INITIAL',
  'SCHEDULED_INSTALLMENT',
  'VERIFIED_DELIVERY',
  'PARTIAL_FULFILLMENT',
  'FINAL_ACCEPTANCE',
  'AUTHORIZED_REFUND',
] as const;

export type MilestonePaymentKind = (typeof MILESTONE_PAYMENT_KINDS)[number];