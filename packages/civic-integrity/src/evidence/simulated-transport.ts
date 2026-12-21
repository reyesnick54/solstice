import {
  isLinkLocalOrMetadata,
  isLoopbackHostname,
  isPrivateIpv4,
  isPrivateIpv6,
  parseDestination,
  parseUntrustedJson,
  sanitizeUntrustedText,
} from '@solstice/provider-sdk';

import { readWave4SyntheticBytes, WAVE4_DISPUTED_ABSENCE_SOURCE_ID } from '../sources/fixtures.ts';
import { scanSnapshotForPrivatePersonData } from './personal-data.ts';
import { snapshotContentDigest } from './snapshot.ts';

export type SimulatedFetchResult =
  | {
      readonly ok: true;
      readonly bytes: Buffer;
      readonly snapshotDigest: string;
      readonly quarantined: false;
    }
  | {
      readonly ok: true;
      readonly bytes: Buffer;
      readonly snapshotDigest: string;
      readonly quarantined: true;
      readonly reasonCode: 'PRIVATE_PERSON_PLANT';
    }
  | { readonly ok: false; readonly code: 'HTTP_404' | 'UNSAFE_URL' | 'PAYLOAD_REJECTED' };

export function simulatedCivicSourceFetch(input: {
  readonly sourceId: string;
  readonly url: string;
  readonly fixtureFilename: string;
  readonly absenceProbe?: boolean;
}): SimulatedFetchResult {
  const destination = parseDestination(input.url);
  if (!destination.ok) {
    return { ok: false, code: 'UNSAFE_URL' };
  }
  const host = destination.destination.hostname;
  if (
    isLinkLocalOrMetadata(host) ||
    isLoopbackHostname(host) ||
    isPrivateIpv4(host) ||
    isPrivateIpv6(host)
  ) {
    return { ok: false, code: 'UNSAFE_URL' };
  }
  if (input.absenceProbe && input.sourceId === WAVE4_DISPUTED_ABSENCE_SOURCE_ID) {
    return { ok: false, code: 'HTTP_404' };
  }
  const bytes = readWave4SyntheticBytes(input.fixtureFilename);
  const text = bytes.toString('utf8');
  const sanitized = sanitizeUntrustedText(text);
  const parsed = parseUntrustedJson(JSON.stringify({ body: sanitized.text }));
  if (!parsed.ok) {
    return { ok: false, code: 'PAYLOAD_REJECTED' };
  }
  const scan = scanSnapshotForPrivatePersonData(text);
  const digest = snapshotContentDigest(bytes);
  if (scan.status === 'QUARANTINED') {
    return Object.freeze({
      ok: true,
      bytes,
      snapshotDigest: digest,
      quarantined: true,
      reasonCode: scan.reasonCode,
    });
  }
  return Object.freeze({ ok: true, bytes, snapshotDigest: digest, quarantined: false });
}