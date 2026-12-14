import { sha256Hex } from '@solstice/security';
import {
  REYBEAM_AUTHENTICATED_ENVELOPE_SCHEMA_VERSION,
  REYBEAM_ENVELOPE_DIGEST_DOMAIN,
  type ReyBeamAuthenticatedEnvelope,
  type ReyBeamEnvelopeDigestScope,
  type ReyBeamEnvelopeIdentity,
  type ReyBeamObjectKey,
} from './types.ts';

const FORBIDDEN_SELF_DIGEST_KEYS = new Set([
  'envelopeDigest',
  'envelope_digest',
  'digest',
  'envelopeFingerprint',
  'envelope_fingerprint',
]);

export class ReyBeamEnvelopeDigestError extends Error {
  readonly code: 'PAYLOAD_ONLY_DIGEST_FORBIDDEN' | 'SELF_REFERENTIAL_DIGEST_FIELD';

  constructor(code: 'PAYLOAD_ONLY_DIGEST_FORBIDDEN' | 'SELF_REFERENTIAL_DIGEST_FIELD', message: string) {
    super(message);
    this.name = 'ReyBeamEnvelopeDigestError';
    this.code = code;
  }
}

export function deriveReyBeamObjectKey(envelope: ReyBeamAuthenticatedEnvelope): ReyBeamObjectKey {
  assertAuthenticatedEnvelopeShape(envelope);
  return Object.freeze({
    originIdentity: envelope.authentication.originIdentity,
    objectId: envelope.objectId,
  });
}

export function objectKeyEquality(left: ReyBeamObjectKey, right: ReyBeamObjectKey): boolean {
  return left.originIdentity === right.originIdentity && left.objectId === right.objectId;
}

export function canonicalAuthenticatedEnvelopeJson(envelope: ReyBeamAuthenticatedEnvelope): string {
  assertAuthenticatedEnvelopeShape(envelope);
  const material = jsonSafeAuthenticatedEnvelope(envelope);
  assertNoForbiddenDigestKeys(material);
  return stableStringify(material);
}

export function envelopeDigestMaterial(envelope: ReyBeamAuthenticatedEnvelope): string {
  return `${REYBEAM_ENVELOPE_DIGEST_DOMAIN}|${canonicalAuthenticatedEnvelopeJson(envelope)}`;
}

export function computeEnvelopeDigest(
  envelope: ReyBeamAuthenticatedEnvelope,
  scope: ReyBeamEnvelopeDigestScope = 'FULL_AUTHENTICATED_ENVELOPE',
): string {
  if (scope === 'PAYLOAD_ONLY') {
    throw new ReyBeamEnvelopeDigestError(
      'PAYLOAD_ONLY_DIGEST_FORBIDDEN',
      'payload-only digest is not a binding for deduplication; hash the complete authenticated envelope',
    );
  }
  return sha256Hex(envelopeDigestMaterial(envelope));
}

export function deriveEnvelopeIdentity(envelope: ReyBeamAuthenticatedEnvelope): ReyBeamEnvelopeIdentity {
  const objectKey = deriveReyBeamObjectKey(envelope);
  const envelopeDigest = computeEnvelopeDigest(envelope);
  assertDigestNotSelfReferential(envelopeDigestMaterial(envelope), envelopeDigest);
  return Object.freeze({
    objectKey,
    envelopeDigest,
  });
}

export function detectEnvelopeDigestConflict(
  left: ReyBeamAuthenticatedEnvelope,
  right: ReyBeamAuthenticatedEnvelope,
): boolean {
  const leftKey = deriveReyBeamObjectKey(left);
  const rightKey = deriveReyBeamObjectKey(right);
  if (!objectKeyEquality(leftKey, rightKey)) {
    return false;
  }
  return computeEnvelopeDigest(left) !== computeEnvelopeDigest(right);
}

function assertAuthenticatedEnvelopeShape(envelope: ReyBeamAuthenticatedEnvelope): void {
  if (envelope.schemaVersion !== REYBEAM_AUTHENTICATED_ENVELOPE_SCHEMA_VERSION) {
    throw new TypeError(`unsupported ReyBeam authenticated envelope schema: ${String(envelope.schemaVersion)}`);
  }
  scanForForbiddenDigestKeys(envelope, 'envelope');
}

function jsonSafeAuthenticatedEnvelope(envelope: ReyBeamAuthenticatedEnvelope): Record<string, unknown> {
  return {
    authentication: {
      originIdentity: envelope.authentication.originIdentity,
      proof: envelope.authentication.proof,
      proofType: envelope.authentication.proofType,
    },
    objectId: envelope.objectId,
    payload: jsonSafeValue(envelope.payload),
    schemaVersion: envelope.schemaVersion,
  };
}

function assertNoForbiddenDigestKeys(value: unknown, path = 'envelope'): void {
  scanForForbiddenDigestKeys(value, path);
}

function scanForForbiddenDigestKeys(value: unknown, path: string): void {
  if (value === null || typeof value !== 'object') {
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => scanForForbiddenDigestKeys(entry, `${path}[${index}]`));
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_SELF_DIGEST_KEYS.has(key)) {
      throw new ReyBeamEnvelopeDigestError(
        'SELF_REFERENTIAL_DIGEST_FIELD',
        `forbidden self-referential digest field ${path}.${key}`,
      );
    }
    scanForForbiddenDigestKeys(child, `${path}.${key}`);
  }
}

function assertDigestNotSelfReferential(material: string, digest: string): void {
  if (material.includes(digest)) {
    throw new ReyBeamEnvelopeDigestError(
      'SELF_REFERENTIAL_DIGEST_FIELD',
      'envelope digest material must not embed its own digest',
    );
  }
}

function jsonSafeValue(value: unknown): unknown {
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => jsonSafeValue(entry));
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    out[key] = jsonSafeValue((value as Record<string, unknown>)[key]);
  }
  return out;
}

function stableStringify(value: unknown): string {
  if (typeof value === 'bigint') {
    return JSON.stringify(value.toString());
  }
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}