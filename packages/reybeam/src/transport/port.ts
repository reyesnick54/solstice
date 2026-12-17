import type { TransportWireFrame } from './frame.ts';
import type { ReyBeamTransportProfile } from '../ids.ts';

export type ReyBeamBorrowedLinkTransportAdapterKind = 'SIMULATION';

export type ReyBeamBorrowedLinkTransportAdapterMetadata = Readonly<{
  readonly adapter_id: string;
  readonly kind: ReyBeamBorrowedLinkTransportAdapterKind;
  readonly profile: ReyBeamTransportProfile;
  /** Must remain true for CI-qualified adapters. */
  readonly simulation_only: true;
  /** Release gate fails when true. */
  readonly live_dependency_reachable: boolean;
}>;

export type TransportTransmitOutcome =
  | Readonly<{ readonly ok: true; readonly frames_delivered: number }>
  | Readonly<{ readonly ok: false; readonly code: string; readonly detail?: string }>;

/**
 * Domain port for ReyBeam transport adapters. Adapters move frames only; they never settle value.
 */
export type ReyBeamBorrowedLinkTransportPort = Readonly<{
  readonly metadata: ReyBeamBorrowedLinkTransportAdapterMetadata;
  transmit(frame: TransportWireFrame): Promise<TransportTransmitOutcome>;
  receive(): Promise<TransportWireFrame | null>;
  /** Declares participating ReyBeam node authorization for relay policy checks. */
  readonly local_reybeam_participant: boolean;
  readonly local_relay_authorized: boolean;
}>;