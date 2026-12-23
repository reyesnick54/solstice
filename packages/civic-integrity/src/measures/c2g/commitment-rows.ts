import type { UtcInstant } from '@solstice/domain';

import { createHash } from 'node:crypto';

import type { CegKnownGraph } from '../../graph/conduct/projection.ts';
import { asKnown } from '../../graph/conduct/projection.ts';
import { compareUtcInstant } from '../../graph/time.ts';
import type { CegCommitmentNode, CegEventNode } from '../../graph/nodes.ts';
import { parsePolicyDomainFromScope, type CivicPolicyDomainId } from '../domains.ts';
import {
  evidenceStrengthFromClaimStatus,
  weightForStrength,
  type EvidenceWeightTable,
} from '../evidence-weights.ts';
import type { Claim } from '../../status/status.ts';
import { floorDiv, q, qdiv } from '../../verification/fixed.ts';

export const CIP_MEASURES_KAPPA_MIN_Q32 = 1n << 31n; // 0.5 in Q32.32

export type CommitmentBoundKind = 'FLOOR' | 'CEILING' | 'OCCURRENCE';

export type C2gCommitmentRow = Readonly<{
  readonly commitmentNodeId: string;
  readonly policyDomainId: CivicPolicyDomainId;
  readonly boundKind: CommitmentBoundKind;
  readonly due: boolean;
  readonly gapQ32: bigint;
  readonly evidenceWeightQ32: bigint;
  readonly eligibleForCoverage: boolean;
}>;

const ACHIEVED_PREFIX = 'cip.fixture.achieved_minor=';

function boundKindFromScope(scope: string): CommitmentBoundKind {
  if (scope.includes('cip.bound.CEILING')) {
    return 'CEILING';
  }
  if (scope.includes('cip.bound.OCCURRENCE')) {
    return 'OCCURRENCE';
  }
  return 'FLOOR';
}

function achievedMinorForCommitment(
  graph: CegKnownGraph,
  commitmentNodeId: string,
  asOf: UtcInstant,
): bigint {
  const projected = asKnown(graph, asOf);
  for (const edge of projected.edges.edges.values()) {
    if (edge.kind !== 'CONCERNS' || edge.toNodeId !== commitmentNodeId) {
      continue;
    }
    const event = projected.nodes.nodes.get(edge.fromNodeId);
    if (!event || event.kind !== 'EVENT') {
      continue;
    }
    const summary = event.summary;
    const index = summary.indexOf(ACHIEVED_PREFIX);
    if (index >= 0) {
      const raw = summary.slice(index + ACHIEVED_PREFIX.length).split(/[;, ]/)[0] ?? '0';
      return BigInt(raw);
    }
  }
  return 0n;
}

function gapQ32ForCommitment(
  commitment: CegCommitmentNode,
  boundKind: CommitmentBoundKind,
  achievedMinor: bigint,
): bigint {
  const target = commitment.targetValueMinor;
  if (target <= 0n) {
    return 0n;
  }
  if (boundKind === 'OCCURRENCE') {
    return achievedMinor >= 1n ? 0n : 1n << 32n;
  }
  if (boundKind === 'CEILING') {
    if (achievedMinor <= target) {
      return 0n;
    }
    return qdiv(achievedMinor - target, target);
  }
  if (achievedMinor >= target) {
    return 0n;
  }
  return qdiv(target - achievedMinor, target);
}

function claimsForCommitment(graph: CegKnownGraph, commitmentNodeId: string, asOf: UtcInstant): readonly string[] {
  const projected = asKnown(graph, asOf);
  const claimNodeIds: string[] = [];
  for (const edge of projected.edges.edges.values()) {
    if (edge.kind === 'CONCERNS' && edge.toNodeId === commitmentNodeId) {
      const from = projected.nodes.nodes.get(edge.fromNodeId);
      if (from?.kind === 'CLAIM') {
        claimNodeIds.push(from.nodeId);
      }
    }
  }
  return Object.freeze(claimNodeIds.sort());
}

function evidenceWeightForCommitment(
  weights: EvidenceWeightTable,
  graph: CegKnownGraph,
  commitmentNodeId: string,
  asOf: UtcInstant,
  claimsByNodeId: ReadonlyMap<string, Claim>,
): bigint {
  let maxWeight = 0n;
  for (const claimNodeId of claimsForCommitment(graph, commitmentNodeId, asOf)) {
    const claim = claimsByNodeId.get(claimNodeId);
    if (!claim) {
      continue;
    }
    const strength = evidenceStrengthFromClaimStatus(claim.status);
    const w = weightForStrength(weights, strength);
    if (w > maxWeight) {
      maxWeight = w;
    }
  }
  return maxWeight;
}

export function buildC2gCommitmentRows(input: {
  readonly graph: CegKnownGraph;
  readonly subjectNodeId: string;
  readonly policyDomainId: CivicPolicyDomainId;
  readonly asOf: UtcInstant;
  readonly weights: EvidenceWeightTable;
  readonly graceDays: number;
  readonly claimsByNodeId: ReadonlyMap<string, Claim>;
}): readonly C2gCommitmentRow[] {
  const projected = asKnown(input.graph, input.asOf);
  const rows: C2gCommitmentRow[] = [];
  for (const node of projected.nodes.nodes.values()) {
    if (node.kind !== 'COMMITMENT' || node.subjectNodeId !== input.subjectNodeId) {
      continue;
    }
    const domainId = parsePolicyDomainFromScope(node.scope);
    if (domainId !== input.policyDomainId) {
      continue;
    }
    const boundKind = boundKindFromScope(node.scope);
    const graceEnd = node.deadline;
    const due = compareUtcInstant(input.asOf, graceEnd) >= 0;
    const achieved = achievedMinorForCommitment(projected, node.nodeId, input.asOf);
    const gapQ32 = gapQ32ForCommitment(node, boundKind, achieved);
    const evidenceWeightQ32 = evidenceWeightForCommitment(
      input.weights,
      projected,
      node.nodeId,
      input.asOf,
      input.claimsByNodeId,
    );
    rows.push(
      Object.freeze({
        commitmentNodeId: node.nodeId,
        policyDomainId: domainId,
        boundKind,
        due,
        gapQ32,
        evidenceWeightQ32,
        eligibleForCoverage: due,
      }),
    );
  }
  return Object.freeze(rows.sort((a, b) => a.commitmentNodeId.localeCompare(b.commitmentNodeId)));
}

export function coverageQ32ForRows(rows: readonly C2gCommitmentRow[], wMinQ32 = 1n << 31n): bigint {
  const eligible = rows.filter((row) => row.eligibleForCoverage);
  if (eligible.length === 0) {
    return 0n;
  }
  const sufficient = eligible.filter((row) => row.evidenceWeightQ32 >= wMinQ32);
  return q(BigInt(sufficient.length), BigInt(eligible.length));
}

export function measureReplaySeed(input: {
  readonly lensId: string;
  readonly policyDomainId: string;
  readonly subjectNodeId: string;
  readonly graphSnapshotDigest: string;
}): Uint8Array {
  const payload = [
    input.lensId,
    input.policyDomainId,
    input.subjectNodeId,
    input.graphSnapshotDigest,
  ].join('\0');
  return createHash('sha256').update(payload, 'utf8').digest();
}
