import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { asUtcInstant } from '@solstice/domain';
import { sampleMetamorphicAnchorPayload, buildMetamorphicEmitPayload } from '@solstice/sunrey-chain/skyrey/emission';

import { buildCipApiEnvelope } from '../src/api/envelope.ts';
import {
  civicEvidenceBatchRoot,
  civicEvidenceBatchInclusionProof,
} from '../src/evidence/merkle.ts';
import { buildIntegrityExportChunk } from '../src/integrity-read/export.ts';
import { loadIntegrityFixtureCatalog } from '../src/integrity-read/fixture-catalog.ts';
import { buildVerificationEpochRoot } from '../src/verification/epoch-root.ts';
import {
  rebuildAsOf,
  replayGate,
  verifyEmission,
  verifyEnvelope,
  verifyInclusion,
} from '../src/verifiers/index.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const leaf = (i: number): string => i.toString(16).padStart(64, '0');

function envelope() {
  return buildCipApiEnvelope({
    data: { claimId: 'cip.claim.fixture.1', amountMinor: 1234n, nested: { b: 2, a: [1, 'x'] } },
    dataState: 'SIMULATION_FIXTURE',
    networkState: 'simulation',
    asOf: asUtcInstant('2026-06-30T00:00:00.000Z'),
    mode: 'asKnown',
    provenance: Object.freeze({ anchorRefs: Object.freeze([]), parameterSetVersions: Object.freeze(['p1']) }),
    labels: Object.freeze([]),
  });
}

describe('P9.8 verifyInclusion (proof-only, odd-carry Merkle)', () => {
  it('accepts every leaf of trees of size 1..9 and rejects a wrong root, a tampered sibling and an unanchored root', () => {
    for (let n = 1; n <= 9; n += 1) {
      const leaves = Array.from({ length: n }, (_, i) => leaf(i + 1));
      const root = civicEvidenceBatchRoot(leaves);
      for (const l of leaves) {
        const proof = civicEvidenceBatchInclusionProof(leaves, l)!;
        const outcome = verifyInclusion({ ...proof, leafCount: n }, root, new Set([root]));
        assert.equal(outcome.ok, true, `n=${n} leaf=${l.slice(-2)}: ${outcome.reason}`);
        assert.equal(verifyInclusion({ ...proof, leafCount: n }, leaf(99)).ok, false);
        if (proof.siblings.length > 0) {
          const bad = [...proof.siblings];
          bad[0] = 'f'.repeat(64);
          assert.equal(verifyInclusion({ ...proof, siblings: bad, leafCount: n }, root).ok, false);
        }
        assert.equal(verifyInclusion({ ...proof, leafCount: n }, root, new Set()).reason, 'root is not in any EvidenceAnchor transaction');
      }
    }
  });

  it('rejects an out-of-range index and extra siblings', () => {
    const leaves = [leaf(1), leaf(2), leaf(3)];
    const root = civicEvidenceBatchRoot(leaves);
    const proof = civicEvidenceBatchInclusionProof(leaves, leaf(2))!;
    assert.equal(verifyInclusion({ ...proof, leafIndex: 5, leafCount: 3 }, root).ok, false);
    assert.equal(verifyInclusion({ ...proof, siblings: [...proof.siblings, leaf(7)], leafCount: 3 }, root).ok, false);
  });
});

describe('P9.8 verifyEnvelope', () => {
  it('recomputes the digest after a JSON round trip and detects any change to data or metadata', () => {
    const body = JSON.parse(JSON.stringify(envelope(), (_k, v) => (typeof v === 'bigint' ? v.toString() : v)));
    assert.equal(verifyEnvelope(body).ok, true);
    assert.equal(verifyEnvelope({ ...body, padding: '0000' }).ok, true);
    assert.equal(verifyEnvelope({ ...body, data: { ...body.data, claimId: 'cip.claim.other' } }).ok, false);
    assert.equal(verifyEnvelope({ ...body, asOf: '2026-07-01T00:00:00.000Z' }).ok, false);
    assert.equal(verifyEnvelope({ ...body, schema: 'other' }).ok, false);
    assert.equal(verifyEnvelope(null).ok, false);
  });
});

describe('P9.8 rebuildAsOf from the integrity export', () => {
  it('verifies a complete multi-page export and refuses a tampered or incomplete one', async () => {
    const catalog = await loadIntegrityFixtureCatalog();
    const pages: string[] = [];
    let cursor: string | undefined;
    do {
      const chunk = buildIntegrityExportChunk({ catalog, asOf: '2026-06-30T00:00:00Z', ...(cursor ? { cursor } : {}), pageSize: 7 });
      pages.push(chunk.ndjson);
      cursor = chunk.nextCursor ?? undefined;
    } while (cursor);
    const ndjson = pages.join('');
    const first = rebuildAsOf(ndjson);
    assert.equal(first.ok, true, first.reason);
    assert.match(first.graphSnapshotDigest!, /^[0-9a-f]{64}$/);
    assert.equal(rebuildAsOf(ndjson, first.graphSnapshotDigest).ok, true);
    assert.equal(rebuildAsOf(ndjson, '0'.repeat(64)).ok, false);
    assert.equal(rebuildAsOf(pages[0]!).ok, pages.length === 1);

    const lines = ndjson.split('\n');
    const at = lines.findIndex((l) => l.includes('"kind":"graph_node"'));
    const record = JSON.parse(lines[at]!);
    record.payload.knowableAt = '2001-01-01T00:00:00Z';
    lines[at] = JSON.stringify(record);
    const tampered = rebuildAsOf(lines.join('\n'));
    assert.equal(tampered.ok, false);
    assert.match(tampered.reason, /does not match its digest/);
  });
});

describe('P9.8 replayGate and verifyEmission', () => {
  const inputs = {
    epochId: 'cip.epoch.fixture.1',
    beaconDigest: '11'.repeat(32),
    epochRegistryRootDigest: '22'.repeat(32),
    assignmentRootDigest: '33'.repeat(32),
    ballotCommitmentRootDigest: '44'.repeat(32),
    revealRootDigest: '55'.repeat(32),
    coreMembershipDigest: '66'.repeat(32),
    coreModelDigest: '77'.repeat(32),
    foldedModelDigest: '88'.repeat(32),
    collusionRecordDigest: '99'.repeat(32),
    gateDecisionRecordDigests: ['aa'.repeat(32)],
    trackRecordUpdateDigests: ['bb'.repeat(32)],
  };

  it('replays the public epoch root and rejects a changed component', () => {
    const root = buildVerificationEpochRoot(inputs);
    assert.equal(replayGate(inputs, root).ok, true);
    assert.equal(replayGate({ ...inputs, revealRootDigest: 'cc'.repeat(32) }, root).ok, false);
  });

  it('recomputes the EMIT_EPOCH total from settled work and rejects an inflated total', () => {
    const anchor = sampleMetamorphicAnchorPayload();
    const emit = buildMetamorphicEmitPayload(anchor);
    const published = {
      epoch: anchor.settlementEpoch,
      parameterSetVersion: anchor.parameterSetVersion,
      contributions: anchor.contributions,
      totalQuantity: emit.totalQuantity,
    };
    assert.equal(verifyEmission(published).ok, true);
    assert.equal(verifyEmission({ ...published, totalQuantity: emit.totalQuantity + 1n }).ok, false);
  });
});

describe('P9.8 sunrey-verify CLI', () => {
  it('verifies a saved envelope offline and exits 1 on a tampered one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sunrey-verify-'));
    const good = JSON.stringify(envelope(), (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
    writeFileSync(join(dir, 'good.json'), good);
    writeFileSync(join(dir, 'bad.json'), good.replace('cip.claim.fixture.1', 'cip.claim.fixture.2'));
    const cli = join(HERE, '..', 'bin', 'sunrey-verify.mjs');
    const args = ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', cli, 'envelope'];
    assert.match(execFileSync(process.execPath, [...args, join(dir, 'good.json')], { encoding: 'utf8' }), /^VERIFIED/);
    assert.throws(() => execFileSync(process.execPath, [...args, join(dir, 'bad.json')], { encoding: 'utf8', stdio: 'pipe' }), (e: { status?: number }) => e.status === 1);
  });
});

describe('P9.8 shared SDK vectors (api/sunrey-civic-verifier-vectors-v1.json)', () => {
  it('are up to date with the TypeScript implementation and pass the TypeScript verifiers', async () => {
    const { readFileSync } = await import('node:fs');
    const { buildSdkVectors } = await import('../src/verifiers/vectors.ts');
    const path = join(HERE, '..', '..', '..', 'api', 'sunrey-civic-verifier-vectors-v1.json');
    const text = readFileSync(path, 'utf8');
    assert.equal(text, `${JSON.stringify(buildSdkVectors(), null, 2)}\n`, 'run scripts/write-sdk-vectors.mjs');
    const vectors = JSON.parse(text) as {
      inclusion: { leafDigest: string; leafIndex: number; leafCount: number; siblings: string[]; root: string; valid: boolean }[];
      envelopes: { envelope: unknown; valid: boolean }[];
    };
    for (const v of vectors.inclusion) {
      assert.equal(verifyInclusion(v, v.root).ok, v.valid);
    }
    for (const v of vectors.envelopes) {
      assert.equal(verifyEnvelope(v.envelope).ok, v.valid);
    }
  });
});
