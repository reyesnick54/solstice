import { commitCanonical } from '@solstice/sunrey-chain';
import { verifyHmacSha256Hex } from '@solstice/security';

import { civicDomainDigest } from '../codec/hash.ts';

import { TESTIMONY_LOG_HEAD_DOMAIN } from './transparency-log-domains.ts';

export const TESTIMONY_LOG_MIN_CUSTODIAN_COSIGNATURES = 3;

export type TestimonyLogTreeHead = Readonly<{
  readonly treeSize: number;
  readonly rootHash: string;
  readonly timestampUtc: string;
}>;

export type TestimonyCustodianCosignature = Readonly<{
  readonly custodianId: string;
  readonly keyId: string;
  readonly signatureHex: string;
}>;

export type TestimonyLogCosignedHead = Readonly<{
  readonly head: TestimonyLogTreeHead;
  readonly operatorKeyId: string;
  readonly operatorSignatureHex: string;
  readonly custodianCosignatures: readonly TestimonyCustodianCosignature[];
}>;

export function testimonyLogHeadSigningPayload(head: TestimonyLogTreeHead): string {
  return commitCanonical({
    treeSize: head.treeSize,
    rootHash: head.rootHash,
    timestampUtc: head.timestampUtc,
  });
}

export function testimonyLogHeadDigest(head: TestimonyLogTreeHead): string {
  return civicDomainDigest(
    TESTIMONY_LOG_HEAD_DOMAIN,
    Buffer.from(testimonyLogHeadSigningPayload(head), 'utf8'),
  );
}

export function testimonyLogHeadAnchorPurpose(treeSize: number): string {
  return `cip.testimony.log_head:${treeSize}`;
}

export type TestimonyHeadSignatureVerifier = Readonly<{
  verify(keyId: string, payload: string, signatureHex: string): boolean;
}>;

export function verifyTestimonyLogCosignedHead(
  head: TestimonyLogCosignedHead,
  verifier: TestimonyHeadSignatureVerifier,
): boolean {
  if (head.head.treeSize < 0) {
    return false;
  }
  if (head.custodianCosignatures.length < TESTIMONY_LOG_MIN_CUSTODIAN_COSIGNATURES) {
    return false;
  }
  const payload = testimonyLogHeadSigningPayload(head.head);
  if (!verifier.verify(head.operatorKeyId, payload, head.operatorSignatureHex)) {
    return false;
  }
  const seenCustodians = new Set<string>();
  for (const cosig of head.custodianCosignatures) {
    if (seenCustodians.has(cosig.custodianId)) {
      return false;
    }
    seenCustodians.add(cosig.custodianId);
    if (!verifier.verify(cosig.keyId, payload, cosig.signatureHex)) {
      return false;
    }
  }
  return true;
}

/** Simulation HMAC verifier (tests only; production uses CryptoPolicy suites). */
export function testimonyHeadHmacVerifier(secretsByKeyId: Readonly<Record<string, string>>): TestimonyHeadSignatureVerifier {
  return {
    verify(keyId: string, payload: string, signatureHex: string): boolean {
      const secret = secretsByKeyId[keyId];
      if (!secret) {
        return false;
      }
      return verifyHmacSha256Hex(secret, payload, signatureHex);
    },
  };
}