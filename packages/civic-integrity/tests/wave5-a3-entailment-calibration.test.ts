import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  buildCalibrationTable,
  buildAbstentionThresholds,
  calibrateQ32,
  CipCalibrationRegistry,
  CIP_Q32_ONE,
  fitIsotonicQ32,
  type CipCalibrationPoint,
} from '../src/claim-engine/isotonic.ts';
import { buildFixtureCalibrationRegistry, q32Ratio } from '../src/claim-engine/calibration.ts';
import { ClaimEngine } from '../src/claim-engine/engine.ts';
import { createAnchoredSnapshotEvidencePort } from '../src/claim-engine/evidence-port.ts';
import { CIP_FIXTURE_MODEL_RELEASE_ID } from '../src/claim-engine/fixture-model.ts';
import { CipModelKillSwitch } from '../src/claim-engine/model-controls.ts';
import { runWave5ClaimPipeline } from '../src/claim-engine/pipeline.ts';
import {
  checkSpanEntailment,
  extractNormalizedFigures,
  type CipEntailmentCitation,
  type CipSpanEvidencePort,
} from '../src/claim-engine/span-entailment.ts';
import { runCivicEvidencePipeline } from '../src/evidence/pipeline.ts';
import { snapshotContentDigest } from '../src/evidence/snapshot.ts';
import { readWave4SyntheticBytes, WAVE4_SYNTHETIC_DOCUMENTS } from '../src/sources/fixtures.ts';

type VectorCitation =
  | { readonly translation: true }
  | { readonly snapshot: string; readonly offset: number; readonly length: number; readonly quote?: string };

type VectorFile = {
  readonly snapshots: Record<string, string>;
  readonly anchored: readonly string[];
  readonly quarantined: readonly string[];
  readonly cases: readonly {
    readonly name: string;
    readonly assertion: string;
    readonly citations: readonly VectorCitation[];
    readonly expect: string;
  }[];
};

const VECTORS: VectorFile = JSON.parse(
  readFileSync(new URL('./vectors/span-entailment/vectors.json', import.meta.url), 'utf8'),
);

function digestOf(key: string): string {
  return snapshotContentDigest(Buffer.from(VECTORS.snapshots[key]!, 'utf8'));
}

function vectorPort(): CipSpanEvidencePort {
  const bytes = new Map<string, Uint8Array>();
  for (const key of Object.keys(VECTORS.snapshots)) {
    bytes.set(digestOf(key), new Uint8Array(Buffer.from(VECTORS.snapshots[key]!, 'utf8')));
  }
  const anchored = new Set(VECTORS.anchored.map(digestOf));
  const quarantined = new Set(VECTORS.quarantined.map(digestOf));
  return {
    snapshotBytes: (digest) => bytes.get(digest),
    isAnchored: (digest) => anchored.has(digest),
    isQuarantined: (digest) => quarantined.has(digest),
  };
}

function toCitation(citation: VectorCitation): CipEntailmentCitation {
  if ('translation' in citation) {
    return { kind: 'TRANSLATION_RECORD', translationId: 'tr.vector', translationDigest: 'b'.repeat(64) };
  }
  return {
    kind: 'CANONICAL_BYTE_SPAN',
    snapshotDigest: digestOf(citation.snapshot),
    byteSpan: { offset: BigInt(citation.offset), length: BigInt(citation.length) },
    ...(citation.quote === undefined ? {} : { quoteUtf8: citation.quote }),
  };
}

describe('P5.2 byte-exact span entailment (shared vectors)', () => {
  const port = vectorPort();
  for (const vector of VECTORS.cases) {
    it(vector.name, () => {
      const result = checkSpanEntailment(
        { assertionUtf8: vector.assertion, citations: vector.citations.map(toCitation) },
        port,
      );
      assert.equal(result.ok ? 'OK' : result.reason, vector.expect);
    });
  }

  it('property: any single-byte change to an exact quote fails', () => {
    const exact = VECTORS.cases.find((row) => row.expect === 'OK' && row.name.startsWith('english'))!;
    const citation = exact.citations[0] as { snapshot: string; offset: number; length: number; quote: string };
    const quoteBytes = Buffer.from(citation.quote, 'utf8');
    for (let i = 0; i < quoteBytes.length; i += 1) {
      for (const delta of [1, 2, 0x20]) {
        const mutated = Buffer.from(quoteBytes);
        mutated[i] = (mutated[i]! + delta) & 0xff;
        const result = checkSpanEntailment(
          {
            assertionUtf8: 'contract 77',
            citations: [toCitation({ ...citation, quote: mutated.toString('latin1') })],
          },
          port,
        );
        assert.equal(result.ok, false, `byte ${i} +${delta} must fail`);
      }
    }
  });

  it('normalizer is versioned and digit-script independent', () => {
    assert.deepEqual(extractNormalizedFigures('٧٧ و ۷۷ and 77'), ['N:77']);
    assert.deepEqual(extractNormalizedFigures('31 Μαρτίου 2026 / March 31, 2026 / 2026-03-31'), ['D:2026-03-31']);
    assert.deepEqual(extractNormalizedFigures('1,250,000'), extractNormalizedFigures('١٢٥٠٠٠٠'));
  });
});

describe('P5.3 isotonic calibration', () => {
  const q = (n: bigint, d: bigint) => (n * CIP_Q32_ONE) / d;

  it('matches the reference fitIsotonic vector', () => {
    const table = fitIsotonicQ32([
      { scoreQ32: q(2n, 10n), correct: false },
      { scoreQ32: q(4n, 10n), correct: false },
      { scoreQ32: q(5n, 10n), correct: true },
      { scoreQ32: q(7n, 10n), correct: true },
      { scoreQ32: q(9n, 10n), correct: true },
      { scoreQ32: q(6n, 10n), correct: false },
    ]);
    assert.deepEqual(table, [
      { x: q(2n, 10n), y: 0n },
      { x: q(4n, 10n), y: 0n },
      { x: q(6n, 10n), y: CIP_Q32_ONE / 2n },
      { x: q(7n, 10n), y: CIP_Q32_ONE },
      { x: q(9n, 10n), y: CIP_Q32_ONE },
    ]);
    assert.equal(calibrateQ32(table, q(55n, 100n)), CIP_Q32_ONE / 2n);
    assert.equal(calibrateQ32(table, q(95n, 100n)), CIP_Q32_ONE);
    assert.equal(calibrateQ32([], q(5n, 10n)), 0n);
  });

  it('fitted tables are monotone non-decreasing and order independent', () => {
    let seed = 0x5eedn;
    const next = () => {
      seed = (seed * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n);
      return seed;
    };
    for (let round = 0; round < 25; round += 1) {
      const points: CipCalibrationPoint[] = [];
      for (let i = 0; i < 40; i += 1) {
        points.push({ scoreQ32: (next() % 20n) * (CIP_Q32_ONE / 20n), correct: next() % 3n !== 0n });
      }
      const table = fitIsotonicQ32(points);
      for (let i = 1; i < table.length; i += 1) {
        assert.ok(table[i]!.y >= table[i - 1]!.y, 'monotone y');
        assert.ok(table[i]!.x >= table[i - 1]!.x, 'ordered x');
      }
      assert.deepEqual(fitIsotonicQ32([...points].reverse()), table);
    }
  });

  it('threshold edges: calibrated == tau proposes, one below abstains', () => {
    const table = buildCalibrationTable({
      tableVersion: 't.v1',
      modelReleaseId: 'm.v1',
      claimKind: 'FACT',
      language: 'en',
      points: [
        { scoreQ32: q(5n, 10n), correct: false },
        { scoreQ32: q(9n, 10n), correct: true },
      ],
      fixture: true,
    });
    const atTau = new CipCalibrationRegistry(buildAbstentionThresholds('p.v1', { FACT: CIP_Q32_ONE }));
    atTau.publish(table);
    assert.equal(
      atTau.decide({ modelReleaseId: 'm.v1', claimKind: 'FACT', language: 'en', rawScoreQ32: q(9n, 10n) }).decision,
      'PROPOSE',
    );
    const below = atTau.decide({ modelReleaseId: 'm.v1', claimKind: 'FACT', language: 'en', rawScoreQ32: q(5n, 10n) });
    assert.deepEqual([below.decision, below.decision === 'ABSTAIN' ? below.reason : ''], ['ABSTAIN', 'BELOW_THRESHOLD']);
  });

  it('missing table, missing language and missing thresholds all abstain with NO_CALIBRATION', () => {
    const registry = buildFixtureCalibrationRegistry();
    for (const input of [
      { modelReleaseId: CIP_FIXTURE_MODEL_RELEASE_ID, claimKind: 'FACT' as const, language: 'ar' },
      { modelReleaseId: 'cip.unknown.model', claimKind: 'FACT' as const, language: 'en' },
    ]) {
      const outcome = registry.decide({ ...input, rawScoreQ32: CIP_Q32_ONE });
      assert.deepEqual(outcome, { decision: 'ABSTAIN', reason: 'NO_CALIBRATION' });
    }
    const empty = new CipCalibrationRegistry();
    assert.deepEqual(
      empty.decide({ modelReleaseId: 'm', claimKind: 'FACT', language: 'en', rawScoreQ32: CIP_Q32_ONE }),
      { decision: 'ABSTAIN', reason: 'NO_CALIBRATION' },
    );
    assert.throws(() => buildAbstentionThresholds('p', { VALUE: q32Ratio(1n, 2n) }));
  });
});

describe('Wave 5 engine gates (kill switch, entailment, calibration)', () => {
  it('kill switch fails closed for unregistered releases and kill is terminal', () => {
    const controls = new CipModelKillSwitch();
    assert.equal(controls.mayEmit('never.registered'), false);
    assert.equal(controls.stateOf('never.registered'), 'SUSPENDED');
    controls.register('m.v1');
    controls.kill('m.v1');
    controls.suspend('m.v1');
    assert.equal(controls.stateOf('m.v1'), 'KILL_SWITCH');
    assert.throws(() => controls.register('m.v1', 'ACTIVE'));
  });

  it('evidence port proves anchoring through the batch inclusion proof', () => {
    const evidence = runCivicEvidencePipeline();
    const port = createAnchoredSnapshotEvidencePort(evidence);
    const borealis = WAVE4_SYNTHETIC_DOCUMENTS.find((doc) => doc.key === 'borealis.execution.en.v1')!;
    const digest = snapshotContentDigest(readWave4SyntheticBytes(borealis.filename));
    assert.equal(port.isAnchored(digest), true);
    assert.ok(port.snapshotBytes(digest));
    for (const quarantined of evidence.quarantinedSnapshotDigests) {
      assert.equal(port.isQuarantined(quarantined), true);
      assert.equal(port.isAnchored(quarantined), false);
    }
    const tampered = createAnchoredSnapshotEvidencePort({
      ...evidence,
      anchoredBatches: evidence.anchoredBatches.map((batch) => ({ ...batch, batchRoot: '0'.repeat(64) })),
    });
    assert.equal(tampered.isAnchored(digest), false);
  });

  it('pipeline: fact proposes with calibration, view below tau abstains to review', () => {
    const result = runWave5ClaimPipeline();
    const fact = result.outcomes[0]!;
    assert.equal(fact.kind, 'PROPOSAL');
    if (fact.kind === 'PROPOSAL') {
      assert.ok(fact.calibratedQ32 >= q32Ratio(75n, 100n));
      assert.equal(fact.calibrationTableDigest.length, 64);
    }
    const view = result.outcomes[1]!;
    assert.equal(view.kind, 'ABSTAINED');
    if (view.kind === 'ABSTAINED') {
      assert.equal(view.reason, 'BELOW_THRESHOLD');
      assert.ok(view.reviewTaskId);
    }
    assert.equal(result.reviewTaskCount, 1);
  });

  it('engine without evidence or calibration never proposes (fail closed)', () => {
    const engine = new ClaimEngine();
    const borealis = WAVE4_SYNTHETIC_DOCUMENTS.find((doc) => doc.key === 'borealis.execution.en.v1')!;
    const outcome = engine.processFixtureScenario({
      scenario: 'borealis_budget_execution_fact',
      claimId: 'civic.claim.failclosed',
      subjectId: borealis.subjectId,
      subjectKind: borealis.subjectKind,
      sourceId: borealis.sourceId,
      snapshotDigest: snapshotContentDigest(readWave4SyntheticBytes(borealis.filename)),
      recordedAt: asUtcInstant('2026-04-21T00:00:00.000Z'),
    });
    assert.equal(outcome.kind, 'REJECTED');
    if (outcome.kind === 'REJECTED') {
      assert.equal(outcome.entailmentReason, 'SNAPSHOT_NOT_ANCHORED');
    }
  });

  it('anchored evidence but no calibration table abstains with NO_CALIBRATION', () => {
    const evidence = runCivicEvidencePipeline();
    const engine = new ClaimEngine({ evidence: createAnchoredSnapshotEvidencePort(evidence) });
    const borealis = WAVE4_SYNTHETIC_DOCUMENTS.find((doc) => doc.key === 'borealis.execution.en.v1')!;
    const outcome = engine.processFixtureScenario({
      scenario: 'borealis_budget_execution_fact',
      claimId: 'civic.claim.nocal',
      subjectId: borealis.subjectId,
      subjectKind: borealis.subjectKind,
      sourceId: borealis.sourceId,
      snapshotDigest: snapshotContentDigest(readWave4SyntheticBytes(borealis.filename)),
      recordedAt: asUtcInstant('2026-04-21T00:00:00.000Z'),
    });
    assert.equal(outcome.kind, 'ABSTAINED');
    if (outcome.kind === 'ABSTAINED') {
      assert.equal(outcome.reason, 'NO_CALIBRATION');
      assert.notEqual(outcome.claim.status, 'UNDER_VERIFICATION');
    }
  });
});
