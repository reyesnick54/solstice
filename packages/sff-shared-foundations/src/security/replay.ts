import type { ReplayProtectionFields } from '../idempotency/requirements.ts';
import { assertReplayProtection } from '../idempotency/requirements.ts';
import { domainSeparatedSffHash } from '../serialization/hash.ts';

export type ReplayAdmissionRecord = {
  readonly nonce: string;
  readonly commitmentId: string;
  readonly admittedAt: string;
};

export function verifyReplayAdmission(
  fields: ReplayProtectionFields,
  commitmentPayload: Record<string, unknown>,
  observedAt: string,
  seenNonces: ReadonlySet<string>,
): ReplayAdmissionRecord {
  assertReplayProtection(fields, observedAt);
  if (seenNonces.has(fields.nonce)) {
    throw new Error('REPLAY_REJECTED: duplicate nonce');
  }
  const commitmentId = domainSeparatedSffHash(
    'SFF_NEXUS_ECONOMIC_MESSAGE_V1',
    {
      nonce: fields.nonce,
      expiresAt: fields.expiresAt,
      issuedAt: fields.issuedAt,
      ...commitmentPayload,
    },
  );
  return Object.freeze({
    nonce: fields.nonce,
    commitmentId,
    admittedAt: observedAt,
  });
}