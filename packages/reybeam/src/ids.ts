import { brandAs, type Brand } from '@solstice/domain';

export type ReyBeamAttemptId = Brand<string, 'ReyBeamAttemptId'>;
export type ReyBeamObjectId = Brand<string, 'ReyBeamObjectId'>;
export type ReyBeamObjectKey = Brand<string, 'ReyBeamObjectKey'>;
export type ReyBeamEnvelopeDigest = Brand<string, 'ReyBeamEnvelopeDigest'>;
export type ReyBeamBundleId = Brand<string, 'ReyBeamBundleId'>;
export type ReyBeamDomain = Brand<string, 'ReyBeamDomain'>;
export type ReyBeamTransportProfile = Brand<string, 'ReyBeamTransportProfile'>;
export type ReyBeamNodeId = Brand<string, 'ReyBeamNodeId'>;

export function asReyBeamAttemptId(value: string): ReyBeamAttemptId {
  if (!value.trim()) {
    throw new TypeError('ReyBeamAttemptId must be a non-empty string');
  }
  return brandAs<string, 'ReyBeamAttemptId'>(value);
}

export function asReyBeamObjectId(value: string): ReyBeamObjectId {
  if (!value.trim()) {
    throw new TypeError('ReyBeamObjectId must be a non-empty string');
  }
  return brandAs<string, 'ReyBeamObjectId'>(value);
}

export function asReyBeamObjectKey(value: string): ReyBeamObjectKey {
  if (!value.trim()) {
    throw new TypeError('ReyBeamObjectKey must be a non-empty string');
  }
  return brandAs<string, 'ReyBeamObjectKey'>(value);
}

export function asReyBeamEnvelopeDigest(value: string): ReyBeamEnvelopeDigest {
  if (!value.trim()) {
    throw new TypeError('ReyBeamEnvelopeDigest must be a non-empty string');
  }
  return brandAs<string, 'ReyBeamEnvelopeDigest'>(value);
}

export function asReyBeamBundleId(value: string): ReyBeamBundleId {
  if (!value.trim()) {
    throw new TypeError('ReyBeamBundleId must be a non-empty string');
  }
  return brandAs<string, 'ReyBeamBundleId'>(value);
}

export function asReyBeamDomain(value: string): ReyBeamDomain {
  if (!value.trim()) {
    throw new TypeError('ReyBeamDomain must be a non-empty string');
  }
  return brandAs<string, 'ReyBeamDomain'>(value);
}

export function asReyBeamTransportProfile(value: string): ReyBeamTransportProfile {
  if (!value.trim()) {
    throw new TypeError('ReyBeamTransportProfile must be a non-empty string');
  }
  return brandAs<string, 'ReyBeamTransportProfile'>(value);
}

export function asReyBeamNodeId(value: string): ReyBeamNodeId {
  if (!value.trim()) {
    throw new TypeError('ReyBeamNodeId must be a non-empty string');
  }
  return brandAs<string, 'ReyBeamNodeId'>(value);
}