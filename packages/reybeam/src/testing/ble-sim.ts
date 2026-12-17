import { sha256Hex } from '@solstice/security';

import type { ReyBeamDomain, ReyBeamNodeId } from '../ids.ts';
import { asReyBeamNodeId } from '../ids.ts';
import {
  advanceRelayHop,
  createMeshRelayFrame,
  meshRelayIdentityUnchanged,
  type ReyBeamMeshDeliveryKind,
  type ReyBeamMeshRelayFrame,
} from '../transport/transport-relay-frame.ts';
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
  type ReyBeamTransportPeer,
  type ReyBeamTransportPeerId,
  type ReyBeamTransportPort,
  type ReyBeamTransportProfile,
  type ReyBeamTransportReceiveInput,
  type ReyBeamTransportReceiveResult,
  type ReyBeamTransportSendInput,
  type ReyBeamTransportSendResult,
  type ReyBeamTransportSession,
  type ReyBeamTransportSessionId,
} from '../transport/transport-port.ts';
import { createSeededRng, REYBEAM_FAULT_PROBABILITY_SCALE } from './fault-sim.ts';

export { buildObjectExchangeRelayFrame as buildObjectExchangeFrame } from '../transport/transport-relay-frame.ts';

export { createSeededRng, REYBEAM_FAULT_PROBABILITY_SCALE };

export type ReyBeamBleNodeRole = Readonly<{
  /** When false the device does not run ReyBeam and must not relay or accept frames. */
  readonly reybeam_enabled: boolean;
  readonly relay_authorized: boolean;
}>;

export type ReyBeamBleLinkSpec = Readonly<{
  readonly link_id: string;
  readonly a: ReyBeamNodeId;
  readonly b: ReyBeamNodeId;
  /** Simulated link up/down schedule entry; may flip each tick when listed. */
  readonly up: boolean;
  readonly latency_ticks: number;
  readonly bandwidth_bytes_per_tick: number;
  /** Loss likelihood out of {@link REYBEAM_FAULT_PROBABILITY_SCALE}. */
  readonly loss_probability: number;
}>;

export type ReyBeamBlePartitionSpec = Readonly<{
  readonly partition_id: string;
  readonly side_a: readonly ReyBeamNodeId[];
  readonly side_b: readonly ReyBeamNodeId[];
  /** When true, nodes on opposite sides cannot exchange frames. */
  readonly active: boolean;
}>;

export type ReyBeamBleMeshSimulatorConfig = Readonly<{
  readonly seed: number;
  readonly max_ticks_per_step: number;
  readonly nodes: Readonly<Record<string, ReyBeamBleNodeRole>>;
  readonly links: readonly ReyBeamBleLinkSpec[];
  readonly partitions?: readonly ReyBeamBlePartitionSpec[];
}>;

export const DEFAULT_BLE_MESH_SIM_CONFIG: ReyBeamBleMeshSimulatorConfig = Object.freeze({
  seed: 0x51f1be,
  max_ticks_per_step: 512,
  nodes: Object.freeze({
    alpha: Object.freeze({ reybeam_enabled: true, relay_authorized: true }),
    beta: Object.freeze({ reybeam_enabled: true, relay_authorized: true }),
  }),
  links: Object.freeze([
    Object.freeze({
      link_id: 'alpha-beta',
      a: asReyBeamNodeId('alpha'),
      b: asReyBeamNodeId('beta'),
      up: true,
      latency_ticks: 1,
      bandwidth_bytes_per_tick: 512,
      loss_probability: 0,
    }),
  ] as const),
});

export type ReyBeamBleSimEventKind =
  | 'SEND_QUEUED'
  | 'LINK_DROP'
  | 'LINK_TRANSMIT'
  | 'NODE_INBOUND'
  | 'RELAY_QUEUED'
  | 'RELAY_BLOCKED';

export type ReyBeamBleSimEvent = Readonly<{
  readonly kind: ReyBeamBleSimEventKind;
  readonly tick: number;
  readonly node_id?: ReyBeamNodeId;
  readonly link_id?: string;
  readonly frame_id: string;
  readonly envelope_digest: string;
  readonly hop_count: number;
}>;

export type ReyBeamMeshRelayInbound = Readonly<{
  readonly frame: ReyBeamMeshRelayFrame;
  readonly received_at_tick: number;
  readonly delivery_kind: ReyBeamMeshDeliveryKind;
}>;

export type ReyBeamMeshSendOutcome =
  | Readonly<{ readonly status: 'QUEUED' }>
  | Readonly<{ readonly status: 'REJECTED'; readonly reason: string }>;

type InFlightOnLink = Readonly<{
  readonly link_id: string;
  readonly to_node: ReyBeamNodeId;
  readonly deliver_at_tick: number;
  readonly frame: ReyBeamMeshRelayFrame;
  readonly byte_length: number;
}>;

type NodeRuntime = {
  outbound: ReyBeamMeshRelayFrame[];
  inbound: ReyBeamMeshRelayInbound[];
};

function linkEndpoints(spec: ReyBeamBleLinkSpec): readonly [ReyBeamNodeId, ReyBeamNodeId] {
  return [spec.a, spec.b];
}

function canonicalLinkKey(a: ReyBeamNodeId, b: ReyBeamNodeId): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function rollLoss(rng: () => number, probability: number): boolean {
  if (probability <= 0) {
    return false;
  }
  if (probability >= REYBEAM_FAULT_PROBABILITY_SCALE) {
    return true;
  }
  return rng() % REYBEAM_FAULT_PROBABILITY_SCALE < probability;
}

function nodeInPartitionSide(
  node: ReyBeamNodeId,
  partition: ReyBeamBlePartitionSpec,
): 'A' | 'B' | 'NONE' {
  if (partition.side_a.includes(node)) {
    return 'A';
  }
  if (partition.side_b.includes(node)) {
    return 'B';
  }
  return 'NONE';
}

function partitionBlocks(
  left: ReyBeamNodeId,
  right: ReyBeamNodeId,
  partitions: readonly ReyBeamBlePartitionSpec[],
): boolean {
  for (const partition of partitions) {
    if (!partition.active) {
      continue;
    }
    const leftSide = nodeInPartitionSide(left, partition);
    const rightSide = nodeInPartitionSide(right, partition);
    if (leftSide !== 'NONE' && rightSide !== 'NONE' && leftSide !== rightSide) {
      return true;
    }
  }
  return false;
}

function stableEventPayload(event: ReyBeamBleSimEvent): string {
  return JSON.stringify({
    kind: event.kind,
    tick: event.tick,
    node_id: event.node_id ?? null,
    link_id: event.link_id ?? null,
    frame_id: event.frame_id,
    envelope_digest: event.envelope_digest,
    hop_count: event.hop_count,
  });
}

export function digestBleSimTrace(events: readonly ReyBeamBleSimEvent[]): string {
  const material = events.map((event) => stableEventPayload(event)).join('\n');
  return sha256Hex(Buffer.from(material, 'utf8'));
}

/**
 * Deterministic BLE mesh simulator for ReyBeam transport rehearsal.
 * Models link up/down, latency, bandwidth, loss, and partitions without hardware.
 */
export class ReyBeamBleMeshSimulator {
  readonly config: ReyBeamBleMeshSimulatorConfig;
  private readonly rng: () => number;
  private readonly nodes = new Map<ReyBeamNodeId, NodeRuntime>();
  private readonly linksByKey = new Map<string, ReyBeamBleLinkSpec>();
  private readonly inFlight: InFlightOnLink[] = [];
  private linkBytesThisTick = new Map<string, number>();
  private tick = 0;
  private events: ReyBeamBleSimEvent[] = [];

  constructor(config: Partial<ReyBeamBleMeshSimulatorConfig> = {}) {
    this.config = Object.freeze({ ...DEFAULT_BLE_MESH_SIM_CONFIG, ...config });
    this.rng = createSeededRng(this.config.seed);
    for (const [nodeId, role] of Object.entries(this.config.nodes)) {
      const branded = asReyBeamNodeId(nodeId);
      this.nodes.set(branded, { outbound: [], inbound: [] });
      if (!role.reybeam_enabled && role.relay_authorized) {
        throw new TypeError(`node ${nodeId} cannot be relay-authorized without ReyBeam enabled`);
      }
    }
    for (const link of this.config.links) {
      const key = canonicalLinkKey(link.a, link.b);
      this.linksByKey.set(key, link);
    }
  }

  currentTick(): number {
    return this.tick;
  }

  eventsSnapshot(): readonly ReyBeamBleSimEvent[] {
    return Object.freeze([...this.events]);
  }

  traceDigest(): string {
    return digestBleSimTrace(this.events);
  }

  meshOutboundQueuedCount(nodeId: ReyBeamNodeId): number {
    return this.nodes.get(nodeId)?.outbound.length ?? 0;
  }

  hasMeshNode(nodeId: ReyBeamNodeId): boolean {
    return this.nodes.has(nodeId);
  }

  queueMeshRelaySend(nodeId: ReyBeamNodeId, frame: ReyBeamMeshRelayFrame): ReyBeamMeshSendOutcome {
    return this.enqueueSend(nodeId, frame);
  }

  /** Test-facing mesh relay port (not the canonical {@link ReyBeamTransportPort}). */
  adapter(nodeId: ReyBeamNodeId): Readonly<{
    readonly node_id: ReyBeamNodeId;
    send(frame: ReyBeamMeshRelayFrame): ReyBeamMeshSendOutcome;
    drainInbound(): readonly ReyBeamMeshRelayInbound[];
    outboundQueuedCount(): number;
    tick(): void;
  }> {
    if (!this.nodes.has(nodeId)) {
      throw new TypeError(`unknown ReyBeam BLE node ${nodeId}`);
    }
    const sim = this;
    return Object.freeze({
      node_id: nodeId,
      send(frame: ReyBeamMeshRelayFrame): ReyBeamMeshSendOutcome {
        return sim.enqueueSend(nodeId, frame);
      },
      drainInbound(): readonly ReyBeamMeshRelayInbound[] {
        return sim.drainNodeInbound(nodeId);
      },
      outboundQueuedCount(): number {
        return sim.meshOutboundQueuedCount(nodeId);
      },
      tick(): void {
        sim.step(1);
      },
    });
  }

  takeMeshInboundForPeer(
    localNodeId: ReyBeamNodeId,
    remoteNodeId: ReyBeamNodeId,
  ): ReyBeamMeshRelayInbound | undefined {
    const runtime = this.nodes.get(localNodeId);
    if (!runtime) {
      return undefined;
    }
    const index = runtime.inbound.findIndex(
      (entry) =>
        entry.frame.origin_node_id === remoteNodeId && entry.frame.destination_node_id === localNodeId,
    );
    if (index < 0) {
      return undefined;
    }
    const [entry] = runtime.inbound.splice(index, 1);
    return entry;
  }

  step(ticks = 1): void {
    const steps = ticks < 1 ? 1 : ticks > this.config.max_ticks_per_step ? this.config.max_ticks_per_step : ticks;
    for (let i = 0; i < steps; i += 1) {
      this.runSingleTick();
    }
  }

  runUntilIdle(maxTicks = this.config.max_ticks_per_step): number {
    let ran = 0;
    for (; ran < maxTicks; ran += 1) {
      const before = this.pendingWorkCount();
      this.runSingleTick();
      if (this.pendingWorkCount() === 0 && before === 0) {
        break;
      }
      if (this.pendingWorkCount() === 0) {
        break;
      }
    }
    return ran + 1;
  }

  private pendingWorkCount(): number {
    let outbound = 0;
    for (const node of this.nodes.values()) {
      outbound += node.outbound.length;
    }
    return outbound + this.inFlight.length;
  }

  private enqueueSend(nodeId: ReyBeamNodeId, frame: ReyBeamMeshRelayFrame): ReyBeamMeshSendOutcome {
    const role = this.config.nodes[nodeId];
    if (!role?.reybeam_enabled) {
      return Object.freeze({ status: 'REJECTED', reason: 'node is not a participating ReyBeam device' });
    }
    if (frame.origin_node_id !== nodeId) {
      return Object.freeze({ status: 'REJECTED', reason: 'origin_node_id must match sending adapter' });
    }
    const runtime = this.nodes.get(nodeId);
    if (!runtime) {
      return Object.freeze({ status: 'REJECTED', reason: 'unknown node' });
    }
    runtime.outbound.push(frame);
    this.recordEvent('SEND_QUEUED', this.tick, nodeId, undefined, frame);
    return Object.freeze({ status: 'QUEUED' });
  }

  private drainNodeInbound(nodeId: ReyBeamNodeId): readonly ReyBeamMeshRelayInbound[] {
    const runtime = this.nodes.get(nodeId);
    if (!runtime) {
      return Object.freeze([]);
    }
    const drained = runtime.inbound.splice(0, runtime.inbound.length);
    return Object.freeze(drained.map((entry) => Object.freeze({ ...entry })));
  }

  private runSingleTick(): void {
    this.linkBytesThisTick = new Map();
    this.transmitFromOutboundQueues();
    this.deliverInFlight();
    this.tick += 1;
  }

  private transmitFromOutboundQueues(): void {
    const nodeIds = [...this.nodes.keys()].sort();
    for (const nodeId of nodeIds) {
      const runtime = this.nodes.get(nodeId);
      if (!runtime || runtime.outbound.length === 0) {
        continue;
      }
      const role = this.config.nodes[nodeId];
      if (!role?.reybeam_enabled) {
        continue;
      }
      const nextFrame = runtime.outbound[0]!;
      const link = this.pickLinkForFrame(nodeId, nextFrame);
      if (!link) {
        continue;
      }
      if (!this.canUseLink(link, nodeId, peerOnLink(link, nodeId))) {
        continue;
      }
      const byteLength = nextFrame.payload_bytes.length;
      const used = this.linkBytesThisTick.get(link.link_id) ?? 0;
      if (used + byteLength > link.bandwidth_bytes_per_tick) {
        continue;
      }
      if (rollLoss(this.rng, link.loss_probability)) {
        runtime.outbound.shift();
        this.recordEvent('LINK_DROP', this.tick, nodeId, link.link_id, nextFrame);
        continue;
      }
      runtime.outbound.shift();
      this.linkBytesThisTick.set(link.link_id, used + byteLength);
      const peer = peerOnLink(link, nodeId);
      this.inFlight.push(
        Object.freeze({
          link_id: link.link_id,
          to_node: peer,
          deliver_at_tick: this.tick + link.latency_ticks,
          frame: nextFrame,
          byte_length: byteLength,
        }),
      );
      this.recordEvent('LINK_TRANSMIT', this.tick, peer, link.link_id, nextFrame);
    }
  }

  private deliverInFlight(): void {
    const arrivals: InFlightOnLink[] = [];
    const remaining: InFlightOnLink[] = [];
    for (const flight of this.inFlight) {
      if (flight.deliver_at_tick <= this.tick) {
        arrivals.push(flight);
      } else {
        remaining.push(flight);
      }
    }
    this.inFlight.length = 0;
    this.inFlight.push(...remaining);
    arrivals.sort((left, right) => {
      if (left.deliver_at_tick !== right.deliver_at_tick) {
        return left.deliver_at_tick - right.deliver_at_tick;
      }
      return left.frame.frame_id.localeCompare(right.frame.frame_id);
    });
    for (const arrival of arrivals) {
      const link = this.linksByKey.get(
        canonicalLinkKey(...linkEndpoints(this.requireLink(arrival.link_id))),
      );
      if (!link || !link.up) {
        continue;
      }
      this.deliverToNode(arrival.to_node, arrival.frame, arrival.link_id);
    }
  }

  private deliverToNode(nodeId: ReyBeamNodeId, frame: ReyBeamMeshRelayFrame, linkId: string): void {
    const role = this.config.nodes[nodeId];
    if (!role?.reybeam_enabled) {
      return;
    }
    const runtime = this.nodes.get(nodeId);
    if (!runtime) {
      return;
    }
    if (nodeId === frame.destination_node_id) {
      runtime.inbound.push(
        Object.freeze({
          frame,
          received_at_tick: this.tick,
          delivery_kind: frame.hop_count === 0 ? 'DIRECT' : 'RELAYED',
        }),
      );
      this.recordEvent('NODE_INBOUND', this.tick, nodeId, linkId, frame);
      return;
    }
    if (!role.relay_authorized) {
      this.recordEvent('RELAY_BLOCKED', this.tick, nodeId, linkId, frame);
      return;
    }
    const relayed = advanceRelayHop(frame);
    if (relayed === 'HOP_LIMIT_EXCEEDED') {
      this.recordEvent('RELAY_BLOCKED', this.tick, nodeId, linkId, frame);
      return;
    }
    if (!meshRelayIdentityUnchanged(frame, relayed)) {
      throw new Error('relay hop mutated immutable transport identity');
    }
    runtime.outbound.push(relayed);
    this.recordEvent('RELAY_QUEUED', this.tick, nodeId, linkId, relayed);
  }

  private pickLinkForFrame(
    fromNode: ReyBeamNodeId,
    frame: ReyBeamMeshRelayFrame,
  ): ReyBeamBleLinkSpec | null {
    const candidates: ReyBeamBleLinkSpec[] = [];
    for (const link of this.config.links) {
      if (!link.up) {
        continue;
      }
      const [a, b] = linkEndpoints(link);
      if (a !== fromNode && b !== fromNode) {
        continue;
      }
      const peer = peerOnLink(link, fromNode);
      if (!this.canUseLink(link, fromNode, peer)) {
        continue;
      }
      if (this.pathExistsViaPeer(fromNode, peer, frame.destination_node_id)) {
        candidates.push(link);
      }
    }
    candidates.sort((left, right) => left.link_id.localeCompare(right.link_id));
    return candidates[0] ?? null;
  }

  private pathExistsViaPeer(
    fromNode: ReyBeamNodeId,
    peer: ReyBeamNodeId,
    destination: ReyBeamNodeId,
  ): boolean {
    if (peer === destination) {
      return true;
    }
    const visited = new Set<ReyBeamNodeId>([fromNode]);
    const queue: ReyBeamNodeId[] = [peer];
    while (queue.length > 0) {
      const node = queue.shift()!;
      if (node === destination) {
        return true;
      }
      if (visited.has(node)) {
        continue;
      }
      visited.add(node);
      for (const neighbor of this.neighbors(node)) {
        if (!visited.has(neighbor)) {
          queue.push(neighbor);
        }
      }
    }
    return false;
  }

  private neighbors(nodeId: ReyBeamNodeId): ReyBeamNodeId[] {
    const out: ReyBeamNodeId[] = [];
    for (const link of this.config.links) {
      if (!link.up) {
        continue;
      }
      const [a, b] = linkEndpoints(link);
      if (a === nodeId && this.canUseLink(link, a, b)) {
        out.push(b);
      } else if (b === nodeId && this.canUseLink(link, b, a)) {
        out.push(a);
      }
    }
    return out.sort();
  }

  private canUseLink(link: ReyBeamBleLinkSpec, from: ReyBeamNodeId, to: ReyBeamNodeId): boolean {
    if (!link.up) {
      return false;
    }
    const partitions = this.config.partitions ?? [];
    if (partitionBlocks(from, to, partitions)) {
      return false;
    }
    return this.config.nodes[from]?.reybeam_enabled === true && this.config.nodes[to]?.reybeam_enabled === true;
  }

  private requireLink(linkId: string): ReyBeamBleLinkSpec {
    for (const link of this.config.links) {
      if (link.link_id === linkId) {
        return link;
      }
    }
    throw new TypeError(`unknown link ${linkId}`);
  }

  private recordEvent(
    kind: ReyBeamBleSimEventKind,
    tick: number,
    nodeId: ReyBeamNodeId | undefined,
    linkId: string | undefined,
    frame: ReyBeamMeshRelayFrame,
  ): void {
    this.events.push(
      Object.freeze({
        kind,
        tick,
        ...(nodeId !== undefined ? { node_id: nodeId } : {}),
        ...(linkId !== undefined ? { link_id: linkId } : {}),
        frame_id: frame.frame_id,
        envelope_digest: frame.envelope_digest,
        hop_count: frame.hop_count,
      }),
    );
  }
}

function peerOnLink(link: ReyBeamBleLinkSpec, node: ReyBeamNodeId): ReyBeamNodeId {
  return link.a === node ? link.b : link.a;
}

function peerIdToNodeId(peerId: ReyBeamTransportPeerId): ReyBeamNodeId {
  return asReyBeamNodeId(String(peerId));
}

function peerSupportsProfile(peer: ReyBeamTransportPeer, profile: ReyBeamTransportProfile): boolean {
  return peer.profiles.includes(profile);
}

function relayFrameFromFramedObject(input: {
  frame_id: string;
  framed: ReyBeamFramedObject;
  origin_node_id: ReyBeamNodeId;
  destination_node_id: ReyBeamNodeId;
}): ReyBeamMeshRelayFrame {
  return createMeshRelayFrame({
    frame_id: input.frame_id,
    object_id: input.framed.object_id,
    object_key: input.framed.object_key,
    envelope_digest: input.framed.envelope_digest,
    origin_node_id: input.origin_node_id,
    destination_node_id: input.destination_node_id,
    payload_bytes: input.framed.frame_bytes,
  });
}

function framedObjectFromRelayFrame(relay: ReyBeamMeshRelayFrame): ReyBeamFramedObject {
  return freezeReyBeamFramedObject({
    object_id: relay.object_id,
    object_key: relay.object_key,
    envelope_digest: relay.envelope_digest,
    frame_bytes: relay.payload_bytes,
  });
}

export type BleMeshReyBeamTransportAdapterOptions = Readonly<{
  readonly sim: ReyBeamBleMeshSimulator;
  readonly peer_id: ReyBeamTransportPeerId;
  readonly domain: ReyBeamDomain;
  readonly profiles: readonly ReyBeamTransportProfile[];
  readonly known_peers: readonly ReyBeamTransportPeer[];
}>;

export function createBleMeshReyBeamTransportAdapter(
  options: BleMeshReyBeamTransportAdapterOptions,
): ReyBeamTransportPort {
  const localNodeId = peerIdToNodeId(options.peer_id);
  if (!options.sim.hasMeshNode(localNodeId)) {
    throw new TypeError('peer_id does not match a configured BLE mesh node');
  }
  const knownPeers = new Map(
    options.known_peers.map((peer) => [String(peer.peer_id), Object.freeze({ ...peer })]),
  );
  const selfPeer: ReyBeamTransportPeer = Object.freeze({
    peer_id: options.peer_id,
    domain: options.domain,
    profiles: options.profiles,
  });
  const sessions = new Map<string, ReyBeamTransportSession>();
  let sessionCounter = 0;
  let sendCounter = 0;

  const linkState = (): ReyBeamTransportLinkState => {
    const role = options.sim.config.nodes[localNodeId];
    return role?.reybeam_enabled === true ? 'UP' : 'DOWN';
  };

  const findSession = (sessionId: ReyBeamTransportSessionId): ReyBeamTransportSession | undefined => {
    return sessions.get(String(sessionId));
  };

  const port: ReyBeamTransportPort = {
    kind: 'REYBEAM_TRANSPORT_PORT',
    liveConnectivity: false,
    discoverPeers(): readonly ReyBeamTransportPeer[] {
      return Object.freeze([...knownPeers.values()]);
    },
    linkState,
    openSession(input: OpenReyBeamTransportSessionInput): ReturnType<ReyBeamTransportPort['openSession']> {
      if (linkState() === 'DOWN') {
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
        `ble-sess-${String(input.local_peer_id)}-${String(input.remote_peer_id)}-${sessionCounter}`,
      );
      const session: ReyBeamTransportSession = Object.freeze({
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
      if (linkState() === 'DOWN') {
        return transportFailure('LINK_DOWN', 'cannot send while link is DOWN');
      }
      const session = findSession(input.session_id);
      if (!session) {
        return transportFailure('SESSION_NOT_FOUND', 'session is not active');
      }
      const framed = freezeReyBeamFramedObject(input.frame);
      sendCounter += 1;
      const relay = relayFrameFromFramedObject({
        frame_id: `ble-frame-${sendCounter}`,
        framed,
        origin_node_id: peerIdToNodeId(session.local_peer_id),
        destination_node_id: peerIdToNodeId(session.remote_peer_id),
      });
      const outcome = options.sim.queueMeshRelaySend(localNodeId, relay);
      if (outcome.status === 'REJECTED') {
        return transportFailure('SEND_REJECTED', outcome.reason);
      }
      return Object.freeze({
        ok: true,
        session_id: input.session_id,
        bytes_sent: framed.frame_bytes.byteLength,
      });
    },
    receive(input: ReyBeamTransportReceiveInput): ReyBeamTransportReceiveResult {
      if (linkState() === 'DOWN') {
        return transportFailure('LINK_DOWN', 'cannot receive while link is DOWN');
      }
      const session = findSession(input.session_id);
      if (!session) {
        return transportFailure('SESSION_NOT_FOUND', 'session is not active');
      }
      const inbound = options.sim.takeMeshInboundForPeer(
        localNodeId,
        peerIdToNodeId(session.remote_peer_id),
      );
      if (!inbound) {
        return receiveEmptyFailure();
      }
      return Object.freeze({
        ok: true,
        session_id: input.session_id,
        frame: framedObjectFromRelayFrame(inbound.frame),
      });
    },
  };

  return bindReyBeamTransportPort(port);
}