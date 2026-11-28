import type { SettlementDependencyEdge, SettlementLeg } from './types.ts';
import type { AtlasSettlementLegId } from './ids.ts';

export type DependencyGraphValidation =
  | { readonly valid: true; readonly executionOrder: readonly AtlasSettlementLegId[] }
  | { readonly valid: false; readonly reason: string };

function buildAdjacency(
  legs: readonly SettlementLeg[],
  edges: readonly SettlementDependencyEdge[],
): Map<AtlasSettlementLegId, readonly AtlasSettlementLegId[]> {
  const byLeg = new Map<AtlasSettlementLegId, AtlasSettlementLegId[]>();
  for (const leg of legs) {
    byLeg.set(leg.legId, [...leg.prerequisiteLegIds]);
  }
  for (const edge of edges) {
    const list = byLeg.get(edge.dependentLegId) ?? [];
    if (!list.includes(edge.prerequisiteLegId)) {
      byLeg.set(edge.dependentLegId, [...list, edge.prerequisiteLegId]);
    }
  }
  return byLeg;
}

/**
 * Validates settlement dependencies and returns a deterministic topological order.
 * Fails closed on cycles or references to missing legs.
 */
export function validateSettlementDependencyGraph(
  legs: readonly SettlementLeg[],
  edges: readonly SettlementDependencyEdge[],
): DependencyGraphValidation {
  const legIds = new Set(legs.map((l) => l.legId));
  for (const edge of edges) {
    if (!legIds.has(edge.prerequisiteLegId) || !legIds.has(edge.dependentLegId)) {
      return { valid: false, reason: 'dependency references unknown leg' };
    }
    if (edge.prerequisiteLegId === edge.dependentLegId) {
      return { valid: false, reason: 'self-dependent leg' };
    }
  }

  const prerequisites = buildAdjacency(legs, edges);
  const inDegree = new Map<AtlasSettlementLegId, number>();
  for (const leg of legs) {
    inDegree.set(leg.legId, prerequisites.get(leg.legId)?.length ?? 0);
  }

  const ready = [...legs].filter((l) => (inDegree.get(l.legId) ?? 0) === 0).map((l) => l.legId);
  ready.sort((a, b) => a.localeCompare(b));
  const order: AtlasSettlementLegId[] = [];
  const dependents = new Map<AtlasSettlementLegId, AtlasSettlementLegId[]>();
  for (const leg of legs) {
    for (const prereq of prerequisites.get(leg.legId) ?? []) {
      const bucket = dependents.get(prereq) ?? [];
      bucket.push(leg.legId);
      dependents.set(prereq, bucket);
    }
  }

  while (ready.length > 0) {
    const current = ready.shift()!;
    order.push(current);
    for (const next of dependents.get(current) ?? []) {
      const nextDegree = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDegree);
      if (nextDegree === 0) {
        ready.push(next);
      }
    }
    ready.sort((a, b) => a.localeCompare(b));
  }

  if (order.length !== legs.length) {
    return { valid: false, reason: 'circular settlement dependency detected' };
  }

  return Object.freeze({ valid: true, executionOrder: Object.freeze(order) });
}

export function legPrerequisitesSatisfied(
  leg: SettlementLeg,
  finalizedLegIds: ReadonlySet<AtlasSettlementLegId>,
): boolean {
  return leg.prerequisiteLegIds.every((id) => finalizedLegIds.has(id));
}