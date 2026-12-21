import type { CegPredicateRef, CegUnitRef } from '../nodes.ts';

export const CIP_PREDICATE_CATALOG_VERSION = 'cip.predicate.catalog.v1' as const;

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