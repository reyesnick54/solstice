/**
 * BBS+ verifier credentials (Wave 7) — selective disclosure of tier and issuer; pseudonym message hidden.
 */

import type { UtcInstant } from '@solstice/domain';
import {
  type CivicBbsKeyPair,
  type CivicBbsPresentation,
  type CivicBbsSignedCredential,
  civicBbsDerivePresentation,
  civicBbsPublicKeyHex,
  civicBbsSignMessages,
  civicBbsVerifyPresentation,
  civicBbsVerifySignedCredential,
  generateCivicBbsIssuerKeyPair,
} from '@solstice/security/bbs/civic-bbs';

import { civicDomainDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { VerifierCredentialTier } from '../verification/identity.ts';
import { verifierPseudonymFromSecret } from '../verification/identity.ts';

export const VERIFIER_CREDENTIAL_ISSUER_MODE_BBS_SELECTIVE = 'BBS_SELECTIVE_DISCLOSURE' as const;
export type VerifierCredentialIssuerModeBbs = typeof VERIFIER_CREDENTIAL_ISSUER_MODE_BBS_SELECTIVE;

const MESSAGE_IDX_PSEUDONYM = 0;
const MESSAGE_IDX_ISSUER = 1;
const MESSAGE_IDX_TIER = 2;
const MESSAGE_IDX_VALID_FROM = 3;
const MESSAGE_IDX_VALID_UNTIL = 4;

function textMessage(label: string, value: string): Uint8Array {
  return new TextEncoder().encode(`${label}:${value}`);
}

function credentialHeader(issuerId: string): Uint8Array {
  return Buffer.from(civicDomainDigest('sunrey/civic/bbs_credential_header/v1', new TextEncoder().encode(issuerId)), 'hex');
}

export type BbsVerifierIssuerMaterial = Readonly<{
  readonly issuerId: string;
  readonly keyPair: CivicBbsKeyPair;
}>;

export async function createBbsVerifierIssuerMaterial(input: {
  readonly issuerId: string;
  readonly seed?: Uint8Array;
}): Promise<BbsVerifierIssuerMaterial> {
  const keyPair = await generateCivicBbsIssuerKeyPair(
    input.seed === undefined ? {} : { seed: input.seed },
  );
  return Object.freeze({ issuerId: input.issuerId, keyPair });
}

export type BbsVerifierCredentialBundle = Readonly<{
  readonly signed: CivicBbsSignedCredential;
  readonly pseudonymDigestHex: string;
  readonly credentialDigestHex: string;
}>;

export async function issueBbsVerifierCredential(input: {
  readonly issuer: BbsVerifierIssuerMaterial;
  readonly masterSecret: Uint8Array;
  readonly tier: VerifierCredentialTier;
  readonly validFromUtc: UtcInstant;
  readonly validUntilUtc: UtcInstant;
}): Promise<BbsVerifierCredentialBundle> {
  const pseudonym = verifierPseudonymFromSecret(input.masterSecret);
  const pseudonymDigestHex = civicDomainDigest('sunrey/civic/verifier_pseudonym/v1', new TextEncoder().encode(pseudonym));
  const validFrom = requireCanonicalCegUtcInstant(input.validFromUtc);
  const validUntil = requireCanonicalCegUtcInstant(input.validUntilUtc);
  const messages = Object.freeze([
    textMessage('pseudonym_digest', pseudonymDigestHex),
    textMessage('issuer', input.issuer.issuerId),
    textMessage('tier', input.tier),
    textMessage('valid_from', validFrom),
    textMessage('valid_until', validUntil),
  ]);
  const header = credentialHeader(input.issuer.issuerId);
  const signed = await civicBbsSignMessages({
    issuer: input.issuer.keyPair,
    header,
    messages,
  });
  const credentialDigestHex = civicDomainDigest(
    'sunrey/civic/verifier_credential/v1',
    Buffer.concat([header, ...messages.map((m) => Buffer.from(m))]),
  );
  return Object.freeze({ signed, pseudonymDigestHex, credentialDigestHex });
}

export type BbsRegistrationPresentation = Readonly<{
  readonly presentation: CivicBbsPresentation;
  readonly credentialDigestHex: string;
}>;

export async function buildBbsRegistrationPresentation(input: {
  readonly credential: BbsVerifierCredentialBundle;
  readonly epochId: string;
  readonly nonce: Uint8Array;
}): Promise<BbsRegistrationPresentation> {
  const presentationHeader = Buffer.concat([
    new TextEncoder().encode('sunrey/civic/bbs_registration/v1'),
    input.nonce,
    new TextEncoder().encode(input.epochId),
  ]);
  const presentation = await civicBbsDerivePresentation({
    credential: input.credential.signed,
    presentationHeader,
    disclosedMessageIndexes: [MESSAGE_IDX_ISSUER, MESSAGE_IDX_TIER, MESSAGE_IDX_VALID_FROM, MESSAGE_IDX_VALID_UNTIL],
  });
  return Object.freeze({
    presentation,
    credentialDigestHex: input.credential.credentialDigestHex,
  });
}

export function disclosedTierFromPresentation(presentation: CivicBbsPresentation): VerifierCredentialTier {
  const tierMsg = presentation.disclosedMessages.find((m) => new TextDecoder().decode(m).startsWith('tier:'));
  if (!tierMsg) {
    throw new Error('presentation missing tier');
  }
  const tier = new TextDecoder().decode(tierMsg).slice('tier:'.length);
  if (tier !== 'BASIC' && tier !== 'ESTABLISHED') {
    throw new Error('invalid tier in presentation');
  }
  return tier;
}

export function disclosedIssuerFromPresentation(presentation: CivicBbsPresentation): string {
  const msg = presentation.disclosedMessages.find((m) => new TextDecoder().decode(m).startsWith('issuer:'));
  if (!msg) {
    throw new Error('presentation missing issuer');
  }
  return new TextDecoder().decode(msg).slice('issuer:'.length);
}

export async function verifyBbsRegistrationPresentation(input: {
  readonly presentation: CivicBbsPresentation;
  readonly expectedIssuerId: string;
  readonly atUtc: UtcInstant;
}): Promise<boolean> {
  if (!(await civicBbsVerifyPresentation(input.presentation))) {
    return false;
  }
  const issuer = disclosedIssuerFromPresentation(input.presentation);
  if (issuer !== input.expectedIssuerId) {
    return false;
  }
  const at = requireCanonicalCegUtcInstant(input.atUtc);
  const fromMsg = input.presentation.disclosedMessages.find((m) =>
    new TextDecoder().decode(m).startsWith('valid_from:'),
  );
  const untilMsg = input.presentation.disclosedMessages.find((m) =>
    new TextDecoder().decode(m).startsWith('valid_until:'),
  );
  if (!fromMsg || !untilMsg) {
    return false;
  }
  const from = requireCanonicalCegUtcInstant(new TextDecoder().decode(fromMsg).slice('valid_from:'.length) as UtcInstant);
  const until = requireCanonicalCegUtcInstant(new TextDecoder().decode(untilMsg).slice('valid_until:'.length) as UtcInstant);
  return at >= from && at <= until;
}

export { civicBbsPublicKeyHex, civicBbsVerifySignedCredential, MESSAGE_IDX_PSEUDONYM };