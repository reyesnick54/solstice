import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';
import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { CrossRailLegKind, CrossRailLegState } from './taxonomy.ts';
import type { CrossRailSettlementGraph, CrossRailSettlementLeg } from './types.ts';

export type LegTemplate = {
  readonly legId: string;
  readonly kind: CrossRailLegKind;
  readonly irreversible: boolean;
  readonly prerequisiteLegIds: readonly string[];
  readonly amountMinor: bigint;
  readonly currency: CurrencyCode;
};

export function buildCrossRailDependencyGraph(input: {
  readonly orchestrationId: string;
  readonly capsuleCommitmentId: string;
  readonly legTemplates: readonly LegTemplate[];
}): CrossRailSettlementGraph {
  const legs: CrossRailSettlementLeg[] = input.legTemplates.map((t) =>
    Object.freeze({
      legId: t.legId,
      kind: t.kind,
      state: 'PENDING' as CrossRailLegState,
      prerequisiteLegIds: Object.freeze([...t.prerequisiteLegIds]),
      irreversible: t.irreversible,
      fundingEvidenceId: null,
      ascLegCommitment: commitCanonical({
        domain: 'prism.cross-rail.leg.v1',
        orchestrationId: input.orchestrationId,
        legId: t.legId,
        kind: t.kind,
      }),
      amountMinor: t.amountMinor,
      currency: t.currency,
    }),
  );
  return Object.freeze({
    orchestrationId: input.orchestrationId,
    legs: Object.freeze(legs),
    capsuleCommitmentId: input.capsuleCommitmentId,
  });
}

export function prerequisitesSatisfied(
  graph: CrossRailSettlementGraph,
  legId: string,
): { readonly satisfied: boolean; readonly blockedBy: readonly string[] } {
  const leg = graph.legs.find((row) => row.legId === legId);
  if (!leg) {
    return { satisfied: false, blockedBy: Object.freeze(['leg_not_found']) };
  }
  const blocked: string[] = [];
  for (const prereq of leg.prerequisiteLegIds) {
    const parent = graph.legs.find((row) => row.legId === prereq);
    if (!parent || (parent.state !== 'FINALITY_OBSERVED' && parent.state !== 'RECONCILED')) {
      blocked.push(prereq);
    }
  }
  return Object.freeze({
    satisfied: blocked.length === 0,
    blockedBy: Object.freeze(blocked),
  });
}

export function mayExecuteIrreversibleLeg(graph: CrossRailSettlementGraph, legId: string): boolean {
  const leg = graph.legs.find((row) => row.legId === legId);
  if (!leg || !leg.irreversible) {
    return true;
  }
  const check = prerequisitesSatisfied(graph, legId);
  return check.satisfied;
}

export function advanceLegState(
  graph: CrossRailSettlementGraph,
  legId: string,
  next: CrossRailLegState,
): CrossRailSettlementGraph {
  const legs = graph.legs.map((row) => (row.legId === legId ? Object.freeze({ ...row, state: next }) : row));
  return Object.freeze({ ...graph, legs: Object.freeze(legs) });
}