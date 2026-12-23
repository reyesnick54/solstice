import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import type { SkyreyTradingProfile } from '../policy/facts.ts';

export const CIVIC_INTEGRITY_API_ENVELOPE_SCHEMA = 'sunrey.civic_integrity.api_envelope.v1' as const;

export type CivicIntegrityApiVersion = 'v1';

export type CivicIntegrityRecordDataState =
  | 'CIVIC_RECORD_SIMULATION'
  | 'CIVIC_RECORD_SANDBOX'
  | 'CIVIC_RECORD_TESTNET'
  | 'CIVIC_RECORD_UNAVAILABLE';

export type CivicIntegrityNetworkState = SkyreyTradingProfile;

export type CivicIntegrityApiState = Readonly<{
  readonly dataState: CivicIntegrityRecordDataState;
  readonly networkState: CivicIntegrityNetworkState;
  readonly anchoredRecordLabel: 'PUBLIC_INSTITUTIONAL_RECORD';
  readonly notARanking: true;
  readonly measurePublication: 'UNPUBLISHED' | 'PUBLICATION_DISABLED' | 'UNPUBLISHED_MEASURE';
}>;

export type CivicIntegrityApiEnvelope<T> = Readonly<{
  readonly schema: typeof CIVIC_INTEGRITY_API_ENVELOPE_SCHEMA;
  readonly apiVersion: CivicIntegrityApiVersion;
  readonly requestId: string;
  readonly asOf: UtcInstant;
  readonly state: CivicIntegrityApiState;
  readonly data: T;
}>;

export type CivicIntegrityApiErrorBody = Readonly<{
  readonly code: string;
  readonly message: string;
  readonly retryable: boolean;
}>;

export type CivicIntegrityApiErrorEnvelope = Readonly<{
  readonly schema: typeof CIVIC_INTEGRITY_API_ENVELOPE_SCHEMA;
  readonly apiVersion: CivicIntegrityApiVersion;
  readonly requestId: string;
  readonly asOf: UtcInstant;
  readonly state: CivicIntegrityApiState;
  readonly error: CivicIntegrityApiErrorBody;
}>;

export type CivicIntegrityPlatformEnvironment = 'SIMULATION' | 'SANDBOX' | 'PRODUCTION';

export function civicIntegrityRecordDataState(input: {
  readonly platformEnvironment: CivicIntegrityPlatformEnvironment;
  readonly networkState: CivicIntegrityNetworkState;
}): CivicIntegrityRecordDataState {
  if (input.platformEnvironment === 'SIMULATION') {
    return 'CIVIC_RECORD_SIMULATION';
  }
  if (input.platformEnvironment === 'SANDBOX') {
    return 'CIVIC_RECORD_SANDBOX';
  }
  if (input.networkState === 'testnet') {
    return 'CIVIC_RECORD_TESTNET';
  }
  return 'CIVIC_RECORD_UNAVAILABLE';
}

export function civicIntegrityApiState(input: {
  readonly platformEnvironment: CivicIntegrityPlatformEnvironment;
  readonly networkState: CivicIntegrityNetworkState;
  readonly measurePublication?: CivicIntegrityApiState['measurePublication'];
}): CivicIntegrityApiState {
  return Object.freeze({
    dataState: civicIntegrityRecordDataState(input),
    networkState: input.networkState,
    anchoredRecordLabel: 'PUBLIC_INSTITUTIONAL_RECORD',
    notARanking: true,
    measurePublication: input.measurePublication ?? 'PUBLICATION_DISABLED',
  });
}

export function wrapCivicIntegritySuccess<T>(input: {
  readonly requestId: string;
  readonly asOf?: UtcInstant;
  readonly platformEnvironment: CivicIntegrityPlatformEnvironment;
  readonly networkState: CivicIntegrityNetworkState;
  readonly measurePublication?: CivicIntegrityApiState['measurePublication'];
  readonly data: T;
}): CivicIntegrityApiEnvelope<T> {
  const asOf = input.asOf ?? asUtcInstant(new Date().toISOString());
  return Object.freeze({
    schema: CIVIC_INTEGRITY_API_ENVELOPE_SCHEMA,
    apiVersion: 'v1',
    requestId: input.requestId,
    asOf,
    state: civicIntegrityApiState(input),
    data: input.data,
  });
}

export function wrapCivicIntegrityError(input: {
  readonly requestId: string;
  readonly asOf?: UtcInstant;
  readonly platformEnvironment: CivicIntegrityPlatformEnvironment;
  readonly networkState: CivicIntegrityNetworkState;
  readonly measurePublication?: CivicIntegrityApiState['measurePublication'];
  readonly error: CivicIntegrityApiErrorBody;
}): CivicIntegrityApiErrorEnvelope {
  const asOf = input.asOf ?? asUtcInstant(new Date().toISOString());
  return Object.freeze({
    schema: CIVIC_INTEGRITY_API_ENVELOPE_SCHEMA,
    apiVersion: 'v1',
    requestId: input.requestId,
    asOf,
    state: civicIntegrityApiState(input),
    error: input.error,
  });
}