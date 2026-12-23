/**
 * BBS+ credentials via @digitalbazaar/bbs-signatures (ADR-0054 pin 3.1.0).
 * Blind issuance uses a committed prover secret only the holder knows.
 */
import { createHash } from 'node:crypto';

import * as bbs from '@digitalbazaar/bbs-signatures';

import { civicDomainDigest } from '../../codec/hash.ts';
import { encodeString } from '@solstice/sunrey-chain/blocks';

export type CivicBbsIssuerKeyMaterial = Readonly<{
  readonly issuerId: string;
  readonly secretKey: Uint8Array;
  readonly publicKey: Uint8Array;
  readonly keyFingerprint: string;
}>;

const CIVIC_BBS_CIPHER_SUITE = bbs.CIPHERSUITES.BLS12381_SHA256;

export async function generateCivicBbsIssuerKeys(issuerId: string, seed: Uint8Array): Promise<CivicBbsIssuerKeyMaterial> {
  const { secretKey, publicKey } = await bbs.generateKeyPair({ seed, ciphersuite: CIVIC_BBS_CIPHER_SUITE });
  const keyFingerprint = civicDomainDigest('sunrey/civic/bbs_issuer_key/v1', encodeString(issuerId));
  return Object.freeze({ issuerId, secretKey, publicKey, keyFingerprint });
}

export function credentialMessages(body: {
  readonly issuerId: string;
  readonly tier: string;
  readonly validFromWeek: number;
  readonly validUntilWeek: number;
  readonly proverCommitmentHex: string;
  readonly issuerKeyFingerprint: string;
}): Uint8Array[] {
  const parts = [
    body.issuerId,
    body.tier,
    String(body.validFromWeek),
    String(body.validUntilWeek),
    body.proverCommitmentHex,
    body.issuerKeyFingerprint,
  ];
  return parts.map((text) => new TextEncoder().encode(text));
}

export async function signBlindCredentialMessages(
  keys: CivicBbsIssuerKeyMaterial,
  messages: Uint8Array[],
): Promise<Uint8Array> {
  return bbs.sign({
    secretKey: keys.secretKey,
    publicKey: keys.publicKey,
    header: new TextEncoder().encode('sunrey/civic/bbs_credential/v1'),
    messages,
    ciphersuite: CIVIC_BBS_CIPHER_SUITE,
  });
}

export async function verifyBlindCredentialSignature(
  publicKey: Uint8Array,
  messages: Uint8Array[],
  signature: Uint8Array,
): Promise<boolean> {
  return bbs.verifySignature({
    publicKey,
    header: new TextEncoder().encode('sunrey/civic/bbs_credential/v1'),
    messages,
    signature,
    ciphersuite: CIVIC_BBS_CIPHER_SUITE,
  });
}

/** Holder secret → stable commitment (issuer sees only the commitment). */
export function proverCommitmentFromSecret(secret: Uint8Array): string {
  if (secret.length !== 32) {
    throw new TypeError('prover secret must be 32 bytes');
  }
  return civicDomainDigest('sunrey/civic/prover_commitment/v1', secret);
}

export function credentialDigestFromMessages(messages: Uint8Array[], signature: Uint8Array): string {
  const payload = Buffer.concat([Buffer.from(signature), ...messages.map((m) => Buffer.from(m))]);
  return createHash('sha256').update(payload).digest('hex');
}