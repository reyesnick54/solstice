import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../../codec/hash.ts';
import { assertPolicyDomainCatalogVersion, type CipPolicyDomainDefinition } from '../domains/catalog.ts';

export const CIP_LENS_SPEC_SCHEMA = 'cip.lens.spec.v1' as const;

/** Lens-local evidence rules (grace, staleness, coverage). Not coin or gate parameters. */
export type LensEvidenceRulesV1 = Readonly<{
  /** Observations after deadline + grace are LATE and excluded from gap computation. */
  readonly gracePeriodMs: bigint;
  /** Snapshot age above this makes observation evidence HELD (staleness). */
  readonly maxEvidenceAgeMs: bigint;
  /** Minimum total weight W before a numeric gap is published; below → insufficient evidence. */
  readonly minCoverageWeightQ32: bigint;
}>;

export type LensSpecV1 = Readonly<{
  readonly schema: typeof CIP_LENS_SPEC_SCHEMA;
  readonly lensId: string;
  readonly lensVersion: string;
  readonly policyDomainId: CipPolicyDomainDefinition['policyDomainId'];
  readonly policyDomainCatalogVersion: string;
  readonly predicateCatalogVersion: string;
  readonly evidenceRules: LensEvidenceRulesV1;
  readonly publishedAt: UtcInstant;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly digest: string;
}>;

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function lensSpecDigest(
  body: Omit<LensSpecV1, 'digest' | 'schema' | 'legalReviewState'> & { readonly schema?: string },
): string {
  return civicRecordDigest('sunrey/civic/lens_spec/v1', {
    schema: CIP_LENS_SPEC_SCHEMA,
    lensId: body.lensId,
    lensVersion: body.lensVersion,
    policyDomainId: body.policyDomainId,
    policyDomainCatalogVersion: body.policyDomainCatalogVersion,
    predicateCatalogVersion: body.predicateCatalogVersion,
    gracePeriodMs: body.evidenceRules.gracePeriodMs.toString(10),
    maxEvidenceAgeMs: body.evidenceRules.maxEvidenceAgeMs.toString(10),
    minCoverageWeightQ32: body.evidenceRules.minCoverageWeightQ32.toString(10),
    publishedAt: body.publishedAt,
  });
}

export function buildLensSpecV1(
  input: Omit<LensSpecV1, 'digest' | 'schema' | 'legalReviewState'>,
): LensSpecV1 {
  assertPolicyDomainCatalogVersion(input.policyDomainCatalogVersion);
  const digest = lensSpecDigest(input);
  return Object.freeze({
    schema: CIP_LENS_SPEC_SCHEMA,
    ...input,
    legalReviewState: 'RESEARCH_REQUIRED' as const,
    digest,
  });
}

export function lensSpecKey(lens: Pick<LensSpecV1, 'lensId' | 'lensVersion'>): string {
  return `${lens.lensId}\u0000${lens.lensVersion}`;
}

export function compareLensSpecs(a: LensSpecV1, b: LensSpecV1): number {
  return compareCodeUnits(a.lensId, b.lensId) || compareCodeUnits(a.lensVersion, b.lensVersion);
}