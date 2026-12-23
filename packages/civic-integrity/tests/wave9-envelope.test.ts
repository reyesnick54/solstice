import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const { checkApiSpecs } = require('../../../scripts/check-api-specs.mjs') as {
  checkApiSpecs: (root: string) => { findings: string[]; files: number };
};

import { asUtcInstant } from '@solstice/domain';

import {
  buildCipApiEnvelope,
  decodeCipPaginationCursor,
  digestCipApiEnvelope,
  encodeCipPaginationCursor,
  serializeCipJson,
  wireToQ32,
  q32ToWire,
} from '../src/api/index.ts';
import { parseCipJson } from '../src/api/conventions.ts';

const AS_OF = asUtcInstant('2026-08-01T00:00:00.000Z');

describe('Wave 9 CIP API envelope (P9.1)', () => {
  it('produces deterministic envelope digests', () => {
    const base = {
      data: Object.freeze({ claimId: 'cip.claim.fixture-1' }),
      dataState: 'SIMULATION_FIXTURE' as const,
      networkState: 'NOT_APPLICABLE' as const,
      asOf: AS_OF,
      mode: 'asKnown' as const,
      provenance: Object.freeze({
        anchorRefs: Object.freeze([Object.freeze({ txId: 'tx_fixture_1' })]),
        parameterSetVersions: Object.freeze(['skyrey.emission.params.testnet.v3']),
      }),
      labels: Object.freeze([] as const),
    };
    const a = buildCipApiEnvelope(base);
    const b = buildCipApiEnvelope(base);
    assert.equal(a.envelopeDigest, b.envelopeDigest);
    assert.match(a.envelopeDigest, /^[0-9a-f]{64}$/);
    assert.equal(digestCipApiEnvelope(a), a.envelopeDigest);
  });

  it('rejects MAINNET dataState outside production ENVIRONMENT', () => {
    assert.throws(
      () =>
        buildCipApiEnvelope({
          data: {},
          dataState: 'MAINNET',
          networkState: 'live',
          asOf: AS_OF,
          mode: 'asPublished',
          provenance: Object.freeze({ anchorRefs: Object.freeze([]), parameterSetVersions: Object.freeze([]) }),
          labels: Object.freeze([]),
        }),
      /MAINNET dataState cannot be produced/,
    );
  });

  it('requires NOT_A_RANKING on measure envelopes', () => {
    assert.throws(
      () =>
        buildCipApiEnvelope({
          data: { lensId: 'cip.lens.fixture' },
          dataState: 'UNPUBLISHED_MEASURE',
          networkState: 'testnet',
          asOf: AS_OF,
          mode: 'asKnown',
          provenance: Object.freeze({
            anchorRefs: Object.freeze([]),
            parameterSetVersions: Object.freeze([]),
            lensVersionDigest: 'abc',
          }),
          labels: Object.freeze(['INSUFFICIENT_EVIDENCE']),
          measureResponse: true,
        }),
      /NOT_A_RANKING/,
    );
    const ok = buildCipApiEnvelope({
      data: { lensId: 'cip.lens.fixture' },
      dataState: 'UNPUBLISHED_MEASURE',
      networkState: 'testnet',
      asOf: AS_OF,
      mode: 'asKnown',
      provenance: Object.freeze({
        anchorRefs: Object.freeze([]),
        parameterSetVersions: Object.freeze([]),
        lensVersionDigest: 'abc',
      }),
      labels: Object.freeze(['NOT_A_RANKING', 'INSUFFICIENT_EVIDENCE']),
      measureResponse: true,
    });
    assert.ok(ok.labels.includes('NOT_A_RANKING'));
  });

  it('serializes bigints as decimal strings with round trip', () => {
    const payload = Object.freeze({ units: 1_500_000n, nested: { w: 42n } });
    const text = serializeCipJson(payload);
    assert.equal(text.includes('"1500000"'), true);
    const parsed = parseCipJson<{ units: string; nested: { w: string } }>(text);
    assert.equal(parsed.units, '1500000');
    const q = q32ToWire(5n << 32n);
    assert.equal(wireToQ32(q), 5n << 32n);
  });

  it('encodes pagination cursors and rejects tampering', () => {
    const cursor = encodeCipPaginationCursor(
      Object.freeze({ asOfUtc: AS_OF, position: 'lens-a|domain-b|0001' }),
    );
    const decoded = decodeCipPaginationCursor(cursor);
    assert.equal(decoded.asOfUtc, AS_OF);
    assert.equal(decoded.position, 'lens-a|domain-b|0001');
    const tampered = cursor.slice(0, -4) + 'ZZZZ';
    assert.throws(() => decodeCipPaginationCursor(tampered), /cursor/);
  });

  it('check:api fails when a Wave 9 spec omits the envelope on HTTP 200', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cip-wave9-api-'));
    const apiDir = join(dir, 'api');
    mkdirSync(apiDir, { recursive: true });
    mkdirSync(join(apiDir, 'components'), { recursive: true });
    writeFileSync(
      join(apiDir, 'components', 'cip-envelope-v1.schema.json'),
      readFileSync(
        join(dirname(fileURLToPath(import.meta.url)), '../../../api/components/cip-envelope-v1.schema.json'),
        'utf8',
      ),
    );
    writeFileSync(
      join(apiDir, 'cip-wave9-fixture.openapi.yaml'),
      `openapi: 3.1.0
info:
  title: fixture
  version: v1
  x-cip-wave9: true
paths:
  /v1/civic/ping:
    get:
      operationId: civic_ping
      responses:
        "200":
          description: bad
          content:
            application/json:
              schema:
                type: object
`,
    );
    const { findings } = checkApiSpecs(dir);
    assert.ok(
      findings.some((row: string) => row.includes('HTTP 200 must reference CIP envelope')),
      `expected envelope finding, got: ${findings.join('; ')}`,
    );
  });
});