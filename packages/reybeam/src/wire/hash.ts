import { sha256Hex } from '@solstice/security';

import { REYBEAM_HASH_DOMAIN, REYBEAM_WIRE_SCHEMA_VERSION } from './constants.ts';
import { encodeCanonicalUnsignedFrame } from './encode.ts';
import type { ReyBeamUnsignedWireFrame } from './types.ts';
import { encodeString } from './codec.ts';

function lengthPrefixedUtf8(domain: string): Buffer {
  const bytes = Buffer.from(domain, 'utf8');
  if (bytes.length > 255) {
    throw new TypeError('hash domain exceeds 255 bytes');
  }
  return Buffer.concat([Buffer.from([bytes.length]), bytes]);
}

/** Domain-separated SHA-256 hex digest for ReyBeam identity binding. */
export function beamIdHexFromCanonicalBytes(deploymentScope: string, canonicalBytes: Uint8Array): string {
  const version = Buffer.alloc(4);
  version.writeUInt32BE(REYBEAM_WIRE_SCHEMA_VERSION);
  const input = Buffer.concat([
    lengthPrefixedUtf8(REYBEAM_HASH_DOMAIN),
    encodeString(deploymentScope),
    version,
    Buffer.from(canonicalBytes),
  ]);
  return sha256Hex(input);
}

export function beamIdHexFromUnsignedFrame(frame: ReyBeamUnsignedWireFrame): string {
  const canonical = encodeCanonicalUnsignedFrame(frame);
  return beamIdHexFromCanonicalBytes(frame.deploymentScope, canonical);
}