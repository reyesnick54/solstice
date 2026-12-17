import type { UtcInstant } from '@solstice/domain';
import { brandAs, type Brand } from '@solstice/domain';

import type { ApplicationObjectIdentity } from '../application/application-object.ts';
import type {
  ReyBeamDomain,
  ReyBeamEnvelopeDigest,
  ReyBeamObjectId,
  ReyBeamObjectKey,
  ReyBeamTransportProfile,
} from '../ids.ts';

/** Simulation-only transport link quality. Adapters report state; they do not open sockets or radios. */
export const REYBEAM_TRANSPORT_LINK_STATES = ['UP', 'DOWN', 'DEGRADED'] as const;
export type ReyBeamTransportLinkState = (typeof REYBEAM_TRANSPORT_LINK_STATES)[number];

export type ReyBeamTransportPeerId = Brand<string, 'ReyBeamTransportPeerId'>;
export type ReyBeamTransportSessionId = Brand<string, 'ReyBeamTransportSessionId'>;

export function asReyBeamTransportPeerId(value: string): ReyBeamTransportPeerId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeamTransportPeerId must be a non-empty string');
  }
  return brandAs<string, 'ReyBeamTransportPeerId'>(trimmed);
}

export function asReyBeamTransportSessionId(value: string): ReyBeamTransportSessionId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeamTransportSessionId must be a non-empty string');
  }
  return brandAs<string, 'ReyBeamTransportSessionId'>(trimmed);
}

export function isReyBeamTransportLinkState(value: string): value is ReyBeamTransportLinkState {
  return (REYBEAM_TRANSPORT_LINK_STATES as readonly string[]).includes(value);
}

/**
 * A ReyBeam object on the wire: opaque frame bytes plus the immutable identity
 * binding (object_key and envelope_digest). Transport adapters move frames; they
 * must not substitute digest or key material.
 */
export type ReyBeamFramedObject = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly frame_bytes: Uint8Array;
}>;

export function framedObjectIdentity(frame: ReyBeamFramedObject): ApplicationObjectIdentity {
  return Object.freeze({
    object_id: frame.object_id,
    object_key: frame.object_key,
    envelope_digest: frame.envelope_digest,
  });
}

export function freezeReyBeamFramedObject(frame: ReyBeamFramedObject): ReyBeamFramedObject {
  return Object.freeze({
    object_id: frame.object_id,
    object_key: frame.object_key,
    envelope_digest: frame.envelope_digest,
    frame_bytes: frame.frame_bytes,
  });
}

export type ReyBeamTransportPeer = Readonly<{
  readonly peer_id: ReyBeamTransportPeerId;
  readonly domain: ReyBeamDomain;
  readonly profiles: readonly ReyBeamTransportProfile[];
}>;

export type ReyBeamTransportSession = Readonly<{
  readonly session_id: ReyBeamTransportSessionId;
  readonly local_peer_id: ReyBeamTransportPeerId;
  readonly remote_peer_id: ReyBeamTransportPeerId;
  readonly profile: ReyBeamTransportProfile;
  readonly opened_at: UtcInstant;
}>;

export type OpenReyBeamTransportSessionInput = Readonly<{
  readonly local_peer_id: ReyBeamTransportPeerId;
  readonly remote_peer_id: ReyBeamTransportPeerId;
  readonly profile: ReyBeamTransportProfile;
  readonly opened_at: UtcInstant;
}>;

export type ReyBeamTransportFailureCode =
  | 'LINK_DOWN'
  | 'LINK_DEGRADED_SEND_BLOCKED'
  | 'SESSION_NOT_FOUND'
  | 'SESSION_CLOSED'
  | 'PEER_UNAVAILABLE'
  | 'PEER_NOT_DISCOVERED'
  | 'PROFILE_NOT_SUPPORTED'
  | 'SEND_REJECTED'
  | 'RECEIVE_EMPTY';

export type ReyBeamTransportFailure = Readonly<{
  readonly ok: false;
  readonly code: ReyBeamTransportFailureCode;
  readonly detail: string;
}>;

export type ReyBeamTransportOpenSessionSuccess = Readonly<{
  readonly ok: true;
  readonly session: ReyBeamTransportSession;
}>;

export type ReyBeamTransportOpenSessionResult =
  | ReyBeamTransportOpenSessionSuccess
  | ReyBeamTransportFailure;

export type ReyBeamTransportCloseSessionSuccess = Readonly<{
  readonly ok: true;
  readonly session_id: ReyBeamTransportSessionId;
}>;

export type ReyBeamTransportCloseSessionResult =
  | ReyBeamTransportCloseSessionSuccess
  | ReyBeamTransportFailure;

export type ReyBeamTransportSendInput = Readonly<{
  readonly session_id: ReyBeamTransportSessionId;
  readonly frame: ReyBeamFramedObject;
}>;

export type ReyBeamTransportSendSuccess = Readonly<{
  readonly ok: true;
  readonly session_id: ReyBeamTransportSessionId;
  readonly bytes_sent: number;
}>;

export type ReyBeamTransportSendResult = ReyBeamTransportSendSuccess | ReyBeamTransportFailure;

export type ReyBeamTransportReceiveInput = Readonly<{
  readonly session_id: ReyBeamTransportSessionId;
}>;

export type ReyBeamTransportReceiveSuccess = Readonly<{
  readonly ok: true;
  readonly session_id: ReyBeamTransportSessionId;
  readonly frame: ReyBeamFramedObject;
}>;

export type ReyBeamTransportReceiveResult =
  | ReyBeamTransportReceiveSuccess
  | ReyBeamTransportFailure;

/**
 * Domain port for ReyBeam offline transport adapters. Pure contract — no radio,
 * BLE, or network I/O. Simulation adapters implement this under `src/testing` or
 * `packages/persistence`.
 */
export type ReyBeamTransportPort = Readonly<{
  readonly kind: 'REYBEAM_TRANSPORT_PORT';
  /** Structural guarantee: ReyBeam transport adapters stay simulation-only in this repository. */
  readonly liveConnectivity: false;
  discoverPeers(): readonly ReyBeamTransportPeer[];
  linkState(): ReyBeamTransportLinkState;
  openSession(input: OpenReyBeamTransportSessionInput): ReyBeamTransportOpenSessionResult;
  closeSession(session_id: ReyBeamTransportSessionId): ReyBeamTransportCloseSessionResult;
  send(input: ReyBeamTransportSendInput): ReyBeamTransportSendResult;
  receive(input: ReyBeamTransportReceiveInput): ReyBeamTransportReceiveResult;
}>;

export function transportFailure(
  code: ReyBeamTransportFailureCode,
  detail: string,
): ReyBeamTransportFailure {
  return Object.freeze({ ok: false, code, detail });
}

export function receiveEmptyFailure(): ReyBeamTransportFailure {
  return transportFailure('RECEIVE_EMPTY', 'no framed object available on this session');
}

export function bindReyBeamTransportPort(port: ReyBeamTransportPort): ReyBeamTransportPort {
  if (port.kind !== 'REYBEAM_TRANSPORT_PORT') {
    throw new TypeError('ReyBeamTransportPort.kind must be REYBEAM_TRANSPORT_PORT');
  }
  if (port.liveConnectivity !== false) {
    throw new TypeError('ReyBeamTransportPort.liveConnectivity must be false');
  }
  return Object.freeze(port);
}