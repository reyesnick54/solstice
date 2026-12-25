/** Witness withdrawal requests (partner-signed; witness identity never leaves partner). */

import type { UtcInstant } from '@solstice/domain';
import { hmacSha256Hex, verifyHmacSha256Hex } from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';

export type WithdrawalRequestV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.withdrawal.v1';
  readonly testimonyId: string;
  readonly partnerId: string;
  readonly requestedAtUtc: UtcInstant;
  readonly signatureHex: string;
  readonly recordDigest: string;
}>;

export type PartnerHmacRegistry = Readonly<{
  readonly hmacKeyForPartner: (partnerId: string) => Buffer | null;
}>;

function withdrawalSignPayload(body: Omit<WithdrawalRequestV1, 'signatureHex' | 'recordDigest'>): string {
  return [
    body.schemaVersion,
    body.testimonyId,
    body.partnerId,
    body.requestedAtUtc,
  ].join('|');
}

export function signWithdrawalRequest(input: {
  readonly testimonyId: string;
  readonly partnerId: string;
  readonly requestedAtUtc: UtcInstant;
  readonly partnerHmacKey: Buffer;
}): WithdrawalRequestV1 {
  const requestedAtUtc = requireCanonicalCegUtcInstant(input.requestedAtUtc);
  const body = {
    schemaVersion: 'cip.testimony.withdrawal.v1' as const,
    testimonyId: input.testimonyId,
    partnerId: input.partnerId,
    requestedAtUtc,
  };
  const signatureHex = hmacSha256Hex(input.partnerHmacKey, withdrawalSignPayload(body));
  const recordDigest = civicRecordDigest('sunrey/civic/testimony_withdrawal/v1', { ...body, signatureHex });
  return Object.freeze({ ...body, signatureHex, recordDigest });
}

export type WithdrawalVerification =
  | Readonly<{ ok: true; request: WithdrawalRequestV1 }>
  | Readonly<{ ok: false; code: 'PARTNER_MISMATCH' | 'BAD_SIGNATURE' | 'INVALID_TIME' }>;

export function verifyWithdrawalRequest(input: {
  readonly request: WithdrawalRequestV1;
  readonly expectedPartnerId: string;
  readonly registry: PartnerHmacRegistry;
}): WithdrawalVerification {
  try {
    requireCanonicalCegUtcInstant(input.request.requestedAtUtc);
  } catch {
    return { ok: false, code: 'INVALID_TIME' };
  }
  if (input.request.partnerId !== input.expectedPartnerId) {
    return { ok: false, code: 'PARTNER_MISMATCH' };
  }
  const key = input.registry.hmacKeyForPartner(input.request.partnerId);
  if (!key) {
    return { ok: false, code: 'BAD_SIGNATURE' };
  }
  const body = {
    schemaVersion: input.request.schemaVersion,
    testimonyId: input.request.testimonyId,
    partnerId: input.request.partnerId,
    requestedAtUtc: input.request.requestedAtUtc,
  };
  const good = verifyHmacSha256Hex(key, withdrawalSignPayload(body), input.request.signatureHex);
  if (!good) {
    return { ok: false, code: 'BAD_SIGNATURE' };
  }
  const digest = civicRecordDigest('sunrey/civic/testimony_withdrawal/v1', {
    ...body,
    signatureHex: input.request.signatureHex,
  });
  if (digest !== input.request.recordDigest) {
    return { ok: false, code: 'BAD_SIGNATURE' };
  }
  return { ok: true, request: input.request };
}