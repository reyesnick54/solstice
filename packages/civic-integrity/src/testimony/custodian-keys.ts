/**
 * Custodian-local key generation (hybrid KEM + Ed25519). SunRey never generates custodian private keys.
 */

import { ml_kem768_x25519 } from '@noble/post-quantum/hybrid.js';
import {
  createEd25519SignatureProvider,
  generateHybridKemKeyPair,
  hmacSha256Hex,
  SUITE_SUNREY_ED25519_V1,
  type HybridKemKeyPair,
} from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';
import { encodeProofOfPossessionMessage } from './wire.ts';
import type {
  TestimonyCustodianKeyPackageV1,
  TestimonyDecapsulationChallengeV1,
  TestimonyDecapsulationProofV1,
} from './ceremony-types.ts';

export type SimulatedCustodianPrivateMaterial = Readonly<{
  readonly custodianId: string;
  readonly kem: HybridKemKeyPair;
  readonly ed25519SeedHex: string;
}>;

export function generateSimulatedCustodianMaterial(input: {
  readonly custodianId: string;
  readonly kemSeed?: Uint8Array;
  readonly ed25519SeedHex: string;
}): SimulatedCustodianPrivateMaterial {
  return Object.freeze({
    custodianId: input.custodianId,
    kem: generateHybridKemKeyPair(input.kemSeed),
    ed25519SeedHex: input.ed25519SeedHex,
  });
}

export function buildCustodianKeyPackage(input: {
  readonly ceremonyId: string;
  readonly custodianSetId: string;
  readonly version: number;
  readonly material: SimulatedCustodianPrivateMaterial;
}): TestimonyCustodianKeyPackageV1 {
  const kemPublicKeyBase64 = Buffer.from(input.material.kem.publicKey).toString('base64');
  const ed = createEd25519SignatureProvider();
  const keys = ed.fromSeed(
    input.material.ed25519SeedHex,
    'ATTESTATION_SIGNING',
    SUITE_SUNREY_ED25519_V1,
    `custodian-ed25519-${input.material.custodianId}`,
  );
  if (!keys.ok) {
    throw new Error(keys.error.message);
  }
  const popMessage = encodeProofOfPossessionMessage({
    ceremonyId: input.ceremonyId,
    kemPublicKeyBase64,
  });
  const signed = ed.signRaw(
    input.material.ed25519SeedHex,
    keys.value.publicKey.publicKeyHex,
    popMessage,
  );
  if (!signed.ok) {
    throw new Error(signed.error.message);
  }
  return Object.freeze({
    schemaVersion: 'cip.testimony.custodian_key_package.v1',
    ceremonyId: input.ceremonyId,
    custodianSetId: input.custodianSetId,
    version: input.version,
    custodianId: input.material.custodianId,
    kemPublicKeyBase64,
    ed25519PublicKeyHex: keys.value.publicKey.publicKeyHex,
    proofOfPossessionHex: signed.value.toString('hex'),
  });
}

export function verifyCustodianProofOfPossession(pkg: TestimonyCustodianKeyPackageV1): boolean {
  const ed = createEd25519SignatureProvider();
  const message = encodeProofOfPossessionMessage({
    ceremonyId: pkg.ceremonyId,
    kemPublicKeyBase64: pkg.kemPublicKeyBase64,
  });
  return ed.verifyRaw(pkg.ed25519PublicKeyHex, message, pkg.proofOfPossessionHex).ok;
}

export function createDecapsulationChallenge(
  recipientKemPublicKey: Uint8Array,
): TestimonyDecapsulationChallengeV1 {
  const encapsulated = ml_kem768_x25519.encapsulate(recipientKemPublicKey);
  const kemCiphertextBase64 = Buffer.from(encapsulated.cipherText).toString('base64');
  return Object.freeze({
    schemaVersion: 'cip.testimony.decaps_challenge.v1',
    challengeId: civicRecordDigest('sunrey/civic/testimony_custodian_set/v1', {
      kemCiphertextBase64,
    }),
    kemCiphertextBase64,
  });
}

export function proveDecapsulation(input: {
  readonly material: SimulatedCustodianPrivateMaterial;
  readonly challenge: TestimonyDecapsulationChallengeV1;
}): TestimonyDecapsulationProofV1 {
  const cipher = Buffer.from(input.challenge.kemCiphertextBase64, 'base64');
  const shared = ml_kem768_x25519.decapsulate(cipher, input.material.kem.secretKey);
  const proofHex = hmacSha256Hex(Buffer.from(shared), input.challenge.challengeId);
  return Object.freeze({
    schemaVersion: 'cip.testimony.decaps_proof.v1',
    challengeId: input.challenge.challengeId,
    custodianId: input.material.custodianId,
    proofHex,
  });
}

export function verifyDecapsulationProof(input: {
  readonly keyPackage: TestimonyCustodianKeyPackageV1;
  readonly material: SimulatedCustodianPrivateMaterial;
  readonly challenge: TestimonyDecapsulationChallengeV1;
  readonly proof: TestimonyDecapsulationProofV1;
}): boolean {
  if (input.proof.custodianId !== input.keyPackage.custodianId) {
    return false;
  }
  const expected = proveDecapsulation({
    material: input.material,
    challenge: input.challenge,
  });
  return expected.proofHex === input.proof.proofHex;
}

export function custodianSetDigestFromPackages(
  packages: readonly TestimonyCustodianKeyPackageV1[],
): string {
  const sorted = [...packages].sort((a, b) => a.custodianId.localeCompare(b.custodianId));
  return civicRecordDigest('sunrey/civic/testimony_custodian_set/v1', {
    schemaVersion: 'cip.testimony.custodian_set_digest.v1',
    packages: sorted.map((p) => ({
      custodianId: p.custodianId,
      kemPublicKeyBase64: p.kemPublicKeyBase64,
      ed25519PublicKeyHex: p.ed25519PublicKeyHex,
    })),
  });
}

export { createEd25519SignatureProvider };