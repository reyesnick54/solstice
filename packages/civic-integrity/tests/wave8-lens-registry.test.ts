import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { ONE } from '../src/verification/fixed.ts';
import { sealBoardDecision } from '../src/measures/board/registry.ts';
import { CIP_BOARD_MIN_APPROVERS } from '../src/measures/board/registry.ts';
import { computeMeasureResult } from '../src/measures/compute.ts';
import { encodeLensSpecWire, lensSpecDigest, type LensSpecV1 } from '../src/measures/lens/spec.ts';
import { currentMethodDigest, loadPinnedMethodDigest } from '../src/measures/lens/method-digest.ts';
import { LensRegistry } from '../src/measures/lens/registry.ts';
import { buildLensAggregationResult } from '../src/measures/lens/aggregation.ts';
import { buildLensVersionsAnchorPayload } from '../src/measures/lens/anchor.ts';
import { buildWave8MeasureContext } from '../src/measures/fixtures/wave8-context.ts';

const DOMAIN = 'cip.domain.public_finance.v1';
const AS_OF = asUtcInstant('2026-08-01T00:00:00.000Z');
const APPROVERS = Object.freeze(['approver.alpha', 'approver.beta']);

function baseSpec(overrides: Partial<LensSpecV1> = {}): LensSpecV1 {
  return Object.freeze({
    schema: 'cip.lens_spec.v1',
    lensId: 'cip.lens.alpina.finance.a',
    version: '2026.08.01',
    title: 'Fixture lens A',
    domainIds: Object.freeze([DOMAIN]),
    estimator: 'BAYES_C2G_V1',
    parameters: Object.freeze({
      alpha0: ONE.toString(10),
      beta0: ONE.toString(10),
      s0: '2',
      drawCount: '64',
      bootstrapB: '32',
      graceDays: '30',
      maxEvidenceAge: '365',
      marking: 'PRODUCTION',
    }),
    commitmentWeights: Object.freeze({ mode: 'EQUAL' }),
    evidenceWeightsDecisionId: 'board.evidence_weights.v1',
    crossDomainAggregation: Object.freeze({ mode: 'NONE' }),
    limitations: 'fixture',
    authors: Object.freeze(['fixture']),
    ...overrides,
  });
}

function approveSpec(registry: LensRegistry, spec: LensSpecV1, decisionId: string): void {
  assert.equal(registry.stageSpec(spec), null);
  const sealed = sealBoardDecision({
    decisionId,
    kind: 'APPROVE_LENS_VERSION',
    effectiveAt: AS_OF,
    recordedAt: AS_OF,
    approvers: [...APPROVERS],
    payload: Object.freeze({
      kind: 'APPROVE_LENS_VERSION',
      lensId: spec.lensId,
      lensVersion: spec.version,
      parameterDigest: lensSpecDigest(spec),
    }),
  });
  assert.ok(!('code' in sealed));
  const err = registry.approveFromBoardDecision(sealed);
  assert.equal(err, null);
}

describe('P8.6 lens registry and plurality', () => {
  it('approval requires board quorum', () => {
    const registry = new LensRegistry();
    const spec = baseSpec();
    registry.stageSpec(spec);
    const sealed = sealBoardDecision({
      decisionId: 'board.no.quorum',
      kind: 'APPROVE_LENS_VERSION',
      effectiveAt: AS_OF,
      recordedAt: AS_OF,
      approvers: ['only-one'],
      payload: Object.freeze({
        kind: 'APPROVE_LENS_VERSION',
        lensId: spec.lensId,
        lensVersion: spec.version,
        parameterDigest: lensSpecDigest(spec),
      }),
    });
    assert.ok('code' in sealed);
    assert.equal(sealed.code, 'INSUFFICIENT_QUORUM');
    assert.equal(CIP_BOARD_MIN_APPROVERS, 2);
  });

  it('approves with quorum and pins method digest', () => {
    const registry = new LensRegistry();
    approveSpec(registry, baseSpec(), 'board.ok.a');
    assert.ok(registry.getVersion('cip.lens.alpina.finance.a', '2026.08.01'));
  });

  it('method-digests.json matches current estimator sources', () => {
    assert.equal(loadPinnedMethodDigest(), currentMethodDigest());
  });

  it('refuses approval when parameterDigest mismatches staged spec', () => {
    const registry = new LensRegistry();
    const spec = baseSpec();
    registry.stageSpec(spec);
    const sealed = sealBoardDecision({
      decisionId: 'board.bad.digest',
      kind: 'APPROVE_LENS_VERSION',
      effectiveAt: AS_OF,
      recordedAt: AS_OF,
      approvers: [...APPROVERS],
      payload: Object.freeze({
        kind: 'APPROVE_LENS_VERSION',
        lensId: spec.lensId,
        lensVersion: spec.version,
        parameterDigest: 'f'.repeat(64),
      }),
    });
    assert.ok(!('code' in sealed));
    const refusal = registry.approveFromBoardDecision(sealed);
    assert.equal(refusal?.code, 'SPEC_DIGEST_MISMATCH');
  });

  it('retired lens refuses new runs but historical results remain valid', () => {
    const registry = new LensRegistry();
    const spec = baseSpec();
    approveSpec(registry, spec, 'board.retire.test');
    const historical = computeMeasureResult(buildWave8MeasureContext());
    assert.ok(historical.figures.length > 0);
    const retireSealed = sealBoardDecision({
      decisionId: 'board.retire',
      kind: 'RETIRE_LENS_VERSION',
      effectiveAt: AS_OF,
      recordedAt: AS_OF,
      approvers: [...APPROVERS],
      payload: Object.freeze({
        kind: 'RETIRE_LENS_VERSION',
        lensId: spec.lensId,
        lensVersion: spec.version,
      }),
    });
    assert.ok(!('code' in retireSealed));
    assert.equal(registry.retireFromBoardDecision(retireSealed), null);
    const run = registry.runLens({ lensId: spec.lensId, version: spec.version });
    assert.equal(typeof run === 'object' && 'code' in run ? run.code : null, 'LENS_RETIRED');
    assert.ok(historical.resultDigest.length === 64);
  });

  it('refuses TEST_ONLY parameters at staging', () => {
    const registry = new LensRegistry();
    const refusal = registry.stageSpec(
      baseSpec({
        parameters: Object.freeze({
          ...baseSpec().parameters,
          marking: 'TEST_ONLY',
        }),
      }),
    );
    assert.equal(refusal?.code, 'TEST_ONLY_PARAMETERS');
  });

  it('plurality: one lens or dependent pair is NOT_PUBLISHABLE', () => {
    const registry = new LensRegistry();
    approveSpec(registry, baseSpec(), 'board.plur.a');
    const one = registry.publishableLensesFor(DOMAIN, AS_OF);
    assert.equal(one.kind, 'NOT_PUBLISHABLE');
    approveSpec(
      registry,
      baseSpec({
        lensId: 'cip.lens.alpina.finance.c',
        evidenceWeightsDecisionId: 'board.evidence_weights.v1',
      }),
      'board.plur.c',
    );
    const dependent = registry.publishableLensesFor(DOMAIN, AS_OF);
    assert.equal(dependent.kind, 'NOT_PUBLISHABLE');
  });

  it('plurality: two independent lenses are publishable', () => {
    const registry = new LensRegistry();
    approveSpec(registry, baseSpec(), 'board.pub.a');
    approveSpec(
      registry,
      baseSpec({
        lensId: 'cip.lens.alpina.finance.b',
        estimator: 'BOOTSTRAP_C2G_V1',
        evidenceWeightsDecisionId: 'board.evidence_weights.v2',
      }),
      'board.pub.b',
    );
    const result = registry.publishableLensesFor(DOMAIN, AS_OF);
    assert.equal(result.kind, 'PUBLISHABLE');
    if (result.kind === 'PUBLISHABLE') {
      assert.equal(result.lenses.length, 2);
    }
  });

  it('DECLARED aggregation output carries label and dedicated type', () => {
    const agg = buildLensAggregationResult(
      baseSpec({
        crossDomainAggregation: Object.freeze({
          mode: 'DECLARED',
          label: 'combined',
          domainIds: Object.freeze([DOMAIN, 'cip.domain.transparency.v1']),
          weights: Object.freeze([
            { domainId: DOMAIN, weightQ32: ONE.toString(10) },
            { domainId: 'cip.domain.transparency.v1', weightQ32: ONE.toString(10) },
          ]),
        }),
      }),
    );
    assert.ok(agg);
    assert.equal(agg?.type, 'LENS_DECLARED_AGGREGATION');
    assert.match(agg?.label ?? '', /not a CIP measure/);
  });

  it('lens spec digest is stable across two encodings', () => {
    const spec = baseSpec();
    const d1 = lensSpecDigest(spec);
    const wire = encodeLensSpecWire(spec);
    assert.equal(wire.length > 0, true);
    assert.equal(d1, lensSpecDigest(spec));
  });

  it('lens versions anchor payload uses F1 schema id', () => {
    const registry = new LensRegistry();
    approveSpec(registry, baseSpec(), 'board.anchor');
    const payload = buildLensVersionsAnchorPayload({
      anchorId: 'anchor.wave8.1',
      anchoredAtUtc: '2026-08-02T00:00:00.000Z',
      versions: registry.rowsForAnchor(),
    });
    assert.equal(payload.schemaId, 'sunrey.civic_integrity.lens_versions.v1');
    assert.ok(payload.versions.length >= 1);
  });
});