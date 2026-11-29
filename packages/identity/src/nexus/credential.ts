import { createHash, createHmac } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import { NEXUS_SEI_PROTOCOL_VERSION } from './capability.ts';
import type {
  PortableCommunicationCredential,
  SeiActorClassification,
  SeiAssuranceClassification,
  SeiCommunicationCapability,
  SovereignEconomicIdentity,
} from './types.ts';

export const PORTABLE_CREDENTIAL_SIGNING_DOMAIN = 'SFF_TRANSPORT_ENVELOPE_V1' as const;

function credentialProofMaterial(credential: Omit<PortableCommunicationCredential, 'proofMultibase'>): string {
  return [
    credential.credentialId,
    credential.subjectCommunicationId,
    credential.actorClassification,
    credential.assuranceClassification,
    credential.communicationAuthenticationKeyId,
    credential.expiresAt,
  ].join('|');
}

export function issuePortableCommunicationCredential(input: {
  readonly issuerDid: string;
  readonly sei: SovereignEconomicIdentity;
  readonly deviceCredentialId: string | null;
  readonly communicationAuthenticationKeyId: string;
  readonly issuedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
  readonly signingSecretUtf8: string;
}): PortableCommunicationCredential {
  const credentialId = `sei_cred_${createHash('sha256').update(input.sei.identityId).digest('hex').slice(0, 16)}`;
  const base = {
    credentialId,
    schemaVersion: NEXUS_SEI_PROTOCOL_VERSION,
    issuerDid: input.issuerDid,
    subjectCommunicationId: input.sei.pseudonymousCommunicationId,
    actorClassification: input.sei.actorClassification,
    assuranceClassification: input.sei.assuranceClassification,
    permittedCapabilities: Object.freeze([...input.sei.permittedCommunicationCapabilities]) as readonly SeiCommunicationCapability[],
    deviceCredentialId: input.deviceCredentialId,
    communicationAuthenticationKeyId: input.communicationAuthenticationKeyId,
    issuedAt: input.issuedAt,
    expiresAt: input.expiresAt,
    grantsFinancialAuthority: false as const,
  };
  const proofMultibase = `z${createHmac('sha256', input.signingSecretUtf8)
    .update(credentialProofMaterial({ ...base, proofMultibase: '' }))
    .digest('base64url')}`;
  return Object.freeze({ ...base, proofMultibase });
}

export function verifyPortableCommunicationCredential(input: {
  readonly credential: PortableCommunicationCredential;
  readonly expectedCommunicationId: string;
  readonly now: UtcInstant;
  readonly signingSecretUtf8: string;
  readonly revoked: boolean;
}): { readonly ok: true } | { readonly ok: false; readonly code: string } {
  if (input.credential.grantsFinancialAuthority !== false) {
    return { ok: false, code: 'CREDENTIAL_IMPLIES_FINANCIAL_AUTHORITY' };
  }
  if (input.revoked) {
    return { ok: false, code: 'CREDENTIAL_REVOKED' };
  }
  if (input.credential.expiresAt <= input.now) {
    return { ok: false, code: 'CREDENTIAL_EXPIRED' };
  }
  if (input.credential.subjectCommunicationId !== input.expectedCommunicationId) {
    return { ok: false, code: 'SUBJECT_MISMATCH' };
  }
  const expected = `z${createHmac('sha256', input.signingSecretUtf8)
    .update(
      credentialProofMaterial({
        ...input.credential,
        proofMultibase: '',
      }),
    )
    .digest('base64url')}`;
  if (expected !== input.credential.proofMultibase) {
    return { ok: false, code: 'FORGED_CREDENTIAL' };
  }
  return { ok: true };
}