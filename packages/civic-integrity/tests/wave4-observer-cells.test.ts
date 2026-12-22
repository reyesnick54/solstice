import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { SUITE_SUNREY_ED25519_V1 } from '@solstice/security';

import {
  buildFixtureObserverCells,
  fixtureObserverSeedHex,
  observeSourceWithCells,
} from '../src/evidence/observer-fixtures.ts';
import {
  classifyObservation,
  corroborateObservations,
  ObserverCellRegistry,
  ObserverContradictionTracker,
  observerPublicKeyFromSeed,
  signObserverAttestation,
} from '../src/evidence/observers.ts';
import { runCivicEvidencePipeline } from '../src/evidence/pipeline.ts';

const AT = asUtcInstant('2026-04-20T10:00:00.000Z');
const SOURCE = 'civic.src.synthetic.test';

describe('F4 independent observer cells', () => {
  it('two agreeing cells with distinct operators record an absence', () => {
    const observers = buildFixtureObserverCells();
    const result = observeSourceWithCells({
      observers,
      sourceId: SOURCE,
      behaviours: { 'cell.a': { http: 404 }, 'cell.b': { http: 410 } },
      anchoredDigest: 'a'.repeat(64),
      observedAt: AT,
    });
    assert.equal(result.outcome, 'RECORDED');
    assert.equal(result.kind, 'ABSENT');
    assert.deepEqual(result.agreeingCells, ['cell.a', 'cell.b']);
  });

  it('one cell alone never records', () => {
    const result = observeSourceWithCells({
      observers: buildFixtureObserverCells(),
      sourceId: SOURCE,
      behaviours: { 'cell.a': { http: 404 } },
      anchoredDigest: null,
      observedAt: AT,
    });
    assert.equal(result.outcome, 'INSUFFICIENT');
  });

  it('two cells run by one operator do not record', () => {
    const registry = new ObserverCellRegistry();
    const seeds = new Map<string, string>();
    for (const cellId of ['cell.x', 'cell.y']) {
      const seedHex = fixtureObserverSeedHex(cellId);
      seeds.set(cellId, seedHex);
      registry.apply({
        op: 'ADD',
        cell: {
          cellId,
          operatorId: 'operator.same',
          networkPath: `netpath.${cellId}`,
          suiteId: SUITE_SUNREY_ED25519_V1,
          publicKeyHex: observerPublicKeyFromSeed(seedHex, cellId),
        },
        approvers: ['gov.1', 'gov.2'],
      });
    }
    const result = observeSourceWithCells({
      observers: { registry, seedHexByCell: seeds },
      sourceId: SOURCE,
      behaviours: { 'cell.x': { http: 404 }, 'cell.y': { http: 404 } },
      anchoredDigest: null,
      observedAt: AT,
    });
    assert.equal(result.outcome, 'INSUFFICIENT');
  });

  it('timeouts, 5xx and related redirects are UNAVAILABLE and never count', () => {
    assert.equal(classifyObservation({ kind: 'ERROR', code: 'TIMEOUT' }, null).kind, 'UNAVAILABLE');
    assert.equal(classifyObservation({ kind: 'HTTP', status: 503 }, null).kind, 'UNAVAILABLE');
    assert.equal(classifyObservation({ kind: 'REDIRECT', location: '/new', relatedToSource: true }, null).kind, 'UNAVAILABLE');
    assert.equal(classifyObservation({ kind: 'REDIRECT', location: 'https://x', relatedToSource: false }, null).kind, 'ABSENT');
    assert.equal(classifyObservation({ kind: 'HTTP', status: 200, bodyDigest: 'b'.repeat(64) }, 'a'.repeat(64)).kind, 'ALTERED');
    const result = observeSourceWithCells({
      observers: buildFixtureObserverCells(),
      sourceId: SOURCE,
      behaviours: {
        'cell.a': { http: 404 },
        'cell.b': { error: 'TIMEOUT' },
        'cell.c': { http: 502 },
        'cell.d': { error: 'NETWORK' },
      },
      anchoredDigest: null,
      observedAt: AT,
    });
    assert.equal(result.outcome, 'INSUFFICIENT');
  });

  it('disagreement records DISPUTED with every attestation', () => {
    const result = observeSourceWithCells({
      observers: buildFixtureObserverCells(),
      sourceId: SOURCE,
      behaviours: {
        'cell.a': { http: 404 },
        'cell.b': { http: 404 },
        'cell.c': { http: 200, bodyDigest: 'a'.repeat(64) },
      },
      anchoredDigest: 'a'.repeat(64),
      observedAt: AT,
    });
    assert.equal(result.outcome, 'DISPUTED');
    assert.equal(result.attestations.length, 3);
    assert.equal(result.kind, null);
  });

  it('a tampered signature or body is rejected and cannot reach quorum', () => {
    const observers = buildFixtureObserverCells();
    const cellA = observers.registry.get('cell.a')!;
    const cellB = observers.registry.get('cell.b')!;
    const a = signObserverAttestation(
      { sourceId: SOURCE, kind: 'ABSENT', observedDigest: null, observedAt: AT, cellId: 'cell.a' },
      cellA,
      observers.seedHexByCell.get('cell.a')!,
    );
    const b = signObserverAttestation(
      { sourceId: SOURCE, kind: 'ABSENT', observedDigest: null, observedAt: AT, cellId: 'cell.b' },
      cellB,
      observers.seedHexByCell.get('cell.b')!,
    );
    const flipped = b.signatureHex.slice(0, -2) + (b.signatureHex.endsWith('00') ? '01' : '00');
    const tamperedSig = { ...b, signatureHex: flipped };
    const result = corroborateObservations({ sourceId: SOURCE, attestations: [a, tamperedSig], registry: observers.registry });
    assert.equal(result.outcome, 'INSUFFICIENT');
    assert.equal(result.rejectedAttestations.length, 1);
    const forgedCell = { ...a, cellId: 'cell.b' };
    const forged = corroborateObservations({ sourceId: SOURCE, attestations: [a, forgedCell], registry: observers.registry });
    assert.equal(forged.outcome, 'INSUFFICIENT');
  });

  it('registry changes need two distinct approvers', () => {
    const registry = new ObserverCellRegistry();
    const cell = {
      cellId: 'cell.z',
      operatorId: 'operator.z',
      networkPath: 'netpath.z',
      suiteId: SUITE_SUNREY_ED25519_V1,
      publicKeyHex: observerPublicKeyFromSeed(fixtureObserverSeedHex('cell.z'), 'cell.z'),
    };
    assert.throws(() => registry.apply({ op: 'ADD', cell, approvers: ['gov.1', 'gov.1'] }));
    registry.apply({ op: 'ADD', cell, approvers: ['gov.1', 'gov.2'] });
    assert.throws(() => registry.apply({ op: 'REMOVE', cell, approvers: ['gov.1'] }));
    registry.apply({ op: 'REMOVE', cell, approvers: ['gov.2', 'gov.3'] });
    assert.equal(registry.events().length, 2);
    assert.equal(registry.activeCells().length, 0);
  });

  it('a repeatedly contradicted cell is flagged for review', () => {
    const observers = buildFixtureObserverCells();
    const tracker = new ObserverContradictionTracker(2);
    for (let round = 0; round < 2; round += 1) {
      tracker.record(
        observeSourceWithCells({
          observers,
          sourceId: `${SOURCE}.${round}`,
          behaviours: {
            'cell.a': { http: 410 },
            'cell.b': { http: 410 },
            'cell.c': { http: 200, bodyDigest: 'c'.repeat(64) },
          },
          anchoredDigest: 'c'.repeat(64),
          observedAt: AT,
        }),
      );
    }
    assert.deepEqual(tracker.flaggedForReview(), ['cell.c']);
  });

  it('fixture pipeline records the deletion and the disputed absence through observer cells', () => {
    const evidence = runCivicEvidencePipeline();
    const records = evidence.vault.list();
    const attested = records.filter((row) => row.kind === 'cip.source.absence_attested.v1');
    const disputed = records.filter((row) => row.kind === 'cip.source.absence_disputed.v1');
    assert.equal(attested.length, 1);
    assert.equal(disputed.length, 1);
    const attestedPayload = attested[0]!.payload as { outcome: string; agreeingCells: string[] };
    assert.equal(attestedPayload.outcome, 'RECORDED');
    assert.deepEqual(attestedPayload.agreeingCells, ['cell.a', 'cell.b', 'cell.c']);
    const text = (value: unknown) => JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
    assert.ok(records.every((row) => !text(row.payload).includes('corroboratedDeletion')));
    assert.ok(records.filter((row) => row.kind === 'cip.source.observer_attestation.v1').length >= 8);
  });
});
