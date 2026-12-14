import {
  REYBEAM_CODEC_ID,
  REYBEAM_DEPLOYMENT_SCOPE,
  REYBEAM_WIRE_SCHEMA_VERSION,
} from './constants.ts';
import { buildWireFrame } from './encode.ts';
import type { ReyBeamUnsignedWireFrame, ReyBeamWireFrame } from './types.ts';

const BASE_CREATED = 1_735_152_000n; // 2024-12-05T00:00:00Z
const BASE_EXPIRES = 1_735_238_400n; // +1 day

export function fixtureTextMessage(overrides: Partial<ReyBeamUnsignedWireFrame> = {}): ReyBeamWireFrame {
  const unsigned: ReyBeamUnsignedWireFrame = {
    schemaVersion: REYBEAM_WIRE_SCHEMA_VERSION,
    codecId: REYBEAM_CODEC_ID,
    deploymentScope: REYBEAM_DEPLOYMENT_SCOPE,
    kind: 'MESSAGE',
    senderRef: 'hin:alice.offline.v0',
    recipientRef: 'hin:bob.offline.v0',
    createdAtUnixSeconds: BASE_CREATED,
    expiresAtUnixSeconds: BASE_EXPIRES,
    parentBeamIdHex: null,
    payload: {
      kind: 'TEXT',
      bodyUtf8: 'coffee tomorrow?',
    },
    ...overrides,
  };
  return buildWireFrame(unsigned);
}

export function fixtureTransferProposal(
  overrides: Partial<ReyBeamUnsignedWireFrame> = {},
): ReyBeamWireFrame {
  const unsigned: ReyBeamUnsignedWireFrame = {
    schemaVersion: REYBEAM_WIRE_SCHEMA_VERSION,
    codecId: REYBEAM_CODEC_ID,
    deploymentScope: REYBEAM_DEPLOYMENT_SCOPE,
    kind: 'TRANSFER_PROPOSAL',
    senderRef: 'hin:alice.offline.v0',
    recipientRef: 'hin:bob.offline.v0',
    createdAtUnixSeconds: BASE_CREATED,
    expiresAtUnixSeconds: BASE_EXPIRES,
    parentBeamIdHex: null,
    payload: {
      kind: 'TRANSFER_PROPOSAL',
      proposalRef: 'reybeam.proposal.sim/transfer-001',
      amountMinor: 1_250n,
      currencyCode: 'USD',
      memoUtf8: 'lunch',
    },
    ...overrides,
  };
  return buildWireFrame(unsigned);
}

export function fixtureThreadReply(parent: ReyBeamWireFrame): ReyBeamWireFrame {
  return buildWireFrame({
    schemaVersion: REYBEAM_WIRE_SCHEMA_VERSION,
    codecId: REYBEAM_CODEC_ID,
    deploymentScope: REYBEAM_DEPLOYMENT_SCOPE,
    kind: 'MESSAGE',
    senderRef: 'hin:bob.offline.v0',
    recipientRef: 'hin:alice.offline.v0',
    createdAtUnixSeconds: BASE_CREATED + 60n,
    expiresAtUnixSeconds: parent.expiresAtUnixSeconds,
    parentBeamIdHex: parent.beamIdHex,
    payload: {
      kind: 'TEXT',
      bodyUtf8: 'sounds good',
    },
  });
}