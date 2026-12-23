import { createHmac, timingSafeEqual } from 'node:crypto';

import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { UtcInstant } from '@solstice/domain';

export const CIP_SUBJECT_REPRESENTATIVE_SIGNING_DOMAIN = 'sunrey/civic/subject_representative/v1' as const;

export type SubjectRepresentativeAuthHeaders = Readonly<{
  readonly subjectId: string;
  readonly representativeKeyId: string;
  readonly signedAtUtc: UtcInstant;
  readonly signatureHex: string;
}>;

export type SubjectRepresentativeKeyRegistry = Readonly<{
  readonly resolveSharedSecretHex: (input: {
    readonly subjectId: string;
    readonly representativeKeyId: string;
  }) => string | null;
}>;

/** Simulation/testnet fixture registry: deterministic per-subject HMAC secret (not production). */
export function fixtureSubjectRepresentativeKeyRegistry(): SubjectRepresentativeKeyRegistry {
  return Object.freeze({
    resolveSharedSecretHex: ({ subjectId, representativeKeyId }) => {
      if (!representativeKeyId.startsWith('cip.rep.') || representativeKeyId.length < 12) {
        return null;
      }
      return createHmac('sha256', 'CIP_SUBJECT_REP_FIXTURE_NOT_FOR_PRODUCTION')
        .update(`${subjectId}|${representativeKeyId}`)
        .digest('hex');
    },
  });
}

function canonicalSigningPayload(input: {
  readonly method: string;
  readonly path: string;
  readonly bodyUtf8: string;
  readonly signedAtUtc: UtcInstant;
  readonly subjectId: string;
  readonly representativeKeyId: string;
}): string {
  return [
    CIP_SUBJECT_REPRESENTATIVE_SIGNING_DOMAIN,
    input.method.toUpperCase(),
    input.path,
    input.subjectId,
    input.representativeKeyId,
    input.signedAtUtc,
    input.bodyUtf8,
  ].join('\n');
}

export function signSubjectRepresentativeRequest(input: {
  readonly method: string;
  readonly path: string;
  readonly bodyUtf8: string;
  readonly signedAtUtc: UtcInstant;
  readonly subjectId: string;
  readonly representativeKeyId: string;
  readonly sharedSecretHex: string;
}): string {
  const signedAtUtc = requireCanonicalCegUtcInstant(input.signedAtUtc);
  const payload = canonicalSigningPayload({ ...input, signedAtUtc });
  return createHmac('sha256', Buffer.from(input.sharedSecretHex, 'hex'))
    .update(payload)
    .digest('hex');
}

export function verifySubjectRepresentativeRequest(input: {
  readonly method: string;
  readonly path: string;
  readonly bodyUtf8: string;
  readonly headers: SubjectRepresentativeAuthHeaders;
  readonly registry: SubjectRepresentativeKeyRegistry;
  readonly maxSkewMs?: number;
  readonly nowUtc: UtcInstant;
}): boolean {
  const signedAtUtc = requireCanonicalCegUtcInstant(input.headers.signedAtUtc);
  const nowMs = Date.parse(input.nowUtc);
  const signedMs = Date.parse(signedAtUtc);
  const maxSkew = input.maxSkewMs ?? 300_000;
  if (!Number.isFinite(nowMs) || !Number.isFinite(signedMs) || Math.abs(nowMs - signedMs) > maxSkew) {
    return false;
  }
  const secret = input.registry.resolveSharedSecretHex({
    subjectId: input.headers.subjectId,
    representativeKeyId: input.headers.representativeKeyId,
  });
  if (secret === null) {
    return false;
  }
  const expected = signSubjectRepresentativeRequest({
    method: input.method,
    path: input.path,
    bodyUtf8: input.bodyUtf8,
    signedAtUtc,
    subjectId: input.headers.subjectId,
    representativeKeyId: input.headers.representativeKeyId,
    sharedSecretHex: secret,
  });
  try {
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(input.headers.signatureHex, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}