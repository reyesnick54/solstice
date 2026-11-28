import { assertInstitutionalStateCommitment } from './commitment.ts';
import { detectReplayedAttestation, verifyInstitutionAttestation, type InstitutionSigningSecret } from './attestation.ts';
import { scopeContainsAccount } from './scope.ts';
import { atlasSimulationVerifyHmac } from './signing-simulation.ts';
import type {
  AtlasEvidenceAssuranceClassification,
  EvidenceVerificationContext,
  EvidenceVerificationResult,
  InstitutionalEvidenceSource,
} from './types.ts';

export function institutionalSourceSignatureMaterial(source: InstitutionalEvidenceSource): string {
  return `${source.sourceId}|${source.sequenceNumber.toString()}|${source.evidenceCommitmentHash}|${source.observedAt}`;
}

function credentialActive(
  credentialId: string,
  context: EvidenceVerificationContext,
  nowUtc: string,
  reasons: string[],
): boolean {
  const credential = context.credentials.find((row) => row.credentialId === credentialId);
  if (!credential) {
    reasons.push('CREDENTIAL_UNKNOWN');
    return false;
  }
  if (credential.revokedAt !== null) {
    reasons.push('CREDENTIAL_REVOKED');
    return false;
  }
  if (Date.parse(nowUtc) > Date.parse(credential.expiresAt)) {
    reasons.push('CREDENTIAL_EXPIRED');
    return false;
  }
  return true;
}

function verifySourceSequence(sources: readonly InstitutionalEvidenceSource[], reasons: string[]): boolean {
  const sorted = [...sources].sort((left, right) => {
    if (left.sequenceNumber === right.sequenceNumber) {
      return left.sourceId.localeCompare(right.sourceId);
    }
    return left.sequenceNumber < right.sequenceNumber ? -1 : 1;
  });
  for (let index = 1; index < sorted.length; index += 1) {
    const prev = sorted[index - 1]!;
    const next = sorted[index]!;
    if (next.sequenceNumber <= prev.sequenceNumber) {
      reasons.push('SOURCE_SEQUENCE_DISCONTINUOUS');
      return false;
    }
  }
  return true;
}

function verifySourceFreshness(
  sources: readonly InstitutionalEvidenceSource[],
  snapshotTimestamp: string,
  reasons: string[],
): boolean {
  const snapshotMs = Date.parse(snapshotTimestamp);
  let ok = true;
  for (const source of sources) {
    if (Date.parse(source.observedAt) > snapshotMs) {
      reasons.push('EVIDENCE_NOT_FRESH');
      ok = false;
    }
  }
  return ok;
}

export type EvidenceVerificationSecrets = {
  readonly signingSecrets: readonly InstitutionSigningSecret[];
  readonly priorAttestations?: readonly import('./types.ts').InstitutionAttestation[];
};

export function evaluateInstitutionalEvidence(
  context: EvidenceVerificationContext,
  secrets: EvidenceVerificationSecrets,
  authorizedAccountRefs: readonly string[],
): EvidenceVerificationResult {
  const reasons: string[] = [];
  let classification: AtlasEvidenceAssuranceClassification = 'UNVERIFIED';
  const commitmentIntact = assertInstitutionalStateCommitment(context.commitment);
  if (!commitmentIntact) {
    reasons.push('COMMITMENT_INTEGRITY_FAILED');
    return Object.freeze({
      classification: 'DISPUTED',
      reasons: Object.freeze(reasons),
      commitmentIntact: false,
      economicTruthProven: false,
    });
  }
  classification = 'COMMITMENT_VERIFIED';

  const scopeOk = authorizedAccountRefs.every((ref) =>
    scopeContainsAccount(context.institutionId, authorizedAccountRefs, ref),
  );
  if (!scopeOk) {
    reasons.push('ACCOUNT_SCOPE_INCONSISTENT');
  } else if (context.commitment.accountScopeCommitment !== context.accountScopeCommitment) {
    reasons.push('ACCOUNT_SCOPE_MISMATCH');
  }

  if (context.commitment.policyCommitment !== context.policyCommitment) {
    reasons.push('POLICY_INCOMPATIBLE');
  }

  verifySourceSequence(context.sources, reasons);
  verifySourceFreshness(context.sources, context.commitment.snapshotTimestamp, reasons);

  let authenticatedSources = 0;
  for (const source of context.sources) {
    if (!credentialActive(source.credentialId, context, context.nowUtc, reasons)) {
      continue;
    }
    const secret = secrets.signingSecrets.find(
      (row) => row.credentialId === source.credentialId && row.institutionId === context.institutionId,
    );
    if (!secret) {
      reasons.push('SOURCE_SIGNING_SECRET_MISSING');
      continue;
    }
    if (atlasSimulationVerifyHmac(secret.secretUtf8, institutionalSourceSignatureMaterial(source), source.signatureHex)) {
      authenticatedSources += 1;
    } else {
      reasons.push('SOURCE_SIGNATURE_INVALID');
    }
  }
  if (authenticatedSources > 0 && !reasons.some((code) => code.startsWith('SOURCE_') || code.startsWith('CREDENTIAL_'))) {
    classification = 'SOURCE_AUTHENTICATED';
  }

  if (context.attestation) {
    const secret = secrets.signingSecrets.find(
      (row) => row.credentialId === context.attestation!.credentialId,
    );
    const credential = context.credentials.find(
      (row) => row.credentialId === context.attestation!.credentialId,
    );
    if (!secret || !credential) {
      reasons.push('ATTESTATION_CREDENTIAL_UNAVAILABLE');
    } else if (detectReplayedAttestation(secrets.priorAttestations ?? [], context.attestation)) {
      reasons.push('ATTESTATION_REPLAYED');
    } else {
      const attestation = verifyInstitutionAttestation({
        attestation: context.attestation,
        credential,
        signingSecret: secret,
        nowUtc: context.nowUtc,
      });
      if (!attestation.valid) {
        reasons.push(...attestation.reasons);
      }
    }
  }

  if (context.reconciliationComplete && reasons.length === 0) {
    classification = 'RECONCILED';
  }
  if (context.independentlyCorroborated && classification === 'RECONCILED') {
    classification = 'INDEPENDENTLY_CORROBORATED';
  }

  if (reasons.includes('CREDENTIAL_REVOKED')) {
    classification = 'REVOKED';
  }
  if (reasons.includes('CREDENTIAL_EXPIRED') || reasons.includes('EVIDENCE_NOT_FRESH')) {
    classification = 'EXPIRED';
  }
  if (reasons.includes('COMMITMENT_INTEGRITY_FAILED') || reasons.includes('SOURCE_SIGNATURE_INVALID')) {
    classification = 'DISPUTED';
  }

  return Object.freeze({
    classification,
    reasons: Object.freeze(reasons),
    commitmentIntact,
    economicTruthProven: false,
  });
}