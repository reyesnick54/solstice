/**
 * Blind BBS+ verifier credentials (Wave 7, ADR-0054).
 * Issuer learns only disclosed attribute messages; holder retains nym_secret for pseudonyms.
 */

import { createHash } from 'node:crypto';

import {
  BBS_CIVIC_CIPHERSUITE,
  bbsBlindIssueVerifierCredential,
  bbsFixtureEntropyScalar,
  bbsProverNymScalarFromSecret,
} from '@solstice/security/bbs';

import { civicRecordDigest } from '../codec/hash.ts';
import type { VerifierCredentialTier } from './identity.ts';

export const VERIFIER_CREDENTIAL_ISSUER_MODE_BBS_BLIND = 'BBS_BLIND_UNLINKABLE' as const;
export type VerifierCredentialIssuerModeBbs = typeof VERIFIER_CREDENTIAL_ISSUER_MODE_BBS_BLIND;

export const BBS_VERIFIER_CREDENTIAL_SUITE_ID = 'bbs-bls12-381-sha-256-v1' as const;

export type BbsVerifierCredentialBodyV1 = Readonly<{
  readonly schemaVersion: 'cip.verifier_credential.bbs.v1';
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  /** Inclusive ISO week id (same format as verification epoch ids, e.g. 2026-W33). */
  readonly validFromWeek: string;
  readonly validUntilWeek: string;
}>;

export type BbsVerifierCredentialV1 = BbsVerifierCredentialBodyV1 &
  Readonly<{
    readonly suiteId: typeof BBS_VERIFIER_CREDENTIAL_SUITE_ID;
    readonly issuerMode: VerifierCredentialIssuerModeBbs;
    readonly headerHex: string;
    readonly signatureHex: string;
    readonly credentialDigest: string;
    readonly signerNymEntropyHex: string;
  }>;

/** Holder-side material; must never be persisted by the SunRey operator (I3). */
export type BbsVerifierCredentialHoldings = Readonly<{
  readonly credential: BbsVerifierCredentialV1;
  readonly issuerPublicKey: Uint8Array;
  readonly signature: Uint8Array;
  readonly messages: readonly Uint8Array[];
  readonly committedMessages: readonly Uint8Array[];
  readonly nymSecret: bigint;
  readonly secretProverBlind: bigint;
  readonly proverNym: bigint;
}>;

const TEXT = new TextEncoder();

export function encodeVerifierCredentialMessages(body: BbsVerifierCredentialBodyV1): readonly Uint8Array[] {
  return Object.freeze([
    TEXT.encode(body.issuerId),
    TEXT.encode(body.tier),
    TEXT.encode(body.validFromWeek),
    TEXT.encode(body.validUntilWeek),
  ]);
}

export function bbsVerifierCredentialRecordDigest(body: BbsVerifierCredentialBodyV1, headerHex: string): string {
  return civicRecordDigest('sunrey/civic/verifier_credential/v1', {
    schemaVersion: body.schemaVersion,
    suiteId: BBS_VERIFIER_CREDENTIAL_SUITE_ID,
    issuerMode: VERIFIER_CREDENTIAL_ISSUER_MODE_BBS_BLIND,
    issuerId: body.issuerId,
    tier: body.tier,
    validFromWeek: body.validFromWeek,
    validUntilWeek: body.validUntilWeek,
    headerHex,
  });
}

function toHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('hex');
}

function entropyHex(entropy: bigint, ciphersuite: { readonly octet_scalar_length: number }): string {
  const out = new Uint8Array(ciphersuite.octet_scalar_length);
  const src = entropy.toString(16).padStart(out.length * 2, '0').slice(-out.length * 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(src.slice(i * 2, i * 2 + 2), 16);
  }
  return toHex(out);
}

export async function issueBbsVerifierCredential(input: {
  readonly holderSecret: Uint8Array;
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly validFromWeek: string;
  readonly validUntilWeek: string;
  readonly issuerSecretKey: Uint8Array;
  readonly issuerPublicKey: Uint8Array;
  readonly signerNymEntropyLabel?: string;
  readonly mocked_random_scalars_options?: Record<string, unknown>;
}): Promise<BbsVerifierCredentialHoldings> {
  const body: BbsVerifierCredentialBodyV1 = Object.freeze({
    schemaVersion: 'cip.verifier_credential.bbs.v1',
    issuerId: input.issuerId,
    tier: input.tier,
    validFromWeek: input.validFromWeek,
    validUntilWeek: input.validUntilWeek,
  });
  const messages = encodeVerifierCredentialMessages(body);
  const header = TEXT.encode(`sunrey/civic/bbs_credential_header/v1\0${body.schemaVersion}`);
  const proverNym = await bbsProverNymScalarFromSecret(input.holderSecret);
  const signerNymEntropy = await bbsFixtureEntropyScalar(
    input.signerNymEntropyLabel ?? `issuer:${input.issuerId}:${body.validFromWeek}`,
  );
  const issued = await bbsBlindIssueVerifierCredential({
    issuerSecretKey: input.issuerSecretKey,
    issuerPublicKey: input.issuerPublicKey,
    proverNym,
    signerNymEntropy,
    header,
    messages,
    committedMessages: [],
    ...(input.mocked_random_scalars_options !== undefined
      ? { mocked_random_scalars_options: input.mocked_random_scalars_options }
      : {}),
  });
  const headerHex = toHex(header);
  const credentialDigest = bbsVerifierCredentialRecordDigest(body, headerHex);
  const { getBbsCivicCiphersuite } = await import('@solstice/security/bbs');
  const ciphersuite = await getBbsCivicCiphersuite();
  const credential: BbsVerifierCredentialV1 = Object.freeze({
    ...body,
    suiteId: BBS_VERIFIER_CREDENTIAL_SUITE_ID,
    issuerMode: VERIFIER_CREDENTIAL_ISSUER_MODE_BBS_BLIND,
    headerHex,
    signatureHex: toHex(issued.signature),
    credentialDigest,
    signerNymEntropyHex: entropyHex(signerNymEntropy, ciphersuite),
  });
  return Object.freeze({
    credential,
    issuerPublicKey: input.issuerPublicKey,
    signature: issued.signature,
    messages,
    committedMessages: Object.freeze([] as Uint8Array[]),
    nymSecret: issued.nymSecret,
    secretProverBlind: issued.secretProverBlind,
    proverNym,
  });
}

export function weekIdInInclusiveRange(weekId: string, fromWeek: string, untilWeek: string): boolean {
  return fromWeek <= weekId && weekId <= untilWeek;
}

/** Digest of blind signature bytes (binds presentations without revealing holder messages). */
export function bbsCredentialSignatureDigest(signature: Uint8Array): string {
  return createHash('sha256').update('sunrey/civic/bbs_signature/v1\0').update(signature).digest('hex');
}

export const BBS_CREDENTIAL_DISCLOSED_INDEXES = Object.freeze([0, 1, 2, 3] as const);

export { BBS_CIVIC_CIPHERSUITE };