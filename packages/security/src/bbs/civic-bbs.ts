/**
 * BBS+ (draft) helpers for CIP verifier credentials — ADR-0054 pin @digitalbazaar/bbs-signatures 3.1.0.
 * Headers and message payloads are caller-supplied canonical bytes; this module only invokes the library.
 */

import * as bbs from '@digitalbazaar/bbs-signatures';

export const CIVIC_BBS_CIPHERSUITE = bbs.CIPHERSUITES.BLS12381_SHAKE256;

export type CivicBbsKeyPair = Readonly<{
  readonly ciphersuite: string;
  readonly publicKey: Uint8Array;
  readonly secretKey: Uint8Array;
}>;

export type CivicBbsSignedCredential = Readonly<{
  readonly ciphersuite: string;
  readonly publicKey: Uint8Array;
  readonly signature: Uint8Array;
  readonly header: Uint8Array;
  readonly messages: readonly Uint8Array[];
}>;

export type CivicBbsPresentation = Readonly<{
  readonly ciphersuite: string;
  readonly publicKey: Uint8Array;
  readonly proof: Uint8Array;
  readonly header: Uint8Array;
  readonly presentationHeader: Uint8Array;
  readonly disclosedMessages: readonly Uint8Array[];
  readonly disclosedMessageIndexes: readonly number[];
}>;

export async function generateCivicBbsIssuerKeyPair(input?: {
  readonly seed?: Uint8Array;
}): Promise<CivicBbsKeyPair> {
  const keyGenInput =
    input?.seed === undefined
      ? { ciphersuite: CIVIC_BBS_CIPHERSUITE }
      : { ciphersuite: CIVIC_BBS_CIPHERSUITE, seed: input.seed };
  const { publicKey, secretKey } = await bbs.generateKeyPair(keyGenInput);
  return Object.freeze({
    ciphersuite: CIVIC_BBS_CIPHERSUITE,
    publicKey,
    secretKey,
  });
}

export async function civicBbsSignMessages(input: {
  readonly issuer: CivicBbsKeyPair;
  readonly header: Uint8Array;
  readonly messages: readonly Uint8Array[];
}): Promise<CivicBbsSignedCredential> {
  if (input.issuer.ciphersuite !== CIVIC_BBS_CIPHERSUITE) {
    throw new TypeError('unexpected BBS ciphersuite');
  }
  const signature = await bbs.sign({
    secretKey: input.issuer.secretKey,
    publicKey: input.issuer.publicKey,
    header: input.header,
    messages: [...input.messages],
    ciphersuite: CIVIC_BBS_CIPHERSUITE,
  });
  return Object.freeze({
    ciphersuite: CIVIC_BBS_CIPHERSUITE,
    publicKey: input.issuer.publicKey,
    signature,
    header: input.header,
    messages: Object.freeze([...input.messages]),
  });
}

export async function civicBbsVerifySignedCredential(credential: CivicBbsSignedCredential): Promise<boolean> {
  return bbs.verifySignature({
    publicKey: credential.publicKey,
    signature: credential.signature,
    header: credential.header,
    messages: [...credential.messages],
    ciphersuite: credential.ciphersuite,
  });
}

export async function civicBbsDerivePresentation(input: {
  readonly credential: CivicBbsSignedCredential;
  readonly presentationHeader: Uint8Array;
  readonly disclosedMessageIndexes: readonly number[];
}): Promise<CivicBbsPresentation> {
  const disclosedMessageIndexes = [...input.disclosedMessageIndexes];
  const proof = await bbs.deriveProof({
    publicKey: input.credential.publicKey,
    signature: input.credential.signature,
    header: input.credential.header,
    messages: [...input.credential.messages],
    presentationHeader: input.presentationHeader,
    disclosedMessageIndexes,
    ciphersuite: input.credential.ciphersuite,
  });
  const disclosedMessages = disclosedMessageIndexes.map((i) => input.credential.messages[i]!);
  return Object.freeze({
    ciphersuite: input.credential.ciphersuite,
    publicKey: input.credential.publicKey,
    proof,
    header: input.credential.header,
    presentationHeader: input.presentationHeader,
    disclosedMessages: Object.freeze(disclosedMessages),
    disclosedMessageIndexes: Object.freeze(disclosedMessageIndexes),
  });
}

export async function civicBbsVerifyPresentation(presentation: CivicBbsPresentation): Promise<boolean> {
  return bbs.verifyProof({
    publicKey: presentation.publicKey,
    proof: presentation.proof,
    header: presentation.header,
    presentationHeader: presentation.presentationHeader,
    disclosedMessages: [...presentation.disclosedMessages],
    disclosedMessageIndexes: [...presentation.disclosedMessageIndexes],
    ciphersuite: presentation.ciphersuite,
  });
}

export function civicBbsPublicKeyHex(publicKey: Uint8Array): string {
  return Buffer.from(publicKey).toString('hex');
}