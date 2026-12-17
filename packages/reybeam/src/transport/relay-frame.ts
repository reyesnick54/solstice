import type { ImmutableApplicationObject } from '../application/application-object.ts';
import type { ReyBeamDomain, ReyBeamEnvelopeDigest, ReyBeamObjectKey } from '../ids.ts';
import type { RelayDelegation } from './relay-delegation.ts';

/** Opaque carrier for an immutable payment object plus relay metadata. Transport never settles. */
export type ReyBeamRelayFrame = Readonly<{
  readonly object: ImmutableApplicationObject;
  readonly delegation: RelayDelegation;
  readonly origin_domain: ReyBeamDomain;
  readonly target_domain: ReyBeamDomain;
  readonly hops_consumed: number;
}>;

export type ReyBeamRelayFrameIdentity = Readonly<{
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
}>;

export function relayFrameIdentity(frame: ReyBeamRelayFrame): ReyBeamRelayFrameIdentity {
  return Object.freeze({
    object_key: frame.object.object_key,
    envelope_digest: frame.object.envelope_digest,
  });
}

export function withRelayHop(frame: ReyBeamRelayFrame, nextDelegation: RelayDelegation): ReyBeamRelayFrame {
  return Object.freeze({
    object: frame.object,
    delegation: nextDelegation,
    origin_domain: frame.origin_domain,
    target_domain: frame.target_domain,
    hops_consumed: frame.hops_consumed + 1,
  });
}