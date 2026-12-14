import type {
  REYBEAM_CODEC_ID,
  REYBEAM_DEPLOYMENT_SCOPE,
  REYBEAM_WIRE_SCHEMA_VERSION,
} from './constants.ts';

export type ReyBeamFrameKind = 'MESSAGE' | 'TRANSFER_PROPOSAL';

export type ReyBeamTextPayload = {
  readonly kind: 'TEXT';
  readonly bodyUtf8: string;
};

export type ReyBeamTransferProposalPayload = {
  readonly kind: 'TRANSFER_PROPOSAL';
  readonly proposalRef: string;
  readonly amountMinor: bigint;
  readonly currencyCode: string;
  readonly memoUtf8: string;
};

export type ReyBeamPayload = ReyBeamTextPayload | ReyBeamTransferProposalPayload;

/** Canonical ReyBeam offline frame. `beamIdHex` must bind to unsigned canonical bytes. */
export type ReyBeamWireFrame = {
  readonly schemaVersion: typeof REYBEAM_WIRE_SCHEMA_VERSION;
  readonly codecId: typeof REYBEAM_CODEC_ID;
  readonly deploymentScope: typeof REYBEAM_DEPLOYMENT_SCOPE;
  readonly kind: ReyBeamFrameKind;
  readonly senderRef: string;
  readonly recipientRef: string;
  readonly createdAtUnixSeconds: bigint;
  readonly expiresAtUnixSeconds: bigint;
  readonly parentBeamIdHex: string | null;
  readonly payload: ReyBeamPayload;
  readonly beamIdHex: string;
};

/** Unsigned frame material used for hashing and canonical encoding (excludes `beamIdHex`). */
export type ReyBeamUnsignedWireFrame = Omit<ReyBeamWireFrame, 'beamIdHex'>;