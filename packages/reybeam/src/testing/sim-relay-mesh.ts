import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamDomain } from '../ids.ts';
import { asReyBeamDomain } from '../ids.ts';
import { consumeRelayHop, partitionHopAllowed } from '../transport/relay-delegation.ts';
import type { ReyBeamRelayObjectFrame } from '../transport/relay-frame.ts';
import { withRelayHop } from '../transport/relay-frame.ts';
import type {
  ReyBeamRelayDeliveryState,
  ReyBeamRelayMeshNodeId,
  ReyBeamRelayMeshNodeView,
  ReyBeamRelayMeshPort,
} from '../transport/relay-mesh-port.ts';
import { asReyBeamRelayMeshNodeId } from '../transport/relay-mesh-port.ts';

export type SimRelayNodeId = ReyBeamRelayMeshNodeId;

export function asSimRelayNodeId(value: string): SimRelayNodeId {
  return asReyBeamRelayMeshNodeId(value);
}

export type SimRelayNodeConfig = Readonly<{
  readonly node_id: SimRelayNodeId;
  readonly domain: ReyBeamDomain;
  readonly operating_partition: string;
  readonly reybeam_participating: boolean;
  readonly online: boolean;
  readonly can_settle_when_online: boolean;
}>;

export type SimRelayDeliveryState = ReyBeamRelayDeliveryState;

export type SimRelayMeshEdge = Readonly<{
  readonly from: SimRelayNodeId;
  readonly to: SimRelayNodeId;
}>;

export type SimRelayMeshConfig = Readonly<{
  readonly nodes: readonly SimRelayNodeConfig[];
  readonly edges: readonly SimRelayMeshEdge[];
}>;

type NodeRuntime = {
  config: SimRelayNodeConfig;
  storeForward: ReyBeamRelayObjectFrame[];
  inbox: ReyBeamRelayObjectFrame[];
};

export class SimRelayMesh implements ReyBeamRelayMeshPort {
  readonly #nodes = new Map<SimRelayNodeId, NodeRuntime>();
  readonly #neighbors = new Map<SimRelayNodeId, Set<SimRelayNodeId>>();

  constructor(config: SimRelayMeshConfig) {
    for (const node of config.nodes) {
      if (!node.reybeam_participating) {
        continue;
      }
      this.#nodes.set(node.node_id, {
        config: node,
        storeForward: [],
        inbox: [],
      });
      this.#neighbors.set(node.node_id, new Set());
    }
    for (const edge of config.edges) {
      if (!this.#nodes.has(edge.from) || !this.#nodes.has(edge.to)) {
        continue;
      }
      this.#neighbors.get(edge.from)!.add(edge.to);
    }
  }

  getNode(nodeId: SimRelayNodeId): ReyBeamRelayMeshNodeView | undefined {
    return this.#nodes.get(nodeId)?.config;
  }

  peekQueue(nodeId: SimRelayNodeId): readonly ReyBeamRelayObjectFrame[] {
    return this.#require(nodeId).storeForward;
  }

  peekInbox(nodeId: SimRelayNodeId): readonly ReyBeamRelayObjectFrame[] {
    return this.#require(nodeId).inbox;
  }

  relayFrame(
    fromNodeId: SimRelayNodeId,
    frame: ReyBeamRelayObjectFrame,
    now: UtcInstant,
  ): SimRelayDeliveryState {
    void now;
    const source = this.#require(fromNodeId);
    if (!source.config.reybeam_participating) {
      return { kind: 'non_delivered', reason: 'NON_PARTICIPATING_NEXT_HOP' };
    }

    const targetNode = this.#nodeByDomain(frame.target_domain);
    if (targetNode === undefined) {
      return this.#queueOrFail(fromNodeId, frame, 'target domain has no participating node');
    }

    if (targetNode.config.node_id === fromNodeId) {
      targetNode.inbox.push(frame);
      return { kind: 'delivered', to_node: fromNodeId, frame };
    }

    const nextHop = this.#nextParticipatingNeighbor(fromNodeId, targetNode.config.node_id, frame);
    if (nextHop === null) {
      return this.#queueOrFail(fromNodeId, frame, 'OFFLINE_NO_ROUTE');
    }
    if (nextHop.kind === 'blocked') {
      return { kind: 'non_delivered', reason: 'PARTITION_UNREACHABLE' };
    }

    const afterHop = consumeRelayHop(frame.delegation);
    if (afterHop === null) {
      return { kind: 'non_delivered', reason: 'HOP_LIMIT' };
    }

    const advanced = withRelayHop(frame, afterHop);
    const nextRuntime = this.#require(nextHop.next_node);
    if (!nextRuntime.config.reybeam_participating) {
      return { kind: 'non_delivered', reason: 'NON_PARTICIPATING_NEXT_HOP' };
    }

    if (nextRuntime.config.node_id === targetNode.config.node_id) {
      nextRuntime.inbox.push(advanced);
      return { kind: 'delivered', to_node: targetNode.config.node_id, frame: advanced };
    }

    if (!nextRuntime.config.online) {
      nextRuntime.storeForward.push(advanced);
      return {
        kind: 'queued',
        holder_node: nextRuntime.config.node_id,
        reason: 'store-and-forward',
      };
    }

    return this.relayFrame(nextRuntime.config.node_id, advanced, now);
  }

  flushBorrowedLink(
    offlineHolder: SimRelayNodeId,
    onlineLender: SimRelayNodeId,
    now: UtcInstant,
  ): readonly SimRelayDeliveryState[] {
    const holder = this.#require(offlineHolder);
    const lender = this.#require(onlineLender);
    if (!lender.config.online) {
      return [];
    }
    const neighbors = this.#neighbors.get(offlineHolder);
    if (neighbors === undefined || !neighbors.has(onlineLender)) {
      return [];
    }
    const outcomes: SimRelayDeliveryState[] = [];
    const pending = holder.storeForward.splice(0, holder.storeForward.length);
    for (const frame of pending) {
      outcomes.push(this.relayFrame(onlineLender, frame, now));
    }
    return Object.freeze(outcomes);
  }

  /** Simulation-only: partition or connectivity flap for fault-injection drills. */
  setNodeOnline(nodeId: SimRelayNodeId, online: boolean): void {
    const runtime = this.#require(nodeId);
    runtime.config = Object.freeze({ ...runtime.config, online });
  }

  drainQueuesOnReconnect(nodeId: SimRelayNodeId, now: UtcInstant): readonly SimRelayDeliveryState[] {
    const runtime = this.#require(nodeId);
    if (!runtime.config.online) {
      return [];
    }
    const outcomes: SimRelayDeliveryState[] = [];
    const pending = runtime.storeForward.splice(0, runtime.storeForward.length);
    for (const frame of pending) {
      outcomes.push(this.relayFrame(nodeId, frame, now));
    }
    return Object.freeze(outcomes);
  }

  #queueOrFail(
    nodeId: SimRelayNodeId,
    frame: ReyBeamRelayObjectFrame,
    reason: string,
  ): SimRelayDeliveryState {
    if (frame.delegation.max_hops <= 0) {
      return { kind: 'non_delivered', reason: 'HOP_LIMIT' };
    }
    const runtime = this.#require(nodeId);
    runtime.storeForward.push(frame);
    return { kind: 'queued', holder_node: nodeId, reason };
  }

  #nodeByDomain(domain: ReyBeamDomain): NodeRuntime | undefined {
    for (const runtime of this.#nodes.values()) {
      if (runtime.config.domain === domain) {
        return runtime;
      }
    }
    return undefined;
  }

  #nextParticipatingNeighbor(
    from: SimRelayNodeId,
    target: SimRelayNodeId,
    frame: ReyBeamRelayObjectFrame,
  ):
    | { readonly kind: 'next'; readonly next_node: SimRelayNodeId }
    | { readonly kind: 'blocked' }
    | null {
    const source = this.#require(from);
    const targetRuntime = this.#require(target);
    if (
      !partitionHopAllowed(
        frame.delegation,
        source.config.operating_partition,
        targetRuntime.config.operating_partition,
      )
    ) {
      return { kind: 'blocked' };
    }
    for (const candidate of this.#neighbors.get(from) ?? []) {
      const hop = this.#require(candidate);
      if (!hop.config.reybeam_participating) {
        continue;
      }
      if (
        !partitionHopAllowed(
          frame.delegation,
          source.config.operating_partition,
          hop.config.operating_partition,
        )
      ) {
        continue;
      }
      return { kind: 'next', next_node: candidate };
    }
    return null;
  }

  #require(nodeId: SimRelayNodeId): NodeRuntime {
    const runtime = this.#nodes.get(nodeId);
    if (runtime === undefined) {
      throw new TypeError(`unknown participating relay node ${String(nodeId)}`);
    }
    return runtime;
  }
}

export function domainForSimNode(partition: string, label: string): ReyBeamDomain {
  return asReyBeamDomain(`${partition}.${label}.reybeam.sim`);
}