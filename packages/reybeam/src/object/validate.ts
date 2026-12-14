import { asUtcInstant, isUtcInstant } from '@solstice/domain';

import {
  REYBEAM_APPLICATION_OBJECT_TYPE,
  REYBEAM_APPLICATION_OBJECT_VERSION,
  type ReyBeamApplicationObject,
  type ReyBeamApplicationObjectWire,
  type ReyBeamAuthorizedServiceClass,
  type ReyBeamTimeQuality,
} from './reybeam-object.ts';

export const REYBEAM_APPLICATION_CRITICAL_FIELDS = Object.freeze(
  new Set<string>([
    'version',
    'object_type',
    'object_id',
    'origin_identity',
    'recipient_binding',
    'mailbox_or_service',
    'conversation_id',
    'transaction_id',
    'parent_object_id',
    'created_time',
    'time_quality',
    'original_lifetime',
    'content_length',
    'sealed_payload_hash',
    'sealed_payload',
    'authorized_service_class',
    'admission_capability',
    'protection_profile',
    'application_authentication',
  ]),
);

const OPTIONAL_CRITICAL_FIELDS = new Set<string>(['transaction_id', 'parent_object_id']);

const TIME_QUALITIES = new Set<ReyBeamTimeQuality>(['UTC_SYNCHRONIZED', 'DEVICE_CLOCK', 'ESTIMATED']);

const SERVICE_CLASSES = new Set<ReyBeamAuthorizedServiceClass>([
  'OFFLINE_MESSAGING',
  'OFFLINE_MESSAGING_WITH_TRANSFER_INTENT',
  'RELAY_STORAGE_ONLY',
]);

const BINDING_KINDS = new Set(['MAILBOX', 'SERVICE', 'CONVERSATION']);

const AUTH_SCHEMES = new Set(['DEVICE_SIGNATURE', 'HMAC_DIGEST', 'UNAUTHENTICATED']);

const ENCRYPTION_MODES = new Set(['SEALED_OPAQUE', 'NONE']);

const ADMISSION_STATUSES = new Set(['LICENSE_REQUIRED', 'INACTIVE']);

/** Maximum sealed payload bytes accepted in Wave 0 parsers (DoS guard). */
export const REYBEAM_MAX_SEALED_PAYLOAD_BYTES = 16 * 1024 * 1024;

export type ReyBeamObjectValidationCode =
  | 'NOT_OBJECT'
  | 'UNKNOWN_CRITICAL_FIELD'
  | 'MISSING_REQUIRED_FIELD'
  | 'UNSUPPORTED_VERSION'
  | 'UNSUPPORTED_OBJECT_TYPE'
  | 'INVALID_FIELD_TYPE'
  | 'CONTENT_LENGTH_MISMATCH'
  | 'CONTENT_LENGTH_OUT_OF_RANGE'
  | 'INVALID_SEALED_PAYLOAD_ENCODING'
  | 'INVALID_TIMESTAMP';

export type ReyBeamObjectParseFailure = {
  readonly ok: false;
  readonly code: ReyBeamObjectValidationCode;
  readonly detail: string;
};

export type ReyBeamObjectParseSuccess = {
  readonly ok: true;
  readonly object: ReyBeamApplicationObject;
};

export type ReyBeamObjectParseResult = ReyBeamObjectParseSuccess | ReyBeamObjectParseFailure;

function failure(code: ReyBeamObjectValidationCode, detail: string): ReyBeamObjectParseFailure {
  return Object.freeze({ ok: false, code, detail });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNonEmptyString(value: unknown, field: string): string | ReyBeamObjectParseFailure {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return failure('INVALID_FIELD_TYPE', `${field} must be a non-empty string`);
  }
  return value;
}

function readNullableString(value: unknown, field: string): string | null | ReyBeamObjectParseFailure {
  if (value === null) {
    return null;
  }
  return readNonEmptyString(value, field);
}

function readNonNegativeInteger(value: unknown, field: string): number | ReyBeamObjectParseFailure {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    return failure('INVALID_FIELD_TYPE', `${field} must be a non-negative integer`);
  }
  return value;
}

/**
 * Compute decoded byte length for standard base64 without allocating the decoded buffer.
 */
export function base64DecodedByteLength(encoded: string): number | null {
  if (encoded.length === 0) {
    return 0;
  }
  if (encoded.length % 4 !== 0) {
    return null;
  }
  let padding = 0;
  if (encoded.endsWith('==')) {
    padding = 2;
  } else if (encoded.endsWith('=')) {
    padding = 1;
  }
  for (let i = 0; i < encoded.length; i += 1) {
    const char = encoded[i]!;
    if (char === '=') {
      continue;
    }
    if (!/[A-Za-z0-9+/]/.test(char)) {
      return null;
    }
  }
  return (encoded.length * 3) / 4 - padding;
}

function sealedPayloadByteLength(sealedPayload: string): number | null {
  const fromBase64 = base64DecodedByteLength(sealedPayload);
  if (fromBase64 !== null) {
    return fromBase64;
  }
  if (!/^[\x00-\xff]*$/.test(sealedPayload)) {
    return null;
  }
  return sealedPayload.length;
}

export function assertNoUnknownCriticalFields(record: Record<string, unknown>): ReyBeamObjectParseFailure | null {
  for (const key of Object.keys(record)) {
    if (!REYBEAM_APPLICATION_CRITICAL_FIELDS.has(key)) {
      return failure('UNKNOWN_CRITICAL_FIELD', `unsupported critical field ${key}`);
    }
  }
  return null;
}

export function parseReyBeamApplicationObject(input: unknown): ReyBeamObjectParseResult {
  if (!isPlainObject(input)) {
    return failure('NOT_OBJECT', 'input must be a plain object');
  }

  const unknownField = assertNoUnknownCriticalFields(input);
  if (unknownField) {
    return unknownField;
  }

  for (const key of REYBEAM_APPLICATION_CRITICAL_FIELDS) {
    if (!OPTIONAL_CRITICAL_FIELDS.has(key) && !(key in input)) {
      return failure('MISSING_REQUIRED_FIELD', `missing required field ${key}`);
    }
  }

  const version = input.version;
  if (version !== REYBEAM_APPLICATION_OBJECT_VERSION) {
    return failure('UNSUPPORTED_VERSION', `version must be ${REYBEAM_APPLICATION_OBJECT_VERSION}`);
  }

  const objectType = readNonEmptyString(input.object_type, 'object_type');
  if (typeof objectType !== 'string') {
    return objectType;
  }
  if (objectType !== REYBEAM_APPLICATION_OBJECT_TYPE) {
    return failure('UNSUPPORTED_OBJECT_TYPE', `object_type must be ${REYBEAM_APPLICATION_OBJECT_TYPE}`);
  }

  const objectId = readNonEmptyString(input.object_id, 'object_id');
  if (typeof objectId !== 'string') {
    return objectId;
  }

  const conversationId = readNonEmptyString(input.conversation_id, 'conversation_id');
  if (typeof conversationId !== 'string') {
    return conversationId;
  }

  const createdTimeRaw = readNonEmptyString(input.created_time, 'created_time');
  if (typeof createdTimeRaw !== 'string') {
    return createdTimeRaw;
  }
  if (!isUtcInstant(createdTimeRaw)) {
    return failure('INVALID_TIMESTAMP', 'created_time must be a UTC instant');
  }
  const createdTime = asUtcInstant(createdTimeRaw);

  const timeQuality = input.time_quality;
  if (typeof timeQuality !== 'string' || !TIME_QUALITIES.has(timeQuality as ReyBeamTimeQuality)) {
    return failure('INVALID_FIELD_TYPE', 'time_quality is invalid');
  }

  const contentLength = readNonNegativeInteger(input.content_length, 'content_length');
  if (typeof contentLength !== 'number') {
    return contentLength;
  }
  if (contentLength > REYBEAM_MAX_SEALED_PAYLOAD_BYTES) {
    return failure('CONTENT_LENGTH_OUT_OF_RANGE', 'content_length exceeds maximum');
  }

  const sealedPayload = readNonEmptyString(input.sealed_payload, 'sealed_payload');
  if (typeof sealedPayload !== 'string') {
    return sealedPayload;
  }

  const payloadBytes = sealedPayloadByteLength(sealedPayload);
  if (payloadBytes === null) {
    return failure('INVALID_SEALED_PAYLOAD_ENCODING', 'sealed_payload must be base64 or opaque bytes');
  }
  if (payloadBytes !== contentLength) {
    return failure(
      'CONTENT_LENGTH_MISMATCH',
      `content_length ${contentLength} does not match sealed_payload byte length ${payloadBytes}`,
    );
  }

  const sealedPayloadHash = readNonEmptyString(input.sealed_payload_hash, 'sealed_payload_hash');
  if (typeof sealedPayloadHash !== 'string') {
    return sealedPayloadHash;
  }

  if (!isPlainObject(input.origin_identity)) {
    return failure('INVALID_FIELD_TYPE', 'origin_identity must be an object');
  }
  const identityRef = readNonEmptyString(input.origin_identity.identity_ref, 'origin_identity.identity_ref');
  if (typeof identityRef !== 'string') {
    return identityRef;
  }
  const deviceRef = readNullableString(input.origin_identity.device_ref, 'origin_identity.device_ref');
  if (typeof deviceRef !== 'string' && deviceRef !== null) {
    return deviceRef;
  }

  if (!isPlainObject(input.recipient_binding)) {
    return failure('INVALID_FIELD_TYPE', 'recipient_binding must be an object');
  }
  const bindingKind = input.recipient_binding.binding_kind;
  if (typeof bindingKind !== 'string' || !BINDING_KINDS.has(bindingKind)) {
    return failure('INVALID_FIELD_TYPE', 'recipient_binding.binding_kind is invalid');
  }
  const targetRef = readNonEmptyString(input.recipient_binding.target_ref, 'recipient_binding.target_ref');
  if (typeof targetRef !== 'string') {
    return targetRef;
  }

  if (!isPlainObject(input.mailbox_or_service)) {
    return failure('INVALID_FIELD_TYPE', 'mailbox_or_service must be an object');
  }
  const serviceRef = readNonEmptyString(input.mailbox_or_service.service_ref, 'mailbox_or_service.service_ref');
  if (typeof serviceRef !== 'string') {
    return serviceRef;
  }
  const mailboxRef = readNullableString(input.mailbox_or_service.mailbox_ref, 'mailbox_or_service.mailbox_ref');
  if (typeof mailboxRef !== 'string' && mailboxRef !== null) {
    return mailboxRef;
  }

  if (!isPlainObject(input.original_lifetime)) {
    return failure('INVALID_FIELD_TYPE', 'original_lifetime must be an object');
  }
  const ttlSecondsRaw = input.original_lifetime.ttl_seconds;
  if (ttlSecondsRaw !== null && (typeof ttlSecondsRaw !== 'number' || !Number.isInteger(ttlSecondsRaw) || ttlSecondsRaw < 0)) {
    return failure('INVALID_FIELD_TYPE', 'original_lifetime.ttl_seconds must be null or a non-negative integer');
  }
  const expiresAtRaw = input.original_lifetime.expires_at;
  let expiresAt: ReturnType<typeof asUtcInstant> | null = null;
  if (expiresAtRaw !== null) {
    if (typeof expiresAtRaw !== 'string' || !isUtcInstant(expiresAtRaw)) {
      return failure('INVALID_TIMESTAMP', 'original_lifetime.expires_at must be null or a UTC instant');
    }
    expiresAt = asUtcInstant(expiresAtRaw);
  }

  const authorizedServiceClass = input.authorized_service_class;
  if (typeof authorizedServiceClass !== 'string' || !SERVICE_CLASSES.has(authorizedServiceClass as ReyBeamAuthorizedServiceClass)) {
    return failure('INVALID_FIELD_TYPE', 'authorized_service_class is invalid');
  }

  if (!isPlainObject(input.admission_capability)) {
    return failure('INVALID_FIELD_TYPE', 'admission_capability must be an object');
  }
  const capabilityId = readNonEmptyString(input.admission_capability.capability_id, 'admission_capability.capability_id');
  if (typeof capabilityId !== 'string') {
    return capabilityId;
  }
  const admissionStatus = input.admission_capability.status;
  if (typeof admissionStatus !== 'string' || !ADMISSION_STATUSES.has(admissionStatus)) {
    return failure('INVALID_FIELD_TYPE', 'admission_capability.status is invalid');
  }

  if (!isPlainObject(input.protection_profile)) {
    return failure('INVALID_FIELD_TYPE', 'protection_profile must be an object');
  }
  const profileId = readNonEmptyString(input.protection_profile.profile_id, 'protection_profile.profile_id');
  if (typeof profileId !== 'string') {
    return profileId;
  }
  const contentEncryption = input.protection_profile.content_encryption;
  if (typeof contentEncryption !== 'string' || !ENCRYPTION_MODES.has(contentEncryption)) {
    return failure('INVALID_FIELD_TYPE', 'protection_profile.content_encryption is invalid');
  }

  if (!isPlainObject(input.application_authentication)) {
    return failure('INVALID_FIELD_TYPE', 'application_authentication must be an object');
  }
  const scheme = input.application_authentication.scheme;
  if (typeof scheme !== 'string' || !AUTH_SCHEMES.has(scheme)) {
    return failure('INVALID_FIELD_TYPE', 'application_authentication.scheme is invalid');
  }
  const verifierRef = readNonEmptyString(
    input.application_authentication.verifier_ref,
    'application_authentication.verifier_ref',
  );
  if (typeof verifierRef !== 'string') {
    return verifierRef;
  }
  const digestAlgorithm = readNonEmptyString(
    input.application_authentication.digest_algorithm,
    'application_authentication.digest_algorithm',
  );
  if (typeof digestAlgorithm !== 'string') {
    return digestAlgorithm;
  }
  const authenticationDigest = readNonEmptyString(
    input.application_authentication.authentication_digest,
    'application_authentication.authentication_digest',
  );
  if (typeof authenticationDigest !== 'string') {
    return authenticationDigest;
  }

  let transactionId: string | null = null;
  if (input.transaction_id !== undefined && input.transaction_id !== null) {
    const parsed = readNonEmptyString(input.transaction_id, 'transaction_id');
    if (typeof parsed !== 'string') {
      return parsed;
    }
    transactionId = parsed;
  }

  let parentObjectId: string | null = null;
  if (input.parent_object_id !== undefined && input.parent_object_id !== null) {
    const parsed = readNonEmptyString(input.parent_object_id, 'parent_object_id');
    if (typeof parsed !== 'string') {
      return parsed;
    }
    parentObjectId = parsed;
  }

  const object: ReyBeamApplicationObject = Object.freeze({
    version: REYBEAM_APPLICATION_OBJECT_VERSION,
    objectType: REYBEAM_APPLICATION_OBJECT_TYPE,
    objectId,
    originIdentity: Object.freeze({
      identityRef,
      deviceRef,
    }),
    recipientBinding: Object.freeze({
      bindingKind: bindingKind as ReyBeamApplicationObject['recipientBinding']['bindingKind'],
      targetRef,
    }),
    mailboxOrService: Object.freeze({
      serviceRef,
      mailboxRef,
    }),
    conversationId,
    transactionId,
    parentObjectId,
    createdTime,
    timeQuality: timeQuality as ReyBeamTimeQuality,
    originalLifetime: Object.freeze({
      ttlSeconds: ttlSecondsRaw as number | null,
      expiresAt,
    }),
    contentLength,
    sealedPayloadHash,
    sealedPayload,
    authorizedServiceClass: authorizedServiceClass as ReyBeamAuthorizedServiceClass,
    admissionCapability: Object.freeze({
      capabilityId,
      status: admissionStatus as ReyBeamApplicationObject['admissionCapability']['status'],
    }),
    protectionProfile: Object.freeze({
      profileId,
      contentEncryption: contentEncryption as ReyBeamApplicationObject['protectionProfile']['contentEncryption'],
    }),
    applicationAuthentication: Object.freeze({
      scheme: scheme as ReyBeamApplicationObject['applicationAuthentication']['scheme'],
      verifierRef,
      digestAlgorithm,
      authenticationDigest,
    }),
  });

  return Object.freeze({ ok: true, object });
}

export function isReyBeamApplicationObjectWire(value: unknown): value is ReyBeamApplicationObjectWire {
  return parseReyBeamApplicationObject(value).ok;
}