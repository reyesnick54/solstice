export {
  VER_CAPABILITY_ID,
  VER_REFERENCE,
  VER_SCHEMA_VERSION,
  VER_PROTOCOL_VERSION,
  VER_SIGNATURE_ALGORITHM,
  VER_RECEIPT_CLASSIFICATIONS,
  VER_SETTLEMENT_CLASSIFICATIONS,
  VER_RECONCILIATION_CLASSIFICATIONS,
  VER_DISCLOSURE_PROFILES,
  VER_EVIDENCE_RETENTION_DAYS_SIMULATION,
  type VerReceiptClassification,
  type VerSettlementClassification,
  type VerReconciliationClassification,
  type VerDisclosureProfile,
} from './constants.ts';

export * from './types.ts';
export * from './sdk.ts';
export { VER_GOLDEN_VECTOR, VER_GOLDEN_CORRELATION_COMMITMENT } from './vectors.ts';
export {
  VER_FIXTURE_NOW,
  VER_FIXTURE_ISSUER,
  VER_FIXTURE_AMOUNT_MINOR,
  VER_FIXTURE_ASSET,
  verFixtureCredential,
  verFixtureSigningSecret,
  verFixtureEvidenceRefs,
  buildVerFixtureReceipt,
} from './fixtures.ts';

export const NEXUS_VERIFIED_ECONOMIC_RECEIPT_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-nexus-verified-economic-receipt',
  family: 'NEXUS' as const,
  reference: 'SFF3-043',
  schemaVersion: 'sunrey.nexus.verified-economic-receipt.v1',
  environment: 'simulation' as const,
  mayIssueVerifiedReceipts: true,
  mayVerifyReceipts: true,
  mayDeliverEncryptedReceipts: true,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayBypassKernel: false,
  isNotFinancialAuthority: true,
  verificationReadOnly: true,
});