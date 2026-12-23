import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildCivicApiEnvelope,
  computeCivicApiEnvelopeDigest,
  assertMainnetDataStateAllowed,
  assertMeasureLabels,
  verifyCivicApiEnvelopeDigest,
  defaultCivicProvenance,
} from '../src/api/envelope.ts';
import {
  decodeCivicApiCursor,
  encodeCivicApiCursor,
  decimalStringFromBigint,
} from '../src/api/conventions.ts';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkApiSpecs, civicEnvelopeCompliance } from '../../../scripts/check-api-specs.mjs';

describe('Wave 9 civic API envelope (P9.1)', () => {
  it('produces deterministic envelopeDigest', () => {
    const a = buildCivicApiEnvelope({
      data: { claimCount: '0' },
      dataState: 'SIMULATION_FIXTURE',
      networkState: 'NOT_APPLICABLE',
      asOf: '2026-01-01T00:00:00.000Z',
      mode: 'asKnown',
      provenance: defaultCivicProvenance(),
      labels: [],
    });
    const b = buildCivicApiEnvelope({
      data: { claimCount: '0' },
      dataState: 'SIMULATION_FIXTURE',
      networkState: 'NOT_APPLICABLE',
      asOf: '2026-01-01T00:00:00.000Z',
      mode: 'asKnown',
      provenance: defaultCivicProvenance(),
      labels: [],
    });
    assert.equal(a.envelopeDigest, b.envelopeDigest);
    assert.equal(verifyCivicApiEnvelopeDigest(a), true);
  });

  it('rejects MAINNET dataState outside production ENVIRONMENT', () => {
    assert.throws(() => assertMainnetDataStateAllowed('MAINNET'), /MAINNET/);
    assert.throws(
      () =>
        buildCivicApiEnvelope({
          data: {},
          dataState: 'MAINNET',
          networkState: 'live',
          asOf: '2026-01-01T00:00:00.000Z',
          mode: 'asKnown',
          provenance: defaultCivicProvenance(),
          labels: [],
        }),
      /MAINNET/,
    );
  });

  it('requires NOT_A_RANKING on UNPUBLISHED_MEASURE payloads', () => {
    assert.throws(
      () =>
        assertMeasureLabels([], 'UNPUBLISHED_MEASURE'),
      /NOT_A_RANKING/,
    );
    assert.doesNotThrow(() => assertMeasureLabels(['NOT_A_RANKING'], 'UNPUBLISHED_MEASURE'));
  });

  it('serializes bigint values as decimal strings', () => {
    assert.equal(decimalStringFromBigint(42n), '42');
    const envelope = buildCivicApiEnvelope({
      data: { workMinor: decimalStringFromBigint(1_000_000n) },
      dataState: 'TESTNET',
      networkState: 'testnet',
      asOf: '2026-02-01T12:00:00.000Z',
      mode: 'asPublished',
      provenance: defaultCivicProvenance(),
      labels: ['NON_PRODUCTION_TEST_COINS'],
    });
    const json = JSON.parse(JSON.stringify(envelope)) as typeof envelope;
    assert.equal(json.data.workMinor, '1000000');
    assert.equal(json.envelopeDigest, envelope.envelopeDigest);
  });

  it('encodes cursors with asOf and rejects tampering', () => {
    const cursor = encodeCivicApiCursor({
      namespace: 'claims',
      asOf: '2026-03-01T00:00:00.000Z',
      offset: '0',
    });
    const decoded = decodeCivicApiCursor(cursor, 'claims');
    assert.ok(!('error' in decoded));
    const tampered = `${cursor.slice(0, -2)}xx`;
    const bad = decodeCivicApiCursor(tampered, 'claims');
    assert.ok('error' in bad);
  });

  it('detects digest mutation', () => {
    const envelope = buildCivicApiEnvelope({
      data: { ok: true },
      dataState: 'SIMULATION_FIXTURE',
      networkState: 'simulation',
      asOf: '2026-01-01T00:00:00.000Z',
      mode: 'asKnown',
      provenance: defaultCivicProvenance(),
      labels: [],
    });
    const material = { ...envelope, data: { ok: false } };
    const { envelopeDigest: _, ...draft } = material;
    assert.notEqual(computeCivicApiEnvelopeDigest(draft), envelope.envelopeDigest);
  });

  it('check:api extension fails on fixture specs without the envelope', () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
    const badPath = join(root, 'api/fixtures/wave9-missing-envelope.openapi.yaml');
    const badText = readFileSync(badPath, 'utf8');
    const badFindings = civicEnvelopeCompliance('api/fixtures/wave9-missing-envelope.openapi.yaml', badText);
    assert.ok(badFindings.length > 0);
    const good = checkApiSpecs(root);
    assert.ok(
      !good.findings.some(
        (f) => f.includes('sunrey-civic-integrity-v1.openapi.yaml') && f.includes('envelope'),
      ),
    );
  });
});