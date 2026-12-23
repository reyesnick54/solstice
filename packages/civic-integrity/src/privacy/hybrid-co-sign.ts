/**
 * Ed25519 + ML-DSA-65 hybrid co-signatures for privacy-plane governance records.
 * On-chain authority remains Ed25519-only; hybrid proofs seal to the Evidence Vault.
 */

import {
  createEd25519SignatureProvider,
  createMlDsa65Provider,
  signHybrid,
  SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
  verifyHybrid,
  type HybridSignatureDescriptor,
} from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';
import type { CivicHashDomain } from '../codec/domains.ts';

export const SKYREY_PRIVACY_HYBRID_DOMAIN: CivicHashDomain = 'sunrey/civic/privacy_hybrid_binding/v1';

export type PrivacyHybridPublicKeysV1 = Readonly<{
  readonly classicalPublicKeyHex: string;
  readonly postQuantumPublicKeyHex: string;
  readonly suiteId: typeof SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1;
}>;

export type PrivacyHybridCoSignatureV1 = Readonly<{
  readonly schemaVersion: 'cip.privacy.hybrid_co_signature.v1';
  readonly recordKind: string;
  readonly recordDigest: string;
  readonly classicalPublicKeyHex: string;
  readonly postQuantumPublicKeyHex: string;
  readonly hybrid: HybridSignatureDescriptor;
  readonly coSignatureDigest: string;
}>;

export type PrivacyHybridKeyMaterial = Readonly<{
  readonly classicalSeedHex: string;
  readonly postQuantumSeedHex: string;
}>;

const PROTOCOL = Object.freeze({
  protocolVersion: 'sunrey-protocol-0',
  networkId: 'sunrey-sim',
  chainId: 'sunrey-sim-0',
});

export function derivePrivacyHybridPublicKeys(
  classicalSeedHex: string,
  postQuantumSeedHex: string,
  keyId: string,
): PrivacyHybridPublicKeysV1 {
  const classical = createEd25519SignatureProvider();
  const pq = createMlDsa65Provider(true);
  const cKey = classical.fromSeed(
    classicalSeedHex,
    'GOVERNANCE_SIGNING',
    SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
    keyId,
  );
  const pKey = pq.fromSeed(
    postQuantumSeedHex,
    'GOVERNANCE_SIGNING',
    SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
    `${keyId}-pq`,
  );
  if (!cKey.ok || !pKey.ok) {
    throw new TypeError('failed to derive privacy hybrid public keys');
  }
  return Object.freeze({
    classicalPublicKeyHex: cKey.value.publicKey.publicKeyHex,
    postQuantumPublicKeyHex: pKey.value.publicKey.publicKeyHex,
    suiteId: SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
  });
}

export function coSignPrivacyPlaneRecord(input: {
  readonly recordKind: string;
  readonly recordDigest: string;
  readonly keys: PrivacyHybridKeyMaterial;
  readonly keyId: string;
}): PrivacyHybridCoSignatureV1 {
  const classical = createEd25519SignatureProvider();
  const pq = createMlDsa65Provider(true);
  const cKey = classical.fromSeed(
    input.keys.classicalSeedHex,
    'GOVERNANCE_SIGNING',
    SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
    input.keyId,
  );
  const pKey = pq.fromSeed(
    input.keys.postQuantumSeedHex,
    'GOVERNANCE_SIGNING',
    SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
    `${input.keyId}-pq`,
  );
  if (!cKey.ok || !pKey.ok) {
    throw new TypeError('failed to load privacy hybrid key material');
  }
  const payload = civicRecordDigest(SKYREY_PRIVACY_HYBRID_DOMAIN, {
    recordKind: input.recordKind,
    recordDigest: input.recordDigest,
  });
  const hybrid = signHybrid({
    ...PROTOCOL,
    suiteId: SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
    domain: SKYREY_PRIVACY_HYBRID_DOMAIN,
    payload,
    verificationPolicy: 'REQUIRE_ALL',
    classical: {
      provider: classical,
      publicKey: cKey.value.publicKey,
      privateKey: cKey.value.privateKey,
    },
    postQuantum: {
      provider: pq,
      publicKey: pKey.value.publicKey,
      privateKey: pKey.value.privateKey,
    },
  });
  if (!hybrid.ok) {
    throw new TypeError(hybrid.error.message);
  }
  const partial = {
    schemaVersion: 'cip.privacy.hybrid_co_signature.v1' as const,
    recordKind: input.recordKind,
    recordDigest: input.recordDigest,
    classicalPublicKeyHex: cKey.value.publicKey.publicKeyHex,
    postQuantumPublicKeyHex: pKey.value.publicKey.publicKeyHex,
    hybrid: hybrid.value,
  };
  return Object.freeze({
    ...partial,
    coSignatureDigest: civicRecordDigest('sunrey/civic/privacy_hybrid_co_signature/v1', partial),
  });
}

export function verifyPrivacyHybridCoSignature(co: PrivacyHybridCoSignatureV1): boolean {
  const payload = civicRecordDigest(SKYREY_PRIVACY_HYBRID_DOMAIN, {
    recordKind: co.recordKind,
    recordDigest: co.recordDigest,
  });
  const classical = createEd25519SignatureProvider();
  const pq = createMlDsa65Provider(true);
  const ok = verifyHybrid({
    ...PROTOCOL,
    suiteId: SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
    domain: SKYREY_PRIVACY_HYBRID_DOMAIN,
    payload,
    envelope: co.hybrid,
    classicalProvider: classical,
    postQuantumProvider: pq,
    verificationPolicy: 'REQUIRE_ALL',
  });
  return ok.ok;
}