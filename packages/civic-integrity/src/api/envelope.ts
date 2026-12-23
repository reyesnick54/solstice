import { commitCanonical } from '@solstice/sunrey-chain';
import { encodeString } from '@solstice/sunrey-chain/blocks';
import { ENVIRONMENT } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import { civicDomainDigest } from '../codec/hash.ts';
import { CIP_LEGAL_REVIEW_STATES, type CipLegalReviewState } from '../legal-review.ts';
import type { SkyreyTradingProfile } from '../policy/facts.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import { compareCodeUnits } from '../measures/fixed-public.ts';

/**
 * SkyRey consumer network state matches `ConsumerSkyreyNetworkState` in
 * `packages/kernel/src/policy/skyrey-consumer-gate.ts` (`SkyreyTradingProfile`).
 */
export type CipApiSkyreyNetworkState = SkyreyTradingProfile;

export type CipApiNetworkState = CipApiSkyreyNetworkState | 'NOT_APPLICABLE';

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

/** Canonical length-prefixed wire bytes for digest (excludes envelopeDigest). */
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

function normalizeCipApiProvenance(input: CipApiProvenance): CipApiProvenance {
  return Object.freeze({
    anchorRefs: Object.freeze([...input.anchorRefs]),
    parameterSetVersions: Object.freeze([...input.parameterSetVersions].sort(compareCodeUnits)),
    ...(input.graphSnapshotDigest !== undefined ? { graphSnapshotDigest: input.graphSnapshotDigest } : {}),
    ...(input.lensVersionDigest !== undefined ? { lensVersionDigest: input.lensVersionDigest } : {}),
  });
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
  /** When true, `NOT_A_RANKING` must appear in labels (measure responses). */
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
  const provenance = normalizeCipApiProvenance(input.provenance);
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
