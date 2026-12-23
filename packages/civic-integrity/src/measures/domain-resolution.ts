import type { UtcInstant } from '@solstice/domain';

import type { CegEdge } from '../graph/edges.ts';
import type { CegNode } from '../graph/nodes.ts';
import { queryCegEdges, queryCegNodes, type CegGraphQueryMode } from '../graph/query.ts';
import { compareCodeUnits } from './common.ts';
import type { AssignCommitmentDomainPayload, BoardDecisionV1 } from './board.ts';

export function domainOf(
  decisions: readonly BoardDecisionV1[],
  commitmentNodeId: string,
  asOf: UtcInstant,
  mode: CegGraphQueryMode = 'asKnown',
): string | null {
  const at = asOf;
  const assignmentDecisions = decisions
    .filter((d) => d.kind === 'ASSIGN_COMMITMENT_DOMAIN' && compareCodeUnits(d.effectiveFrom, at) <= 0)
    .sort((a, b) => compareCodeUnits(a.effectiveFrom, b.effectiveFrom));
  let domainId: string | null = null;
  for (const decision of assignmentDecisions) {
    const payload = decision.payload as AssignCommitmentDomainPayload;
    if (commitmentNodeId in payload.assignments) {
      domainId = payload.assignments[commitmentNodeId] ?? null;
    }
  }
  return domainId;
}

export function commitmentsInDomain(
  nodes: readonly CegNode[],
  edges: readonly CegEdge[],
  subjectNodeId: string,
  domainId: string,
  asOf: UtcInstant,
  decisions: readonly BoardDecisionV1[],
  mode: CegGraphQueryMode = 'asKnown',
): readonly string[] {
  const activeNodes = queryCegNodes(nodes, mode, asOf);
  const commitmentIds = activeNodes
    .filter((node) => node.kind === 'COMMITMENT' && node.subjectNodeId === subjectNodeId)
    .map((node) => node.nodeId);
  const inDomain = commitmentIds.filter((id) => domainOf(decisions, id, asOf, mode) === domainId);
  return Object.freeze([...inDomain].sort(compareCodeUnits));
}