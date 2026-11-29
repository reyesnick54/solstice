import type { NexusRelayNode } from './relay-node.ts';
import type { TransportFrame } from './transport.ts';
import type { NexusRelayFailure } from './types.ts';

export class NexusRelayMesh {
  private readonly nodes = new Map<string, NexusRelayNode>();
  private partition = false;

  register(node: NexusRelayNode): void {
    if (this.nodes.has(node.record.relayId)) {
      throw new Error(`relay ${node.record.relayId} already in mesh`);
    }
    this.nodes.set(node.record.relayId, node);
  }

  get(relayId: string): NexusRelayNode | null {
    return this.nodes.get(relayId) ?? null;
  }

  list(): readonly NexusRelayNode[] {
    return Object.freeze([...this.nodes.values()]);
  }

  simulatePartition(active: boolean): void {
    this.partition = active;
  }

  routeFrame(fromRelayId: string, toRelayId: string, frame: TransportFrame): { accepted: boolean; failure?: NexusRelayFailure } {
    if (this.partition) {
      return { accepted: false, failure: { code: 'PARTITION', message: 'network partition active' } };
    }
    const source = this.nodes.get(fromRelayId);
    const target = this.nodes.get(toRelayId);
    if (!source || !target || !target.isHealthy()) {
      return { accepted: false, failure: { code: 'RELAY_UNAVAILABLE', message: 'target relay unavailable' } };
    }
    source.connectUpstream(toRelayId);
    return target.forwardFrame(frame);
  }

  flushInterRelay(): number {
    let forwarded = 0;
    for (const node of this.nodes.values()) {
      const frames = node.drainOutboundFrames();
      for (const frame of frames) {
        for (const peer of this.nodes.values()) {
          if (peer.record.relayId === node.record.relayId) {
            continue;
          }
          const result = this.routeFrame(node.record.relayId, peer.record.relayId, frame);
          if (result.accepted) {
            forwarded += 1;
          }
        }
      }
    }
    return forwarded;
  }
}