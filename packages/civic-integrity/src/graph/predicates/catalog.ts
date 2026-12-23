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

// --- Catalog v2 (appended; v1 bytes above are pinned by wave8-observations.test.ts) ---

export const CIP_PREDICATE_CATALOG_VERSION_V2 = 'cip.predicate.catalog.v2' as const;

export type PredicateDirection = 'FLOOR' | 'CEILING';
export type PredicateEvaluationKind = 'QUANTITY' | 'OCCURRENCE';

export type CivicPredicateDefinitionV2 = Readonly<{
  readonly predicateId: string;
  readonly schemaVersion: string;
  readonly description: string;
  readonly requiredTargetUnitDimensions: readonly string[];
  readonly requiresDeadline: boolean;
  readonly requiresScope: boolean;
  readonly direction: PredicateDirection;
  readonly evaluationKind: PredicateEvaluationKind;
}>;

const CATALOG_V2: readonly CivicPredicateDefinitionV2[] = Object.freeze([
  Object.freeze({
    predicateId: 'cip.predicate.allocate_amount_by_date.v1',
    schemaVersion: '1',
    description: 'Allocate amount X to programme P by date D',
    requiredTargetUnitDimensions: ['MONETARY_MINOR'],
    requiresDeadline: true,
    requiresScope: true,
    direction: 'FLOOR' as const,
    evaluationKind: 'QUANTITY' as const,
  }),
  Object.freeze({
    predicateId: 'cip.predicate.publish_report_by_date.v1',
    schemaVersion: '1',
    description: 'Publish report R by date D',
    requiredTargetUnitDimensions: ['COUNT'],
    requiresDeadline: true,
    requiresScope: true,
    direction: 'FLOOR' as const,
    evaluationKind: 'QUANTITY' as const,
  }),
  Object.freeze({
    predicateId: 'cip.predicate.reach_indicator_value_by_date.v1',
    schemaVersion: '1',
    description: 'Reach indicator I at value V by date D',
    requiredTargetUnitDimensions: ['MEASURED_QUANTITY'],
    requiresDeadline: true,
    requiresScope: true,
    direction: 'FLOOR' as const,
    evaluationKind: 'QUANTITY' as const,
  }),
  Object.freeze({
    predicateId: 'cip.predicate.limit_amount_by_date.v1',
    schemaVersion: '1',
    description: 'Limit cumulative spend to amount X by date D',
    requiredTargetUnitDimensions: ['MONETARY_MINOR'],
    requiresDeadline: true,
    requiresScope: true,
    direction: 'CEILING' as const,
    evaluationKind: 'QUANTITY' as const,
  }),
  Object.freeze({
    predicateId: 'cip.predicate.enact_instrument_by_date.v1',
    schemaVersion: '1',
    description: 'Enact instrument I by date D',
    requiredTargetUnitDimensions: ['COUNT'],
    requiresDeadline: true,
    requiresScope: true,
    direction: 'FLOOR' as const,
    evaluationKind: 'OCCURRENCE' as const,
  }),
]);

const byKeyV2 = new Map<string, CivicPredicateDefinitionV2>();
for (const entry of CATALOG_V2) {
  byKeyV2.set(`${entry.predicateId}\0${entry.schemaVersion}`, entry);
}

/** Default v1→v2 semantics for predicates carried forward from catalog v1. */
export const CIP_PREDICATE_V1_TO_V2_DEFAULTS = Object.freeze({
  direction: 'FLOOR' as const,
  evaluationKind: 'QUANTITY' as const,
});

export const CIP_PREDICATE_V1_TO_V2_MAPPING = Object.freeze(
  Object.freeze([
    Object.freeze({ predicateId: 'cip.predicate.allocate_amount_by_date.v1', ...CIP_PREDICATE_V1_TO_V2_DEFAULTS }),
    Object.freeze({ predicateId: 'cip.predicate.publish_report_by_date.v1', ...CIP_PREDICATE_V1_TO_V2_DEFAULTS }),
    Object.freeze({ predicateId: 'cip.predicate.reach_indicator_value_by_date.v1', ...CIP_PREDICATE_V1_TO_V2_DEFAULTS }),
  ]),
);

export function resolvePredicateDefinitionV2(ref: CegPredicateRef): CivicPredicateDefinitionV2 | undefined {
  if (ref.predicateId.length === 0 || ref.schemaVersion.length === 0) {
    return undefined;
  }
  return byKeyV2.get(`${ref.predicateId}\0${ref.schemaVersion}`);
}

export function predicateSemanticsForCommitment(ref: CegPredicateRef): {
  readonly direction: PredicateDirection;
  readonly evaluationKind: PredicateEvaluationKind;
} {
  const v2 = resolvePredicateDefinitionV2(ref);
  if (!v2) {
    throw new TypeError(`no v2 semantics for predicate ${ref.predicateId}@${ref.schemaVersion}`);
  }
  return Object.freeze({ direction: v2.direction, evaluationKind: v2.evaluationKind });
}

export function assertPredicateCatalogVersionV2(catalogVersion: string): void {
  if (catalogVersion !== CIP_PREDICATE_CATALOG_VERSION_V2) {
    throw new Error(`unsupported predicate catalog version: ${catalogVersion}`);
  }
}

/** Allowed conduct event kinds per predicate id (catalogue v2). */
export function allowedConductEventKind(predicateId: string): readonly string[] {
  if (predicateId === 'cip.predicate.allocate_amount_by_date.v1' || predicateId === 'cip.predicate.limit_amount_by_date.v1') {
    return Object.freeze(['BUDGET_EXECUTION_FIGURE']);
  }
  if (predicateId === 'cip.predicate.publish_report_by_date.v1') {
    return Object.freeze(['PUBLICATION']);
  }
  if (predicateId === 'cip.predicate.reach_indicator_value_by_date.v1') {
    return Object.freeze(['STATISTICAL_RELEASE']);
  }
  if (predicateId === 'cip.predicate.enact_instrument_by_date.v1') {
    return Object.freeze(['ENACTMENT']);
  }
  return Object.freeze([]);
}