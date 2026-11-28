import { sha256Hex } from '@solstice/security';
import {
  SFF_PROTOCOL_SCHEMA_VERSION,
  SFF_SIMULATION_CORRIDOR_ID,
  SFF_SIMULATION_NETWORK_ID,
} from '../version.ts';
import { encodeCanonicalValue, protocolRecordToCanonical, type CanonicalValue } from './codec.ts';
import { isSffHashDomain, type SffHashDomain } from './domains.ts';

function lengthPrefixedUtf8(value: string): Buffer {
  const buf = Buffer.from(value, 'utf8');
  if (buf.length > 255) {
    throw new RangeError('domain prefix exceeds 255 bytes');
  }
  return Buffer.concat([Buffer.from([buf.length]), buf]);
}

function schemaVersionBytes(): Buffer {
  const version = Buffer.alloc(4);
  version.writeUInt32BE(SFF_PROTOCOL_SCHEMA_VERSION);
  return version;
}

export function domainSeparatedSffHash(
  domain: SffHashDomain,
  payload: CanonicalValue,
  networkId: string = SFF_SIMULATION_NETWORK_ID,
  corridorId: string = SFF_SIMULATION_CORRIDOR_ID,
): string {
  if (!isSffHashDomain(domain)) {
    throw new TypeError('unknown SFF hash domain');
  }
  const canonicalBytes = encodeCanonicalValue(payload);
  const input = Buffer.concat([
    lengthPrefixedUtf8(domain),
    lengthPrefixedUtf8(networkId),
    lengthPrefixedUtf8(corridorId),
    schemaVersionBytes(),
    canonicalBytes,
  ]);
  return sha256Hex(input);
}

export function objectCommitmentId(
  domain: SffHashDomain,
  protocolRecord: Record<string, unknown>,
  networkId: string = SFF_SIMULATION_NETWORK_ID,
  corridorId: string = SFF_SIMULATION_CORRIDOR_ID,
): string {
  const canonical = protocolRecordToCanonical(protocolRecord);
  return domainSeparatedSffHash(domain, canonical, networkId, corridorId);
}

export function rejectJsonConsensusHash(): never {
  throw new TypeError(
    'SFF protocol commitments require canonical bytes from encodeCanonicalValue; JSON.stringify is not a hash input',
  );
}