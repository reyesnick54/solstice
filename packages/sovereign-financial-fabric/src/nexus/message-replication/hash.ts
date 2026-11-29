import { sha256Hex } from '@solstice/security';

const NEXUS_HASH_DOMAINS = [
  'SFF_NEXUS_ENCRYPTED_MESSAGE_OBJECT_V1',
  'SFF_NEXUS_REPLICATION_ACK_V1',
  'SFF_NEXUS_AVAILABILITY_MANIFEST_V1',
] as const;

export type NexusHashDomain = (typeof NEXUS_HASH_DOMAINS)[number];

function stableEncode(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableEncode(v)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableEncode(record[k])}`).join(',')}}`;
}

export function nexusDomainHash(domain: NexusHashDomain, payload: Record<string, unknown>): string {
  if (!(NEXUS_HASH_DOMAINS as readonly string[]).includes(domain)) {
    throw new TypeError('unknown NEXUS hash domain');
  }
  return sha256Hex(`nexus|${domain}|${stableEncode(payload)}`);
}