import { civicRecordDigest } from '../../codec/hash.ts';
import type { CipConductEventKindV1 } from '../conduct/event-catalogue.ts';
import type { CegPredicateRef, CegUnitRef } from '../nodes.ts';

export const CIP_PREDICATE_CATALOG_VERSION = 'cip.predicate.catalog.v1' as const;
export const CIP_PREDICATE_CATALOG_V2_VERSION = 'cip.predicate.catalog.v2' as const;

export type PredicateDirection = 'FLOOR' | 'CEILING';
export type PredicateEvaluationKind = 'QUANTITY' | 'OCCURRENCE';

export type CivicPredicateDefinition = Readonly<{
  readonly predicateId: string;
  readonly schemaVersion: string;
  readonly description: string;
  readonly requiredTargetUnitDimensions: readonly string[];
  readonly requiresDeadline: boolean;
  readonly requiresScope: boolean;
}>;

const CATALOG_V1: readonly CivicPredicateDefinition[] = Object.freeze([
  Object.freeze({
    predicateId: 'cip.predicate.allocate_amount_by_date.v1',
    schemaVersion: '1',
    description: 'Allocate amount X to programme P by date D',
    requiredTargetUnitDimensions: ['MONETARY_MINOR'],
    requiresDeadline: true,
    requiresScope: true,
  }),
  Object.freeze({
    predicateId: 'cip.predicate.publish_report_by_date.v1',
    schemaVersion: '1',
    description: 'Publish report R by date D',
    requiredTargetUnitDimensions: ['COUNT'],
    requiresDeadline: true,
    requiresScope: true,
  }),
  Object.freeze({
    predicateId: 'cip.predicate.reach_indicator_value_by_date.v1',
    schemaVersion: '1',
    description: 'Reach indicator I at value V by date D',
    requiredTargetUnitDimensions: ['MEASURED_QUANTITY'],
    requiresDeadline: true,
    requiresScope: true,
  }),
]);

const byKey = new Map<string, CivicPredicateDefinition>();
for (const entry of CATALOG_V1) {
  byKey.set(`${entry.predicateId}\0${entry.schemaVersion}`, entry);
}

export function resolvePredicateDefinition(ref: CegPredicateRef): CivicPredicateDefinition | undefined {
  if (ref.predicateId.length === 0 || ref.schemaVersion.length === 0) {
    return undefined;
  }
  return byKey.get(`${ref.predicateId}\0${ref.schemaVersion}`);
}

export function assertPredicateCatalogVersion(catalogVersion: string): void {
  if (catalogVersion !== CIP_PREDICATE_CATALOG_VERSION) {
    throw new Error(`unsupported predicate catalog version: ${catalogVersion}`);
  }
}

/** Civic unit refs allowed for commitment targets in catalog v1. */
export const CIP_COMMITMENT_UNIT_REFS: readonly CegUnitRef[] = Object.freeze([
  Object.freeze({ unitId: 'cip.unit.currency_minor.v1', dimension: 'MONETARY_MINOR' }),
  Object.freeze({ unitId: 'cip.unit.document_count.v1', dimension: 'COUNT' }),
  Object.freeze({ unitId: 'cip.unit.generic_quantity.v1', dimension: 'MEASURED_QUANTITY' }),
]);

export function resolveCommitmentUnit(ref: CegUnitRef): CegUnitRef | undefined {
  return CIP_COMMITMENT_UNIT_REFS.find(
    (entry) => entry.unitId === ref.unitId && entry.dimension === ref.dimension,
  );
}

export type CivicPredicateDefinitionV2 = Readonly<{
  readonly predicateId: string;
  readonly schemaVersion: string;
  readonly description: string;
  readonly direction: PredicateDirection;
  readonly evaluationKind: PredicateEvaluationKind;
  readonly requiredTargetUnitDimensions: readonly string[];
  readonly requiresDeadline: boolean;
  readonly requiresScope: boolean;
  readonly allowedConductEventKinds: readonly CipConductEventKindV1[];
}>;

const CATALOG_V2 = Object.freeze([
  Object.freeze({
    predicateId: 'cip.predicate.allocate_amount_by_date.v1',
    schemaVersion: '2',
    description: 'Allocate amount X to programme P by date D',
    direction: 'FLOOR',
    evaluationKind: 'QUANTITY',
    requiredTargetUnitDimensions: ['MONETARY_MINOR'],
    requiresDeadline: true,
    requiresScope: true,
    allowedConductEventKinds: Object.freeze(['BUDGET_EXECUTION_FIGURE']),
  }),
  Object.freeze({
    predicateId: 'cip.predicate.publish_report_by_date.v1',
    schemaVersion: '2',
    description: 'Publish report R by date D',
    direction: 'FLOOR',
    evaluationKind: 'QUANTITY',
    requiredTargetUnitDimensions: ['COUNT'],
    requiresDeadline: true,
    requiresScope: true,
    allowedConductEventKinds: Object.freeze(['PUBLICATION']),
  }),
  Object.freeze({
    predicateId: 'cip.predicate.reach_indicator_value_by_date.v1',
    schemaVersion: '2',
    description: 'Reach indicator I at value V by date D',
    direction: 'FLOOR',
    evaluationKind: 'QUANTITY',
    requiredTargetUnitDimensions: ['MEASURED_QUANTITY'],
    requiresDeadline: true,
    requiresScope: true,
    allowedConductEventKinds: Object.freeze(['STATISTICAL_RELEASE']),
  }),
  Object.freeze({
    predicateId: 'cip.predicate.limit_amount_by_date.v1',
    schemaVersion: '1',
    description: 'Limit cumulative amount to at most X by date D',
    direction: 'CEILING',
    evaluationKind: 'QUANTITY',
    requiredTargetUnitDimensions: ['MONETARY_MINOR'],
    requiresDeadline: true,
    requiresScope: true,
    allowedConductEventKinds: Object.freeze(['BUDGET_EXECUTION_FIGURE']),
  }),
  Object.freeze({
    predicateId: 'cip.predicate.enact_instrument_by_date.v1',
    schemaVersion: '1',
    description: 'Enact legal instrument I by date D',
    direction: 'FLOOR',
    evaluationKind: 'OCCURRENCE',
    requiredTargetUnitDimensions: [],
    requiresDeadline: true,
    requiresScope: true,
    allowedConductEventKinds: Object.freeze(['ENACTMENT']),
  }),
]) as readonly CivicPredicateDefinitionV2[];

const byKeyV2 = new Map<string, CivicPredicateDefinitionV2>();
for (const entry of CATALOG_V2) {
  byKeyV2.set(`${entry.predicateId}\u0000${entry.schemaVersion}`, entry);
}

/** V1 commitments registered under catalog v1 resolve through this table to v2 semantics. */
export const CIP_PREDICATE_V1_TO_V2_MAPPING: Readonly<Record<string, CivicPredicateDefinitionV2>> = Object.freeze({
  'cip.predicate.allocate_amount_by_date.v1\u00001': CATALOG_V2[0]!,
  'cip.predicate.publish_report_by_date.v1\u00001': CATALOG_V2[1]!,
  'cip.predicate.reach_indicator_value_by_date.v1\u00001': CATALOG_V2[2]!,
});

export function predicateCatalogV1Digest(): string {
  return civicRecordDigest('sunrey/civic/predicate_catalog/v1', {
    catalogVersion: CIP_PREDICATE_CATALOG_VERSION,
    predicates: CATALOG_V1.map((row) => ({ ...row })),
  });
}

export function resolvePredicateDefinitionV2(ref: CegPredicateRef): CivicPredicateDefinitionV2 | undefined {
  if (ref.predicateId.length === 0 || ref.schemaVersion.length === 0) {
    return undefined;
  }
  const direct = byKeyV2.get(`${ref.predicateId}\u0000${ref.schemaVersion}`);
  if (direct) {
    return direct;
  }
  if (ref.schemaVersion === '1') {
    return CIP_PREDICATE_V1_TO_V2_MAPPING[`${ref.predicateId}\u0000${ref.schemaVersion}`];
  }
  return undefined;
}

export function assertPredicateCatalogVersionV2(catalogVersion: string): void {
  if (catalogVersion !== CIP_PREDICATE_CATALOG_V2_VERSION) {
    throw new Error(`unsupported predicate catalog version: ${catalogVersion}`);
  }
}

export function conductEventAllowedForPredicate(
  predicate: CivicPredicateDefinitionV2,
  eventKind: string,
): boolean {
  return predicate.allowedConductEventKinds.includes(eventKind as CipConductEventKindV1);
}