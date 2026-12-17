import type { UtcInstant } from '@solstice/domain';
import type { Money } from '@solstice/money';

import type { ReyBeamLocalNodeId } from '../durable/relational/records.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import type { ReyBeamWireFrame } from '../wire/types.ts';

export const REYBEAM_MESSAGING_ALERT_KINDS = Object.freeze([
  'MONEY_REQUEST_RECEIVED',
  'MONEY_REQUEST_REFUSED',
  'PAYMENT_ACCEPTED_OFFLINE',
  'SETTLEMENT_COMPLETED',
  'MESSAGE_READ',
] as const);

export type ReyBeamMessagingAlertKind = (typeof REYBEAM_MESSAGING_ALERT_KINDS)[number];

export type ReyBeamMessagingAlert = Readonly<{
  readonly kind: ReyBeamMessagingAlertKind;
  readonly conversation_id: string;
  readonly object_key: string;
  readonly at: UtcInstant;
  readonly local_node_id: ReyBeamLocalNodeId;
}>;

export interface ReyBeamMessagingAlertSink {
  emit(alert: ReyBeamMessagingAlert): void;
  readonly alerts: readonly ReyBeamMessagingAlert[];
}

export function createMessagingAlertSink(): ReyBeamMessagingAlertSink {
  const alerts: ReyBeamMessagingAlert[] = [];
  return Object.freeze({
    emit(alert: ReyBeamMessagingAlert): void {
      alerts.push(Object.freeze({ ...alert }));
    },
    get alerts(): readonly ReyBeamMessagingAlert[] {
      return Object.freeze([...alerts]);
    },
  });
}

export type ReyBeamMoneyRequestTerms = Readonly<{
  readonly amount: Money;
  readonly memo: string;
}>;

/** In-thread money request metadata (not a settlement object). */
export type ReyBeamMoneyRequestMessage = Readonly<{
  readonly conversation_id: string;
  readonly request_id: string;
  readonly requestor_identity_ref: string;
  readonly payer_identity_ref: string;
  readonly terms: ReyBeamMoneyRequestTerms;
  readonly expires_at: UtcInstant;
  readonly wire_frame: ReyBeamWireFrame;
  /** COSE_Encrypt0 ciphertext (base64); relays never decode. */
  readonly sealed_payload_b64: string;
}>;

export type ReyBeamMessagingFlowThreadEntryKind =
  | 'REQUEST_MONEY'
  | 'PAYMENT_ACCEPTANCE'
  | 'SETTLEMENT_RECEIPT';

export type ReyBeamMessagingFlowThreadEntry = Readonly<{
  readonly kind: ReyBeamMessagingFlowThreadEntryKind;
  readonly conversation_id: string;
  readonly object_key: string;
  readonly at: UtcInstant;
}>;

export type ReyBeamMessagingReceiptProgress = Readonly<{
  readonly receipts: readonly ScopedReceipt[];
}>;