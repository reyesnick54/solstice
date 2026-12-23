import { ENVIRONMENT } from '@solstice/config';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import { civicRecordDigest } from '../codec/hash.ts';
import type { SkyreyTradingProfile } from '../policy/facts.ts';
import { canonicalizeCegUtcInstant } from '../graph/canonical-instant.ts';
import { CIVIC_LEGAL_REVIEW_STATE } from '../events/common.ts';

export const CIP_API_ENVELOPE_SCHEMA = 'cip.api_envelope.v1' as const;
export const CIP_API_ENVELOPE_DOMAIN = 'sunrey/civic/api_envelope/v1' as const;

export const CIVIC_API_DATA_STATES = [
  'SIMULATION_FIXTURE',
  'TESTNET',
  'UNPUBLISHED_MEASURE',
  'MAINNET',
] as const;
export type CivicApiDataState = (typeof CIVIC_API_DATA_STATES)[number];

export const CIVIC_API_NETWORK_STATES = ['NOT_APPLICABLE', 'simulation', 'testnet', 'live'] as const;
/** Aligns with `ConsumerSkyreyNetworkState` / `SkyreyTradingProfile` on the consumer gate (ADR-0057). */
export type CivicApiNetworkState = SkyreyTradingProfile | 'NOT_APPLICABLE';

export const CIVIC_API_READ_MODES = ['asKnown', 'asPublished'] as const;
export type CivicApiReadMode = (typeof CIVIC_API_READ_MODES)[number];

export const CIVIC_API_LABELS = [
  'NON_PRODUCTION_TEST_COINS',
  'NOT_A_RANKING',
  'INSUFFICIENT_EVIDENCE',
] as const;
export type CivicApiLabel = (typeof CIVIC_API_LABELS)[number];

export type CivicApiProvenance = Readonly<{
  readonly graphSnapshotDigest: string | null;
  readonly anchorRefs: readonly Readonly<{
    readonly evidenceAnchorTxId: string;
    readonly batchRoot: string | null;
  }>[];
  readonly parameterSetVersions: readonly string[];
  readonly lensVersionDigest: string | null;
}>;

export type CivicApiPage = Readonly<{
  readonly nextCursor: string | null;
}>;

export type CivicApiEnvelope<T> = Readonly<{
  readonly schemaVersion: typeof CIP_API_ENVELOPE_SCHEMA;
  readonly data: T;
  readonly dataState: CivicApiDataState;
  readonly networkState: CivicApiNetworkState;
  readonly asOf: UtcInstant;
  readonly mode: CivicApiReadMode;
  readonly provenance: CivicApiProvenance;
  readonly legalReviewState: typeof CIVIC_LEGAL_REVIEW_STATE;
  readonly labels: readonly CivicApiLabel[];
  readonly page?: CivicApiPage;
  readonly envelopeDigest: string;
}>;

export type CivicApiEnvelopeDraft<T> = Omit<CivicApiEnvelope<T>, 'envelopeDigest'>;

function sortedUniqueLabels(labels: readonly CivicApiLabel[]): readonly CivicApiLabel[] {
  return Object.freeze([...new Set(labels)].sort());
}

export function assertMainnetDataStateAllowed(dataState: CivicApiDataState): void {
  if (dataState === 'MAINNET' && ENVIRONMENT !== 'production') {
    throw new Error('MAINNET dataState is not allowed outside production ENVIRONMENT');
  }
}

export function assertMeasureLabels(labels: readonly CivicApiLabel[], dataState: CivicApiDataState): void {
  if (dataState === 'UNPUBLISHED_MEASURE' && !labels.includes('NOT_A_RANKING')) {
    throw new Error('UNPUBLISHED_MEASURE responses must include NOT_A_RANKING label');
  }
}

export function envelopeDigestMaterial<T>(draft: CivicApiEnvelopeDraft<T>): Record<string, unknown> {
  return {
    schemaVersion: draft.schemaVersion,
    data: draft.data,
    dataState: draft.dataState,
    networkState: draft.networkState,
    asOf: draft.asOf,
    mode: draft.mode,
    provenance: draft.provenance,
    legalReviewState: draft.legalReviewState,
    labels: [...draft.labels].sort(),
    ...(draft.page === undefined ? {} : { page: draft.page }),
  };
}

export function computeCivicApiEnvelopeDigest<T>(draft: CivicApiEnvelopeDraft<T>): string {
  return civicRecordDigest(CIP_API_ENVELOPE_DOMAIN, envelopeDigestMaterial(draft));
}

export function buildCivicApiEnvelope<T>(input: {
  readonly data: T;
  readonly dataState: CivicApiDataState;
  readonly networkState: CivicApiNetworkState;
  readonly asOf: UtcInstant | string;
  readonly mode: CivicApiReadMode;
  readonly provenance: CivicApiProvenance;
  readonly labels: readonly CivicApiLabel[];
  readonly page?: CivicApiPage;
}): CivicApiEnvelope<T> {
  assertMainnetDataStateAllowed(input.dataState);
  assertMeasureLabels(input.labels, input.dataState);
  const asOf = typeof input.asOf === 'string' ? canonicalizeCegUtcInstant(input.asOf) : input.asOf;
  const draft: CivicApiEnvelopeDraft<T> = Object.freeze({
    schemaVersion: CIP_API_ENVELOPE_SCHEMA,
    data: input.data,
    dataState: input.dataState,
    networkState: input.networkState,
    asOf,
    mode: input.mode,
    provenance: input.provenance,
    legalReviewState: CIVIC_LEGAL_REVIEW_STATE,
    labels: sortedUniqueLabels(input.labels),
    ...(input.page === undefined ? {} : { page: input.page }),
  });
  const envelopeDigest = computeCivicApiEnvelopeDigest(draft);
  return Object.freeze({ ...draft, envelopeDigest });
}

export function verifyCivicApiEnvelopeDigest<T>(envelope: CivicApiEnvelope<T>): boolean {
  const { envelopeDigest, ...rest } = envelope;
  return computeCivicApiEnvelopeDigest(rest) === envelopeDigest;
}

export const defaultCivicProvenance = (): CivicApiProvenance =>
  Object.freeze({
    graphSnapshotDigest: null,
    anchorRefs: Object.freeze([]),
    parameterSetVersions: Object.freeze([]),
    lensVersionDigest: null,
  });

export function civicApiNowAsOf(): UtcInstant {
  return asUtcInstant(canonicalizeCegUtcInstant(new Date().toISOString()));
}