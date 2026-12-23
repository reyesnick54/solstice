import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  applyIncrementalAnchored,
  buildSubjectDomainMeasureView,
  createInMemoryMeasureStore,
  exportSubjectMeasures,
  projectAnchoredRecords,
  rebuildMeasureStoreFromAnchored,
  runMeasureStoreContractSuite,
  wave8AnchoredFixtureRecords,
  WAVE8_FIXTURE_DOMAIN,
  WAVE8_FIXTURE_SUBJECT,
  WAVE8_FIXTURE_TIMES,
} from '../src/measures/index.ts';

describe('P8.9 civic measure read models', () => {
  it('rebuild from anchored records equals incremental projection digest', async () => {
    const anchored = wave8AnchoredFixtureRecords();
    const rebuilt = await rebuildMeasureStoreFromAnchored(anchored);
    const incrementalStore = createInMemoryMeasureStore();
    const incremental = await applyIncrementalAnchored(incrementalStore, anchored);
    assert.equal(rebuilt.digest, incremental.digest);
  });

  it('as-of query returns earlier result after newer evidence is added', async () => {
    const anchored = wave8AnchoredFixtureRecords();
    const snapshot = await projectAnchoredRecords(anchored);
    const earlier = buildSubjectDomainMeasureView(snapshot, {
      subjectNodeId: WAVE8_FIXTURE_SUBJECT,
      policyDomainId: WAVE8_FIXTURE_DOMAIN,
      mode: 'asKnown',
      at: WAVE8_FIXTURE_TIMES.T_RECORD_EARLY,
    });
    const later = buildSubjectDomainMeasureView(snapshot, {
      subjectNodeId: WAVE8_FIXTURE_SUBJECT,
      policyDomainId: WAVE8_FIXTURE_DOMAIN,
      mode: 'asKnown',
      at: WAVE8_FIXTURE_TIMES.T_RECORD_LATE,
    });
    assert.ok(earlier.lenses.length >= 1);
    const earlyGap = earlier.lenses.find((row) => row.lensId === 'cip.lens.commitment_gap.a');
    const lateGap = later.lenses.find(
      (row) => row.lensId === 'cip.lens.commitment_gap.a' && row.asOfUtc === WAVE8_FIXTURE_TIMES.T_ASOF_NEW,
    );
    assert.ok(earlyGap);
    assert.ok(lateGap);
    assert.notEqual(earlyGap?.resultDigest, lateGap?.resultDigest);
  });

  it('asKnown and asPublished differ around a late-anchored batch', async () => {
    const anchored = wave8AnchoredFixtureRecords();
    const snapshot = await projectAnchoredRecords(anchored);
    const mid = asUtcInstant('2026-06-11T06:00:00.000Z');
    const asKnown = buildSubjectDomainMeasureView(snapshot, {
      subjectNodeId: WAVE8_FIXTURE_SUBJECT,
      policyDomainId: WAVE8_FIXTURE_DOMAIN,
      mode: 'asKnown',
      at: mid,
    });
    const asPublished = buildSubjectDomainMeasureView(snapshot, {
      subjectNodeId: WAVE8_FIXTURE_SUBJECT,
      policyDomainId: WAVE8_FIXTURE_DOMAIN,
      mode: 'asPublished',
      at: mid,
    });
    const knownLate = asKnown.lenses.some((row) => row.asOfUtc === WAVE8_FIXTURE_TIMES.T_ASOF_NEW);
    const publishedLate = asPublished.lenses.some((row) => row.asOfUtc === WAVE8_FIXTURE_TIMES.T_ASOF_NEW);
    assert.equal(knownLate, false);
    assert.equal(publishedLate, true);
  });

  it('insufficient evidence rows carry no gap numbers', async () => {
    const snapshot = await projectAnchoredRecords(wave8AnchoredFixtureRecords());
    const view = buildSubjectDomainMeasureView(snapshot, {
      subjectNodeId: WAVE8_FIXTURE_SUBJECT,
      policyDomainId: WAVE8_FIXTURE_DOMAIN,
      mode: 'asPublished',
      at: WAVE8_FIXTURE_TIMES.T_PUBLISH,
    });
    const insufficient = view.lenses.find((row) => row.outcome === 'INSUFFICIENT_EVIDENCE');
    assert.ok(insufficient);
    assert.equal(insufficient.gapInterval, null);
  });

  it('export is deterministic', async () => {
    const store = createInMemoryMeasureStore();
    await applyIncrementalAnchored(store, wave8AnchoredFixtureRecords());
    const first = await exportSubjectMeasures(store, WAVE8_FIXTURE_SUBJECT, WAVE8_FIXTURE_TIMES.T_ASOF_NEW);
    const second = await exportSubjectMeasures(store, WAVE8_FIXTURE_SUBJECT, WAVE8_FIXTURE_TIMES.T_ASOF_NEW);
    assert.equal(first.canonicalJson, second.canonicalJson);
  });

  it('measure store contract suite passes on in-memory store', async () => {
    await runMeasureStoreContractSuite(() => createInMemoryMeasureStore());
  });
});