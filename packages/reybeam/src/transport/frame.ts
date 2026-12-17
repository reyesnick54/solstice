import type { UtcInstant } from '@solstice/domain';
import { sha256Hex } from '@solstice/security';

import type {
  ReyBeamBundleId,
  ReyBeamDomain,
  ReyBeamEnvelopeDigest,
  ReyBeamObjectId,
  ReyBeamTransportProfile,
} from '../ids.ts';
import type { ReceiptScope } from '../receipt/scope.ts';
import {
  encodeBytes,
  encodeString,
  encodeU32,
  encodeU8,
} from '../wire/codec.ts';

export const REYBEAM_TRANSPORT_FRAME_SCHEMA_VERSION = 1 as const;

export type TransportWireFrame = Readonly<{
  readonly schema_version: typeof REYBEAM_TRANSPORT_FRAME_SCHEMA_VERSION;
  readonly frame_id: string;
  readonly bundle_id: ReyBeamBundleId;
  readonly object_id: ReyBeamObjectId;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly fragment_index: number;
  readonly fragment_total: number;
  readonly hop_remaining: number;
  readonly ingress_domain: ReyBeamDomain;
  readonly egress_domain: ReyBeamDomain;
  readonly relay_node_domain: ReyBeamDomain;
  readonly selected_profile: ReyBeamTransportProfile;
  readonly transport_scope: ReceiptScope;
  readonly observed_at: UtcInstant;
  readonly payload: Uint8Array;
}>;

export type EncodedTransportFrame = Readonly<{
  readonly bytes: Uint8Array;
  readonly frame_id: string;
}>;

function assertFragmentBounds(index: number, total: number): void {
  if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 0 || index >= total) {
    throw new TypeError('invalid fragment index or total');
  }
}

export function encodeTransportWireFrame(frame: TransportWireFrame): EncodedTransportFrame {
  assertFragmentBounds(frame.fragment_index, frame.fragment_total);
  if (frame.hop_remaining < 0) {
    throw new TypeError('hop_remaining cannot be negative');
  }
  const body = Buffer.concat([
    encodeU8(REYBEAM_TRANSPORT_FRAME_SCHEMA_VERSION),
    encodeString(frame.bundle_id),
    encodeString(frame.object_id),
    encodeString(frame.envelope_digest),
    encodeU32(frame.fragment_index),
    encodeU32(frame.fragment_total),
    encodeU32(frame.hop_remaining),
    encodeString(frame.ingress_domain),
    encodeString(frame.egress_domain),
    encodeString(frame.relay_node_domain),
    encodeString(frame.selected_profile),
    encodeString(frame.transport_scope),
    encodeString(frame.observed_at),
    encodeBytes(frame.payload),
  ]);
  const frame_id = sha256Hex(`reybeam/transport-frame/v${REYBEAM_TRANSPORT_FRAME_SCHEMA_VERSION}|${body.toString('hex')}`);
  return Object.freeze({ bytes: Uint8Array.from(body), frame_id });
}

export function decodeTransportWireFrame(bytes: Uint8Array, expected: TransportWireFrame): TransportWireFrame {
  const encoded = encodeTransportWireFrame(expected);
  if (Buffer.from(bytes).compare(Buffer.from(encoded.bytes)) !== 0) {
    throw new TypeError('transport frame bytes do not match canonical encoding');
  }
  return expected;
}

export function framesShareObjectIdentity(left: TransportWireFrame, right: TransportWireFrame): boolean {
  return (
    left.object_id === right.object_id &&
    left.envelope_digest === right.envelope_digest &&
    left.bundle_id === right.bundle_id
  );
}