import type { UtcInstant } from '@solstice/domain';

import {
  REYBEAM_CODEC_ID,
  REYBEAM_DEPLOYMENT_SCOPE,
  REYBEAM_WIRE_SCHEMA_VERSION,
} from '../wire/constants.ts';
import { buildWireFrame } from '../wire/index.ts';
import type { ReyBeamUnsignedWireFrame, ReyBeamWireFrame } from '../wire/types.ts';
import type { ReyBeamMoneyRequestMessage, ReyBeamMoneyRequestTerms } from './types.ts';
import { sealMessagingPayloadB64 } from './sealed-payload.ts';

export const REYBEAM_MONEY_REQUEST_WIRE_NOTE =
  'money-request is a message, never a settlement' as const;

export type BuildMoneyRequestInput = Readonly<{
  readonly conversation_id: string;
  readonly request_id: string;
  readonly requestor_identity_ref: string;
  readonly payer_identity_ref: string;
  readonly terms: ReyBeamMoneyRequestTerms;
  readonly created_at: UtcInstant;
  readonly expires_at: UtcInstant;
  readonly sealing_secret: string;
}>;

function moneyRequestPlaintext(input: BuildMoneyRequestInput): string {
  return JSON.stringify({
    reybeam: 'request_money',
    note: REYBEAM_MONEY_REQUEST_WIRE_NOTE,
    conversation_id: input.conversation_id,
    request_id: input.request_id,
    requestor: input.requestor_identity_ref,
    payer: input.payer_identity_ref,
    amount_minor: input.terms.amount.minorUnits.toString(),
    currency: input.terms.amount.currency,
    memo: input.terms.memo,
  });
}

/**
 * Builds a canonical MESSAGE wire frame and sealed ciphertext for a money request.
 * No ledger, Kernel, or Execution Authority involvement.
 */
function utcInstantUnixSeconds(instant: UtcInstant): bigint {
  const millis = Date.parse(instant);
  if (!Number.isFinite(millis)) {
    throw new TypeError('invalid utc instant for wire encoding');
  }
  return BigInt(millis) / 1000n;
}

export function buildMoneyRequestMessage(input: BuildMoneyRequestInput): ReyBeamMoneyRequestMessage {
  const created = utcInstantUnixSeconds(input.created_at);
  const expires = utcInstantUnixSeconds(input.expires_at);
  const wire_unsigned: ReyBeamUnsignedWireFrame = Object.freeze({
    schemaVersion: REYBEAM_WIRE_SCHEMA_VERSION,
    codecId: REYBEAM_CODEC_ID,
    deploymentScope: REYBEAM_DEPLOYMENT_SCOPE,
    kind: 'MESSAGE',
    senderRef: input.requestor_identity_ref,
    recipientRef: input.payer_identity_ref,
    createdAtUnixSeconds: created,
    expiresAtUnixSeconds: expires,
    parentBeamIdHex: null,
    payload: Object.freeze({
      kind: 'TEXT',
      bodyUtf8: `reybeam:request_money:${input.request_id}`,
    }),
  });
  const wire_frame: ReyBeamWireFrame = buildWireFrame(wire_unsigned);
  const sealed_payload_b64 = sealMessagingPayloadB64(input.sealing_secret, moneyRequestPlaintext(input));
  return Object.freeze({
    conversation_id: input.conversation_id,
    request_id: input.request_id,
    requestor_identity_ref: input.requestor_identity_ref,
    payer_identity_ref: input.payer_identity_ref,
    terms: input.terms,
    expires_at: input.expires_at,
    wire_frame,
    sealed_payload_b64,
  });
}