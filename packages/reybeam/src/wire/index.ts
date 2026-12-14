export {
  REYBEAM_CODEC_ID,
  REYBEAM_DEPLOYMENT_SCOPE,
  REYBEAM_HASH_DOMAIN,
  REYBEAM_WIRE_SCHEMA_VERSION,
} from './constants.ts';
export type { ReyBeamRejectionCode } from './constants.ts';

export type {
  ReyBeamFrameKind,
  ReyBeamPayload,
  ReyBeamTextPayload,
  ReyBeamTransferProposalPayload,
  ReyBeamUnsignedWireFrame,
  ReyBeamWireFrame,
} from './types.ts';

export {
  attachBeamId,
  buildWireFrame,
  encodeCanonicalFrame,
  encodeCanonicalUnsignedFrame,
  rebuildBeamId,
} from './encode.ts';

export { beamIdHexFromCanonicalBytes, beamIdHexFromUnsignedFrame } from './hash.ts';

export {
  createSeenIdRegistry,
  effectiveExpiryUnixSeconds,
  propagateExpiryFromParent,
  stripBeamId,
  validateBeamIdBinding,
  validateParentExpiry,
} from './validate.ts';
export type { ReyBeamSeenIdRegistry, ReyBeamValidationResult } from './validate.ts';