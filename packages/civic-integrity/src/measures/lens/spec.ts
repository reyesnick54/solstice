import { createHash } from 'node:crypto';

import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest, civicRecordDigest } from '../../codec/hash.ts';
import { compareCodeUnits } from '../fixed-public.ts';

export const LENS_SPEC_SCHEMA = 'cip.lens_spec.v1' as const;
export const LENS_SPEC_DOMAIN = 'sunrey/civic/lens_spec/v1' as const;

export type LensEstimator = 'BAYES_C2G_V1' | 'BOOTSTRAP_C2G_V1';

export type CommitmentWeights =
  | Readonly<{ readonly mode: 'EQUAL' }>
  | Readonly<{
      readonly mode: 'BOARD_LISTED';
      readonly table: readonly Readonly<{ readonly commitmentId: string; readonly weightQ32: string }>[];
    }>;

export type CrossDomainAggregation =
  | Readonly<{ readonly mode: 'NONE' }>
  | Readonly<{
      readonly mode: 'DECLARED';
      readonly label: string;
      readonly domainIds: readonly string[];
      readonly weights: readonly Readonly<{ readonly domainId: string; readonly weightQ32: string }>[];
    }>;

export type LensParameters = Readonly<{
  readonly alpha0: string;
  readonly beta0: string;
  readonly s0: string;
  readonly drawCount: string;
  readonly bootstrapB: string;
  readonly graceDays: string;
  readonly maxEvidenceAge: string;
  /** TEST_ONLY sets are refused by the board registry (P8.4). */
  readonly marking?: 'PRODUCTION' | 'TEST_ONLY';
}>;

export type LensSpecV1 = Readonly<{
  readonly schema: typeof LENS_SPEC_SCHEMA;
  readonly lensId: string;
  readonly version: string;
  readonly title: string;
  readonly domainIds: readonly string[];
  readonly estimator: LensEstimator;
  readonly parameters: LensParameters;
  readonly commitmentWeights: CommitmentWeights;
  readonly evidenceWeightsDecisionId: string;
  readonly crossDomainAggregation: CrossDomainAggregation;
  readonly limitations: string;
  readonly authors: readonly string[];
}>;

function encodeQ32Field(label: string, value: string): Buffer {
  if (!/^\d+$/.test(value)) {
    throw new TypeError(`${label} must be decimal integer string`);
  }
  return encodeU64(BigInt(value));
}

function encodeStringList(values: readonly string[]): Buffer {
  const sorted = [...values].sort(compareCodeUnits);
  return Buffer.concat([
    encodeU64(BigInt(sorted.length)),
    ...sorted.map((entry) => encodeString(entry)),
  ]);
}

export function encodeLensSpecWire(spec: LensSpecV1): Uint8Array {
  if (spec.schema !== LENS_SPEC_SCHEMA) {
    throw new TypeError('unsupported lens spec schema');
  }
  if (spec.domainIds.length === 0) {
    throw new TypeError('domainIds must be explicit');
  }
  const domainIds = [...spec.domainIds].sort(compareCodeUnits);
  const params = spec.parameters;
  const cw =
    spec.commitmentWeights.mode === 'EQUAL'
      ? Buffer.concat([encodeString('EQUAL')])
      : Buffer.concat([
          encodeString('BOARD_LISTED'),
          encodeU64(BigInt(spec.commitmentWeights.table.length)),
          ...[...spec.commitmentWeights.table]
            .sort((a, b) => compareCodeUnits(a.commitmentId, b.commitmentId))
            .flatMap((row) => [encodeString(row.commitmentId), encodeQ32Field('weight', row.weightQ32)]),
        ]);
  const agg =
    spec.crossDomainAggregation.mode === 'NONE'
      ? Buffer.concat([encodeString('NONE')])
      : Buffer.concat([
          encodeString('DECLARED'),
          encodeString(spec.crossDomainAggregation.label),
          encodeStringList(spec.crossDomainAggregation.domainIds),
          encodeU64(BigInt(spec.crossDomainAggregation.weights.length)),
          ...[...spec.crossDomainAggregation.weights]
            .sort((a, b) => compareCodeUnits(a.domainId, b.domainId))
            .flatMap((row) => [encodeString(row.domainId), encodeQ32Field('weight', row.weightQ32)]),
        ]);
  const payload = Buffer.concat([
    encodeString(spec.schema),
    encodeString(spec.lensId),
    encodeString(spec.version),
    encodeString(spec.title),
    encodeStringList(domainIds),
    encodeString(spec.estimator),
    encodeQ32Field('alpha0', params.alpha0),
    encodeQ32Field('beta0', params.beta0),
    encodeQ32Field('s0', params.s0),
    encodeQ32Field('drawCount', params.drawCount),
    encodeQ32Field('bootstrapB', params.bootstrapB),
    encodeU64(BigInt(params.graceDays)),
    encodeU64(BigInt(params.maxEvidenceAge)),
    encodeString(params.marking ?? 'PRODUCTION'),
    cw,
    encodeString(spec.evidenceWeightsDecisionId),
    agg,
    encodeString(spec.limitations),
    encodeStringList(spec.authors),
  ]);
  return payload;
}

export function lensSpecDigest(spec: LensSpecV1): string {
  const wire = encodeLensSpecWire(spec);
  return civicDomainDigest(LENS_SPEC_DOMAIN, wire);
}

export function lensSpecRecordDigest(spec: LensSpecV1): string {
  const { schema, ...rest } = spec;
  return civicRecordDigest(LENS_SPEC_DOMAIN, { schema, ...rest });
}

/** methodDigest: SHA-256 over method source files (length-prefixed paths and bodies). */
export function digestMethodSources(files: Readonly<Record<string, string>>): string {
  const paths = Object.keys(files).sort(compareCodeUnits);
  const parts: Buffer[] = [];
  for (const path of paths) {
    const body = Buffer.from(files[path]!, 'utf8');
    parts.push(encodeString(path), encodeU64(BigInt(body.length)), body);
  }
  return createHash('sha256').update(Buffer.concat(parts)).digest('hex');
}