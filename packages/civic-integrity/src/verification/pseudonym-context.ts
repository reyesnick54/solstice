import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';

export const SKYREY_TRACK_RECORD_SCOPE_VERSION = 1 as const;

export function civicBbsPseudonymWireId(pseudonymOctets: Uint8Array): string {
  return Buffer.from(pseudonymOctets).toString('hex');
}

export function epochVerifierContextBytes(epochId: string): Buffer {
  return Buffer.from(civicDomainDigest('sunrey/civic/epoch_context/v1', encodeString(epochId)), 'hex');
}

export function trackRecordVerifierContextBytes(
  scopeVersion: number = SKYREY_TRACK_RECORD_SCOPE_VERSION,
): Buffer {
  return Buffer.from(
    civicDomainDigest('sunrey/civic/track_record_context/v1', encodeString(String(scopeVersion))),
    'hex',
  );
}