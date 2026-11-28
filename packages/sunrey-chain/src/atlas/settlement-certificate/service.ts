/**
 * ASC issuance and query API. Evidence-only — never posts journals or issues Execution Authority.
 */

import { commitCanonical } from '../../hash.ts';
export type AscEvidenceVaultPort = {
  seal(kind: string, payload: unknown): unknown;
  list(): readonly { readonly kind: string; readonly payload: unknown }[];
};

import { ASC_PROTOCOL_VERSION, type AscCertificateStatus, type AscDisclosureProfile } from './constants.ts';
import { buildAscAnchorRecord } from './anchoring.ts';
import { signAscCertificate, type SignAscInput } from './signing.ts';
import { buildAscDisclosedCertificate, canDiscloseProfile } from './privacy.ts';
import { verifyAtlasSettlementCertificate, type VerifyAscInput } from './verification.ts';
import type {
  AscCertificateHistoryEntry,
  AscDisclosedCertificate,
  AscDisputeRecord,
  AscIssuerCredential,
  AscIssuerSigningSecret,
  AscVerificationResult,
  AtlasSettlementCertificate,
} from './types.ts';

export const ASC_EVIDENCE_KIND = 'ATLAS_SETTLEMENT_CERTIFICATE' as const;

export type AscCertificateStore = {
  readonly certificates: Map<string, AtlasSettlementCertificate>;
  readonly history: Map<string, readonly AscCertificateHistoryEntry[]>;
  readonly disputes: Map<string, AscDisputeRecord>;
};

export function createAscCertificateStore(): AscCertificateStore {
  return Object.freeze({
    certificates: new Map(),
    history: new Map(),
    disputes: new Map(),
  });
}

export function appendAscHistory(store: AscCertificateStore, certificate: AtlasSettlementCertificate): void {
  const entry: AscCertificateHistoryEntry = Object.freeze({
    certificateId: certificate.certificateId,
    certificateStatus: certificate.certificateStatus,
    finalityClassification: certificate.finalityClassification,
    certificateBindingCommitment: certificate.certificateBindingCommitment,
    createdAt: certificate.createdAt,
    supersededByCertificateId: certificate.supersededByCertificateId,
    disputeRef: certificate.disputeRef,
  });
  const prior = store.history.get(certificate.settlementInstructionId) ?? Object.freeze([]);
  store.history.set(certificate.settlementInstructionId, Object.freeze([...prior, entry]));
}

export type AscIssuanceAuthority = {
  readonly credential: AscIssuerCredential;
  readonly signingSecret: AscIssuerSigningSecret;
  readonly store: AscCertificateStore;
  readonly vault: AscEvidenceVaultPort | null;
  readonly authorizedDisclosureProfiles: ReadonlySet<AscDisclosureProfile>;
};

export function createAscIssuanceAuthority(input: {
  readonly credential: AscIssuerCredential;
  readonly signingSecret: AscIssuerSigningSecret;
  readonly vault?: AscEvidenceVaultPort;
  readonly authorizedDisclosureProfiles?: readonly AscDisclosureProfile[];
}): AscIssuanceAuthority {
  return Object.freeze({
    credential: input.credential,
    signingSecret: input.signingSecret,
    store: createAscCertificateStore(),
    vault: input.vault ?? null,
    authorizedDisclosureProfiles: new Set(
      input.authorizedDisclosureProfiles ?? [
        'TRANSACTION_PARTICIPANT',
        'INSTITUTIONAL_COUNTERPARTY',
        'INTERNAL_COMPLIANCE',
        'AUDITOR',
        'REGULATOR',
        'EXTERNAL_VERIFICATION',
      ],
    ) as ReadonlySet<AscDisclosureProfile>,
  });
}

export function requestAscCertificate(
  authority: AscIssuanceAuthority,
  body: SignAscInput,
  sealInVault = true,
): AtlasSettlementCertificate {
  const certificate = signAscCertificate(
    { ...body, protocolVersion: body.protocolVersion ?? ASC_PROTOCOL_VERSION },
    authority.signingSecret,
  );
  authority.store.certificates.set(certificate.certificateId, certificate);
  appendAscHistory(authority.store, certificate);
  if (sealInVault && authority.vault) {
    const anchor = buildAscAnchorRecord(certificate, certificate.createdAt, true);
    authority.vault.seal(ASC_EVIDENCE_KIND, {
      certificateId: certificate.certificateId,
      certificateBindingCommitment: certificate.certificateBindingCommitment,
      evidenceBundleRoot: certificate.evidenceBundleRoot,
      anchorRoot: anchor.anchorRoot,
      settlementInstructionId: certificate.settlementInstructionId,
      certificateStatus: certificate.certificateStatus,
    });
  }
  return certificate;
}

export function getAscCertificateStatus(
  store: AscCertificateStore,
  certificateId: string,
): { readonly found: false } | { readonly found: true; readonly certificate: AtlasSettlementCertificate } {
  const certificate = store.certificates.get(certificateId);
  if (!certificate) {
    return Object.freeze({ found: false });
  }
  return Object.freeze({ found: true, certificate });
}

export function verifyDisclosedAscCertificate(
  authority: AscIssuanceAuthority,
  certificate: AtlasSettlementCertificate,
  options: Partial<VerifyAscInput> = {},
): AscVerificationResult {
  return verifyAtlasSettlementCertificate({
    certificate,
    credential: authority.credential,
    signingSecret: authority.signingSecret,
    nowUtc: certificate.createdAt,
    ...options,
  });
}

export function discloseAscCertificate(input: {
  readonly authority: AscIssuanceAuthority;
  readonly certificateId: string;
  readonly profile: AscDisclosureProfile;
  readonly callerCredentialId: string | null;
  readonly disclosedAt: string;
}): AscDisclosedCertificate {
  const status = getAscCertificateStatus(input.authority.store, input.certificateId);
  if (!status.found) {
    throw new Error('certificate not found');
  }
  if (!canDiscloseProfile(input.profile, input.callerCredentialId, input.authority.authorizedDisclosureProfiles)) {
    throw new Error('unauthorized disclosure profile');
  }
  return buildAscDisclosedCertificate({
    profile: input.profile,
    certificate: status.certificate,
    disclosedAt: input.disclosedAt,
  });
}

export function recordAscDispute(
  authority: AscIssuanceAuthority,
  input: {
    readonly certificateId: string;
    readonly raisedByCredentialId: string;
    readonly reasonCode: string;
    readonly evidenceRef: string | null;
    readonly raisedAt: string;
  },
): AscDisputeRecord {
  const status = getAscCertificateStatus(authority.store, input.certificateId);
  if (!status.found) {
    throw new Error('certificate not found');
  }
  if (input.raisedByCredentialId !== authority.credential.credentialId) {
    throw new Error('dispute recorder credential not authorized');
  }
  const disputeId = commitCanonical({
    domain: 'sunrey.atlas.asc.dispute.id.v1',
    certificateId: input.certificateId,
    raisedAt: input.raisedAt,
    reasonCode: input.reasonCode,
  });
  const dispute: AscDisputeRecord = Object.freeze({
    disputeId,
    certificateId: input.certificateId,
    raisedAt: input.raisedAt,
    raisedByCredentialId: input.raisedByCredentialId,
    reasonCode: input.reasonCode,
    evidenceRef: input.evidenceRef,
  });
  authority.store.disputes.set(disputeId, dispute);
  const updated: AtlasSettlementCertificate = Object.freeze({
    ...status.certificate,
    certificateStatus: 'DISPUTED',
    disputeRef: disputeId,
  });
  authority.store.certificates.set(updated.certificateId, updated);
  appendAscHistory(authority.store, updated);
  return dispute;
}

export function supersedeAscCertificate(
  authority: AscIssuanceAuthority,
  input: {
    readonly priorCertificateId: string;
    readonly replacement: SignAscInput;
    readonly supersededAt: string;
  },
): AtlasSettlementCertificate {
  const priorStatus = getAscCertificateStatus(authority.store, input.priorCertificateId);
  if (!priorStatus.found) {
    throw new Error('prior certificate not found');
  }
  const replacement = requestAscCertificate(authority, input.replacement, true);
  const superseded: AtlasSettlementCertificate = Object.freeze({
    ...priorStatus.certificate,
    certificateStatus: 'SUPERSEDED' satisfies AscCertificateStatus,
    supersededByCertificateId: replacement.certificateId,
  });
  authority.store.certificates.set(superseded.certificateId, superseded);
  appendAscHistory(authority.store, superseded);
  return replacement;
}

export function invalidateAscCertificate(
  authority: AscIssuanceAuthority,
  certificateId: string,
  invalidatedAt: string,
): AtlasSettlementCertificate {
  const status = getAscCertificateStatus(authority.store, certificateId);
  if (!status.found) {
    throw new Error('certificate not found');
  }
  const invalidated: AtlasSettlementCertificate = Object.freeze({
    ...status.certificate,
    certificateStatus: 'INVALIDATED',
    invalidatedAt,
  });
  authority.store.certificates.set(invalidated.certificateId, invalidated);
  appendAscHistory(authority.store, invalidated);
  return invalidated;
}

export function getAscCertificateHistory(
  store: AscCertificateStore,
  settlementInstructionId: string,
): readonly AscCertificateHistoryEntry[] {
  return store.history.get(settlementInstructionId) ?? Object.freeze([]);
}

export function rehydrateAscStoreFromVault(
  authority: AscIssuanceAuthority,
  vault: AscEvidenceVaultPort,
): void {
  for (const record of vault.list()) {
    if (record.kind !== ASC_EVIDENCE_KIND) {
      continue;
    }
    const payload = record.payload as { readonly certificateId?: string };
    if (!payload.certificateId) {
      continue;
    }
    const existing = authority.store.certificates.get(payload.certificateId);
    if (existing) {
      appendAscHistory(authority.store, existing);
    }
  }
}