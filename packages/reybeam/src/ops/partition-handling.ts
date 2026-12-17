import { partitionHopAllowed, type RelayDelegation } from '../transport/relay-delegation.ts';

export type ReyBeamPartitionHealth = Readonly<{
  readonly local_partition: string;
  readonly peer_partition: string;
  readonly same_partition: boolean;
  readonly relay_hop_allowed: boolean;
  readonly action: 'DELIVER_LOCAL' | 'RELAY_IF_DELEGATED' | 'QUEUE_STORE_AND_FORWARD' | 'PAUSE_CROSS_PARTITION';
}>;

export function assessPartitionDelivery(
  delegation: RelayDelegation,
  localPartition: string,
  peerPartition: string,
): ReyBeamPartitionHealth {
  const same = localPartition === peerPartition;
  const relay = partitionHopAllowed(delegation, localPartition, peerPartition);
  let action: ReyBeamPartitionHealth['action'];
  if (same) {
    action = 'DELIVER_LOCAL';
  } else if (relay) {
    action = 'RELAY_IF_DELEGATED';
  } else if (delegation.allowed_partitions.length === 0) {
    action = 'QUEUE_STORE_AND_FORWARD';
  } else {
    action = 'PAUSE_CROSS_PARTITION';
  }
  return Object.freeze({
    local_partition: localPartition,
    peer_partition: peerPartition,
    same_partition: same,
    relay_hop_allowed: relay,
    action,
  });
}