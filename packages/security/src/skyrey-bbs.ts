/**
 * SkyRey CIP BBS+ credentials (@digitalbazaar/bbs-signatures 3.1.0, ADR-0054).
 * Client and service cryptography only — not consensus-critical.
 */

import {
  CIPHERSUITES,
  deriveProof,
  generateKeyPair,
  sign,
  verifyProof,
  verifySignature,
} from '@digitalbazaar/bbs-signatures';

export const SKYREY_BBS_CIPHER_SUITE = CIPHERSUITES.BLS12381_SHA256;
export const SKYREY_BBS_LIBRARY_PIN = '@digitalbazaar/bbs-signatures@3.1.0' as const;

export const SKYREY_BBS_CREDENTIAL_HEADER = new TextEncoder().encode('sunrey/civic/bbs_credential/v1');
export const SKYREY_BBS_PRESENTATION_HEADER = new TextEncoder().encode('sunrey/civic/bbs_presentation/v1');

export type SkyreyBbsKeyPair = Readonly<{
  readonly secretKey: Uint8Array;
  readonly publicKey: Uint8Array;
}>;

export async function skyreyBbsGenerateKeyPair(seed?: Uint8Array): Promise<SkyreyBbsKeyPair> {
  const pair = await generateKeyPair({ ciphersuite: SKYREY_BBS_CIPHER_SUITE, seed });
  return Object.freeze({ secretKey: pair.secretKey, publicKey: pair.publicKey });
}

export async function skyreyBbsSignCredential(input: Readonly<{
  readonly keyPair: SkyreyBbsKeyPair;
  readonly attributeMessages: readonly Uint8Array[];
}>): Promise<Uint8Array> {
  return sign({
    secretKey: input.keyPair.secretKey,
    publicKey: input.keyPair.publicKey,
    header: SKYREY_BBS_CREDENTIAL_HEADER,
    messages: [...input.attributeMessages],
    ciphersuite: SKYREY_BBS_CIPHER_SUITE,
  });
}

export async function skyreyBbsVerifyCredential(input: Readonly<{
  readonly publicKey: Uint8Array;
  readonly signature: Uint8Array;
  readonly attributeMessages: readonly Uint8Array[];
}>): Promise<boolean> {
  return verifySignature({
    publicKey: input.publicKey,
    signature: input.signature,
    header: SKYREY_BBS_CREDENTIAL_HEADER,
    messages: [...input.attributeMessages],
    ciphersuite: SKYREY_BBS_CIPHER_SUITE,
  });
}

export async function skyreyBbsDerivePresentation(input: Readonly<{
  readonly issuerPublicKey: Uint8Array;
  readonly signature: Uint8Array;
  readonly allAttributeMessages: readonly Uint8Array[];
  readonly disclosedMessageIndexes: readonly number[];
}>): Promise<Uint8Array> {
  return deriveProof({
    publicKey: input.issuerPublicKey,
    signature: input.signature,
    header: SKYREY_BBS_CREDENTIAL_HEADER,
    messages: [...input.allAttributeMessages],
    presentationHeader: SKYREY_BBS_PRESENTATION_HEADER,
    disclosedMessageIndexes: [...input.disclosedMessageIndexes],
    ciphersuite: SKYREY_BBS_CIPHER_SUITE,
  });
}

export async function skyreyBbsVerifyPresentation(input: Readonly<{
  readonly issuerPublicKey: Uint8Array;
  readonly proof: Uint8Array;
  readonly disclosedMessages: readonly Uint8Array[];
  readonly disclosedMessageIndexes: readonly number[];
}>): Promise<boolean> {
  return verifyProof({
    publicKey: input.issuerPublicKey,
    proof: input.proof,
    header: SKYREY_BBS_CREDENTIAL_HEADER,
    presentationHeader: SKYREY_BBS_PRESENTATION_HEADER,
    disclosedMessages: [...input.disclosedMessages],
    disclosedMessageIndexes: [...input.disclosedMessageIndexes],
    ciphersuite: SKYREY_BBS_CIPHER_SUITE,
  });
}

/** Map a civic domain digest (hex) to a fixed-width BBS message slot. */
export function skyreyBbsMessageFromHexDigest(hexDigest: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/u.test(hexDigest)) {
    throw new TypeError('expected 32-byte hex digest');
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    out[i] = Number.parseInt(hexDigest.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}