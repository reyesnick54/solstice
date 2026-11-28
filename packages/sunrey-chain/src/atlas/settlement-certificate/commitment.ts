import { commitCanonical } from '../../hash.ts';
import { sourceEvidenceRootFromHashes } from '../institutional-state/commitment.ts';

import {
  ASC_BINDING_DOMAIN,
  ASC_CERTIFICATE_DOMAIN,
  ASC_DOMAIN_AUTHORIZATION,
  ASC_DOMAIN_ECONOMIC_INSTRUCTION,
  ASC_DOMAIN_EXECUTION_EVIDENCE,
  ASC_DOMAIN_FINANCIAL_RESERVATION,
  ASC_DOMAIN_POLICY,
  ASC_DOMAIN_RECONCILIATION_OUTCOME,
  ASC_DOMAIN_SETTLEMENT_FINALITY,
  ASC_FINALITY_TRUTH_FOR_STATUS,
  ASC_SCHEMA_VERSION,
  type AscCertificateStatus,
} from './constants.ts';
import type { AscDomainBindings, AscEvidenceReferences, AscReconciliationEvidence, AtlasSettlementCertificate } from './types.ts';
import type { SettlementFinalityClassification } from '../settlement-lifecycle/constants.ts';
import type { SettlementAmountCommitment } from '../settlement-lifecycle/types.ts';

function assertDigest(hex: string, field: string): void {
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw new TypeError(`${field} must be a 64-char hex digest`);
  }
}

export type AscDomainBindingInput = {
  readonly economicIntentCommitment: string;
  readonly authorizationEvidenceCommitment: string;
  readonly authorizedPrincipalCommitment: string;
  readonly policyCommitment: string;
  readonly reservationCommitment: string;
  readonly executionEvidenceRoot: string;
  readonly finalityClassification: SettlementFinalityClassification;
  readonly reconciliationEvidenceCommitment: string;
};

export function bindDomainCommitments(input: AscDomainBindingInput): AscDomainBindings {
  assertDigest(input.economicIntentCommitment, 'economicIntentCommitment');
  assertDigest(input.authorizationEvidenceCommitment, 'authorizationEvidenceCommitment');
  assertDigest(input.authorizedPrincipalCommitment, 'authorizedPrincipalCommitment');
  assertDigest(input.policyCommitment, 'policyCommitment');
  assertDigest(input.reservationCommitment, 'reservationCommitment');
  assertDigest(input.executionEvidenceRoot, 'executionEvidenceRoot');
  assertDigest(input.reconciliationEvidenceCommitment, 'reconciliationEvidenceCommitment');
  return Object.freeze({
    economicInstructionCommitment: commitCanonical({
      domain: ASC_DOMAIN_ECONOMIC_INSTRUCTION,
      economicIntentCommitment: input.economicIntentCommitment,
    }),
    authorizationCommitment: commitCanonical({
      domain: ASC_DOMAIN_AUTHORIZATION,
      authorizationEvidenceCommitment: input.authorizationEvidenceCommitment,
      authorizedPrincipalCommitment: input.authorizedPrincipalCommitment,
    }),
    policyCommitment: commitCanonical({
      domain: ASC_DOMAIN_POLICY,
      policyCommitment: input.policyCommitment,
    }),
    financialReservationCommitment: commitCanonical({
      domain: ASC_DOMAIN_FINANCIAL_RESERVATION,
      reservationCommitment: input.reservationCommitment,
    }),
    executionEvidenceCommitment: commitCanonical({
      domain: ASC_DOMAIN_EXECUTION_EVIDENCE,
      executionEvidenceRoot: input.executionEvidenceRoot,
    }),
    settlementFinalityCommitment: commitCanonical({
      domain: ASC_DOMAIN_SETTLEMENT_FINALITY,
      finalityClassification: input.finalityClassification,
    }),
    reconciliationOutcomeCommitment: commitCanonical({
      domain: ASC_DOMAIN_RECONCILIATION_OUTCOME,
      reconciliationEvidenceCommitment: input.reconciliationEvidenceCommitment,
    }),
  });
}

export function certificateBindingCommitment(bindings: AscDomainBindings): string {
  return commitCanonical({
    domain: ASC_BINDING_DOMAIN,
    bindings: [
      bindings.economicInstructionCommitment,
      bindings.authorizationCommitment,
      bindings.policyCommitment,
      bindings.financialReservationCommitment,
      bindings.executionEvidenceCommitment,
      bindings.settlementFinalityCommitment,
      bindings.reconciliationOutcomeCommitment,
    ],
  });
}

export function ascEvidenceBundleRoot(evidence: AscEvidenceReferences): string {
  const hashes = [
    ...evidence.settlementLegEvidenceRefs,
    ...evidence.institutionalEvidenceCommitments,
    ...evidence.ledgerPostingCommitments,
    ...evidence.chainTransactionRefs.map((ref) =>
      commitCanonical({ domain: 'sunrey.atlas.asc.chain-ref.v1', ref }),
    ),
    ...evidence.externalProviderTransactionRefs.map((ref) =>
      commitCanonical({ domain: 'sunrey.atlas.asc.provider-ref.v1', ref }),
    ),
    ...evidence.evidenceVaultRefs.map((ref) => commitCanonical({ domain: 'sunrey.atlas.asc.vault-ref.v1', ref })),
  ];
  for (const hash of hashes) {
    if (hash.length !== 64) {
      throw new TypeError('evidence reference must hash to 64 hex chars');
    }
  }
  return sourceEvidenceRootFromHashes(hashes);
}

export type BuildAscBodyInput = {
  readonly protocolVersion: string;
  readonly certificateId?: string;
  readonly settlementInstructionId: string;
  readonly economicIntentCommitment: string;
  readonly authorizedPrincipalCommitment: string;
  readonly authorizationEvidenceCommitment: string;
  readonly policyCommitment: string;
  readonly sourceAmount: SettlementAmountCommitment;
  readonly destinationAmount: SettlementAmountCommitment;
  readonly domainBindings: AscDomainBindings;
  readonly evidence: AscEvidenceReferences;
  readonly finalityClassification: SettlementFinalityClassification;
  readonly reconciliation: AscReconciliationEvidence;
  readonly chainAnchorRef: string | null;
  readonly createdAt: string;
  readonly issuerCredentialId: string;
  readonly commitmentAlgorithmId: AtlasSettlementCertificate['commitmentAlgorithmId'];
  readonly certificateStatus: AscCertificateStatus;
  readonly supersededByCertificateId: string | null;
  readonly disputeRef: string | null;
  readonly invalidatedAt: string | null;
};

export function ascCertificateMaterial(
  input: BuildAscBodyInput & {
    readonly certificateBindingCommitment?: string;
    readonly evidenceBundleRoot?: string;
  },
): string {
  const binding =
    input.certificateBindingCommitment ?? certificateBindingCommitment(input.domainBindings);
  const bundle = input.evidenceBundleRoot ?? ascEvidenceBundleRoot(input.evidence);
  return commitCanonical({
    domain: ASC_CERTIFICATE_DOMAIN,
    schemaVersion: ASC_SCHEMA_VERSION,
    protocolVersion: input.protocolVersion,
    settlementInstructionId: input.settlementInstructionId,
    economicIntentCommitment: input.economicIntentCommitment,
    authorizedPrincipalCommitment: input.authorizedPrincipalCommitment,
    authorizationEvidenceCommitment: input.authorizationEvidenceCommitment,
    policyCommitment: input.policyCommitment,
    sourceAmount: input.sourceAmount,
    destinationAmount: input.destinationAmount,
    domainBindings: input.domainBindings,
    certificateBindingCommitment: binding,
    evidenceBundleRoot: bundle,
    evidence: input.evidence,
    finalityClassification: input.finalityClassification,
    reconciliation: input.reconciliation,
    chainAnchorRef: input.chainAnchorRef,
    createdAt: input.createdAt,
    issuerCredentialId: input.issuerCredentialId,
    commitmentAlgorithmId: input.commitmentAlgorithmId,
  });
}

export function assertAscCertificateStatusFinality(
  status: AscCertificateStatus,
  finality: SettlementFinalityClassification,
): boolean {
  return (ASC_FINALITY_TRUTH_FOR_STATUS[status] as readonly string[]).includes(finality);
}

export const ASC_CERTIFICATE_ID_DOMAIN = 'sunrey.atlas.asc.certificate.id.v1' as const;

export function deriveAscCertificateId(input: BuildAscBodyInput): string {
  const binding = certificateBindingCommitment(input.domainBindings);
  const bundle = ascEvidenceBundleRoot(input.evidence);
  const material = ascCertificateMaterial({
    ...input,
    certificateBindingCommitment: binding,
    evidenceBundleRoot: bundle,
  } as BuildAscBodyInput & { certificateBindingCommitment: string; evidenceBundleRoot: string });
  return commitCanonical({ domain: ASC_CERTIFICATE_ID_DOMAIN, material });
}

export function buildAtlasSettlementCertificate(
  input: BuildAscBodyInput & { readonly issuerSignatureHex: string },
): AtlasSettlementCertificate {
  if (!assertAscCertificateStatusFinality(input.certificateStatus, input.finalityClassification)) {
    throw new Error(
      `certificate status ${input.certificateStatus} cannot represent finality ${input.finalityClassification}`,
    );
  }
  const binding = certificateBindingCommitment(input.domainBindings);
  const bundle = ascEvidenceBundleRoot(input.evidence);
  const certificateId = input.certificateId ?? deriveAscCertificateId(input);
  if (input.certificateId !== undefined && input.certificateId !== certificateId) {
    throw new TypeError('certificateId does not match derived id from certificate material');
  }
  return Object.freeze({
    schemaVersion: ASC_SCHEMA_VERSION,
    ...input,
    certificateId,
    certificateBindingCommitment: binding,
    evidenceBundleRoot: bundle,
  });
}

export function assertAtlasSettlementCertificate(certificate: AtlasSettlementCertificate): boolean {
  const rebuiltBinding = certificateBindingCommitment(certificate.domainBindings);
  if (rebuiltBinding !== certificate.certificateBindingCommitment) {
    return false;
  }
  const rebuiltBundle = ascEvidenceBundleRoot(certificate.evidence);
  if (rebuiltBundle !== certificate.evidenceBundleRoot) {
    return false;
  }
  const recomputedMaterial = ascCertificateMaterial({
    protocolVersion: certificate.protocolVersion,
    settlementInstructionId: certificate.settlementInstructionId,
    economicIntentCommitment: certificate.economicIntentCommitment,
    authorizedPrincipalCommitment: certificate.authorizedPrincipalCommitment,
    authorizationEvidenceCommitment: certificate.authorizationEvidenceCommitment,
    policyCommitment: certificate.policyCommitment,
    sourceAmount: certificate.sourceAmount,
    destinationAmount: certificate.destinationAmount,
    domainBindings: certificate.domainBindings,
    evidence: certificate.evidence,
    finalityClassification: certificate.finalityClassification,
    reconciliation: certificate.reconciliation,
    chainAnchorRef: certificate.chainAnchorRef,
    createdAt: certificate.createdAt,
    issuerCredentialId: certificate.issuerCredentialId,
    commitmentAlgorithmId: certificate.commitmentAlgorithmId,
    certificateStatus: certificate.certificateStatus,
    supersededByCertificateId: certificate.supersededByCertificateId,
    disputeRef: certificate.disputeRef,
    invalidatedAt: certificate.invalidatedAt,
    certificateBindingCommitment: certificate.certificateBindingCommitment,
    evidenceBundleRoot: certificate.evidenceBundleRoot,
  });
  return recomputedMaterial === ascCertificateMaterial(certificate);
}