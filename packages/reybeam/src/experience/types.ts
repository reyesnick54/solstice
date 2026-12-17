import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamMailboxDirection } from '../messaging/mailbox.ts';
import type { MessagingDeliveryScope } from '../messaging/delivery-state.ts';
import type { ReyBeamMessagingFlowThreadEntryKind } from '../messaging/types.ts';

export const REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION = 'reybeam.experience.read/v1' as const;

/** Device-held offline reserve posture (not a ledger balance). */
export type ReyBeamOfflineReserveWalletView = Readonly<{
  readonly contract_version: typeof REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION;
  readonly identity_ref: string;
  readonly currency: string;
  readonly reserved_minor_units: string;
  readonly spendable_offline_minor_units: string;
  readonly pending_outbound_count: number;
  readonly simulation_only: true;
  readonly live_capability_active: false;
  readonly settles_on_read: false;
}>;

export type ReyBeamMailboxMessageSummaryView = Readonly<{
  readonly direction: ReyBeamMailboxDirection;
  readonly object_id: string;
  readonly conversation_id: string;
  readonly envelope_digest: string;
  readonly stored_at: UtcInstant;
  readonly sealed_payload_hash: string;
}>;

export type ReyBeamMailboxReadView = Readonly<{
  readonly contract_version: typeof REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION;
  readonly identity_ref: string;
  readonly inbound_count: number;
  readonly outbound_count: number;
  readonly messages: readonly ReyBeamMailboxMessageSummaryView[];
}>;

export type ReyBeamThreadSummaryView = Readonly<{
  readonly conversation_id: string;
  readonly message_count: number;
  readonly last_activity_at: UtcInstant | null;
}>;

export type ReyBeamThreadEntryView = Readonly<{
  readonly kind: ReyBeamMessagingFlowThreadEntryKind;
  readonly conversation_id: string;
  readonly object_key: string;
  readonly at: UtcInstant;
}>;

export type ReyBeamThreadReadView = Readonly<{
  readonly contract_version: typeof REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION;
  readonly identity_ref: string;
  readonly conversation_id: string;
  readonly entries: readonly ReyBeamThreadEntryView[];
}>;

export type ReyBeamDeliveryReceiptReadView = Readonly<{
  readonly contract_version: typeof REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION;
  readonly identity_ref: string;
  readonly object_key: string;
  readonly messaging_scope: MessagingDeliveryScope | null;
  readonly delivered_at: UtcInstant | null;
  readonly read_at: UtcInstant | null;
  readonly receipt_count: number;
  readonly receipt_scopes: readonly string[];
  readonly money_settles_on_messaging_path: false;
}>;

export type ReyBeamMoneyRequestInboxItemView = Readonly<{
  readonly request_id: string;
  readonly conversation_id: string;
  readonly requestor_identity_ref: string;
  readonly payer_identity_ref: string;
  readonly amount_minor_units: string;
  readonly currency: string;
  readonly memo: string;
  readonly expires_at: UtcInstant;
  readonly ingress_status: 'ACCEPTED' | 'COMPLETED';
  readonly received_at: UtcInstant;
}>;

export type ReyBeamMoneyRequestInboxView = Readonly<{
  readonly contract_version: typeof REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION;
  readonly identity_ref: string;
  readonly items: readonly ReyBeamMoneyRequestInboxItemView[];
}>;