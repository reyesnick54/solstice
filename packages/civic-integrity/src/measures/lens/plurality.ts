import type { UtcInstant } from '@solstice/domain';

import { compareCodeUnits } from '../fixed-public.ts';
import type { LensVersion, LensVersionStatus } from './registry.ts';

export type PublishableLensesResult =
  | Readonly<{
      readonly kind: 'PUBLISHABLE';
      readonly lenses: readonly LensVersion[];
    }>
  | Readonly<{
      readonly kind: 'NOT_PUBLISHABLE';
      readonly reason: string;
    }>;

function isActive(status: LensVersionStatus, asOf: UtcInstant, approvedAtUtc: string): boolean {
  if (status === 'RETIRED') {
    return false;
  }
  return approvedAtUtc <= asOf;
}

function lensesCoverDomain(lenses: readonly LensVersion[], domainId: string): readonly LensVersion[] {
  return Object.freeze(lenses.filter((lv) => lv.spec.domainIds.includes(domainId)));
}

function independenceKey(lv: LensVersion): string {
  return `${lv.spec.estimator}\0${lv.spec.evidenceWeightsDecisionId}`;
}

export function lensesAreIndependent(a: LensVersion, b: LensVersion): boolean {
  return (
    a.spec.estimator !== b.spec.estimator ||
    a.spec.evidenceWeightsDecisionId !== b.spec.evidenceWeightsDecisionId
  );
}

export function publishableLensesFor(input: {
  readonly lenses: readonly LensVersion[];
  readonly domainId: string;
  readonly asOf: UtcInstant;
}): PublishableLensesResult {
  const covering = lensesCoverDomain(input.lenses, input.domainId)
    .filter((lv) => isActive(lv.status, input.asOf, lv.approvedAtUtc))
    .sort((a, b) => compareCodeUnits(a.spec.lensId, b.spec.lensId));
  if (covering.length < 2) {
    return Object.freeze({
      kind: 'NOT_PUBLISHABLE',
      reason: 'fewer than two active approved lenses cover this domain',
    });
  }
  const keys = new Set<string>();
  for (const lv of covering) {
    keys.add(independenceKey(lv));
  }
  if (keys.size < 2) {
    return Object.freeze({
      kind: 'NOT_PUBLISHABLE',
      reason: 'fewer than two independent lenses (estimator or evidence weights decision must differ)',
    });
  }
  return Object.freeze({
    kind: 'PUBLISHABLE',
    lenses: covering,
  });
}