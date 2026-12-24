/**
 * Fixed response-size buckets so assignment/ballot payloads do not leak via TLS length (P9.5).
 */

export const CIVIC_WAVE9_RESPONSE_PAD_BUCKETS = Object.freeze([2048, 4096, 8192, 16384] as const);

export function padCivicWave9JsonBody(serializedJson: string, buckets: readonly number[] = CIVIC_WAVE9_RESPONSE_PAD_BUCKETS): string {
  const baseBytes = Buffer.byteLength(serializedJson, 'utf8');
  const target = buckets.find((b) => b >= baseBytes) ?? buckets[buckets.length - 1]!;
  if (target <= baseBytes) {
    return serializedJson;
  }
  const parsed = JSON.parse(serializedJson) as Record<string, unknown>;
  // Excluded from envelopeDigest; declared as the optional `padding` property in cip-envelope-v1.schema.json.
  const padField = 'padding';
  let pad = '';
  while (Buffer.byteLength(JSON.stringify({ ...parsed, [padField]: pad }), 'utf8') < target) {
    pad += '0';
  }
  while (Buffer.byteLength(JSON.stringify({ ...parsed, [padField]: pad }), 'utf8') > target && pad.length > 0) {
    pad = pad.slice(0, -1);
  }
  return JSON.stringify({ ...parsed, [padField]: pad });
}