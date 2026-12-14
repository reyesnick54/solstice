import { assertSafeMinorUnits } from '@solstice/money';

import {
  REYBEAM_CODEC_ID,
  REYBEAM_DEPLOYMENT_SCOPE,
  REYBEAM_FRAME_KIND_TAG,
  REYBEAM_PAYLOAD_KIND_TAG,
  REYBEAM_WIRE_SCHEMA_VERSION,
} from './constants.ts';
import {
  encodeOptionalFixedHashHex,
  encodeString,
  encodeU32,
  encodeU64,
  encodeU8,
} from './codec.ts';
import type { ReyBeamPayload, ReyBeamUnsignedWireFrame, ReyBeamWireFrame } from './types.ts';
import { beamIdHexFromCanonicalBytes, beamIdHexFromUnsignedFrame } from './hash.ts';

function frameKindTag(kind: ReyBeamUnsignedWireFrame['kind']): number {
  if (kind === 'MESSAGE') {
    return REYBEAM_FRAME_KIND_TAG.MESSAGE;
  }
  return REYBEAM_FRAME_KIND_TAG.TRANSFER_PROPOSAL;
}

function encodePayload(payload: ReyBeamPayload): Buffer {
  if (payload.kind === 'TEXT') {
    return Buffer.concat([encodeU8(REYBEAM_PAYLOAD_KIND_TAG.TEXT), encodeString(payload.bodyUtf8)]);
  }
  assertSafeMinorUnits(payload.amountMinor, 'transfer proposal amount');
  return Buffer.concat([
    encodeU8(REYBEAM_PAYLOAD_KIND_TAG.TRANSFER_PROPOSAL),
    encodeString(payload.proposalRef),
    encodeU64(payload.amountMinor),
    encodeString(payload.currencyCode),
    encodeString(payload.memoUtf8),
  ]);
}

function assertWave0Header(frame: ReyBeamUnsignedWireFrame): void {
  if (frame.schemaVersion !== REYBEAM_WIRE_SCHEMA_VERSION) {
    throw new TypeError('unsupported ReyBeam wire schema version');
  }
  if (frame.codecId !== REYBEAM_CODEC_ID) {
    throw new TypeError('unsupported ReyBeam codec id');
  }
  if (frame.deploymentScope !== REYBEAM_DEPLOYMENT_SCOPE) {
    throw new TypeError('unsupported ReyBeam deployment scope');
  }
  if (frame.kind === 'MESSAGE' && frame.payload.kind !== 'TEXT') {
    throw new TypeError('MESSAGE kind requires TEXT payload');
  }
  if (frame.kind === 'TRANSFER_PROPOSAL' && frame.payload.kind !== 'TRANSFER_PROPOSAL') {
    throw new TypeError('TRANSFER_PROPOSAL kind requires TRANSFER_PROPOSAL payload');
  }
}

/** Canonical unsigned bytes hashed into `beamIdHex`. */
export function encodeCanonicalUnsignedFrame(frame: ReyBeamUnsignedWireFrame): Uint8Array {
  assertWave0Header(frame);
  const bytes = Buffer.concat([
    encodeU32(frame.schemaVersion),
    encodeString(frame.codecId),
    encodeString(frame.deploymentScope),
    encodeU8(frameKindTag(frame.kind)),
    encodeString(frame.senderRef),
    encodeString(frame.recipientRef),
    encodeU64(frame.createdAtUnixSeconds),
    encodeU64(frame.expiresAtUnixSeconds),
    encodeOptionalFixedHashHex(frame.parentBeamIdHex),
    encodePayload(frame.payload),
  ]);
  return new Uint8Array(bytes);
}

export function attachBeamId(frame: ReyBeamUnsignedWireFrame): ReyBeamWireFrame {
  const beamIdHex = beamIdHexFromUnsignedFrame(frame);
  return Object.freeze({ ...frame, beamIdHex });
}

export function encodeCanonicalFrame(frame: ReyBeamWireFrame): Uint8Array {
  const { beamIdHex: _ignored, ...unsigned } = frame;
  return encodeCanonicalUnsignedFrame(unsigned);
}

export function buildWireFrame(unsigned: ReyBeamUnsignedWireFrame): ReyBeamWireFrame {
  return attachBeamId(unsigned);
}

export function rebuildBeamId(frame: ReyBeamWireFrame): ReyBeamWireFrame {
  const expected = beamIdHexFromCanonicalBytes(frame.deploymentScope, encodeCanonicalFrame(frame));
  if (expected === frame.beamIdHex) {
    return frame;
  }
  return Object.freeze({ ...frame, beamIdHex: expected });
}