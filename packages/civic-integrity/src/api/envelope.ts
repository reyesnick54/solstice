import { randomUUID } from 'node:crypto';

import { commitCanonical } from '@solstice/sunrey-chain';
import { encodeString } from '@solstice/sunrey-chain/blocks';
import { ENVIRONMENT } from '@solstice/config';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { civicDomainDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import { CIP_LEGAL_REVIEW_STATES, type CipLegalReviewState } from '../legal-review.ts';
import { compareCodeUnits } from '../verification/fixed.ts';
import type { SkyreyTradingProfile } from '../policy/facts.ts';

/** @deprecated Use `CIP_API_ENVELOPE_SCHEMA`. */
export const CIVIC_INTEGRITY_API_ENVELOPE_SCHEMA = 'cip.api_envelope.v1' as const;

/**
 * SkyRey consumer network state matches `ConsumerSkyreyNetworkState` in
 * `packages/kernel/src/policy/skyrey-consumer-gate.ts` (`SkyreyTradingProfile`).
 */
export type CipApiSkyreyNetworkState = SkyreyTradingProfile;

export type CipApiNetworkState = CipApiSkyreyNetworkState | 'NOT_APPLICABLE';

export type CivicIntegrityNetworkState = SkyreyTradingProfile;

export const CIP_API_ENVELOPE_SCHEMA = 'cip.api_envelope.v1' as const;
export const CIP_API_ENVELOPE_DOMAIN = 'sunrey/civic/api_envelope/v1' as const;

export const CIP_API_DATA_STATES = [
  'SIMULATION_FIXTURE',
  'TESTNET',
  'UNPUBLISHED_MEASURE',
  'MAINNET',
] as const;

export type CipApiDataState = (typeof CIP_API_DATA_STATES)[number];

export const CIP_API_AS_OF_MODES = ['asKnown', 'asPublished'] as const;
export type CipApiAsOfMode = (typeof CIP_API_AS_OF_MODES)[number];

export const CIP_API_ENVELOPE_LABELS = [
  'NON_PRODUCTION_TEST_COINS',
  'NOT_A_RANKING',
  'INSUFFICIENT_EVIDENCE',
] as const;

export type CipApiEnvelopeLabel = (typeof CIP_API_ENVELOPE_LABELS)[number];

export type CipApiAnchorRef = Readonly<{
  readonly txId: string;
  readonly batchRoot?: string;
}>;

export type CipApiProvenance = Readonly<{
  readonly graphSnapshotDigest?: string;
  readonly anchorRefs: readonly CipApiAnchorRef[];
  readonly parameterSetVersions: readonly string[];
  readonly lensVersionDigest?: string;
}>;

export type CipApiEnvelopePage = Readonly<{
  readonly nextCursor: string | null;
}>;

export type CipApiEnvelope<T = unknown> = Readonly<{
  readonly schema: typeof CIP_API_ENVELOPE_SCHEMA;
  readonly data: T;
  readonly dataState: CipApiDataState;
  readonly networkState: CipApiNetworkState;
  readonly asOf: UtcInstant;
  readonly mode: CipApiAsOfMode;
  readonly provenance: CipApiProvenance;
  readonly legalReviewState: CipLegalReviewState;
  readonly labels: readonly CipApiEnvelopeLabel[];
  readonly page?: CipApiEnvelopePage;
  readonly envelopeDigest: string;
}>;

export type CivicIntegrityPlatformEnvironment = 'SIMULATION' | 'SANDBOX' | 'PRODUCTION';

export function civicIntegrityDataState(input: {
  readonly platformEnvironment: CivicIntegrityPlatformEnvironment;
  readonly networkState: CivicIntegrityNetworkState;
}): CipApiDataState {
  if (input.platformEnvironment === 'SIMULATION') {
    return 'SIMULATION_FIXTURE';
  }
  if (input.platformEnvironment === 'SANDBOX' || input.networkState === 'testnet') {
    return 'TESTNET';
  }
  return 'SIMULATION_FIXTURE';
}

export function civicIntegrityEnvelopeLabels(input: {
  readonly networkState: CivicIntegrityNetworkState;
}): readonly CipApiEnvelopeLabel[] {
  if (input.networkState === 'live') {
    return Object.freeze(['NOT_A_RANKING']);
  }
  return Object.freeze(['NOT_A_RANKING', 'NON_PRODUCTION_TEST_COINS']);
}

function encodeStringList(values: readonly string[]): Buffer {
  const sorted = [...values].sort(compareCodeUnits);
  return Buffer.concat([encodeString(String(sorted.length)), ...sorted.map((v) => encodeString(v))]);
}

function encodeAnchorRefs(refs: readonly CipApiAnchorRef[]): Buffer {
  const sorted = [...refs].sort((a, b) => compareCodeUnits(a.txId, b.txId));
  const parts: Buffer[] = [encodeString(String(sorted.length))];
  for (const ref of sorted) {
    parts.push(encodeString(ref.txId));
    parts.push(encodeString(ref.batchRoot ?? ''));
  }
  return Buffer.concat(parts);
}

function encodeProvenanceWire(provenance: CipApiProvenance): Buffer {
  return Buffer.concat([
    encodeString(provenance.graphSnapshotDigest ?? ''),
    encodeAnchorRefs(provenance.anchorRefs),
    encodeStringList(provenance.parameterSetVersions),
    encodeString(provenance.lensVersionDigest ?? ''),
  ]);
}

export function encodeCipApiEnvelopeWire(
  body: Omit<CipApiEnvelope, 'envelopeDigest' | 'schema'> & { readonly schema?: typeof CIP_API_ENVELOPE_SCHEMA },
): Buffer {
  const asOf = requireCanonicalCegUtcInstant(body.asOf);
  const dataBytes = Buffer.from(commitCanonical(body.data), 'utf8');
  const labels = [...body.labels].sort(compareCodeUnits);
  const pageCursor = body.page?.nextCursor ?? '';
  return Buffer.concat([
    encodeString(CIP_API_ENVELOPE_SCHEMA),
    encodeString(String(dataBytes.length)),
    dataBytes,
    encodeString(body.dataState),
    encodeString(body.networkState),
    encodeString(asOf),
    encodeString(body.mode),
    encodeProvenanceWire(body.provenance),
    encodeString(body.legalReviewState),
    encodeStringList(labels),
    encodeString(pageCursor),
  ]);
}

export function digestCipApiEnvelope(
  body: Omit<CipApiEnvelope, 'envelopeDigest' | 'schema'> & { readonly schema?: typeof CIP_API_ENVELOPE_SCHEMA },
): string {
  return civicDomainDigest(CIP_API_ENVELOPE_DOMAIN, encodeCipApiEnvelopeWire(body));
}

export function cipApiEnvironmentIsProduction(): boolean {
  return (ENVIRONMENT as string) === 'production';
}

export function assertCipApiDataStateAllowed(dataState: CipApiDataState): void {
  if (dataState === 'MAINNET' && !cipApiEnvironmentIsProduction()) {
    throw new RangeError('MAINNET dataState cannot be produced while ENVIRONMENT is not production');
  }
}

function assertLabels(labels: readonly string[]): asserts labels is readonly CipApiEnvelopeLabel[] {
  for (const label of labels) {
    if (!(CIP_API_ENVELOPE_LABELS as readonly string[]).includes(label)) {
      throw new TypeError(`unknown CIP API envelope label ${label}`);
    }
  }
}

export type BuildCipApiEnvelopeInput<T> = Readonly<{
  readonly data: T;
  readonly dataState: CipApiDataState;
  readonly networkState: CipApiNetworkState;
  readonly asOf: UtcInstant;
  readonly mode: CipApiAsOfMode;
  readonly provenance: CipApiProvenance;
  readonly legalReviewState?: CipLegalReviewState;
  readonly labels: readonly CipApiEnvelopeLabel[];
  readonly page?: CipApiEnvelopePage;
  readonly measureResponse?: boolean;
}>;

export function buildCipApiEnvelope<T>(input: BuildCipApiEnvelopeInput<T>): CipApiEnvelope<T> {
  assertCipApiDataStateAllowed(input.dataState);
  assertLabels(input.labels);
  if (input.measureResponse && !input.labels.includes('NOT_A_RANKING')) {
    throw new TypeError('measure API envelopes must include NOT_A_RANKING label');
  }
  const legalReviewState = input.legalReviewState ?? 'RESEARCH_REQUIRED';
  if (!(CIP_LEGAL_REVIEW_STATES as readonly string[]).includes(legalReviewState)) {
    throw new TypeError(`unsupported legalReviewState ${legalReviewState}`);
  }
  const asOf = requireCanonicalCegUtcInstant(input.asOf);
  const provenance = Object.freeze({
    anchorRefs: Object.freeze([...input.provenance.anchorRefs]),
    parameterSetVersions: Object.freeze([...input.provenance.parameterSetVersions].sort(compareCodeUnits)),
    ...(input.provenance.graphSnapshotDigest !== undefined
      ? { graphSnapshotDigest: input.provenance.graphSnapshotDigest }
      : {}),
    ...(input.provenance.lensVersionDigest !== undefined
      ? { lensVersionDigest: input.provenance.lensVersionDigest }
      : {}),
  });
  const draft = Object.freeze({
    schema: CIP_API_ENVELOPE_SCHEMA,
    data: input.data,
    dataState: input.dataState,
    networkState: input.networkState,
    asOf,
    mode: input.mode,
    provenance,
    legalReviewState,
    labels: Object.freeze([...input.labels].sort(compareCodeUnits)),
    ...(input.page ? { page: Object.freeze({ nextCursor: input.page.nextCursor }) } : {}),
    envelopeDigest: '',
  });
  const envelopeDigest = digestCipApiEnvelope(draft);
  return Object.freeze({
    ...draft,
    envelopeDigest,
  });
}

export function wrapCivicIntegritySuccess<T>(input: {
  readonly requestId: string;
  readonly asOf?: UtcInstant;
  readonly platformEnvironment: CivicIntegrityPlatformEnvironment;
  readonly networkState: CivicIntegrityNetworkState;
  readonly mode?: CipApiAsOfMode;
  readonly measurePublication?: 'UNPUBLISHED_MEASURE' | 'PUBLICATION_DISABLED';
  readonly data: T;
}): CipApiEnvelope<T> {
  const asOf = input.asOf ?? asUtcInstant(new Date().toISOString());
  const dataState =
    input.measurePublication === 'UNPUBLISHED_MEASURE'
      ? 'UNPUBLISHED_MEASURE'
      : civicIntegrityDataState(input);
  const baseLabels = civicIntegrityEnvelopeLabels(input);
  const labels =
    input.measurePublication === 'UNPUBLISHED_MEASURE' && !baseLabels.includes('NOT_A_RANKING')
      ? Object.freeze([...baseLabels, 'NOT_A_RANKING'] as const)
      : baseLabels;
  return buildCipApiEnvelope({
    data: input.data,
    dataState,
    networkState: input.networkState,
    asOf,
    mode: input.mode ?? 'asPublished',
    provenance: Object.freeze({
      anchorRefs: Object.freeze([]),
      parameterSetVersions: Object.freeze([]),
    }),
    labels,
  });
}

function provenanceForIntegrityReadData(data: unknown): CipApiProvenance {
  const anchored = (data as { anchoredRecord?: { graphDigest?: string; evidenceBatchRoot?: string | null } })
    .anchoredRecord;
  if (anchored === undefined) {
    return Object.freeze({
      anchorRefs: Object.freeze([]),
      parameterSetVersions: Object.freeze([]),
    });
  }
  const anchorRefs: CipApiAnchorRef[] = [];
  if (anchored.evidenceBatchRoot) {
    anchorRefs.push(
      Object.freeze({
        txId: 'simulation.fixture',
        batchRoot: anchored.evidenceBatchRoot,
      }),
    );
  }
  return Object.freeze({
    ...(anchored.graphDigest ? { graphSnapshotDigest: anchored.graphDigest } : {}),
    anchorRefs: Object.freeze(anchorRefs),
    parameterSetVersions: Object.freeze([]),
  });
}

/** Claim read handlers use the same envelope as bootstrap/export. */
export function wrapCivicIntegrityResponse<T>(input: {
  readonly tradingProfile: SkyreyTradingProfile;
  readonly asOfUtc: UtcInstant;
  readonly data: T;
  readonly requestId?: string;
  readonly platformEnvironment?: CivicIntegrityPlatformEnvironment;
  readonly mode?: CipApiAsOfMode;
}): CipApiEnvelope<T> {
  const platformEnvironment = input.platformEnvironment ?? 'SIMULATION';
  const asOf = requireCanonicalCegUtcInstant(input.asOfUtc);
  void (input.requestId ?? randomUUID());
  return buildCipApiEnvelope({
    data: input.data,
    dataState: civicIntegrityDataState({ platformEnvironment, networkState: input.tradingProfile }),
    networkState: input.tradingProfile,
    asOf,
    mode: input.mode ?? 'asKnown',
    provenance: provenanceForIntegrityReadData(input.data),
    labels: civicIntegrityEnvelopeLabels({ networkState: input.tradingProfile }),
  });
}

export type CivicIntegrityApiEnvelope<T = unknown> = CipApiEnvelope<T>;

export type CivicIntegrityApiErrorBody = Readonly<{
  readonly code: string;
  readonly message: string;
  readonly retryable: boolean;
}>;

export type CivicIntegrityApiErrorEnvelope = Readonly<{
  readonly schema: typeof CIP_API_ENVELOPE_SCHEMA;
  readonly error: CivicIntegrityApiErrorBody;
}>;

export function wrapCivicIntegrityError(input: {
  readonly requestId: string;
  readonly asOf?: UtcInstant;
  readonly platformEnvironment: CivicIntegrityPlatformEnvironment;
  readonly networkState: CivicIntegrityNetworkState;
  readonly error: CivicIntegrityApiErrorBody;
}): CivicIntegrityApiErrorEnvelope {
  void input.requestId;
  void input.asOf;
  void input.platformEnvironment;
  void input.networkState;
  return Object.freeze({
    schema: CIP_API_ENVELOPE_SCHEMA,
    error: input.error,
  });
}