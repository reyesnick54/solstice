import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { asKnown } from '../graph/query.ts';
import type { CegBindsEdge, CegCreatesEdge, CegEdge } from '../graph/edges.ts';
import type { CegCommitmentNode } from '../graph/nodes.ts';
import { measureTracePassesI3 } from '../gate/i3-scan.ts';
import type { ApproveLensVersionDecision } from './board-decisions.ts';
import { digestBoardDecision } from './board-decisions.ts';
import { digestMeasureResult } from './digest.ts';
import type { MeasureComputationContext } from './context.ts';
import { resolveAdmission, resolveCommitmentNode, resolveSnapshot } from './trace-resolve.ts';
import type {
  ByteSpanExcerpt,
  MeasureObservation,
  MeasureResult,
  SnapshotRecord,
  SourceAdmissionRecord,
} from './types.ts';

export type TraceObservationLeaf = {
  readonly path: string;
  readonly claimId: string;
  readonly statusTransition: MeasureObservation['statusTransition'];
  readonly gateDecisionWitness: MeasureObservation['gateDecisionWitness'];
  readonly evidenceState: {
    readonly weightsDecisionId: string;
    readonly weightsDecisionDigest: string;
    readonly snapshotId: string;
    readonly snapshotDigest: string;
  };
  readonly observerCorroborationDigest: string | null;
  readonly resolved: boolean;
};

export type TraceCommitmentLeaf = {
  readonly path: string;
  readonly commitmentNodeId: string;
  readonly commitment: CegCommitmentNode;
  readonly byteSpanRefs: CegCommitmentNode['byteSpanRefs'];
  readonly createsEdge: CegCreatesEdge | null;
  readonly bindsEdge: CegBindsEdge | null;
  readonly assignDomainDecisionDigest: string;
  readonly resolved: boolean;
};

export type TraceSourceLeaf = {
  readonly path: string;
  readonly sourceId: string;
  readonly admission: SourceAdmissionRecord;
  readonly snapshot: SnapshotRecord;
  readonly excerptDigests: readonly string[];
  readonly resolved: boolean;
};

export type MeasureTrace = {
  readonly result: MeasureResult;
  readonly lensVersion: string;
  readonly approveLensDecision: ApproveLensVersionDecision;
  readonly methodDigest: string;
  readonly commitments: readonly TraceCommitmentLeaf[];
  readonly observations: readonly TraceObservationLeaf[];
  readonly sources: readonly TraceSourceLeaf[];
  readonly complete: boolean;
  readonly missingPath: string | null;
  readonly traceDigest: string;
};

function findEdge(
  edges: readonly CegEdge[],
  kind: 'CREATES' | 'BINDS',
  commitmentNodeId: string,
): CegCreatesEdge | CegBindsEdge | null {
  for (const edge of edges) {
    if (kind === 'CREATES' && edge.kind === 'CREATES' && edge.toNodeId === commitmentNodeId) {
      return edge;
    }
    if (kind === 'BINDS' && edge.kind === 'BINDS' && edge.fromNodeId === commitmentNodeId) {
      return edge;
    }
  }
  return null;
}

function buildTraceCommitments(
  ctx: MeasureComputationContext,
  asOf: UtcInstant,
): TraceCommitmentLeaf[] {
  const projected = asKnown(
    [...ctx.graphNodes.nodes.values()],
    [...ctx.graphEdges.edges.values()],
    asOf,
  );
  const edges = projected.edges;
  const leaves: TraceCommitmentLeaf[] = [];
  for (const binding of ctx.domainBindings) {
    const resolved = resolveCommitmentNode(ctx.graphNodes, ctx.graphEdges, binding.commitmentNodeId, asOf);
    const creates = findEdge(edges, 'CREATES', binding.commitmentNodeId) as CegCreatesEdge | null;
    const binds = findEdge(edges, 'BINDS', binding.commitmentNodeId) as CegBindsEdge | null;
    const path = `commitments.${binding.commitmentNodeId}`;
    leaves.push(
      Object.freeze({
        path,
        commitmentNodeId: binding.commitmentNodeId,
        commitment: resolved.ok ? resolved.node : (null as unknown as CegCommitmentNode),
        byteSpanRefs: resolved.ok ? resolved.node.byteSpanRefs : Object.freeze([]),
        createsEdge: creates,
        bindsEdge: binds,
        assignDomainDecisionDigest: binding.domainDecisionDigest,
        resolved: resolved.ok && binds !== null,
      }),
    );
  }
  return leaves;
}

function buildTraceObservations(ctx: MeasureComputationContext): TraceObservationLeaf[] {
  const weightsDigest = digestBoardDecision(ctx.weightsDecision);
  return ctx.observations.map((obs, index) => {
    const snap = resolveSnapshot(ctx.snapshots, obs.snapshotId);
    const path = `observations[${index}]`;
    return Object.freeze({
      path,
      claimId: obs.claim.claimId as string,
      statusTransition: obs.statusTransition,
      gateDecisionWitness: obs.gateDecisionWitness,
      evidenceState: Object.freeze({
        weightsDecisionId: ctx.weightsDecision.weightsDecisionId,
        weightsDecisionDigest: weightsDigest,
        snapshotId: obs.snapshotId,
        snapshotDigest: snap?.snapshotDigest ?? '',
      }),
      observerCorroborationDigest: obs.observerCorroborationDigest,
      resolved: snap !== null && obs.gateDecisionWitness !== null,
    });
  });
}

function buildTraceSources(ctx: MeasureComputationContext): TraceSourceLeaf[] {
  const bySource = new Map<string, { excerpts: ByteSpanExcerpt[]; snapshotId: string }>();
  for (const obs of ctx.observations) {
    const bucket = bySource.get(obs.sourceId) ?? { excerpts: [], snapshotId: obs.snapshotId };
    bucket.excerpts.push(...obs.byteSpanExcerpts);
    bySource.set(obs.sourceId, bucket);
  }
  const leaves: TraceSourceLeaf[] = [];
  let index = 0;
  for (const [sourceId, bucket] of bySource) {
    const admission = resolveAdmission(ctx.admissions, sourceId);
    const snapshot = resolveSnapshot(ctx.snapshots, bucket.snapshotId);
    const path = `sources[${index}]`;
    index += 1;
    leaves.push(
      Object.freeze({
        path,
        sourceId,
        admission: admission ?? { sourceId, admissionDigest: '' },
        snapshot: snapshot ?? { snapshotId: bucket.snapshotId, snapshotDigest: '' },
        excerptDigests: Object.freeze(bucket.excerpts.map((row) => row.excerptDigest)),
        resolved: admission !== null && snapshot !== null,
      }),
    );
  }
  return leaves;
}

function firstMissing(trace: Omit<MeasureTrace, 'complete' | 'missingPath' | 'traceDigest'>): string | null {
  for (const leaf of trace.commitments) {
    if (!leaf.resolved) {
      return leaf.path;
    }
  }
  for (const leaf of trace.observations) {
    if (!leaf.resolved) {
      return leaf.path;
    }
  }
  for (const leaf of trace.sources) {
    if (!leaf.resolved) {
      return leaf.path;
    }
  }
  return null;
}

function digestTraceBody(
  body: Omit<MeasureTrace, 'traceDigest' | 'complete' | 'missingPath'>,
): string {
  const payload = {
    resultDigest: digestMeasureResult(body.result),
    lensVersion: body.lensVersion,
    methodDigest: body.methodDigest,
    approveLensDecisionDigest: digestBoardDecision(body.approveLensDecision),
    commitments: body.commitments.map((leaf) => ({
      commitmentNodeId: leaf.commitmentNodeId,
      assignDomainDecisionDigest: leaf.assignDomainDecisionDigest,
      resolved: leaf.resolved,
    })),
    observations: body.observations.map((leaf) => ({
      claimId: leaf.claimId,
      resolved: leaf.resolved,
    })),
    sources: body.sources.map((leaf) => ({
      sourceId: leaf.sourceId,
      resolved: leaf.resolved,
    })),
  };
  return civicRecordDigest('sunrey/civic/measure_trace/v1', payload);
}

export function explainMeasure(result: MeasureResult, ctx: MeasureComputationContext): MeasureTrace {
  const approve = ctx.boardDecisions.find((row) => row.decisionKind === 'APPROVE_LENS_VERSION');
  if (!approve || approve.decisionKind !== 'APPROVE_LENS_VERSION') {
    throw new Error('missing APPROVE_LENS_VERSION');
  }
  const commitments = buildTraceCommitments(ctx, ctx.asOf);
  const observations = buildTraceObservations(ctx);
  const sources = buildTraceSources(ctx);
  const partial = Object.freeze({
    result,
    lensVersion: ctx.lens.lensVersion,
    approveLensDecision: approve,
    methodDigest: ctx.lens.methodDigest,
    commitments,
    observations,
    sources,
  });
  const missingPath = firstMissing(partial);
  const complete = missingPath === null;
  const traceDigest = digestTraceBody(partial);
  return Object.freeze({
    ...partial,
    complete,
    missingPath,
    traceDigest,
  });
}

export function tracePassesI3(trace: MeasureTrace & Record<string, unknown>): boolean {
  return measureTracePassesI3([trace]);
}

export type PublishableVerdict =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string; readonly missingPath?: string };

export function tracePublicationVerdict(
  trace: MeasureTrace,
  result: MeasureResult = trace.result,
): PublishableVerdict {
  if (!tracePassesI3(trace)) {
    return Object.freeze({ ok: false, reason: 'i3_trace_scan_failed' });
  }
  const measured = result.figures.some((figure) => figure.kind === 'MEASURED');
  if (!measured) {
    return Object.freeze({ ok: true });
  }
  if (!trace.complete || trace.missingPath) {
    return Object.freeze({
      ok: false,
      reason: 'incomplete_trace',
      missingPath: trace.missingPath ?? 'unknown',
    });
  }
  if (result.figures.some((figure) => figure.kind === 'MEASURED' && figure.stability === 'UNSTABLE')) {
    return Object.freeze({ ok: false, reason: 'unstable_measure_result' });
  }
  return Object.freeze({ ok: true });
}