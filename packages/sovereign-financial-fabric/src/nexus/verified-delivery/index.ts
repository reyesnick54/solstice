export {
  VDEL_CAPABILITY_ID,
  VDEL_MAY_ISSUE_EXECUTION_AUTHORITY,
  VDEL_MAY_ISSUE_MR,
  VDEL_MAY_POST_JOURNAL,
  VDEL_PRODUCTION_ACTIVE,
  VDEL_PROTOCOL_VERSION,
  VDEL_REFERENCE,
  VDEL_SCHEMA_VERSION,
  VDEL_SIGNATURE_ALGORITHM,
  VDEL_SIGNATURE_DOMAIN,
} from './constants.ts';

export {
  DELIVERY_ASSURANCE_CLASSIFICATIONS,
  DELIVERY_EVIDENCE_SOURCES,
  PAYMENT_RELEASE_MODES,
  evidenceSourcePartyTrust,
  type DeliveryAssuranceClassification,
  type DeliveryEvidenceSourceKind,
  type EvidencePartyTrust,
  type PaymentReleaseMode,
} from './taxonomy.ts';

export * from './types.ts';
export * from './policies.ts';
export * from './commitment.ts';
export * from './accounting.ts';
export * from './payment-predicates.ts';
export * from './verification-engine.ts';
export * from './dispute.ts';
export * from './integration.ts';
export * from './certificates.ts';
export * from './disclosure.ts';
export * from './api.ts';
export * from './service.ts';
export { runGpuEnterpriseVerifiedDeliverySandbox, type GpuEnterpriseSandboxResult } from './sandbox.ts';
export { runVerifiedDeliveryAdversarialSuite, type AdversarialScenarioResult } from './adversarial.ts';
export * from './fixtures.ts';

export const NEXUS_VERIFIED_DELIVERY_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-nexus-verified-delivery',
  family: 'NEXUS' as const,
  reference: 'SFF3-047',
  schemaVersion: 'sunrey.nexus.verified-delivery.v1',
  environment: 'simulation' as const,
  mayVerifyContractualDelivery: true,
  maySatisfyConditionalPaymentPredicate: true,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayMintMoonRey: false,
  mayAlterNativeSupply: false,
  isNotFinancialAuthority: true,
  isNotProductiveIssuance: true,
});