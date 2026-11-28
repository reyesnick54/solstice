import { scanForForbiddenBlockPayload } from '../../evidence-commitments/privacy.ts';

import { ASC_DISCLOSURE_FIELDS, ASC_FORBIDDEN_DISCLOSURE_KEYS, ASC_DISCLOSURE_DOMAIN, type AscDisclosureProfile } from './constants.ts';
import { commitCanonical } from '../../hash.ts';
import type { AscDisclosedCertificate, AtlasSettlementCertificate } from './types.ts';

const FORBIDDEN_KEY_SET = new Set(ASC_FORBIDDEN_DISCLOSURE_KEYS);

export function assertAscDisclosurePrivacySafe(value: unknown): void {
  const violations = scanForForbiddenBlockPayload(value);
  if (violations.length > 0) {
    throw new Error(`ASC disclosure contains forbidden sensitive fields: ${violations.join(', ')}`);
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEY_SET.has(key as (typeof ASC_FORBIDDEN_DISCLOSURE_KEYS)[number])) {
        throw new Error(`ASC disclosure contains forbidden field: ${key}`);
      }
    }
  }
}

export function buildAscDisclosedCertificate(input: {
  readonly profile: AscDisclosureProfile;
  readonly certificate: AtlasSettlementCertificate;
  readonly disclosedAt: string;
}): AscDisclosedCertificate {
  const allowed = new Set(ASC_DISCLOSURE_FIELDS[input.profile]);
  const source: Record<string, string | null> = {
    certificateId: input.certificate.certificateId,
    protocolVersion: input.certificate.protocolVersion,
    certificateStatus: input.certificate.certificateStatus,
    finalityClassification: input.certificate.finalityClassification,
    certificateBindingCommitment: input.certificate.certificateBindingCommitment,
    settlementInstructionId: input.certificate.settlementInstructionId,
    economicIntentCommitment: input.certificate.economicIntentCommitment,
    authorizationEvidenceCommitment: input.certificate.authorizationEvidenceCommitment,
    policyCommitment: input.certificate.policyCommitment,
    sourceAssetId: input.certificate.sourceAmount.assetId,
    destinationAssetId: input.certificate.destinationAmount.assetId,
    domainBindings: commitCanonical({
      domain: ASC_DISCLOSURE_DOMAIN,
      bindings: input.certificate.domainBindings,
    }),
    legEvidenceRoot: commitCanonical({
      domain: `${ASC_DISCLOSURE_DOMAIN}.legs`,
      refs: input.certificate.evidence.settlementLegEvidenceRefs,
    }),
    ledgerPostingCommitments: commitCanonical({
      domain: `${ASC_DISCLOSURE_DOMAIN}.ledger`,
      refs: input.certificate.evidence.ledgerPostingCommitments,
    }),
    institutionalEvidenceCommitments: commitCanonical({
      domain: `${ASC_DISCLOSURE_DOMAIN}.institutional`,
      refs: input.certificate.evidence.institutionalEvidenceCommitments,
    }),
    evidenceBundleRoot: input.certificate.evidenceBundleRoot,
    chainTransactionRefs: commitCanonical({
      domain: `${ASC_DISCLOSURE_DOMAIN}.chain`,
      refs: input.certificate.evidence.chainTransactionRefs,
    }),
    externalProviderTransactionRefs: commitCanonical({
      domain: `${ASC_DISCLOSURE_DOMAIN}.provider`,
      refs: input.certificate.evidence.externalProviderTransactionRefs,
    }),
    reconciliationEvidenceCommitment: input.certificate.reconciliation.reconciliationEvidenceCommitment,
    chainAnchorRef: input.certificate.chainAnchorRef,
    disputeRef: input.certificate.disputeRef,
    supersededByCertificateId: input.certificate.supersededByCertificateId,
    issuerCredentialId: input.certificate.issuerCredentialId,
    issuerSignatureHex: input.certificate.issuerSignatureHex,
    commitmentAlgorithmId: input.certificate.commitmentAlgorithmId,
    createdAt: input.certificate.createdAt,
  };
  const disclosed: Record<string, string | null> = {};
  for (const field of allowed) {
    const raw = source[field];
    disclosed[field] = raw === undefined ? null : raw;
  }
  const bundle = Object.freeze({
    profile: input.profile,
    certificateId: input.certificate.certificateId,
    disclosedFields: Object.freeze(disclosed),
    disclosedAt: input.disclosedAt,
  });
  assertAscDisclosurePrivacySafe(bundle);
  assertAscDisclosurePrivacySafe(disclosed);
  return bundle;
}

export function canDiscloseProfile(
  profile: AscDisclosureProfile,
  callerCredentialId: string | null,
  authorizedProfiles: ReadonlySet<AscDisclosureProfile>,
): boolean {
  if (!authorizedProfiles.has(profile)) {
    return false;
  }
  if (profile === 'TRANSACTION_PARTICIPANT' || profile === 'INSTITUTIONAL_COUNTERPARTY') {
    return callerCredentialId !== null;
  }
  return true;
}