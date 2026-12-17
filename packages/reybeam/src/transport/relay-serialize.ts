import { Money } from '@solstice/money';

import {
  createImmutableApplicationObject,
  type ImmutableApplicationObject,
} from '../application/application-object.ts';
import type { ReyBeamEnvelopeDigest, ReyBeamObjectKey } from '../ids.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../ids.ts';
import { asUtcInstant } from '@solstice/domain';

type RelayObjectWire = Readonly<{
  object_id: string;
  object_key: string;
  envelope_digest: string;
  transfer_minor: string;
  transfer_currency: string;
  memo: string;
  recipient_ref: string;
  authority_digest: string;
  lifetime_deadline: string;
}>;

export function stableRelayObjectBytes(object: ImmutableApplicationObject): Uint8Array {
  const wire: RelayObjectWire = Object.freeze({
    object_id: String(object.object_id),
    object_key: String(object.object_key),
    envelope_digest: String(object.envelope_digest),
    transfer_minor: object.economic_terms.transfer.minorUnits.toString(),
    transfer_currency: object.economic_terms.transfer.currency,
    memo: object.economic_terms.memo,
    recipient_ref: object.recipient_authority.recipient_ref,
    authority_digest: object.recipient_authority.authority_digest,
    lifetime_deadline: object.lifetime_deadline,
  });
  return new TextEncoder().encode(stableStringify(wire));
}

export function verifyRelayObjectBytes(
  bytes: Uint8Array,
  expectedKey: ReyBeamObjectKey,
  expectedDigest: ReyBeamEnvelopeDigest,
): ImmutableApplicationObject | { readonly kind: 'digest_mismatch' } {
  let parsed: RelayObjectWire;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes)) as RelayObjectWire;
  } catch {
    return { kind: 'digest_mismatch' };
  }
  const object = createImmutableApplicationObject({
    object_id: asReyBeamObjectId(parsed.object_id),
    object_key: asReyBeamObjectKey(parsed.object_key),
    envelope_digest: asReyBeamEnvelopeDigest(parsed.envelope_digest),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(BigInt(parsed.transfer_minor), parsed.transfer_currency),
      memo: parsed.memo,
    }),
    recipient_authority: Object.freeze({
      recipient_ref: parsed.recipient_ref,
      authority_digest: parsed.authority_digest,
    }),
    lifetime_deadline: asUtcInstant(parsed.lifetime_deadline),
  });
  if (object.object_key !== expectedKey || object.envelope_digest !== expectedDigest) {
    return { kind: 'digest_mismatch' };
  }
  return object;
}

function stableStringify(value: unknown): string {
  if (typeof value === 'bigint') {
    return JSON.stringify(value.toString());
  }
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}