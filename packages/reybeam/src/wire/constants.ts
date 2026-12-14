/** ReyBeam Wave 0 wire format identifiers (simulation scope only). */

export const REYBEAM_WIRE_SCHEMA_VERSION = 1 as const;

export const REYBEAM_CODEC_ID = 'reybeam.canonical.v1' as const;

/** Offline deployment scope for Wave 0 golden vectors. Not a live network id. */
export const REYBEAM_DEPLOYMENT_SCOPE = 'reybeam.sim.v0' as const;

export const REYBEAM_HASH_DOMAIN = 'REYBEAM_FRAME_V1' as const;

export const REYBEAM_FRAME_KIND_TAG = {
  MESSAGE: 0,
  TRANSFER_PROPOSAL: 1,
} as const;

export const REYBEAM_PAYLOAD_KIND_TAG = {
  TEXT: 0,
  TRANSFER_PROPOSAL: 1,
} as const;

export type ReyBeamRejectionCode =
  | 'BEAM_ID_MISMATCH'
  | 'CONFLICTING_BEAM_ID'
  | 'CHILD_EXPIRES_AFTER_PARENT'
  | 'UNKNOWN_PARENT_BEAM_ID'
  | 'MALFORMED_CANONICAL';