import { compareCodeUnits } from '../../verification/fixed.ts';
import type { UtcInstant } from '@solstice/domain';

import type { CegGraphSnapshot } from '../../graph/query.ts';
import type { CegCommitmentNode } from '../../graph/nodes.ts';
import type { AssignCommitmentDomainPayload, ApproveDomainTaxonomyPayload, CipPolicyDomain } from './types.ts';
import { decisionInForce, type BoardDecisionLog } from './registry.ts';
import { compareUtcInstant } from '../../graph/time.ts';

export function resolveDomainTaxonomy(
  log: BoardDecisionLog,
  asOf: UtcInstant,
): readonly CipPolicyDomain[] | undefined {
  const decision = decisionInForce(log, 'APPROVE_DOMAIN_TAXONOMY', asOf);
  if (!decision) {
    return undefined;
  }
  const payload = decision.payload as ApproveDomainTaxonomyPayload;
  return payload.domains;
}

export function assignmentForCommitment(
  payload: AssignCommitmentDomainPayload,
  commitmentNodeId: string,
  asOf: UtcInstant,
): string | undefined {
  const rows = payload.assignments.filter(
    (row) => row.commitmentNodeId === commitmentNodeId && compareUtcInstant(row.effectiveAt, asOf) <= 0,
  );
  if (rows.length === 0) {
    return undefined;
  }
  rows.sort((a, b) => {
    const byEffective = compareUtcInstant(b.effectiveAt, a.effectiveAt);
    if (byEffective !== 0) {
      return byEffective;
    }
    return compareCodeUnits(b.domainId, a.domainId);
  });
  return rows[0]!.domainId;
}

export function commitmentsInDomain(input: {
  readonly graph: CegGraphSnapshot;
  readonly subjectNodeId: string;
  readonly domainId: string;
  readonly asOf: UtcInstant;
  readonly board: BoardDecisionLog;
}): readonly CegCommitmentNode[] {
  const assignDecision = decisionInForce(input.board, 'ASSIGN_COMMITMENT_DOMAIN', input.asOf);
  if (!assignDecision) {
    return Object.freeze([]);
  }
  const assignPayload = assignDecision.payload as AssignCommitmentDomainPayload;
  const commitments = input.graph.nodes.filter(
    (node): node is CegCommitmentNode => node.kind === 'COMMITMENT' && node.subjectNodeId === input.subjectNodeId,
  );
  const inDomain = commitments.filter((commitment) => {
    const mapped = assignmentForCommitment(assignPayload, commitment.nodeId, input.asOf);
    return mapped === input.domainId;
  });
  inDomain.sort((a, b) => compareCodeUnits(a.nodeId, b.nodeId));
  return Object.freeze(inDomain);
}