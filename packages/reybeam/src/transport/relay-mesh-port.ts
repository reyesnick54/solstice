import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamDomain } from '../ids.ts';
import type { ReyBeamRelayObjectFrame } from './relay-frame.ts';

export type ReyBeamRelayMeshNodeId = string & { readonly __reyBeamRelayMeshNodeId: unique symbol };

export function asReyBeamRelayMeshNodeId(value: string): ReyBeamRelayMeshNodeId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeamRelayMeshNodeId is required');
  }
  return trimmed as ReyBeamRelayMeshNodeId;
}

export type ReyBeamRelayMeshNodeView = Readonly<{
  readonly node_id: ReyBeamRelayMeshNodeId;
  readonly domain: ReyBeamDomain;
  readonly operating_partition: string;
  readonly reybeam_participating: boolean;
  readonly online: boolean;
  readonly can_settle_when_online: boolean;
}>;

export type ReyBeamRelayDeliveryState =
  | Readonly<{
      readonly kind: 'delivered';
      readonly to_node: ReyBeamRelayMeshNodeId;
      readonly frame: ReyBeamRelayObjectFrame;
    }>
  | Readonly<{ readonly kind: 'queued'; readonly holder_node: ReyBeamRelayMeshNodeId; readonly reason: string }>
  | Readonly<{
      readonly kind: 'non_delivered';
      readonly reason: 'PARTITION_UNREACHABLE' | 'HOP_LIMIT' | 'NON_PARTICIPATING_NEXT_HOP' | 'OFFLINE_NO_ROUTE';
    }>;

export interface ReyBeamRelayMeshPort {
  getNode(nodeId: ReyBeamRelayMeshNodeId): ReyBeamRelayMeshNodeView | undefined;
  relayFrame(fromNodeId: ReyBeamRelayMeshNodeId, frame: ReyBeamRelayObjectFrame, now: UtcInstant): ReyBeamRelayDeliveryState;
  flushBorrowedLink(
    offlineHolder: ReyBeamRelayMeshNodeId,
    onlineLender: ReyBeamRelayMeshNodeId,
    now: UtcInstant,
  ): readonly ReyBeamRelayDeliveryState[];
  drainQueuesOnReconnect(
    nodeId: ReyBeamRelayMeshNodeId,
    now: UtcInstant,
  ): readonly ReyBeamRelayDeliveryState[];
}