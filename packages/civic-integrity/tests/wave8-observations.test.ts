import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asUtcInstant, isOk } from '@solstice/domain';

import { observationQuantityEntailedBySpans, type CipSpanEvidencePort } from '../src/claim-engine/span-entailment.ts';
import { issueGateDecision } from '../src/gate/decision.ts';
import { createCegNodeStore } from '../src/graph/nodes.ts';
import { createCegEdgeStore } from '../src/graph/edges.ts';
import {
  CIP_PREDICATE_V1_TO_V2_MAPPING,
  predicateCatalogV1Digest,
  resolvePredicateDefinitionV2,
} from '../src/graph/predicates/catalog.ts';
import {
  buildWave8FixtureBoardLog,
  evaluateCommitment,
  evidenceState,
  validateCommitmentObservationProposal,
  WAVE8_FIXTURE_WEIGHTS_V1,
  buildCommitmentObservationV1,
  proposedFactClaimId,
} from '../src/measures/index.ts';
import { claimId, createProposedClaim, type Claim } from '../src/status/status.ts';
import { applyTransition } from '../src/status/transitions.ts';
import { ONE, floorDiv } from '../src/verification/fixed.ts';
import type { CegCommitmentNode, CegEventNode } from '../src/graph/nodes.ts';

const PINNED_V1_CATALOG = 'e49427ffbe4d1d424a78d1e7467627ac37f1318d2d959323f10e03dbed13c3b5';
const T = (s: string) => asUtcInstant(s);

function memoryEvidence(bytes: Uint8Array, digest = 'a'.repeat(64)): CipSpanEvidencePort {
  return {
    snapshotBytes: () => bytes,
    isQuarantined: () => false,
    isAnchored: () => true,
  };
}

function fixtureCommitment(): CegCommitmentNode {
  const meta = { validTime: T('2026-01-01T00:00:00.000Z'), knowableAt: T('2026-01-01T00:00:00.000Z'), recordedAt: T('2026-01-01T00:00:00.000Z'), version: 1n };
  return Object.freeze({
    ...meta,
    nodeId: 'ceg.commitment.wave8.1',
    kind: 'COMMITMENT',
    commitmentRef: 'ref.wave8.1',
    subjectNodeId: 'ceg.subject.wave8',
    instrumentNodeId: 'ceg.instrument.wave8',
    predicate: { predicateId: 'cip.predicate.allocate_amount_by_date.v1', schemaVersion: '1' },
    unit: { unitId: 'cip.unit.currency_minor.v1', dimension: 'MONETARY_MINOR' },
    targetValueMinor: 1_000_000n,
    deadline: T('2026-06-30T00:00:00.000Z'),
    scope: 'programme.fixture',
    byteSpanRefs: [],
    description: 'Allocate 1000000 minor units by deadline',
    legalReviewState: 'RESEARCH_REQUIRED',
  });
}

function fixtureEvent(kind = 'BUDGET_EXECUTION_FIGURE'): CegEventNode {
  const meta = { validTime: T('2026-03-01T00:00:00.000Z'), knowableAt: T('2026-03-01T00:00:00.000Z'), recordedAt: T('2026-03-01T00:00:00.000Z'), version: 1n };
  return Object.freeze({
    ...meta,
    nodeId: 'ceg.event.wave8.1',
    kind: 'EVENT',
    eventKindCatalogueVersion: 'cip.conduct.event_kind.v1',
    eventKind: kind,
    eventRef: 'evt.wave8.1',
    summary: 'Budget execution figure recorded',
    subjectNodeId: 'ceg.subject.wave8',
    eventTime: T('2026-03-01T00:00:00.000Z'),
    snapshotDigest: 'b'.repeat(64),
    byteSpanRefs: [{ offset: 0n, length: 20n }],
  });
}

describe('Wave 8 P8.2 — commitment observations', () => {
  it('predicate catalog v1 digest is pinned and v1 maps to v2 semantics', () => {
    assert.equal(predicateCatalogV1Digest(), PINNED_V1_CATALOG);
    const v2 = resolvePredicateDefinitionV2({ predicateId: 'cip.predicate.allocate_amount_by_date.v1', schemaVersion: '1' });
    assert.equal(v2?.direction, 'FLOOR');
    assert.equal(v2?.evaluationKind, 'QUANTITY');
    assert.equal(CIP_PREDICATE_V1_TO_V2_MAPPING['cip.predicate.allocate_amount_by_date.v1\u00001'], v2);
  });

  it('refuses observation when number is not entailed by span', () => {
    const bytes = new TextEncoder().encode('reported amount 500000 minor');
    const snapshotDigest = 'c'.repeat(64);
    const evidence = memoryEvidence(bytes, snapshotDigest);
    const result = observationQuantityEntailedBySpans(
      {
        assertionUtf8: 'Cumulative amount 750000 minor units',
        valueMinor: 750_000n,
        citations: [
          {
            kind: 'CANONICAL_BYTE_SPAN',
            snapshotDigest,
            byteSpan: { offset: 0n, length: BigInt(bytes.length) },
            quoteUtf8: 'reported amount 500000 minor',
          },
        ],
      },
      evidence,
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, 'VALUE_NOT_IN_SPAN');
    }
  });

  it('refuses unit mismatch and disallowed event kind', () => {
    const commitment = fixtureCommitment();
    const predicate = resolvePredicateDefinitionV2(commitment.predicate)!;
    const bytes = new TextEncoder().encode('amount 100000');
    const evidence = memoryEvidence(bytes);
    const base = {
      commitment,
      event: fixtureEvent('PUBLICATION'),
      predicate,
      assertionUtf8: 'amount 100000',
      citations: [
        {
          kind: 'CANONICAL_BYTE_SPAN' as const,
          snapshotDigest: 'd'.repeat(64),
          byteSpan: { offset: 0n, length: BigInt(bytes.length) },
          quoteUtf8: 'amount 100000',
        },
      ],
      evidence,
    };
    const kindRefusal = validateCommitmentObservationProposal({
      ...base,
      observed: { kind: 'QUANTITY', valueMinor: 100_000n, unitId: commitment.unit.unitId },
    });
    assert.equal(kindRefusal.ok, false);
    if (!kindRefusal.ok) {
      assert.equal(kindRefusal.code, 'EVENT_KIND_NOT_ALLOWED');
    }
    const unitRefusal = validateCommitmentObservationProposal({
      ...base,
      event: fixtureEvent(),
      observed: { kind: 'QUANTITY', valueMinor: 100_000n, unitId: 'cip.unit.document_count.v1' },
    });
    assert.equal(unitRefusal.ok, false);
    if (!unitRefusal.ok) {
      assert.equal(unitRefusal.code, 'UNIT_MISMATCH');
    }
  });

  it('evidence state follows claim through PROPOSED, CORROBORATED, CHALLENGED', () => {
    const id = claimId('claim.wave8.evidence.state');
    let claim: Claim = createProposedClaim({ claimId: id, recordedAt: T('2026-05-01T00:00:00.000Z') });
    const obs = buildCommitmentObservationV1({
      observationId: 'obs.1',
      commitmentNodeId: 'ceg.commitment.wave8.1',
      claimId: id,
      eventNodeId: 'ceg.event.wave8.1',
      sourceId: 'src.wave8',
      predicateId: 'cip.predicate.allocate_amount_by_date.v1',
      observed: { kind: 'QUANTITY', valueMinor: 100n, unitId: 'cip.unit.currency_minor.v1' },
      observedAt: T('2026-05-15T00:00:00.000Z'),
      byteSpanRefs: [{ offset: 0n, length: 10n }],
      recordedAt: T('2026-05-15T00:00:00.000Z'),
    });
    const rules = buildWave8FixtureBoardLog().approvedLensSpecsAsOf(T('2026-09-01T00:00:00.000Z'))[0]!
      .evidenceRules;
    const base = {
      observation: obs,
      claim,
      asOf: T('2026-05-20T00:00:00.000Z'),
      snapshotObservedAt: T('2026-05-10T00:00:00.000Z'),
      lensEvidenceRules: rules,
    };
    assert.equal(evidenceState(base), 'SCHEMA_VALID');

    const uv = applyTransition(claim as Claim & { status: 'PROPOSED' }, 'UNDER_VERIFICATION', T('2026-05-18T00:00:00.000Z'));
    assert.ok(isOk(uv));
    claim = uv.value;
    assert.equal(evidenceState({ ...base, claim }), 'SCHEMA_VALID');

    const decision = issueGateDecision({
      claimId: id,
      from: 'UNDER_VERIFICATION',
      to: 'CORROBORATED',
      conditions: { C1: true, C2: true, C3: true, C4: true, C5: true, C6: true },
      bridgingModelDigest: 'e'.repeat(64),
      epochReference: 'epoch.wave8',
      parameterSetVersion: 'skyrey.verification.params.testnet.v1',
    });
    const cor = applyTransition(
      claim as Claim & { status: 'UNDER_VERIFICATION' },
      'CORROBORATED',
      decision,
      T('2026-06-01T00:00:00.000Z'),
    );
    assert.ok(isOk(cor));
    claim = cor.value;
    assert.equal(evidenceState({ ...base, claim, asOf: T('2026-06-15T00:00:00.000Z') }), 'CORROBORATED');

    const ch = applyTransition(claim as Claim & { status: 'CORROBORATED' }, 'CHALLENGED', T('2026-07-01T00:00:00.000Z'));
    assert.ok(isOk(ch));
    claim = ch.value;
    assert.equal(evidenceState({ ...base, claim, asOf: T('2026-07-15T00:00:00.000Z') }), 'HELD');
  });

  it('source revision makes evidence stale', () => {
    const id = proposedFactClaimId('claim.wave8.stale');
    const claim = createProposedClaim({ claimId: id, recordedAt: T('2026-05-01T00:00:00.000Z') });
    const obs = buildCommitmentObservationV1({
      observationId: 'obs.stale',
      commitmentNodeId: 'ceg.commitment.wave8.1',
      claimId: id,
      eventNodeId: 'ceg.event.wave8.1',
      sourceId: 'src.stale',
      predicateId: 'cip.predicate.allocate_amount_by_date.v1',
      observed: { kind: 'QUANTITY', valueMinor: 1n, unitId: 'cip.unit.currency_minor.v1' },
      observedAt: T('2026-05-15T00:00:00.000Z'),
      byteSpanRefs: [],
      recordedAt: T('2026-05-15T00:00:00.000Z'),
    });
    const rules = buildWave8FixtureBoardLog().approvedLensSpecsAsOf(T('2026-09-01T00:00:00.000Z'))[0]!.evidenceRules;
    const state = evidenceState({
      observation: obs,
      claim,
      asOf: T('2026-08-01T00:00:00.000Z'),
      snapshotObservedAt: T('2026-05-01T00:00:00.000Z'),
      lensEvidenceRules: rules,
      sourceRevisions: [{ sourceId: 'src.stale', detectedAt: T('2026-07-01T00:00:00.000Z') }],
    });
    assert.equal(state, 'HELD');
  });

  it('weights change only after board decision effective time', () => {
    const log = buildWave8FixtureBoardLog();
    const early = log.resolveEvidenceWeights(T('2026-06-15T00:00:00.000Z'))!;
    const late = log.resolveEvidenceWeights(T('2026-08-15T00:00:00.000Z'))!;
    assert.equal(early.weightsQ32.SOURCE_ATTESTED, WAVE8_FIXTURE_WEIGHTS_V1.SOURCE_ATTESTED);
    assert.equal(late.weightsQ32.SOURCE_ATTESTED, (80n * ONE) / 100n);
  });

  it('evaluate handles NOT_DUE, LATE, and exact weighted mean', () => {
    const commitment = fixtureCommitment();
    const nodes = createCegNodeStore([commitment]);
    const graph = { nodes, edges: createCegEdgeStore() };
    const lens = buildWave8FixtureBoardLog().approvedLensSpecsAsOf(T('2026-09-01T00:00:00.000Z'))[0]!;
    const weights = buildWave8FixtureBoardLog().resolveEvidenceWeights(T('2026-09-01T00:00:00.000Z'))!;

    const notDue = evaluateCommitment({
      graph,
      commitmentNodeId: commitment.nodeId,
      asOf: T('2026-01-01T00:00:00.000Z'),
      weightsDecision: weights,
      lensEvidenceRules: lens.evidenceRules,
      observations: [],
      claimsById: new Map(),
    });
    assert.equal(notDue?.due, 'NOT_DUE');

    const id1 = proposedFactClaimId('claim.w8.a');
    const id2 = proposedFactClaimId('claim.w8.b');
    const claim1 = createProposedClaim({ claimId: id1, recordedAt: T('2026-05-01T00:00:00.000Z') });
    const claim2 = createProposedClaim({ claimId: id2, recordedAt: T('2026-05-01T00:00:00.000Z') });
    const decision1 = issueGateDecision({
      claimId: id1,
      from: 'UNDER_VERIFICATION',
      to: 'CORROBORATED',
      conditions: { C1: true, C2: true, C3: true, C4: true, C5: true, C6: true },
      bridgingModelDigest: 'f'.repeat(64),
      epochReference: 'epoch',
      parameterSetVersion: 'v1',
    });
    const uv1 = applyTransition(claim1 as Claim & { status: 'PROPOSED' }, 'UNDER_VERIFICATION', T('2026-05-02T00:00:00.000Z'));
    assert.ok(isOk(uv1));
    const cor1 = applyTransition(uv1.value as Claim & { status: 'UNDER_VERIFICATION' }, 'CORROBORATED', decision1, T('2026-05-03T00:00:00.000Z'));
    assert.ok(isOk(cor1));
    const claim1c = cor1.value;
    const claim2c = claim2;

    const wA = ONE;
    const wB = (70n * ONE) / 100n;
    const xA = 100n;
    const xB = 200n;
    const expectedMean = floorDiv(xA * wA + xB * wB, wA + wB);

    const observations = [
      buildCommitmentObservationV1({
        observationId: 'obs.a',
        commitmentNodeId: commitment.nodeId,
        claimId: id1,
        eventNodeId: 'e.a',
        sourceId: 'source.a',
        predicateId: commitment.predicate.predicateId,
        observed: { kind: 'QUANTITY', valueMinor: xA, unitId: commitment.unit.unitId },
        observedAt: T('2026-06-01T00:00:00.000Z'),
        byteSpanRefs: [],
        recordedAt: T('2026-06-01T00:00:00.000Z'),
      }),
      buildCommitmentObservationV1({
        observationId: 'obs.b',
        commitmentNodeId: commitment.nodeId,
        claimId: id2,
        eventNodeId: 'e.b',
        sourceId: 'source.b',
        predicateId: commitment.predicate.predicateId,
        observed: { kind: 'QUANTITY', valueMinor: xB, unitId: commitment.unit.unitId },
        observedAt: T('2026-06-15T00:00:00.000Z'),
        byteSpanRefs: [],
        recordedAt: T('2026-06-15T00:00:00.000Z'),
      }),
      buildCommitmentObservationV1({
        observationId: 'obs.late',
        commitmentNodeId: commitment.nodeId,
        claimId: id2,
        eventNodeId: 'e.late',
        sourceId: 'source.b',
        predicateId: commitment.predicate.predicateId,
        observed: { kind: 'QUANTITY', valueMinor: 999n, unitId: commitment.unit.unitId },
        observedAt: T('2030-01-01T00:00:00.000Z'),
        byteSpanRefs: [],
        recordedAt: T('2030-01-01T00:00:00.000Z'),
      }),
    ];

    const summary = evaluateCommitment({
      graph,
      commitmentNodeId: commitment.nodeId,
      asOf: T('2026-07-01T00:00:00.000Z'),
      weightsDecision: {
        weightsQ32: {
          CORROBORATED: wA,
          SOURCE_ATTESTED: wB,
          SCHEMA_VALID: wB,
          HELD: 0n,
        },
      },
      lensEvidenceRules: lens.evidenceRules,
      observations,
      claimsById: new Map([
        [id1, claim1c],
        [id2, claim2c],
      ]),
    });
    assert.equal(summary?.due, 'DUE');
    assert.equal(summary?.weightedMeanMinor, expectedMean);
    assert.ok(summary?.rows.some((row) => row.timing === 'LATE' && row.observationId === 'obs.late'));
  });

  it('src/measures never imports status-writing or graph-writing functions', () => {
    const measuresRoot = join(import.meta.dirname, '../src/measures');
    const forbidden = [/applyTransition/, /issueGateDecision/, /\.put\(/, /createCegNodeStore/];
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) {
          walk(full).forEach((p) => out.push(p));
        } else if (entry.endsWith('.ts') && !entry.endsWith('.test.ts')) {
          out.push(full);
        }
      }
      return out;
    };
    for (const file of walk(measuresRoot)) {
      const source = readFileSync(file, 'utf8');
      for (const pattern of forbidden) {
        assert.equal(pattern.test(source), false, `${file} must not match ${pattern}`);
      }
    }
  });
});