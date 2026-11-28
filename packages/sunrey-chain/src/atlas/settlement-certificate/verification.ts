import { ASC_PROTOCOL_VERSION, ASC_SUPPORTED_SIGNATURE_ALGORITHMS } from './constants.ts';
import { assertAtlasSettlementCertificate, assertAscCertificateStatusFinality } from './commitment.ts';
import { verifyAscSignature } from './signing.ts';
import type { AscIssuerCredential, AscIssuerSigningSecret, AscVerificationResult, AtlasSettlementCertificate } from './types.ts';

export type VerifyAscInput = {
  readonly certificate: AtlasSettlementCertificate;
  readonly credential: AscIssuerCredential;
  readonly signingSecret: AscIssuerSigningSecret;
  readonly nowUtc: string;
  readonly expectedSettlementLegRefs?: readonly string[];
  readonly requireExternalFinality?: boolean;
  readonly chainAvailable?: boolean;
};

export function verifyAtlasSettlementCertificate(input: VerifyAscInput): AscVerificationResult {
  const reasons: string[] = [];
  const commitmentIntact = assertAtlasSettlementCertificate(input.certificate);
  if (!commitmentIntact) {
    reasons.push('COMMITMENT_INTEGRITY_FAILED');
  }
  const versionCompatible =
    input.certificate.protocolVersion === ASC_PROTOCOL_VERSION &&
    (ASC_SUPPORTED_SIGNATURE_ALGORITHMS as readonly string[]).includes(input.certificate.commitmentAlgorithmId);
  if (!versionCompatible) {
    reasons.push('VERSION_INCOMPATIBLE');
  }
  let credentialValid = true;
  if (input.credential.revokedAt !== null) {
    reasons.push('ISSUER_CREDENTIAL_REVOKED');
    credentialValid = false;
  }
  if (Date.parse(input.nowUtc) > Date.parse(input.credential.expiresAt)) {
    reasons.push('ISSUER_CREDENTIAL_EXPIRED');
    credentialValid = false;
  }
  if (input.certificate.issuerCredentialId !== input.credential.credentialId) {
    reasons.push('ISSUER_CREDENTIAL_MISMATCH');
    credentialValid = false;
  }
  const signatureValid = verifyAscSignature(input.certificate, input.signingSecret);
  if (!signatureValid) {
    reasons.push('ISSUER_SIGNATURE_INVALID');
  }
  const statusConsistentWithFinality = assertAscCertificateStatusFinality(
    input.certificate.certificateStatus,
    input.certificate.finalityClassification,
  );
  if (!statusConsistentWithFinality) {
    reasons.push('STATUS_FINALITY_MISMATCH');
  }
  if (
    input.certificate.certificateStatus === 'FINALITY_VERIFIED' &&
    input.certificate.finalityClassification === 'PROVISIONAL'
  ) {
    reasons.push('PROVISIONAL_CANNOT_BE_FINAL');
  }
  let evidenceReferencesVerified = true;
  if (input.expectedSettlementLegRefs) {
    const expected = new Set(input.expectedSettlementLegRefs);
    for (const ref of input.certificate.evidence.settlementLegEvidenceRefs) {
      if (!expected.has(ref)) {
        reasons.push('UNEXPECTED_SETTLEMENT_LEG_REF');
        evidenceReferencesVerified = false;
      }
    }
    for (const ref of input.expectedSettlementLegRefs) {
      if (!input.certificate.evidence.settlementLegEvidenceRefs.includes(ref)) {
        reasons.push('MISSING_SETTLEMENT_LEG_REF');
        evidenceReferencesVerified = false;
      }
    }
  }
  if (input.requireExternalFinality) {
    const hasProviderRef = input.certificate.evidence.externalProviderTransactionRefs.length > 0;
    const final =
      input.certificate.finalityClassification === 'INSTITUTIONALLY_FINAL' ||
      input.certificate.finalityClassification === 'RECONCILED_FINAL';
    if (!hasProviderRef && !final) {
      reasons.push('INCOMPLETE_EXTERNAL_SETTLEMENT');
      evidenceReferencesVerified = false;
    }
  }
  if (input.chainAvailable === false && input.certificate.chainAnchorRef !== null) {
    // Offline verification remains valid when authenticated evidence is present.
  }
  const disputedOrInvalidated =
    input.certificate.certificateStatus === 'DISPUTED' ||
    input.certificate.certificateStatus === 'INVALIDATED' ||
    input.certificate.certificateStatus === 'SUPERSEDED';
  if (input.certificate.invalidatedAt !== null && input.certificate.certificateStatus !== 'INVALIDATED') {
    reasons.push('INVALIDATION_TIMESTAMP_INCONSISTENT');
  }
  if (input.certificate.certificateStatus === 'INVALIDATED' && input.certificate.invalidatedAt === null) {
    reasons.push('INVALIDATION_TIMESTAMP_MISSING');
  }
  const valid = reasons.length === 0;
  return Object.freeze({
    valid,
    reasons: Object.freeze(reasons),
    commitmentIntact,
    signatureValid,
    statusConsistentWithFinality,
    evidenceReferencesVerified,
    credentialValid,
    versionCompatible,
    disputedOrInvalidated,
  });
}