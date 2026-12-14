import type { UtcInstant } from '@solstice/domain';
import type { Money } from '@solstice/money';

import type {
  ReyBeamEnvelopeDigest,
  ReyBeamObjectId,
  ReyBeamObjectKey,
} from '../ids.ts';

/**
 * Economic terms authored with the object. Transit observations never mutate this slice.
 */
export type ReyBeamEconomicTerms = Readonly<{
  readonly transfer: Money;
  readonly memo: string;
}>;

/**
 * Recipient authority bound at authoring time. Relays cannot re-author the object.
 */
export type ReyBeamRecipientAuthority = Readonly<{
  readonly recipient_ref: string;
  readonly authority_digest: string;
}>;

const IMMUTABLE_APPLICATION_OBJECT_BRAND: unique symbol = Symbol('ReyBeamImmutableApplicationObject');

export type ImmutableApplicationObject = Readonly<{
  readonly [IMMUTABLE_APPLICATION_OBJECT_BRAND]: true;
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly economic_terms: ReyBeamEconomicTerms;
  readonly recipient_authority: ReyBeamRecipientAuthority;
  /** Absolute lifetime deadline; relays may not extend or replace it. */
  readonly lifetime_deadline: UtcInstant;
}>;

export type ApplicationObjectIdentity = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
}>;

export type ImmutableApplicationObjectInput = Readonly<{
  object_id: ReyBeamObjectId;
  object_key: ReyBeamObjectKey;
  envelope_digest: ReyBeamEnvelopeDigest;
  economic_terms: ReyBeamEconomicTerms;
  recipient_authority: ReyBeamRecipientAuthority;
  lifetime_deadline: UtcInstant;
}>;

export function createImmutableApplicationObject(
  input: ImmutableApplicationObjectInput,
): ImmutableApplicationObject {
  const frozenTerms = Object.freeze({ ...input.economic_terms });
  const frozenAuthority = Object.freeze({ ...input.recipient_authority });
  return Object.freeze({
    [IMMUTABLE_APPLICATION_OBJECT_BRAND]: true as const,
    object_id: input.object_id,
    object_key: input.object_key,
    envelope_digest: input.envelope_digest,
    economic_terms: frozenTerms,
    recipient_authority: frozenAuthority,
    lifetime_deadline: input.lifetime_deadline,
  });
}

export function applicationObjectIdentity(
  object: ImmutableApplicationObject,
): ApplicationObjectIdentity {
  return Object.freeze({
    object_id: object.object_id,
    object_key: object.object_key,
    envelope_digest: object.envelope_digest,
  });
}

/**
 * Intentionally uninhabited: application objects are created only via
 * {@link createImmutableApplicationObject}; transit code must not receive a mutator.
 */
export type ApplicationObjectMutator = (
  object: ImmutableApplicationObject,
) => ImmutableApplicationObject;