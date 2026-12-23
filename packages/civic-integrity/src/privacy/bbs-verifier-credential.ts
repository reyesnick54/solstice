/**
 * BBS+ verifier credentials (Wave 7). Issuer signs attributes; holders present selective
 * disclosure proofs that omit the stable pseudonym message slot (I3).
 */

import * as bbs from '@digitalbazaar/bbs-signatures';

import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
type VerifierCredentialTier = 'BASIC' | 'ESTABLISHED';
import type { CredentialRevocationLedger } from './revocation.ts';

const CIPHERSUITE = bbs.CIPHERSUITES.BLS12381_SHA256;
const TEXT = new TextEncoder();

/** Signed message index for the stable verifier pseudonym — never disclosed to the operator. */
export const BBS_CREDENTIAL_PSEUDONYM_MESSAGE_INDEX = 5 as const;

export const BBS_CREDENTIAL_DISCLOSED_MESSAGE_INDEXES = Object.freeze([0, 1, 2, 3, 4] as const);

export type BbsIssuerKeyMaterial = Readonly<{
  readonly secretKey: Uint8Array;
  readonly publicKey: Uint8Array;
}>;

export type BbsVerifierCredentialBundle = Readonly<{
  readonly schemaVersion: 'cip.bbs_verifier_credential.v1';
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly validFromUtc: UtcInstant;
  readonly validUntilUtc: UtcInstant;
  readonly revocationHandle: string;
  readonly pseudonym: string;
  readonly signature: Uint8Array;
  readonly bindingDigest: string;
}>;

export type BbsVerifierCredentialPresentation = Readonly<{
  readonly schemaVersion: 'cip.bbs_verifier_presentation.v1';
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly validFromUtc: UtcInstant;
  readonly validUntilUtc: UtcInstant;
  readonly revocationHandle: string;
  readonly issuerPublicKey: Uint8Array;
  readonly proof: Uint8Array;
  readonly presentationHeader: Uint8Array;
  readonly disclosedMessageIndexes: readonly number[];
  readonly bindingDigest: string;
}>;

function credentialHeader(): Uint8Array {
  return TEXT.encode('sunrey/civic/bbs_verifier_credential/v1');
}

function presentationHeader(issuerId: string): Uint8Array {
  return TEXT.encode(`sunrey/civic/bbs_verifier_presentation/v1:${issuerId}`);
}

function credentialMessages(input: {
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly validFromUtc: UtcInstant;
  readonly validUntilUtc: UtcInstant;
  readonly revocationHandle: string;
  readonly pseudonym: string;
}): Uint8Array[] {
  return [
    TEXT.encode(input.issuerId),
    TEXT.encode(input.tier),
    TEXT.encode(requireCanonicalCegUtcInstant(input.validFromUtc)),
    TEXT.encode(requireCanonicalCegUtcInstant(input.validUntilUtc)),
    TEXT.encode(input.revocationHandle),
    TEXT.encode(input.pseudonym),
  ];
}

function bindingDigest(input: {
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly validFromUtc: UtcInstant;
  readonly validUntilUtc: UtcInstant;
  readonly revocationHandle: string;
  readonly pseudonym: string;
}): string {
  return civicRecordDigest('sunrey/civic/bbs_credential_binding/v1', {
    schemaVersion: 'cip.bbs_verifier_credential.v1',
    issuerId: input.issuerId,
    tier: input.tier,
    validFromUtc: requireCanonicalCegUtcInstant(input.validFromUtc),
    validUntilUtc: requireCanonicalCegUtcInstant(input.validUntilUtc),
    revocationHandle: input.revocationHandle,
    pseudonym: input.pseudonym,
  });
}

export async function generateBbsIssuerKeyPair(seed: Uint8Array): Promise<BbsIssuerKeyMaterial> {
  if (seed.length !== 32) {
    throw new TypeError('issuer seed must be 32 bytes');
  }
  return bbs.generateKeyPair({ seed, ciphersuite: CIPHERSUITE });
}

export async function issueBbsVerifierCredential(input: {
  readonly issuerId: string;
  readonly issuerKeys: BbsIssuerKeyMaterial;
  readonly tier: VerifierCredentialTier;
  readonly validFromUtc: UtcInstant;
  readonly validUntilUtc: UtcInstant;
  readonly revocationHandle: string;
  readonly pseudonym: string;
}): Promise<BbsVerifierCredentialBundle> {
  const validFromUtc = requireCanonicalCegUtcInstant(input.validFromUtc);
  const validUntilUtc = requireCanonicalCegUtcInstant(input.validUntilUtc);
  const messages = credentialMessages({
    issuerId: input.issuerId,
    tier: input.tier,
    validFromUtc,
    validUntilUtc,
    revocationHandle: input.revocationHandle,
    pseudonym: input.pseudonym,
  });
  const signature = await bbs.sign({
    secretKey: input.issuerKeys.secretKey,
    publicKey: input.issuerKeys.publicKey,
    header: credentialHeader(),
    messages,
    ciphersuite: CIPHERSUITE,
  });
  return Object.freeze({
    schemaVersion: 'cip.bbs_verifier_credential.v1',
    issuerId: input.issuerId,
    tier: input.tier,
    validFromUtc,
    validUntilUtc,
    revocationHandle: input.revocationHandle,
    pseudonym: input.pseudonym,
    signature,
    bindingDigest: bindingDigest({
      issuerId: input.issuerId,
      tier: input.tier,
      validFromUtc,
      validUntilUtc,
      revocationHandle: input.revocationHandle,
      pseudonym: input.pseudonym,
    }),
  });
}

export async function presentBbsVerifierCredential(input: {
  readonly bundle: BbsVerifierCredentialBundle;
  readonly issuerPublicKey: Uint8Array;
}): Promise<BbsVerifierCredentialPresentation> {
  const messages = credentialMessages(input.bundle);
  const ph = presentationHeader(input.bundle.issuerId);
  const disclosedMessageIndexes = [...BBS_CREDENTIAL_DISCLOSED_MESSAGE_INDEXES];
  const proof = await bbs.deriveProof({
    publicKey: input.issuerPublicKey,
    signature: input.bundle.signature,
    header: credentialHeader(),
    messages,
    presentationHeader: ph,
    disclosedMessageIndexes,
    ciphersuite: CIPHERSUITE,
  });
  return Object.freeze({
    schemaVersion: 'cip.bbs_verifier_presentation.v1',
    issuerId: input.bundle.issuerId,
    tier: input.bundle.tier,
    validFromUtc: input.bundle.validFromUtc,
    validUntilUtc: input.bundle.validUntilUtc,
    revocationHandle: input.bundle.revocationHandle,
    issuerPublicKey: input.issuerPublicKey,
    proof,
    presentationHeader: ph,
    disclosedMessageIndexes: Object.freeze(disclosedMessageIndexes),
    bindingDigest: input.bundle.bindingDigest,
  });
}

export type BbsPresentationVerificationRefusal =
  | 'PROOF_INVALID'
  | 'CREDENTIAL_EXPIRED'
  | 'CREDENTIAL_REVOKED'
  | 'PSEUDONYM_DISCLOSED';

export type BbsPresentationVerificationResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: BbsPresentationVerificationRefusal };

export async function verifyBbsVerifierPresentation(
  presentation: BbsVerifierCredentialPresentation,
  atUtc: UtcInstant,
  revocationLedger?: CredentialRevocationLedger,
): Promise<BbsPresentationVerificationResult> {
  if (
    presentation.disclosedMessageIndexes.some((index) => index === BBS_CREDENTIAL_PSEUDONYM_MESSAGE_INDEX)
  ) {
    return { ok: false, code: 'PSEUDONYM_DISCLOSED' };
  }
  const at = requireCanonicalCegUtcInstant(atUtc);
  const from = requireCanonicalCegUtcInstant(presentation.validFromUtc);
  const until = requireCanonicalCegUtcInstant(presentation.validUntilUtc);
  if (at < from || at > until) {
    return { ok: false, code: 'CREDENTIAL_EXPIRED' };
  }
  if (revocationLedger?.isRevoked(presentation.issuerId, presentation.revocationHandle)) {
    return { ok: false, code: 'CREDENTIAL_REVOKED' };
  }
  const disclosedMessages = [
    TEXT.encode(presentation.issuerId),
    TEXT.encode(presentation.tier),
    TEXT.encode(from),
    TEXT.encode(until),
    TEXT.encode(presentation.revocationHandle),
  ];
  const verified = await bbs.verifyProof({
    publicKey: presentation.issuerPublicKey,
    proof: presentation.proof,
    header: credentialHeader(),
    presentationHeader: presentation.presentationHeader,
    disclosedMessages,
    disclosedMessageIndexes: [...presentation.disclosedMessageIndexes],
    ciphersuite: CIPHERSUITE,
  });
  if (!verified) {
    return { ok: false, code: 'PROOF_INVALID' };
  }
  return { ok: true };
}

export function disclosedBbsCredentialFieldNames(): readonly string[] {
  return Object.freeze(['issuerId', 'tier', 'validFromUtc', 'validUntilUtc', 'revocationHandle']);
}
