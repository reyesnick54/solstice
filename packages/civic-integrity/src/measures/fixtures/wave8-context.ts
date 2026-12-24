import { asUtcInstant } from '@solstice/domain';
import { q } from '../../verification/fixed.ts';
import { createCegEdgeStore, type CegBindsEdge, type CegCreatesEdge } from '../../graph/edges.ts';
import { createCegNodeStore, type CegCommitmentNode, type CegInstrumentNode, type CegSubjectNode } from '../../graph/nodes.ts';
import { CIP_PREDICATE_CATALOG_VERSION } from '../../graph/predicates/catalog.ts';
import {
  digestBoardDecision,
  type ApproveLensVersionDecision,
  type AssignCommitmentDomainDecision,
  type EvidenceWeightsDecision,
} from '../board-decisions.ts';
import type { MeasureComputationContext } from '../context.ts';
import { WAVE8_FIXTURE_LENS_BAYES, WAVE8_FIXTURE_LENS_STRICT } from '../lens.ts';
import type { MeasureObservation } from '../types.ts';
import { corroboratedFixtureClaim, wave8FixtureRecordedAt } from './wave8-claims.ts';

const AS_OF = asUtcInstant('2026-04-16T00:00:00.000Z');
const T0 = asUtcInstant('2026-01-01T00:00:00Z');
const T1 = asUtcInstant('2026-01-02T00:00:00Z');
// Deadline before AS_OF: only due commitments are measured (P8.5).
const T2 = asUtcInstant('2026-03-31T23:59:59Z');

function subject(): CegSubjectNode {
  return Object.freeze({
    nodeId: 'ceg.subject.wave8.alpina',
    kind: 'SUBJECT',
    subjectType: 'PUBLIC_AUTHORITY',
    institutionRef: 'institution:alpina-finance',
    displayLabel: 'Alpina Finance Authority',
    legalReviewState: 'RESEARCH_REQUIRED',
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
  });
}

function instrument(): CegInstrumentNode {
  return Object.freeze({
    nodeId: 'ceg.instrument.wave8.budget',
    kind: 'INSTRUMENT',
    instrumentKind: 'BUDGET',
    instrumentRef: 'instrument:wave8-budget',
    title: 'Wave 8 Fixture Budget',
    legalReviewState: 'RESEARCH_REQUIRED',
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
  });
}

function commitment(id: string, target: bigint): CegCommitmentNode {
  return Object.freeze({
    nodeId: `ceg.commit.wave8.${id}`,
    kind: 'COMMITMENT',
    commitmentRef: `commitment:wave8-${id}`,
    subjectNodeId: subject().nodeId,
    instrumentNodeId: instrument().nodeId,
    predicate: Object.freeze({
      predicateId: 'cip.predicate.allocate_amount_by_date.v1',
      schemaVersion: '1',
    }),
    unit: Object.freeze({ unitId: 'cip.unit.currency_minor.v1', dimension: 'MONETARY_MINOR' }),
    targetValueMinor: target,
    deadline: T2,
    scope: `programme:wave8-${id}`,
    byteSpanRefs: Object.freeze([
      Object.freeze({
        snapshotId: 'civic.snap.wave8.budget',
        offset: 0n,
        length: 10n,
        contentSha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      }),
    ]),
    description: `Fixture commitment ${id}`,
    legalReviewState: 'RESEARCH_REQUIRED',
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
  });
}

function createsEdge(commitmentNodeId: string): CegCreatesEdge {
  return Object.freeze({
    edgeId: `ceg.edge.wave8.creates.${commitmentNodeId}`,
    kind: 'CREATES',
    fromNodeId: instrument().nodeId,
    toNodeId: commitmentNodeId,
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
  });
}

function bindsEdge(commitmentNodeId: string): CegBindsEdge {
  return Object.freeze({
    edgeId: `ceg.edge.wave8.binds.${commitmentNodeId}`,
    kind: 'BINDS',
    fromNodeId: commitmentNodeId,
    toNodeId: subject().nodeId,
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
  });
}

function observationInput(
  claimKey: string,
  commitmentNodeId: string,
  observedMinor: bigint,
  weightKey: string,
): { obs: MeasureObservation; weightKey: string; weightQ32: bigint } {
  const { claim, witness } = corroboratedFixtureClaim(claimKey);
  const transition = claim.statusHistory[claim.statusHistory.length - 1]!;
  return {
    obs: Object.freeze({
      claim,
      commitmentNodeId,
      observedValueMinor: observedMinor,
      sourceId: 'civic.src.wave8.budget',
      snapshotId: 'civic.snap.wave8.budget',
      byteSpanExcerpts: Object.freeze([
        Object.freeze({
          snapshotId: 'civic.snap.wave8.budget',
          offset: 0n,
          length: 8n,
          excerptDigest: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        }),
      ]),
      observerCorroborationDigest: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
      statusAsOf: claim.status,
      statusTransition: transition,
      gateDecisionWitness: witness,
    }),
    weightKey: claim.claimId as string,
    weightQ32: q(60n, 100n),
  };
}

export function buildWave8MeasureContext(seed = 'wave8-fixture-seed'): MeasureComputationContext {
  const c1 = commitment('c1', 1_000n);
  const c2 = commitment('c2', 1_000n);
  const c3 = commitment('c3', 1_000n);
  const nodes = createCegNodeStore([subject(), instrument(), c1, c2, c3]);
  const edges = createCegEdgeStore([
    createsEdge(c1.nodeId),
    createsEdge(c2.nodeId),
    createsEdge(c3.nodeId),
    bindsEdge(c1.nodeId),
    bindsEdge(c2.nodeId),
    bindsEdge(c3.nodeId),
  ]);

  const o1 = observationInput('c1', c1.nodeId, 800n, 'c1');
  const o2 = observationInput('c2', c2.nodeId, 900n, 'c2');
  const o3 = observationInput('c3', c3.nodeId, 950n, 'c3');
  const observations = Object.freeze([o1.obs, o2.obs, o3.obs]);

  const approve: ApproveLensVersionDecision = Object.freeze({
    schemaVersion: 'cip.board_decision.v1',
    decisionKind: 'APPROVE_LENS_VERSION',
    decisionId: 'bd.approve.wave8.lens',
    recordedAtUtc: '2026-03-01T00:00:00.000Z',
    legalReviewState: 'RESEARCH_REQUIRED',
    lensId: WAVE8_FIXTURE_LENS_STRICT.lensId,
    lensVersion: WAVE8_FIXTURE_LENS_STRICT.lensVersion,
    methodDigest: WAVE8_FIXTURE_LENS_STRICT.methodDigest,
  });

  const domain = 'public_finance';
  const subjectId = 'institution:alpina-finance';
  const domainDecisions = [c1, c2, c3].map((node) =>
    Object.freeze({
      schemaVersion: 'cip.board_decision.v1' as const,
      decisionKind: 'ASSIGN_COMMITMENT_DOMAIN' as const,
      decisionId: `bd.domain.${node.nodeId}`,
      recordedAtUtc: '2026-03-01T00:00:00.000Z',
      legalReviewState: 'RESEARCH_REQUIRED' as const,
      commitmentNodeId: node.nodeId,
      policyDomainId: domain,
      subjectId,
    }),
  );

  const weights: EvidenceWeightsDecision = Object.freeze({
    schemaVersion: 'cip.board_decision.v1',
    decisionKind: 'EVIDENCE_WEIGHTS',
    decisionId: 'bd.weights.strict',
    recordedAtUtc: '2026-03-01T00:00:00.000Z',
    legalReviewState: 'RESEARCH_REQUIRED',
    weightsDecisionId: 'weights.strict',
    label: 'strict',
    weightsByClaimId: Object.freeze({
      [o1.weightKey]: o1.weightQ32.toString(),
      [o2.weightKey]: o2.weightQ32.toString(),
      [o3.weightKey]: o3.weightQ32.toString(),
    }),
  });

  const weightsLenient: EvidenceWeightsDecision = Object.freeze({
    ...weights,
    decisionId: 'bd.weights.lenient',
    weightsDecisionId: 'weights.lenient',
    label: 'lenient',
    weightsByClaimId: Object.freeze({
      [o1.weightKey]: q(40n, 100n).toString(),
      [o2.weightKey]: q(40n, 100n).toString(),
      [o3.weightKey]: q(40n, 100n).toString(),
    }),
  });

  const bindings = domainDecisions.map((decision) =>
    Object.freeze({
      commitmentNodeId: decision.commitmentNodeId,
      policyDomainId: decision.policyDomainId,
      subjectId: decision.subjectId,
      domainDecisionDigest: digestBoardDecision(decision),
    }),
  );

  return Object.freeze({
    asOf: AS_OF,
    lens: WAVE8_FIXTURE_LENS_STRICT,
    seed,
    weightsDecision: weights,
    boardDecisions: Object.freeze([approve, ...domainDecisions, weights, weightsLenient]),
    graphNodes: nodes,
    graphEdges: edges,
    domainBindings: Object.freeze(bindings),
    observations,
    admissions: Object.freeze([
      Object.freeze({
        sourceId: 'civic.src.wave8.budget',
        admissionDigest: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
      }),
    ]),
    snapshots: Object.freeze([
      Object.freeze({
        snapshotId: 'civic.snap.wave8.budget',
        snapshotDigest: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
      }),
    ]),
    approveLensDigest: digestBoardDecision(approve),
  });
}

export function buildWave8ComparisonContexts(): readonly MeasureComputationContext[] {
  const strict = buildWave8MeasureContext('wave8-lens-strict');
  const bayesBase = buildWave8MeasureContext('wave8-lens-bayes');
  const lenientWeights = bayesBase.boardDecisions.find(
    (d): d is EvidenceWeightsDecision => d.decisionKind === 'EVIDENCE_WEIGHTS' && d.decisionId === 'bd.weights.lenient',
  );
  if (!lenientWeights) {
    throw new Error('wave8 fixture: lenient weights decision missing');
  }
  const approveBayes: ApproveLensVersionDecision = Object.freeze({
    schemaVersion: 'cip.board_decision.v1',
    decisionKind: 'APPROVE_LENS_VERSION',
    decisionId: 'bd.approve.wave8.lens.bayes',
    recordedAtUtc: '2026-03-01T00:00:00.000Z',
    legalReviewState: 'RESEARCH_REQUIRED',
    lensId: WAVE8_FIXTURE_LENS_BAYES.lensId,
    lensVersion: WAVE8_FIXTURE_LENS_BAYES.lensVersion,
    methodDigest: WAVE8_FIXTURE_LENS_BAYES.methodDigest,
  });
  // Independent second lens: different estimator and a different evidence-weights decision.
  const bayes: MeasureComputationContext = Object.freeze({
    ...bayesBase,
    lens: WAVE8_FIXTURE_LENS_BAYES,
    weightsDecision: lenientWeights,
    boardDecisions: Object.freeze([
      approveBayes,
      ...bayesBase.boardDecisions.filter((d) => d.decisionKind !== 'APPROVE_LENS_VERSION'),
    ]),
    approveLensDigest: digestBoardDecision(approveBayes),
  });
  return Object.freeze([strict, bayes]);
}

export { AS_OF as WAVE8_FIXTURE_AS_OF, wave8FixtureRecordedAt };