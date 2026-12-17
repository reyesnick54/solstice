import type { ReyBeamEnvelopeDigest } from '../ids.ts';
import type { ReyBeamLocalNodeId } from '../durable/relational/records.ts';

/**
 * Hop budget from the Wave 2 relay carry delegation. Relays may decrement only;
 * they must not widen or replace delegation outside the authorized carry path.
 */
export type ReyBeamRelayHopDelegation = Readonly<{
  readonly hops_remaining: number;
}>;

/**
 * Relay-visible payload envelope. Routing uses {@link envelope_digest} only;
 * {@link sealed_ciphertext} is opaque and must not be decrypted or parsed by relay policy.
 */
export type ReyBeamOpaqueRelayPayload = Readonly<{
  readonly sealed_ciphertext: Uint8Array;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
}>;

/** Borrowed-link / mesh relay frame metadata (content stays sealed). */
export type ReyBeamRelayFrame = Readonly<{
  readonly frame_ref: string;
  readonly delegation: ReyBeamRelayHopDelegation;
  readonly payload: ReyBeamOpaqueRelayPayload;
  /** Scope ref bound in Wave 2 carry authorization for this delegation. */
  readonly carry_scope_ref: string;
}>;

/**
 * A device actively running ReyBeam with consent to store-and-forward for others.
 * Only this shape may forward; there is no API that relays through any other device kind.
 */
export type ParticipatingReyBeamNode = Readonly<{
  readonly kind: 'reybeam_participant';
  readonly local_node_id: ReyBeamLocalNodeId;
  readonly relay_consent: true;
}>;

/**
 * Explicit marker for a device that is not a participating ReyBeam node.
 * {@link evaluateRelayPolicy} always drops — non-participants never forward frames.
 */
export type NonParticipatingDevice = Readonly<{
  readonly kind: 'non_reybeam_device';
}>;

export type ReyBeamLocalParticipation = ParticipatingReyBeamNode | NonParticipatingDevice;

/** Wave 2 authorization to carry a frame for the bound {@link ReyBeamRelayFrame.carry_scope_ref}. */
export type RelayFrameCarryAuthorization = Readonly<{
  readonly authorized: boolean;
  readonly carry_scope_ref: string;
}>;

export const RELAY_DROP_REASONS = [
  'NON_PARTICIPATING_DEVICE',
  'RELAY_CONSENT_WITHHELD',
  'CARRY_NOT_AUTHORIZED',
  'HOP_LIMIT_EXHAUSTED',
] as const;

export type RelayDropReason = (typeof RELAY_DROP_REASONS)[number];

export type RelayPolicyForward = Readonly<{
  readonly disposition: 'forward';
  readonly frame: ReyBeamRelayFrame;
}>;

export type RelayPolicyDrop = Readonly<{
  readonly disposition: 'drop';
  readonly reason: RelayDropReason;
}>;

export type RelayPolicyOutcome = RelayPolicyForward | RelayPolicyDrop;

export function isParticipatingReyBeamNode(
  local: ReyBeamLocalParticipation,
): local is ParticipatingReyBeamNode {
  return local.kind === 'reybeam_participant';
}

/**
 * Participation gate — forwarding is only defined for {@link ParticipatingReyBeamNode}.
 * A {@link NonParticipatingDevice} is not a relay and never receives a forward outcome.
 */
export function participationGate(
  local: ReyBeamLocalParticipation,
): local is ParticipatingReyBeamNode {
  return isParticipatingReyBeamNode(local);
}

function freezeDelegation(delegation: ReyBeamRelayHopDelegation): ReyBeamRelayHopDelegation {
  return Object.freeze({ ...delegation });
}

function freezeOpaquePayload(payload: ReyBeamOpaqueRelayPayload): ReyBeamOpaqueRelayPayload {
  return Object.freeze({
    sealed_ciphertext: payload.sealed_ciphertext,
    envelope_digest: payload.envelope_digest,
  });
}

function freezeRelayFrame(frame: ReyBeamRelayFrame): ReyBeamRelayFrame {
  return Object.freeze({
    frame_ref: frame.frame_ref,
    delegation: freezeDelegation(frame.delegation),
    payload: freezeOpaquePayload(frame.payload),
    carry_scope_ref: frame.carry_scope_ref,
  });
}

function drop(reason: RelayDropReason): RelayPolicyDrop {
  return Object.freeze({ disposition: 'drop', reason });
}

function forward(frame: ReyBeamRelayFrame): RelayPolicyForward {
  return Object.freeze({ disposition: 'forward', frame: freezeRelayFrame(frame) });
}

/**
 * Pure relay policy: participating, consenting ReyBeam nodes forward opaque frames
 * within the Wave 2 delegation hop limit when carry authorization matches. Payload
 * content is never decrypted or interpreted.
 */
export function evaluateRelayPolicy(
  local: ReyBeamLocalParticipation,
  inbound: ReyBeamRelayFrame,
  carryAuthorization: RelayFrameCarryAuthorization,
): RelayPolicyOutcome {
  if (!participationGate(local)) {
    return drop('NON_PARTICIPATING_DEVICE');
  }
  if (local.relay_consent !== true) {
    return drop('RELAY_CONSENT_WITHHELD');
  }
  if (!carryAuthorization.authorized) {
    return drop('CARRY_NOT_AUTHORIZED');
  }
  if (carryAuthorization.carry_scope_ref !== inbound.carry_scope_ref) {
    return drop('CARRY_NOT_AUTHORIZED');
  }
  if (inbound.delegation.hops_remaining <= 0) {
    return drop('HOP_LIMIT_EXHAUSTED');
  }

  const nextFrame = freezeRelayFrame({
    frame_ref: inbound.frame_ref,
    delegation: { hops_remaining: inbound.delegation.hops_remaining - 1 },
    payload: {
      sealed_ciphertext: inbound.payload.sealed_ciphertext,
      envelope_digest: inbound.payload.envelope_digest,
    },
    carry_scope_ref: inbound.carry_scope_ref,
  });

  return forward(nextFrame);
}