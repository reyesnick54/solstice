/**
 * Hybrid co-signatures for verifier issuer registry events. Classical Ed25519 keys stay
 * on-chain; ML-DSA-65 co-signatures seal to the Evidence Vault (Wave 7 P7.9).
 */

import type { VerifierIssuerRecord, VerifierIssuerRegistryEvent } from '../verification/identity.ts';
import { civicRecordDigest } from '../codec/hash.ts';
import {
  coSignPrivacyPlaneRecord,
  derivePrivacyHybridPublicKeys,
  verifyPrivacyHybridCoSignature,
  type PrivacyHybridCoSignatureV1,
  type PrivacyHybridKeyMaterial,
} from './hybrid-co-sign.ts';

export type HybridIssuerRecord = VerifierIssuerRecord &
  Readonly<{
    readonly postQuantumPublicKeyHex: string;
  }>;

export function hybridIssuerRegistryCoSignature(input: {
  readonly event: VerifierIssuerRegistryEvent;
  readonly issuerKeys: PrivacyHybridKeyMaterial;
  readonly issuerId: string;
  readonly governingKeyId: string;
}): PrivacyHybridCoSignatureV1 {
  const recordDigest = civicRecordDigest('sunrey/civic/privacy_issuer_registry_event/v1', {
    eventDigest: input.event.eventDigest,
    op: input.event.op,
    issuerId: input.event.issuer.issuerId,
    classicalPublicKeyHex: input.event.issuer.publicKeyHex,
  });
  return coSignPrivacyPlaneRecord({
    recordKind: 'cip.privacy.issuer_registry_event.v1',
    recordDigest,
    keys: input.issuerKeys,
    keyId: input.governingKeyId,
  });
}

export function augmentIssuerWithPostQuantumKey(
  issuer: VerifierIssuerRecord,
  issuerKeys: PrivacyHybridKeyMaterial,
): HybridIssuerRecord {
  const derived = derivePrivacyHybridPublicKeys(
    issuerKeys.classicalSeedHex,
    issuerKeys.postQuantumSeedHex,
    issuer.issuerId,
  );
  return Object.freeze({
    ...issuer,
    postQuantumPublicKeyHex: derived.postQuantumPublicKeyHex,
  });
}

export function verifyIssuerRegistryCoSignature(
  event: VerifierIssuerRegistryEvent,
  coSignature: PrivacyHybridCoSignatureV1,
): boolean {
  const recordDigest = civicRecordDigest('sunrey/civic/privacy_issuer_registry_event/v1', {
    eventDigest: event.eventDigest,
    op: event.op,
    issuerId: event.issuer.issuerId,
    classicalPublicKeyHex: event.issuer.publicKeyHex,
  });
  if (coSignature.recordDigest !== recordDigest) {
    return false;
  }
  return verifyPrivacyHybridCoSignature(coSignature);
}