import type { TransportWireFrame } from '../transport/frame.ts';
import type {
  ReyBeamBorrowedLinkTransportAdapterMetadata,
  ReyBeamBorrowedLinkTransportPort,
  TransportTransmitOutcome,
} from '../transport/port.ts';
import type { ReyBeamDomain, ReyBeamTransportProfile } from '../ids.ts';
import { asReyBeamTransportProfile } from '../ids.ts';

export type BleTransportSimulatorOptions = Readonly<{
  readonly adapter_id: string;
  readonly domain: ReyBeamDomain;
  readonly profile?: ReyBeamTransportProfile;
  readonly reybeam_participant?: boolean;
  readonly relay_authorized?: boolean;
  readonly deliver_to?: readonly TransportWireFrame[][];
}>;

function createMetadata(
  options: BleTransportSimulatorOptions,
  live_dependency_reachable = false,
): ReyBeamBorrowedLinkTransportAdapterMetadata {
  return Object.freeze({
    adapter_id: options.adapter_id,
    kind: 'SIMULATION',
    profile: options.profile ?? asReyBeamTransportProfile('ble-sim-v0'),
    simulation_only: true,
    live_dependency_reachable,
  });
}

/**
 * Deterministic BLE transport simulator. Queues frames for local receive and optional peer queues.
 */
export function createBleTransportSimulator(
  options: BleTransportSimulatorOptions,
  metadataOverrides?: Pick<ReyBeamBorrowedLinkTransportAdapterMetadata, 'live_dependency_reachable'>,
): ReyBeamBorrowedLinkTransportPort {
  const inbound: TransportWireFrame[] = [];
  const peerQueues = options.deliver_to ?? [];

  return Object.freeze({
    metadata: createMetadata(options, metadataOverrides?.live_dependency_reachable ?? false),
    local_reybeam_participant: options.reybeam_participant ?? true,
    local_relay_authorized: options.relay_authorized ?? true,
    async transmit(frame: TransportWireFrame): Promise<TransportTransmitOutcome> {
      let delivered = 0;
      for (const queue of peerQueues) {
        queue.push(frame);
        delivered += 1;
      }
      return Object.freeze({ ok: true, frames_delivered: delivered });
    },
    async receive(): Promise<TransportWireFrame | null> {
      return inbound.shift() ?? null;
    },
  });
}

/** Creates two BLE simulator ports that deliver transmitted frames to each other's receive queues. */
export function createLinkedBleTransportPair(
  leftOptions: BleTransportSimulatorOptions,
  rightOptions: BleTransportSimulatorOptions,
): Readonly<{ readonly left: ReyBeamBorrowedLinkTransportPort; readonly right: ReyBeamBorrowedLinkTransportPort }> {
  const leftInbound: TransportWireFrame[] = [];
  const rightInbound: TransportWireFrame[] = [];
  const leftCore = createBleTransportSimulator({ ...leftOptions, deliver_to: [rightInbound] });
  const rightCore = createBleTransportSimulator({ ...rightOptions, deliver_to: [leftInbound] });
  const left: ReyBeamBorrowedLinkTransportPort = Object.freeze({
    ...leftCore,
    async receive(): Promise<TransportWireFrame | null> {
      return leftInbound.shift() ?? null;
    },
  });
  const right: ReyBeamBorrowedLinkTransportPort = Object.freeze({
    ...rightCore,
    async receive(): Promise<TransportWireFrame | null> {
      return rightInbound.shift() ?? null;
    },
  });
  return Object.freeze({ left, right });
}