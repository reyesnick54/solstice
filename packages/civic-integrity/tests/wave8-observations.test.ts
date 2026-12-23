import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { claimId, createProposedClaim, type Claim } from '../src/status/status.ts';
import { issueGateDecision } from '../src/gate/decision.ts';
import { applyTransition } from '../src/status/transitions.ts';

import {
  CIP_PREDICATE_CATALOG_VERSION,
  resolvePredicateDefinition,
} from '../src/graph/predicates/catalog.ts';
import {
  predicateSemanticsForCommitment,
  resolvePredicateDefinitionV2,
} from '../src/graph/predicates/catalog-v2.ts';
import {
  acceptCommitmentObservation,
  evaluateCommitment,
} from '../src/measures/index.ts';
import {
  BoardDecisionLog,
  fixtureEvidenceWeightsDecision,
} from '../src/measures/board/index.ts';
import { evidenceState } from '../src/measures/evidence-weight.ts';
import type { CegCommitmentNode } from '../src/graph/nodes.ts';

/** Pinned SHA-256 of `catalog.ts` bytes — must not change when editing v2 only. */
const V1_CATALOG_FILE_SHA256 = '72cacbc1eb81322965b78c18764a38ab487b9a6ca15630ad44d7e0d24726402a';

describe('P8.2 commitment observations', () => {
  it('catalog v1 file digest is pinned and v1 predicates map to v2 FLOOR QUANTITY', () => {
    const catalogPath = new URL('../src/graph/predicates/catalog.ts', import.meta.url);
    const bytes = readFileSync(catalogPath);
    const digest = createHash('sha256').update(bytes).digest('hex');
    assert.equal(digest, V1_CATALOG_FILE_SHA256);
    const ref = Object.freeze({
      predicateId: 'cip.predicate.allocate_amount_by_date.v1',
      schemaVersion: '1',
    });
    assert.ok(resolvePredicateDefinition(ref));
    const sem = predicateSemanticsForCommitment(ref);
    assert.equal(sem.direction, 'FLOOR');
    assert.equal(sem.evaluationKind, 'QUANTITY');
    assert.ok(resolvePredicateDefinitionV2(ref));
    assert.equal(CIP_PREDICATE_CATALOG_VERSION, 'cip.predicate.catalog.v1');
  });

  it('refuses observation when value not in span', () => {
    const result = acceptCommitmentObservation({
      observationId: 'obs.1',
      commitmentNodeId: 'cmt.1',
      claimId: 'clm.1',
      eventNodeId: 'evt.1',
      sourceId: 'src.1',
      predicateId: 'cip.predicate.allocate_amount_by_date.v1',
      commitmentUnitId: 'cip.unit.currency_minor.v1',
      eventKind: 'BUDGET_EXECUTION_FIGURE',
      observed: Object.freeze({ kind: 'QUANTITY', valueMinor: 99n, unitId: 'cip.unit.currency_minor.v1' }),
      observedAt: asUtcInstant('2026-06-01T00:00:00.000Z'),
      byteSpanRefs: Object.freeze([]),
      recordedAt: asUtcInstant('2026-06-01T00:00:00.000Z'),
      spanTextUtf8: 'allocated 50 minor units',
    });
    assert.equal(result, 'VALUE_NOT_IN_SPAN');
  });

  it('refuses unit mismatch and disallowed event kind', () => {
    const unitMismatch = acceptCommitmentObservation({
      observationId: 'obs.2',
      commitmentNodeId: 'cmt.1',
      claimId: 'clm.1',
      eventNodeId: 'evt.1',
      sourceId: 'src.1',
      predicateId: 'cip.predicate.allocate_amount_by_date.v1',
      commitmentUnitId: 'cip.unit.currency_minor.v1',
      eventKind: 'BUDGET_EXECUTION_FIGURE',
      observed: Object.freeze({ kind: 'QUANTITY', valueMinor: 50n, unitId: 'cip.unit.document_count.v1' }),
      observedAt: asUtcInstant('2026-06-01T00:00:00.000Z'),
      byteSpanRefs: Object.freeze([]),
      recordedAt: asUtcInstant('2026-06-01T00:00:00.000Z'),
      spanTextUtf8: '50',
    });
    assert.equal(unitMismatch, 'UNIT_MISMATCH');
    const kindBad = acceptCommitmentObservation({
      observationId: 'obs.3',
      commitmentNodeId: 'cmt.1',
      claimId: 'clm.1',
      eventNodeId: 'evt.1',
      sourceId: 'src.1',
      predicateId: 'cip.predicate.publish_report_by_date.v1',
      commitmentUnitId: 'cip.unit.document_count.v1',
      eventKind: 'BUDGET_EXECUTION_FIGURE',
      observed: Object.freeze({ kind: 'QUANTITY', valueMinor: 1n, unitId: 'cip.unit.document_count.v1' }),
      observedAt: asUtcInstant('2026-06-01T00:00:00.000Z'),
      byteSpanRefs: Object.freeze([]),
      recordedAt: asUtcInstant('2026-06-01T00:00:00.000Z'),
      spanTextUtf8: '1',
    });
    assert.equal(kindBad, 'EVENT_KIND_NOT_ALLOWED');
  });

  it('tracks evidence state across claim statuses at three instants', () => {
    const board = new BoardDecisionLog();
    fixtureEvidenceWeightsDecision(board);
    const weights = board.listEntries().find((row) => row.kind === 'APPROVE_EVIDENCE_WEIGHTS')!;
    let claim: Claim = createProposedClaim({
      claimId: claimId('clm.ev'),
      recordedAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
    });
    const observation = acceptCommitmentObservation({
      observationId: 'obs.ev',
      commitmentNodeId: 'cmt.1',
      claimId: 'clm.ev',
      eventNodeId: 'evt.1',
      sourceId: 'src.1',
      predicateId: 'cip.predicate.allocate_amount_by_date.v1',
      commitmentUnitId: 'cip.unit.currency_minor.v1',
      eventKind: 'BUDGET_EXECUTION_FIGURE',
      observed: Object.freeze({ kind: 'QUANTITY', valueMinor: 40n, unitId: 'cip.unit.currency_minor.v1' }),
      observedAt: asUtcInstant('2026-03-01T00:00:00.000Z'),
      byteSpanRefs: Object.freeze([]),
      recordedAt: asUtcInstant('2026-03-01T00:00:00.000Z'),
      spanTextUtf8: '40',
    });
    assert.ok(typeof observation === 'object' && 'digest' in observation);
    const base = {
      observation: observation as Exclude<typeof observation, string>,
      corroboration: undefined,
      snapshotRecordedAt: asUtcInstant('2026-02-01T00:00:00.000Z'),
      sourceRevisions: Object.freeze([]),
      lensEvidenceRules: Object.freeze({ maxEvidenceAgeMs: 1_000_000_000_000n }),
    };
    assert.equal(
      evidenceState({ ...base, claim, asOf: asUtcInstant('2026-02-15T00:00:00.000Z') }),
      'SCHEMA_VALID',
    );
    const moved = applyTransition(
      claim as Claim & { readonly status: 'PROPOSED' },
      'UNDER_VERIFICATION',
      asUtcInstant('2026-03-01T00:00:00.000Z'),
    );
    assert.ok(moved.ok);
    claim = moved.value as Claim & { status: 'UNDER_VERIFICATION' };
    assert.equal(
      evidenceState({ ...base, claim, asOf: asUtcInstant('2026-03-02T00:00:00.000Z') }),
      'SCHEMA_VALID',
    );
    const corroborated = applyTransition(
      claim as Claim & { status: 'UNDER_VERIFICATION' },
      'CORROBORATED',
      issueGateDecision({
        claimId: claim.claimId,
        from: 'UNDER_VERIFICATION',
        to: 'CORROBORATED',
        conditions: { C1: true, C2: true, C3: true, C4: true, C5: true, C6: true },
        bridgingModelDigest: 'bridge-fixture',
        epochReference: 'epoch-fixture',
        parameterSetVersion: 'testnet-fixture',
      }),
      asUtcInstant('2026-04-01T00:00:00.000Z'),
    );
    assert.ok(corroborated.ok);
    claim = corroborated.value;
    assert.equal(
      evidenceState({ ...base, claim, asOf: asUtcInstant('2026-04-02T00:00:00.000Z') }),
      'CORROBORATED',
    );
    const challenged = applyTransition(
      corroborated.value,
      'CHALLENGED',
      asUtcInstant('2026-05-01T00:00:00.000Z'),
    );
    assert.ok(challenged.ok);
    assert.equal(
      evidenceState({ ...base, claim: challenged.value, asOf: asUtcInstant('2026-05-02T00:00:00.000Z') }),
      'HELD',
    );
    assert.equal(weightForFixture(weights, 'CORROBORATED'), 1n << 32n);
  });

  it('evaluateCommitment yields NOT_DUE before deadline and exact weighted mean', () => {
    const board = new BoardDecisionLog();
    fixtureEvidenceWeightsDecision(board);
    const weights = board.listEntries().find((row) => row.kind === 'APPROVE_EVIDENCE_WEIGHTS')!;
    const commitment: CegCommitmentNode = Object.freeze({
      nodeId: 'cmt.mean',
      kind: 'COMMITMENT',
      commitmentRef: 'ref',
      subjectNodeId: 'subj',
      instrumentNodeId: 'inst',
      predicate: Object.freeze({ predicateId: 'cip.predicate.allocate_amount_by_date.v1', schemaVersion: '1' }),
      unit: Object.freeze({ unitId: 'cip.unit.currency_minor.v1', dimension: 'MONETARY_MINOR' }),
      targetValueMinor: 100n,
      deadline: asUtcInstant('2026-12-31T00:00:00.000Z'),
      scope: 's',
      byteSpanRefs: Object.freeze([]),
      description: 'd',
      legalReviewState: 'RESEARCH_REQUIRED',
      version: 1n,
      validTime: asUtcInstant('2026-01-01T00:00:00.000Z'),
      knowableAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
      recordedAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
    });
    const notDue = evaluateCommitment({
      commitment,
      asOf: asUtcInstant('2026-06-01T00:00:00.000Z'),
      graceDays: 0,
      weightsDecision: weights,
      lensEvidenceRules: { maxEvidenceAgeMs: 1_000_000_000_000n },
      observations: Object.freeze([]),
      claimsById: new Map(),
      corroborationBySourceId: new Map(),
      snapshotRecordedAtBySourceId: new Map(),
      sourceRevisions: Object.freeze([]),
    });
    assert.equal(notDue.state, 'NOT_DUE');
    const obs = acceptCommitmentObservation({
      observationId: 'obs.a',
      commitmentNodeId: 'cmt.mean',
      claimId: 'clm.a',
      eventNodeId: 'evt.a',
      sourceId: 'src.a',
      predicateId: 'cip.predicate.allocate_amount_by_date.v1',
      commitmentUnitId: 'cip.unit.currency_minor.v1',
      eventKind: 'BUDGET_EXECUTION_FIGURE',
      observed: Object.freeze({ kind: 'QUANTITY', valueMinor: 30n, unitId: 'cip.unit.currency_minor.v1' }),
      observedAt: asUtcInstant('2026-10-01T00:00:00.000Z'),
      byteSpanRefs: Object.freeze([]),
      recordedAt: asUtcInstant('2026-10-01T00:00:00.000Z'),
      spanTextUtf8: 'N:30',
    });
    assert.ok(typeof obs === 'object' && 'digest' in obs);
    const claim = createProposedClaim({ claimId: claimId('clm.a'), recordedAt: asUtcInstant('2026-01-01T00:00:00.000Z') });
    const summary = evaluateCommitment({
      commitment,
      asOf: asUtcInstant('2027-01-15T00:00:00.000Z'),
      graceDays: 0,
      weightsDecision: weights,
      lensEvidenceRules: { maxEvidenceAgeMs: 1_000_000_000_000n },
      observations: Object.freeze([obs as Exclude<typeof obs, string>]),
      claimsById: new Map([[claim.claimId, claim]]),
      corroborationBySourceId: new Map(),
      snapshotRecordedAtBySourceId: new Map([['src.a', asUtcInstant('2026-10-01T00:00:00.000Z')]]),
      sourceRevisions: Object.freeze([]),
    });
    assert.equal(summary.state, 'MEASURED');
    assert.equal(summary.totalWeight, (3n * (1n << 32n)) / 10n); // SCHEMA_VALID 0.30
    assert.equal(summary.weightedMeanMinor, 30n);
  });

  it('measures modules do not import status or graph mutators', () => {
    const measuresRoot = new URL('../src/measures/', import.meta.url);
    const forbidden = ['applyTransition', 'issueGateDecision', 'writeCeg', 'appendNode'];
    const stack = ['observations.ts', 'evidence-weight.ts', 'evaluate.ts', 'claim-status-read.ts'];
    for (const file of stack) {
      const text = readFileSync(new URL(file, measuresRoot), 'utf8');
      for (const token of forbidden) {
        assert.equal(text.includes(token), false, `${file} must not reference ${token}`);
      }
    }
  });
});

function weightForFixture(
  decision: { readonly payload: { readonly kind: string; readonly weights?: Record<string, bigint> } },
  state: string,
): bigint {
  if (decision.payload.kind !== 'APPROVE_EVIDENCE_WEIGHTS') {
    throw new Error('expected weights decision');
  }
  return decision.payload.weights![state as 'CORROBORATED']!;
}