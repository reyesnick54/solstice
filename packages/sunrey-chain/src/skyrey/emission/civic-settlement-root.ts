import { createHash } from 'node:crypto';

import { domainPayload, encodeString } from '../../blocks/codec.ts';

import type { WithoutI1ForbiddenFieldNames } from './i1-type-guard.ts';

export const CIVIC_SETTLEMENT_ROOT_PAYLOAD_TAG = 'CivicSettlementRootV1' as const;
export const CIVIC_SETTLEMENT_ROOT_DOMAIN = 'sunrey/civic/settlement_root/v1' as const;

/**
 * Chain-facing civic settlement root payload (L7). Hashes only; no lens or measure fields.
 */
export type CivicSettlementRootPayload = WithoutI1ForbiddenFieldNames<{
  readonly tag: typeof CIVIC_SETTLEMENT_ROOT_PAYLOAD_TAG;
  readonly settlementId: string;
  readonly epochId: string;
  readonly emissionRootDigest: Uint8Array;
  readonly distributionRootDigest: Uint8Array;
  readonly workUnitsMinor: bigint;
  readonly recordedAtUtc: string;
}>;

export function encodeCivicSettlementRootPayload(payload: CivicSettlementRootPayload): Buffer {
  if (payload.tag !== CIVIC_SETTLEMENT_ROOT_PAYLOAD_TAG) {
    throw new TypeError('invalid civic settlement root tag');
  }
  if (payload.emissionRootDigest.length !== 32 || payload.distributionRootDigest.length !== 32) {
    throw new TypeError('settlement root digests must be 32 bytes');
  }
  if (!/^\d+$/.test(payload.workUnitsMinor.toString())) {
    throw new TypeError('workUnitsMinor must be a non-negative integer');
  }
  const body = Buffer.concat([
    encodeString(payload.settlementId),
    encodeString(payload.epochId),
    Buffer.from(payload.emissionRootDigest),
    Buffer.from(payload.distributionRootDigest),
    encodeString(payload.workUnitsMinor.toString()),
    encodeString(payload.recordedAtUtc),
  ]);
  return Buffer.concat([encodeString(payload.tag), body]);
}

export function civicSettlementRootDigest(payload: CivicSettlementRootPayload): Buffer {
  const encoded = encodeCivicSettlementRootPayload(payload);
  const tagLen = encodeString(payload.tag).length;
  const canonicalBody = encoded.subarray(tagLen);
  return createHash('sha256').update(domainPayload(CIVIC_SETTLEMENT_ROOT_DOMAIN, canonicalBody)).digest();
}