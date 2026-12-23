import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { CIVIC_INTEGRITY_API_ENVELOPE_SCHEMA, isCivicIntegrityErrorEnvelope } from '../src/api/index.ts';
import {
  buildIntegrityExportChunk,
  handleIntegrityEvidenceBatch,
  handleIntegrityGraphNode,
  handleIntegrityMeasureLenses,
  handleIntegrityMeasureSubjectDomain,
  loadIntegrityFixtureCatalog,
  resetIntegrityFixtureCatalogForTests,
  verifyFixtureInclusionProof,
} from '../src/api/integrity/index.ts';
import { workPackagePassesI3 } from '../src/gate/i3-scan.ts';
import {
  WAVE8_FIXTURE_DOMAIN,
  WAVE8_FIXTURE_SUBJECT,
  WAVE8_FIXTURE_TIMES,
} from '../src/measures/index.ts';
import { CIVIC_WIRE_FIXTURES } from '../src/events/fixtures.ts';

const HANDLER_CTX = Object.freeze({
  platformEnvironment: 'SIMULATION' as const,
  networkState: 'simulation' as const,
});

describe('P9.3 civic integrity read API handlers', () => {
  it('rejects measure ranking query parameters', async () => {
    const envelope = await handleIntegrityMeasureSubjectDomain({
      requestId: 'req_invalid_sort',
      ...HANDLER_CTX,
      query: { sort: 'gap' },
      params: { subjectId: WAVE8_FIXTURE_SUBJECT, domainId: WAVE8_FIXTURE_DOMAIN },
    });
    assert.ok(isCivicIntegrityErrorEnvelope(envelope));
    assert.equal(envelope.error.code, 'INVALID_REQUEST');
  });

  it('returns UNPUBLISHED_MEASURE with NOT_A_RANKING in simulation', async () => {
    const envelope = await handleIntegrityMeasureLenses({
      requestId: 'req_lenses',
      ...HANDLER_CTX,
      query: { asOf: WAVE8_FIXTURE_TIMES.T_ASOF_NEW },
      params: {},
    });
    assert.ok(!isCivicIntegrityErrorEnvelope(envelope));
    assert.equal(envelope.schema, CIVIC_INTEGRITY_API_ENVELOPE_SCHEMA);
    assert.equal(envelope.state.measurePublication, 'UNPUBLISHED_MEASURE');
    const data = envelope.data as { NOT_A_RANKING: boolean };
    assert.equal(data.NOT_A_RANKING, true);
    assert.ok(workPackagePassesI3([envelope as unknown as Record<string, unknown>]));
  });

  it('returns PUBLICATION_DISABLED outside sandbox or simulation', async () => {
    const envelope = await handleIntegrityMeasureLenses({
      requestId: 'req_prod_measures',
      platformEnvironment: 'PRODUCTION',
      networkState: 'simulation',
      query: {},
      params: {},
    });
    assert.ok(isCivicIntegrityErrorEnvelope(envelope));
    assert.equal(envelope.error.code, 'PUBLICATION_DISABLED');
  });

  it('returns different graph node visibilities across asOf supersession', async () => {
    resetIntegrityFixtureCatalogForTests();
    const catalog = await loadIntegrityFixtureCatalog();
    const nodeId = 'civic.evidence.alpina.gazette.en.v2.v2';
    const before = await handleIntegrityGraphNode({
      requestId: 'req_graph_early',
      ...HANDLER_CTX,
      query: { asOf: '2026-04-12T10:00:00.000Z', mode: 'asKnown' },
      params: { id: nodeId },
    });
    assert.ok(isCivicIntegrityErrorEnvelope(before));
    assert.equal(before.error.code, 'NOT_FOUND');

    const after = await handleIntegrityGraphNode({
      requestId: 'req_graph_late',
      ...HANDLER_CTX,
      query: { asOf: '2026-04-14T00:00:00.000Z', mode: 'asKnown' },
      params: { id: nodeId },
    });
    assert.ok(!isCivicIntegrityErrorEnvelope(after));
    const payload = after.data as { node: { nodeId: string } };
    assert.equal(payload.node.nodeId, nodeId);
    assert.ok(workPackagePassesI3([after as unknown as Record<string, unknown>]));
    void catalog;
  });

  it('verifies Merkle inclusion proofs for fixture evidence batches', async () => {
    resetIntegrityFixtureCatalogForTests();
    const catalog = await loadIntegrityFixtureCatalog();
    const batch = catalog.claimPipeline.evidence.anchoredBatches[0];
    assert.ok(batch);
    const leaves = catalog.claimPipeline.evidence.anchoredBatchLeaves.get(batch.batchId);
    assert.ok(leaves && leaves.length > 0);
    const leaf = leaves[0]!;
    const ok = verifyFixtureInclusionProof({ root: batch.batchRoot, leaf, catalog });
    assert.equal(ok, true);

    const envelope = await handleIntegrityEvidenceBatch({
      requestId: 'req_batch',
      ...HANDLER_CTX,
      query: { leaf, asOf: '2026-06-15T12:00:00.000Z' },
      params: { root: batch.batchRoot },
    });
    assert.ok(!isCivicIntegrityErrorEnvelope(envelope));
    const data = envelope.data as { inclusionProof: unknown };
    assert.ok(data.inclusionProof);
    assert.ok(workPackagePassesI3([envelope as unknown as Record<string, unknown>]));
  });

  it('builds resumable export chunks with stable manifest digest', async () => {
    resetIntegrityFixtureCatalogForTests();
    const catalog = await loadIntegrityFixtureCatalog();
    const first = buildIntegrityExportChunk({
      catalog,
      asOf: asUtcInstant('2026-06-15T12:00:00.000Z'),
      pageSize: 5,
    });
    const second = buildIntegrityExportChunk({
      catalog,
      asOf: asUtcInstant('2026-06-15T12:00:00.000Z'),
      ...(first.nextCursor !== null ? { cursor: first.nextCursor } : {}),
      pageSize: 5,
    });
    assert.equal(first.manifestDigest, second.manifestDigest);
    assert.ok(first.ndjson.includes(CIVIC_WIRE_FIXTURES.claim.claimId) || first.recordCount > 0);
    assert.ok(workPackagePassesI3([first as unknown as Record<string, unknown>]));
  });
});