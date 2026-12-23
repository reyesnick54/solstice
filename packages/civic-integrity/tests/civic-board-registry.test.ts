import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  BoardDecisionLog,
  CIP_BOARD_MIN_APPROVERS,
  PUBLICATION_ENABLED,
  CIP_FIXTURE_POLICY_DOMAINS,
  commitmentsInDomain,
  decisionInForce,
  fixtureDomainTaxonomyDecision,
  fixtureEvidenceWeightsDecision,
  fixturePublicationThresholdsDecision,
  boardDecisionDigest,
  sealBoardDecision,
} from '../src/measures/board/index.ts';
import type { CegCommitmentNode } from '../src/graph/nodes.ts';
import type { CegGraphSnapshot } from '../src/graph/query.ts';

describe('P8.1 civic measures board', () => {
  it('keeps publication disabled', () => {
    assert.equal(PUBLICATION_ENABLED, false);
  });

  it('refuses a decision without quorum', () => {
    const refusal = sealBoardDecision({
      decisionId: 'd1',
      kind: 'APPROVE_DOMAIN_TAXONOMY',
      effectiveAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
      recordedAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
      approvers: ['only-one'],
      payload: {
        kind: 'APPROVE_DOMAIN_TAXONOMY',
        domains: CIP_FIXTURE_POLICY_DOMAINS,
      },
    });
    assert.ok('code' in refusal);
    assert.equal(refusal.code, 'INSUFFICIENT_QUORUM');
    assert.equal(CIP_BOARD_MIN_APPROVERS, 2);
  });

  it('applies decisions only at or after effectiveAt', () => {
    const board = new BoardDecisionLog();
    fixtureEvidenceWeightsDecision(board);
    const later = board.append({
      decisionId: 'cip.board.weights.v2',
      kind: 'APPROVE_EVIDENCE_WEIGHTS',
      effectiveAt: asUtcInstant('2026-07-01T00:00:00.000Z'),
      recordedAt: asUtcInstant('2026-06-01T00:00:00.000Z'),
      approvers: ['approver.alpha', 'approver.beta'],
      payload: Object.freeze({
        kind: 'APPROVE_EVIDENCE_WEIGHTS',
        weights: Object.freeze({
          CORROBORATED: 1n << 32n,
          SOURCE_ATTESTED: 0n,
          SCHEMA_VALID: 0n,
          HELD: 0n,
        }),
      }),
    });
    assert.ok(!('code' in later));
    const before = decisionInForce(board, 'APPROVE_EVIDENCE_WEIGHTS', asUtcInstant('2026-06-15T00:00:00.000Z'));
    assert.equal(before?.decisionId, 'cip.board.fixture.evidence_weights.v1');
    const after = decisionInForce(board, 'APPROVE_EVIDENCE_WEIGHTS', asUtcInstant('2026-07-02T00:00:00.000Z'));
    assert.equal(after?.decisionId, 'cip.board.weights.v2');
  });

  it('commitsInDomain respects subject and domain assignments', () => {
    const board = new BoardDecisionLog();
    fixtureDomainTaxonomyDecision(board);
    fixturePublicationThresholdsDecision(board);
    const assign = board.append({
      decisionId: 'cip.board.fixture.assignments.v1',
      kind: 'ASSIGN_COMMITMENT_DOMAIN',
      effectiveAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
      recordedAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
      approvers: ['approver.alpha', 'approver.beta'],
      payload: Object.freeze({
        kind: 'ASSIGN_COMMITMENT_DOMAIN',
        assignments: Object.freeze([
          {
            commitmentNodeId: 'ceg.commitment.a',
            domainId: 'cip.domain.public_finance.v1',
            effectiveAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
          },
          {
            commitmentNodeId: 'ceg.commitment.b',
            domainId: 'cip.domain.transparency.v1',
            effectiveAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
          },
        ]),
      }),
    });
    assert.ok(!('code' in assign));

    const commitmentA: CegCommitmentNode = Object.freeze({
      nodeId: 'ceg.commitment.a',
      kind: 'COMMITMENT',
      commitmentRef: 'ref.a',
      subjectNodeId: 'ceg.subject.finance',
      instrumentNodeId: 'ceg.instrument.budget',
      predicate: Object.freeze({ predicateId: 'cip.predicate.allocate_amount_by_date.v1', schemaVersion: '1' }),
      unit: Object.freeze({ unitId: 'cip.unit.currency_minor.v1', dimension: 'MONETARY_MINOR' }),
      targetValueMinor: 100n,
      deadline: asUtcInstant('2026-12-31T00:00:00.000Z'),
      scope: 'fixture',
      byteSpanRefs: Object.freeze([]),
      description: 'fixture',
      legalReviewState: 'RESEARCH_REQUIRED',
      version: 1n,
      validTime: asUtcInstant('2026-01-01T00:00:00.000Z'),
      knowableAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
      recordedAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
    });
    const commitmentB: CegCommitmentNode = { ...commitmentA, nodeId: 'ceg.commitment.b', subjectNodeId: 'ceg.subject.stats' };
    const graph: CegGraphSnapshot = Object.freeze({
      mode: 'asKnown',
      at: asUtcInstant('2026-06-01T00:00:00.000Z'),
      nodes: Object.freeze([commitmentA, commitmentB]),
      edges: Object.freeze([]),
      digest: 'a'.repeat(64),
    });
    const finance = commitmentsInDomain({
      graph,
      subjectNodeId: 'ceg.subject.finance',
      domainId: 'cip.domain.public_finance.v1',
      asOf: asUtcInstant('2026-06-01T00:00:00.000Z'),
      board,
    });
    assert.deepEqual(
      finance.map((row) => row.nodeId),
      ['ceg.commitment.a'],
    );
  });

  it('decision digest is stable for identical input', () => {
    const input = {
      decisionId: 'digest.test',
      kind: 'SET_PUBLICATION_THRESHOLDS' as const,
      effectiveAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
      recordedAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
      approvers: ['a', 'b'],
      payload: Object.freeze({
        kind: 'SET_PUBLICATION_THRESHOLDS' as const,
        wMin: 1n << 32n,
        kappaMin: (3n * (1n << 32n)) / 5n,
      }),
    };
    const left = sealBoardDecision(input);
    const right = sealBoardDecision(input);
    assert.ok(!('code' in left) && !('code' in right));
    assert.equal(left.decisionDigest, right.decisionDigest);
    assert.equal(left.decisionDigest, boardDecisionDigest(left));
  });
});