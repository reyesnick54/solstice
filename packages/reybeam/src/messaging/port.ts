import type { Money } from '@solstice/money';

import type { ReyBeamEnvelopeDigest } from '../ids.ts';
import type { ReyBeamObservedContentKind } from './content-exposure.ts';
import type { ReyBeamMessageDeliveryState } from './delivery-read.ts';
import type { ReyBeamSovereignCellId } from './sovereign-cell.ts';

export type ReyBeamMessagingAdapterKind = 'SIMULATION';

export type ReyBeamMessagingAdapterMetadata = Readonly<{
  readonly adapter_id: string;
  readonly kind: ReyBeamMessagingAdapterKind;
  readonly simulation_only: true;
  readonly live_push_provider_reachable: boolean;
  readonly live_network_reachable: boolean;
}>;

export type ReyBeamMessagingKind = 'text' | 'money_request';

export type ReyBeamMessagingOutbound = Readonly<{
  readonly message_id: string;
  readonly sender_ref: string;
  readonly recipient_ref: string;
  readonly kind: ReyBeamMessagingKind;
  readonly plaintext_body: Uint8Array;
  readonly requested_amount?: Money;
}>;

export type ReyBeamMessagingInboundRecord = Readonly<{
  readonly message_id: string;
  readonly sender_ref: string;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly content_ciphertext: Uint8Array;
  readonly kind: ReyBeamMessagingKind;
  readonly delivery: ReyBeamMessageDeliveryState;
}>;

export type ReyBeamMessagingDeliverOutcome =
  | Readonly<{ readonly ok: true; readonly record: ReyBeamMessagingInboundRecord }>
  | Readonly<{
      readonly ok: false;
      readonly code: 'UNAPPROVED_SENDER' | 'RESIDENCY_REJECTED' | 'NOT_E2E_ENCRYPTED';
    }>;

export type ReyBeamMessagingPort = Readonly<{
  readonly metadata: ReyBeamMessagingAdapterMetadata;
  readonly recipient_home_cell: ReyBeamSovereignCellId;
  readonly processing_cell: ReyBeamSovereignCellId;
  send(outbound: ReyBeamMessagingOutbound): Promise<ReyBeamMessagingDeliverOutcome>;
  markRead(messageId: string, observedAt: string): Promise<ReyBeamMessageDeliveryState | null>;
  getRecord(messageId: string): ReyBeamMessagingInboundRecord | undefined;
  observedRelayContent(): readonly ReyBeamObservedContentKind[];
  observedGlobalPlaneContent(): readonly ReyBeamObservedContentKind[];
}>;