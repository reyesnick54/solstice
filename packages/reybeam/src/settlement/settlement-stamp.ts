import { hmacSha256Hex, verifyHmacSha256Hex } from '@solstice/security';

import type { ReyBeamEnvelopeDigest, ReyBeamObjectId } from '../ids.ts';
import type { ReyBeamRecordedExecutionAuthority } from './offline-transfer.ts';

export const REYBEAM_SETTLEMENT_STAMP_VERSION = 1 as const;

export type ReyBeamSettlementStamp = Readonly<{
  readonly stamp_version: typeof REYBEAM_SETTLEMENT_STAMP_VERSION;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly object_id: ReyBeamObjectId;
  readonly intent_id: string;
  readonly evidence_record_id: string;
  readonly journal_id: string | null;
  readonly authority: ReyBeamRecordedExecutionAuthority;
  readonly stamp_signature: string;
}>;

export type ReyBeamSettlementStampMaterial = Omit<ReyBeamSettlementStamp, 'stamp_signature'>;

function jsonStableStringify(value: unknown): string {
  if (typeof value === 'bigint') {
    return JSON.stringify(value.toString());
  }
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => jsonStableStringify(entry)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${jsonStableStringify(record[key])}`).join(',')}}`;
}

function stampSigningPayload(material: ReyBeamSettlementStampMaterial): string {
  return jsonStableStringify({
    stamp_version: material.stamp_version,
    envelope_digest: material.envelope_digest,
    object_id: material.object_id,
    intent_id: material.intent_id,
    evidence_record_id: material.evidence_record_id,
    journal_id: material.journal_id,
    authority: {
      authorityId: material.authority.authorityId,
      actionType: material.authority.actionType,
      accountId: material.authority.accountId,
      intentId: material.authority.intentId,
      idempotencyKey: material.authority.idempotencyKey,
      amountMinorUnits: material.authority.amountMinorUnits,
      amountCurrency: material.authority.amountCurrency,
      issuedAt: material.authority.issuedAt,
      expiresAt: material.authority.expiresAt,
      signature: material.authority.signature,
    },
  });
}

export function signSettlementStamp(
  stampKey: string,
  material: ReyBeamSettlementStampMaterial,
): ReyBeamSettlementStamp {
  const stamp_signature = hmacSha256Hex(stampKey, stampSigningPayload(material));
  return Object.freeze({
    ...material,
    stamp_signature,
  });
}

export function verifySettlementStampSignature(stampKey: string, stamp: ReyBeamSettlementStamp): boolean {
  const { stamp_signature, ...material } = stamp;
  return verifyHmacSha256Hex(stampKey, stampSigningPayload(material), stamp_signature);
}