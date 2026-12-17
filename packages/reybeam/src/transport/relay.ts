import type { ReyBeamDomain } from '../ids.ts';
import type { TransportWireFrame } from './frame.ts';

/** Wave 2 relay delegation: hop budget and authorized participating relay domains. */
export type ReyBeamRelayDelegation = Readonly<{
  readonly hop_limit: number;
  readonly authorized_relay_domains: readonly ReyBeamDomain[];
}>;

export type ReyBeamRelayNodePosture = Readonly<{
  readonly domain: ReyBeamDomain;
  /** Device is running ReyBeam (not a passive forwarder). */
  readonly reybeam_participant: boolean;
  readonly relay_authorized: boolean;
}>;

export type RelayPolicyDecision =
  | Readonly<{ readonly allowed: true; readonly hop_remaining_after: number }>
  | Readonly<{
      readonly allowed: false;
      readonly code:
        | 'NON_PARTICIPANT_NODE'
        | 'RELAY_NOT_AUTHORIZED'
        | 'DOMAIN_NOT_DELEGATED'
        | 'HOP_LIMIT_EXCEEDED';
      readonly detail: string;
    }>;

/** Wire-frame relay policy for borrowed-link transport conformance (not the opaque-frame policy in relay-policy.ts). */
export function evaluateBorrowedLinkRelayPolicy(
  node: ReyBeamRelayNodePosture,
  frame: TransportWireFrame,
  delegation: ReyBeamRelayDelegation,
): RelayPolicyDecision {
  if (!node.reybeam_participant) {
    return {
      allowed: false,
      code: 'NON_PARTICIPANT_NODE',
      detail: 'only participating ReyBeam nodes may relay frames',
    };
  }
  if (!node.relay_authorized) {
    return {
      allowed: false,
      code: 'RELAY_NOT_AUTHORIZED',
      detail: 'node is not authorized to relay for this delegation',
    };
  }
  if (!delegation.authorized_relay_domains.includes(node.domain)) {
    return {
      allowed: false,
      code: 'DOMAIN_NOT_DELEGATED',
      detail: `domain ${node.domain} is not in relay delegation`,
    };
  }
  if (frame.hop_remaining <= 0) {
    return {
      allowed: false,
      code: 'HOP_LIMIT_EXCEEDED',
      detail: 'relay hop limit exhausted',
    };
  }
  if (frame.hop_remaining > delegation.hop_limit) {
    return {
      allowed: false,
      code: 'HOP_LIMIT_EXCEEDED',
      detail: 'frame hop_remaining exceeds delegation hop_limit',
    };
  }
  return Object.freeze({ allowed: true, hop_remaining_after: frame.hop_remaining - 1 });
}

export function applyRelayHop(frame: TransportWireFrame, hop_remaining_after: number): TransportWireFrame {
  if (hop_remaining_after < 0) {
    throw new TypeError('hop_remaining_after cannot be negative');
  }
  return Object.freeze({
    ...frame,
    hop_remaining: hop_remaining_after,
  });
}