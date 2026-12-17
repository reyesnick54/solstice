import type { ReyBeamDomain, ReyBeamTransportProfile } from '../ids.ts';
import {
  asReyBeamTransportPeerId,
  asReyBeamTransportSessionId,
  bindReyBeamTransportPort,
  freezeReyBeamFramedObject,
  receiveEmptyFailure,
  transportFailure,
  type OpenReyBeamTransportSessionInput,
  type ReyBeamFramedObject,
  type ReyBeamTransportCloseSessionResult,
  type ReyBeamTransportLinkState,
  type ReyBeamTransportOpenSessionResult,
  type ReyBeamTransportPeer,
  type ReyBeamTransportPeerId,
  type ReyBeamTransportPort,
  type ReyBeamTransportReceiveInput,
  type ReyBeamTransportReceiveResult,
  type ReyBeamTransportSendInput,
  type ReyBeamTransportSendResult,
  type ReyBeamTransportSession,
  type ReyBeamTransportSessionId,
} from '../transport/transport-port.ts';

type InMemoryTransportBus = {
  deliver(
    targetPeerId: ReyBeamTransportPeerId,
    fromPeerId: ReyBeamTransportPeerId,
    frame: ReyBeamFramedObject,
  ): void;
  take(
    localPeerId: ReyBeamTransportPeerId,
    fromPeerId: ReyBeamTransportPeerId,
  ): ReyBeamFramedObject | undefined;
};

export function createInMemoryReyBeamTransportBus(): InMemoryTransportBus {
  const queues = new Map<string, ReyBeamFramedObject[]>();

  function queueKey(local: ReyBeamTransportPeerId, remote: ReyBeamTransportPeerId): string {
    return `${String(local)}|${String(remote)}`;
  }

  return Object.freeze({
    deliver(targetPeerId, fromPeerId, frame) {
      const key = queueKey(targetPeerId, fromPeerId);
      const list = queues.get(key) ?? [];
      list.push(freezeReyBeamFramedObject(frame));
      queues.set(key, list);
    },
    take(localPeerId, fromPeerId) {
      const key = queueKey(localPeerId, fromPeerId);
      const list = queues.get(key) ?? [];
      const next = list.shift();
      if (list.length === 0) {
        queues.delete(key);
      } else {
        queues.set(key, list);
      }
      return next;
    },
  });
}

export type InMemoryReyBeamTransportAdapterOptions = Readonly<{
  readonly peer_id: ReyBeamTransportPeerId;
  readonly domain: ReyBeamDomain;
  readonly profiles: readonly ReyBeamTransportProfile[];
  readonly bus: InMemoryTransportBus;
  readonly known_peers?: readonly ReyBeamTransportPeer[];
  readonly initial_link_state?: ReyBeamTransportLinkState;
  readonly link_state_ref?: { current: ReyBeamTransportLinkState };
  readonly block_send_when_degraded?: boolean;
}>;

type ActiveSession = ReyBeamTransportSession;

export function createInMemoryReyBeamTransportAdapter(
  options: InMemoryReyBeamTransportAdapterOptions,
): ReyBeamTransportPort {
  const sessions = new Map<string, ActiveSession>();
  const knownPeers = new Map<string, ReyBeamTransportPeer>();
  for (const peer of options.known_peers ?? []) {
    knownPeers.set(String(peer.peer_id), peer);
  }
  const linkStateRef = options.link_state_ref ?? {
    current: options.initial_link_state ?? 'UP',
  };
  let sessionCounter = 0;

  const selfPeer: ReyBeamTransportPeer = Object.freeze({
    peer_id: options.peer_id,
    domain: options.domain,
    profiles: Object.freeze([...options.profiles]),
  });
  knownPeers.set(String(options.peer_id), selfPeer);

  function findSession(sessionId: ReyBeamTransportSessionId): ActiveSession | undefined {
    return sessions.get(String(sessionId));
  }

  function peerSupportsProfile(peer: ReyBeamTransportPeer, profile: ReyBeamTransportProfile): boolean {
    return peer.profiles.includes(profile);
  }

  const port: ReyBeamTransportPort = {
    kind: 'REYBEAM_TRANSPORT_PORT',
    liveConnectivity: false,
    discoverPeers(): readonly ReyBeamTransportPeer[] {
      return Object.freeze([...knownPeers.values()]);
    },
    linkState(): ReyBeamTransportLinkState {
      return linkStateRef.current;
    },
    openSession(input: OpenReyBeamTransportSessionInput): ReyBeamTransportOpenSessionResult {
      if (linkStateRef.current === 'DOWN') {
        return transportFailure('LINK_DOWN', 'cannot open session while link is DOWN');
      }
      if (input.local_peer_id !== options.peer_id) {
        return transportFailure('PEER_UNAVAILABLE', 'local peer id does not match this adapter');
      }
      const remote = knownPeers.get(String(input.remote_peer_id));
      if (!remote) {
        return transportFailure('PEER_NOT_DISCOVERED', 'remote peer was not discovered');
      }
      if (!peerSupportsProfile(remote, input.profile) || !peerSupportsProfile(selfPeer, input.profile)) {
        return transportFailure('PROFILE_NOT_SUPPORTED', 'transport profile not supported for peers');
      }
      sessionCounter += 1;
      const sessionId = asReyBeamTransportSessionId(
        `sess-${String(input.local_peer_id)}-${String(input.remote_peer_id)}-${sessionCounter}`,
      );
      const session: ActiveSession = Object.freeze({
        session_id: sessionId,
        local_peer_id: input.local_peer_id,
        remote_peer_id: input.remote_peer_id,
        profile: input.profile,
        opened_at: input.opened_at,
      });
      sessions.set(String(sessionId), session);
      return Object.freeze({ ok: true, session });
    },
    closeSession(session_id: ReyBeamTransportSessionId): ReyBeamTransportCloseSessionResult {
      const removed = sessions.delete(String(session_id));
      if (!removed) {
        return transportFailure('SESSION_NOT_FOUND', 'session is not active');
      }
      return Object.freeze({ ok: true, session_id });
    },
    send(input: ReyBeamTransportSendInput): ReyBeamTransportSendResult {
      if (linkStateRef.current === 'DOWN') {
        return transportFailure('LINK_DOWN', 'cannot send while link is DOWN');
      }
      if (linkStateRef.current === 'DEGRADED' && options.block_send_when_degraded === true) {
        return transportFailure('LINK_DEGRADED_SEND_BLOCKED', 'send blocked while link is DEGRADED');
      }
      const session = findSession(input.session_id);
      if (!session) {
        return transportFailure('SESSION_NOT_FOUND', 'session is not active');
      }
      const frame = freezeReyBeamFramedObject(input.frame);
      options.bus.deliver(session.remote_peer_id, session.local_peer_id, frame);
      return Object.freeze({
        ok: true,
        session_id: input.session_id,
        bytes_sent: frame.frame_bytes.byteLength,
      });
    },
    receive(input: ReyBeamTransportReceiveInput): ReyBeamTransportReceiveResult {
      if (linkStateRef.current === 'DOWN') {
        return transportFailure('LINK_DOWN', 'cannot receive while link is DOWN');
      }
      const session = findSession(input.session_id);
      if (!session) {
        return transportFailure('SESSION_NOT_FOUND', 'session is not active');
      }
      const frame = options.bus.take(session.local_peer_id, session.remote_peer_id);
      if (!frame) {
        return receiveEmptyFailure();
      }
      return Object.freeze({
        ok: true,
        session_id: input.session_id,
        frame,
      });
    },
  };

  return bindReyBeamTransportPort(port);
}

export type PairedInMemoryReyBeamTransportAdapters = Readonly<{
  readonly bus: InMemoryTransportBus;
  readonly local: ReyBeamTransportPort;
  readonly remote: ReyBeamTransportPort;
  readonly local_peer: ReyBeamTransportPeer;
  readonly remote_peer: ReyBeamTransportPeer;
}>;

export function createPairedInMemoryReyBeamTransportAdapters(input: {
  readonly local_peer_id: string;
  readonly remote_peer_id: string;
  readonly local_domain: ReyBeamDomain;
  readonly remote_domain: ReyBeamDomain;
  readonly profile: ReyBeamTransportProfile;
}): PairedInMemoryReyBeamTransportAdapters {
  const bus = createInMemoryReyBeamTransportBus();
  const localPeerId = asReyBeamTransportPeerId(input.local_peer_id);
  const remotePeerId = asReyBeamTransportPeerId(input.remote_peer_id);
  const profiles = Object.freeze([input.profile]);
  const localPeer: ReyBeamTransportPeer = Object.freeze({
    peer_id: localPeerId,
    domain: input.local_domain,
    profiles,
  });
  const remotePeer: ReyBeamTransportPeer = Object.freeze({
    peer_id: remotePeerId,
    domain: input.remote_domain,
    profiles,
  });
  const local = createInMemoryReyBeamTransportAdapter({
    peer_id: localPeerId,
    domain: input.local_domain,
    profiles,
    bus,
    known_peers: [remotePeer],
  });
  const remote = createInMemoryReyBeamTransportAdapter({
    peer_id: remotePeerId,
    domain: input.remote_domain,
    profiles,
    bus,
    known_peers: [localPeer],
  });
  return Object.freeze({
    bus,
    local,
    remote,
    local_peer: localPeer,
    remote_peer: remotePeer,
  });
}