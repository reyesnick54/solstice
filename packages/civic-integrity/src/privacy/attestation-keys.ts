/** Wave 7 P7.4 — attestation key registrations (hybrid co-signed, classical Ed25519 on-chain). */

import { civicRecordDigest } from '../codec/hash.ts';
import {
  coSignPrivacyPlaneRecord,
  derivePrivacyHybridPublicKeys,
  verifyPrivacyHybridCoSignature,
  type PrivacyHybridCoSignatureV1,
  type PrivacyHybridKeyMaterial,
} from './hybrid-co-sign.ts';

export type AttestationKeyRegistrationV1 = Readonly<{
  readonly schemaVersion: 'cip.privacy.attestation_key_registration.v1';
  readonly attestationKeyId: string;
  readonly classicalPublicKeyHex: string;
  readonly postQuantumPublicKeyHex: string;
  readonly registrationDigest: string;
}>;

export function registerAttestationKey(input: {
  readonly attestationKeyId: string;
  readonly keys: PrivacyHybridKeyMaterial;
  readonly governingKeyId: string;
}): { readonly registration: AttestationKeyRegistrationV1; readonly coSignature: PrivacyHybridCoSignatureV1 } {
  const derived = derivePrivacyHybridPublicKeys(
    input.keys.classicalSeedHex,
    input.keys.postQuantumSeedHex,
    input.attestationKeyId,
  );
  const body = {
    schemaVersion: 'cip.privacy.attestation_key_registration.v1' as const,
    attestationKeyId: input.attestationKeyId,
    classicalPublicKeyHex: derived.classicalPublicKeyHex,
    postQuantumPublicKeyHex: derived.postQuantumPublicKeyHex,
  };
  const registration = Object.freeze({
    ...body,
    registrationDigest: civicRecordDigest('sunrey/civic/privacy_attestation_key_registration/v1', body),
  });
  const coSignature = coSignPrivacyPlaneRecord({
    recordKind: 'cip.privacy.attestation_key_registration.v1',
    recordDigest: registration.registrationDigest,
    keys: input.keys,
    keyId: input.governingKeyId,
  });
  return { registration, coSignature };
}

export function verifyAttestationKeyRegistration(
  registration: AttestationKeyRegistrationV1,
  coSignature: PrivacyHybridCoSignatureV1,
): boolean {
  if (coSignature.recordDigest !== registration.registrationDigest) {
    return false;
  }
  return verifyPrivacyHybridCoSignature(coSignature);
}