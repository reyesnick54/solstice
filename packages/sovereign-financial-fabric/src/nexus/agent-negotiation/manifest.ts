import { createHmac } from 'node:crypto';

import { objectCommitmentId } from '@solstice/sff-shared-foundations';

import { NEGOTIATION_SCHEMA_VERSION } from './constants.ts';
import type {
  AgentCapabilityManifest,
  AgentCapabilityManifestPrivate,
  AgentCapabilityManifestPublic,
} from './types.ts';

const MANIFEST_COMMITMENT_DOMAIN = 'SFF_NEXUS_ECONOMIC_MESSAGE_V1' as const;

export function buildManifestCommitmentMaterial(
  manifest: Omit<
    AgentCapabilityManifestPublic,
    'manifestCommitmentId' | 'signatureHex' | 'schemaVersion'
  >,
): string {
  return JSON.stringify({
    domain: MANIFEST_COMMITMENT_DOMAIN,
    manifestVersion: manifest.manifestVersion,
    agentIdentityRef: manifest.agentIdentityRef,
    controllingPrincipalRef: manifest.controllingPrincipalRef,
    operatorIdentityRef: manifest.operatorIdentityRef,
    serviceCategories: manifest.serviceCategories,
    economicCapabilityRefs: manifest.economicCapabilityRefs,
    manifestExpiresAt: manifest.manifestExpiresAt,
    revocationStatus: manifest.revocationStatus,
  });
}

export function manifestCommitmentId(
  manifest: Omit<AgentCapabilityManifestPublic, 'manifestCommitmentId' | 'signatureHex' | 'schemaVersion'>,
): string {
  return objectCommitmentId(
    MANIFEST_COMMITMENT_DOMAIN,
    JSON.parse(buildManifestCommitmentMaterial(manifest)) as Record<string, unknown>,
  );
}

export function signAgentCapabilityManifest(
  manifest: Omit<AgentCapabilityManifestPublic, 'manifestCommitmentId' | 'signatureHex' | 'schemaVersion'>,
  signingSecretUtf8: string,
): AgentCapabilityManifestPublic {
  const manifestCommitmentIdValue = manifestCommitmentId(manifest);
  const signatureHex = createHmac('sha256', signingSecretUtf8)
    .update(buildManifestCommitmentMaterial(manifest))
    .digest('hex');
  return Object.freeze({
    schemaVersion: NEGOTIATION_SCHEMA_VERSION,
    ...manifest,
    manifestCommitmentId: manifestCommitmentIdValue,
    signatureHex,
  });
}

export function verifyAgentCapabilityManifest(
  manifest: AgentCapabilityManifestPublic,
  signingSecretUtf8: string,
  nowUtc: string,
): { readonly ok: boolean; readonly refusalCodes: readonly string[] } {
  const refusalCodes: string[] = [];
  const expected = manifestCommitmentId(manifest);
  if (expected !== manifest.manifestCommitmentId) {
    refusalCodes.push('MANIFEST_COMMITMENT_MISMATCH');
  }
  const expectedSig = createHmac('sha256', signingSecretUtf8)
    .update(buildManifestCommitmentMaterial(manifest))
    .digest('hex');
  if (expectedSig !== manifest.signatureHex) {
    refusalCodes.push('MANIFEST_SIGNATURE_INVALID');
  }
  if (manifest.revocationStatus !== 'ACTIVE') {
    refusalCodes.push('MANIFEST_REVOKED');
  }
  if (manifest.manifestExpiresAt <= nowUtc) {
    refusalCodes.push('MANIFEST_EXPIRED');
  }
  return Object.freeze({ ok: refusalCodes.length === 0, refusalCodes: Object.freeze(refusalCodes) });
}

/** Strip private mandate and credential material before discovery publication. */
export function publicDiscoverableManifest(manifest: AgentCapabilityManifest): AgentCapabilityManifestPublic {
  const {
    privateOperational: _private,
    ...publicFields
  } = manifest;
  if (_private) {
    // ensure callers cannot accidentally leak via reference
    void _private;
  }
  return publicFields;
}

export function attachPrivateOperationalFields(
  publicManifest: AgentCapabilityManifestPublic,
  privateFields: AgentCapabilityManifestPrivate,
): AgentCapabilityManifest {
  return Object.freeze({ ...publicManifest, privateOperational: Object.freeze({ ...privateFields }) });
}

export function manifestNeverExposesConfidentialMandates(manifest: AgentCapabilityManifestPublic): boolean {
  const serialized = JSON.stringify(manifest);
  return (
    !serialized.includes('internalMandateRef') &&
    !serialized.includes('customerBudgetRefs') &&
    !serialized.includes('modelCredentialRefs')
  );
}