import { compareCodeUnits } from '../verification/fixed.ts';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { civicEvidenceBatchInclusionProof, verifyCivicEvidenceBatchInclusion } from '../evidence/merkle.ts';
import { readWave4SyntheticBytes, wave4DocumentByKey, type Wave4FixtureDocumentKey } from '../sources/fixtures.ts';
import type { CegCommitmentNode, CegNode, CegSubjectNode } from '../graph/nodes.ts';
import {
  buildBoardDecisionLog,
  buildCoverageView,
  buildLensCatalogView,
  buildMeasureTraceView,
  buildSubjectDomainMeasureView,
  listSubjectDirectory,
} from '../measures/read-models.ts';
import { CIVIC_WIRE_FIXTURES } from '../events/fixtures.ts';
import type { ClaimEngineOutputRecord } from '../claim-engine/records.ts';
import { queryCegEdges, queryCegNodes } from '../graph/query.ts';
import {
  wrapCivicIntegritySuccess,
  type CipApiEnvelope,
  type CivicIntegrityPlatformEnvironment,
} from '../api/envelope.ts';
import {
  wrapCivicIntegrityError,
  type CivicIntegrityApiErrorEnvelope,
} from '../api/integrity-envelope.ts';
import type { SkyreyTradingProfile } from '../policy/facts.ts';
import { civicIntegrityPaidApiAccessActive } from '../api/auth.ts';
import { buildIntegrityExportChunk } from './export.ts';
import { loadIntegrityFixtureCatalog, type IntegrityFixtureCatalog } from './fixture-catalog.ts';
import {
  measureRouteAccess,
  parseIntegrityRequestContext,
  rejectMeasureRankingQuery,
  type IntegrityRequestContext,
} from './request.ts';
import type { CivicIntegrityHandlerBody } from './response.ts';

export type IntegrityHandlerRequest = Readonly<{
  readonly requestId: string;
  readonly platformEnvironment: CivicIntegrityPlatformEnvironment;
  readonly networkState: SkyreyTradingProfile;
  readonly query: Readonly<Record<string, string>>;
  readonly params: Readonly<Record<string, string>>;
}>;

type HandlerSuccess<T> = CipApiEnvelope<T>;
type HandlerFailure = CivicIntegrityApiErrorEnvelope;

function measureEnvelopeState(
  platformEnvironment: CivicIntegrityPlatformEnvironment,
): { measurePublication: 'UNPUBLISHED_MEASURE' | 'PUBLICATION_DISABLED' } {
  const access = measureRouteAccess(platformEnvironment);
  return {
    measurePublication: access.allowed ? 'UNPUBLISHED_MEASURE' : 'PUBLICATION_DISABLED',
  };
}

function success<T>(
  req: IntegrityHandlerRequest,
  ctx: IntegrityRequestContext,
  data: T,
  extra?: { measurePublication?: 'UNPUBLISHED_MEASURE' | 'PUBLICATION_DISABLED' },
): HandlerSuccess<T> {
  return wrapCivicIntegritySuccess({
    requestId: req.requestId,
    asOf: ctx.asOf,
    platformEnvironment: req.platformEnvironment,
    networkState: req.networkState,
    ...(extra?.measurePublication !== undefined ? { measurePublication: extra.measurePublication } : {}),
    data,
  });
}

function failure(
  req: IntegrityHandlerRequest,
  ctx: IntegrityRequestContext,
  code: string,
  message: string,
  retryable = false,
): HandlerFailure {
  return wrapCivicIntegrityError({
    requestId: req.requestId,
    asOf: ctx.asOf,
    platformEnvironment: req.platformEnvironment,
    networkState: req.networkState,
    error: Object.freeze({ code, message, retryable }),
  });
}

function requirePathParam(value: string | undefined): string | null {
  if (value === undefined || value.length === 0) {
    return null;
  }
  return value;
}

function allNodes(catalog: IntegrityFixtureCatalog): readonly CegNode[] {
  return Object.freeze([...catalog.claimPipeline.evidence.graph.nodes.nodes.values()]);
}

function subjectEntries(catalog: IntegrityFixtureCatalog): readonly { subjectNodeId: string }[] {
  const subjects = new Map<string, CegSubjectNode>();
  for (const node of allNodes(catalog)) {
    if (node.kind === 'SUBJECT') {
      subjects.set(node.nodeId, node);
    }
  }
  for (const row of listSubjectDirectory(catalog.measureSnapshot)) {
    if (!subjects.has(row.subjectNodeId)) {
      subjects.set(row.subjectNodeId, {
        nodeId: row.subjectNodeId,
        kind: 'SUBJECT',
        subjectType: 'INSTITUTION',
        institutionRef: row.subjectNodeId,
        displayLabel: row.subjectNodeId,
        legalReviewState: 'RESEARCH_REQUIRED',
        version: 1n,
        validTime: asUtcInstant('2026-01-01T00:00:00.000Z'),
        knowableAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
        recordedAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
      });
    }
  }
  return Object.freeze(
    [...subjects.values()]
      .sort((a, b) => compareCodeUnits(a.nodeId, b.nodeId))
      .map((node) => Object.freeze({ subjectNodeId: node.nodeId })),
  );
}

function claimRecords(catalog: IntegrityFixtureCatalog): readonly ClaimEngineOutputRecord[] {
  return catalog.claimPipeline.records;
}

function rebuttalRows(catalog: IntegrityFixtureCatalog, claimId: string | undefined) {
  return claimRecords(catalog).filter(
    (row) => row.kind === 'REBUTTAL' && (claimId === undefined || row.claimId === claimId),
  );
}

function docKeyFromCivicSnapshotId(snapshotId: string): Wave4FixtureDocumentKey | null {
  const prefix = 'civic.snap.';
  if (!snapshotId.startsWith(prefix)) {
    return null;
  }
  let rest = snapshotId.slice(prefix.length);
  const versionSuffix = rest.match(/\.v\d+$/);
  if (versionSuffix) {
    rest = rest.slice(0, -versionSuffix[0]!.length);
  }
  return rest as Wave4FixtureDocumentKey;
}

function resolveSnapshot(
  catalog: IntegrityFixtureCatalog,
  snapshotId: string,
): Readonly<{
  readonly snapshotId: string;
  readonly snapshotDigest: string;
  readonly sourceId: string;
  readonly byteLength: string;
  readonly synthetic: boolean;
}> | null {
  const store = catalog.claimPipeline.evidence.snapshotStore;
  const key = docKeyFromCivicSnapshotId(snapshotId);
  if (key) {
    const evidence = allNodes(catalog).find(
      (node) => node.kind === 'EVIDENCE' && node.nodeId.startsWith(`civic.evidence.${key}.`),
    );
    if (!evidence || evidence.kind !== 'EVIDENCE') {
      return null;
    }
    const bytes = store.get(evidence.snapshotDigest);
    const source = catalog.sources.find((row) => row.sourceId === evidence.sourceId);
    return Object.freeze({
      snapshotId,
      snapshotDigest: evidence.snapshotDigest,
      sourceId: evidence.sourceId,
      byteLength: (bytes?.length ?? Number(evidence.byteSpanRefs[0]?.length ?? 0n)).toString(),
      synthetic: source?.synthetic ?? false,
    });
  }
  const bytes = store.get(snapshotId);
  if (!bytes) {
    return null;
  }
  const evidenceNode = allNodes(catalog).find(
    (node) => node.kind === 'EVIDENCE' && node.snapshotDigest === snapshotId,
  );
  const sourceId = evidenceNode?.kind === 'EVIDENCE' ? evidenceNode.sourceId : 'unknown';
  const source = catalog.sources.find((row) => row.sourceId === sourceId);
  return Object.freeze({
    snapshotId: snapshotId,
    snapshotDigest: snapshotId,
    sourceId,
    byteLength: bytes.length.toString(),
    synthetic: source?.synthetic ?? false,
  });
}

export async function handleIntegritySubjects(req: IntegrityHandlerRequest): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  if (rejectMeasureRankingQuery(req.query)) {
    return failure(req, ctx, 'INVALID_REQUEST', 'I4: directories are alphabetical; ranking and comparison queries are refused');
  }
  const catalog = await loadIntegrityFixtureCatalog();
  return success(req, ctx, Object.freeze({ subjects: subjectEntries(catalog) }));
}

export async function handleIntegritySubjectById(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  const catalog = await loadIntegrityFixtureCatalog();
  const subject = subjectEntries(catalog).find((row) => row.subjectNodeId === req.params.id);
  if (!subject) {
    return failure(req, ctx, 'NOT_FOUND', 'subject not found');
  }
  const node = allNodes(catalog).find((row) => row.kind === 'SUBJECT' && row.nodeId === req.params.id);
  return success(
    req,
    ctx,
    Object.freeze({
      subjectNodeId: subject.subjectNodeId,
      node: node ?? null,
    }),
  );
}

export async function handleIntegritySources(req: IntegrityHandlerRequest): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  if (rejectMeasureRankingQuery(req.query)) {
    return failure(req, ctx, 'INVALID_REQUEST', 'I4: directories are alphabetical; ranking and comparison queries are refused');
  }
  const catalog = await loadIntegrityFixtureCatalog();
  const sources = Object.freeze(
    [...catalog.sources].sort((a, b) => compareCodeUnits(a.sourceId, b.sourceId)),
  );
  return success(req, ctx, Object.freeze({ sources }));
}

export async function handleIntegritySourceById(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  const catalog = await loadIntegrityFixtureCatalog();
  const source = catalog.sources.find((row) => row.sourceId === req.params.id);
  if (!source) {
    return failure(req, ctx, 'NOT_FOUND', 'source not found');
  }
  return success(req, ctx, Object.freeze({ source }));
}

export async function handleIntegritySnapshotById(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  const catalog = await loadIntegrityFixtureCatalog();
  const snapshotId = requirePathParam(req.params.id);
  if (!snapshotId) {
    return failure(req, ctx, 'INVALID_REQUEST', 'snapshot id is required');
  }
  const meta = resolveSnapshot(catalog, snapshotId);
  if (!meta) {
    return failure(req, ctx, 'NOT_FOUND', 'snapshot not found');
  }
  const body: Record<string, unknown> = {
    snapshotId: meta.snapshotId,
    snapshotDigest: meta.snapshotDigest,
    sourceId: meta.sourceId,
    byteLength: meta.byteLength,
  };
  const includeBytes = req.query.includeBytes === 'true';
  if (includeBytes) {
    if (!meta.synthetic) {
      return failure(req, ctx, 'LICENSE_REQUIRED', 'snapshot bytes require source licence');
    }
    const store = catalog.claimPipeline.evidence.snapshotStore;
    const key = docKeyFromCivicSnapshotId(meta.snapshotId);
  if (key) {
      const doc = wave4DocumentByKey(key);
      const bytes = readWave4SyntheticBytes(doc.filename);
      body.contentBase64 = bytes.toString('base64');
    } else {
      const fromStore = store.get(meta.snapshotDigest);
      if (!fromStore) {
        return failure(req, ctx, 'NOT_FOUND', 'snapshot bytes unavailable');
      }
      body.contentBase64 = fromStore.toString('base64');
    }
  }
  return success(req, ctx, Object.freeze(body));
}

export async function handleIntegrityEvidenceBatch(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  const catalog = await loadIntegrityFixtureCatalog();
  const root = req.params.root;
  const batch = catalog.claimPipeline.evidence.anchoredBatches.find((row) => row.batchRoot === root);
  if (!batch) {
    return failure(req, ctx, 'NOT_FOUND', 'evidence batch not found');
  }
  const leaves = catalog.claimPipeline.evidence.anchoredBatchLeaves.get(batch.batchId);
  if (!leaves) {
    return failure(req, ctx, 'NOT_FOUND', 'batch leaves missing');
  }
  const sortedLeaves = Object.freeze([...leaves].sort((left, right) => compareCodeUnits(left, right)));
  const leaf = req.query.leaf;
  let inclusion: ReturnType<typeof civicEvidenceBatchInclusionProof> = null;
  if (leaf) {
    inclusion = civicEvidenceBatchInclusionProof(sortedLeaves, leaf);
    if (!inclusion) {
      return failure(req, ctx, 'NOT_FOUND', 'leaf not in batch');
    }
  }
  return success(
    req,
    ctx,
    Object.freeze({
      batchRoot: batch.batchRoot,
      batchId: batch.batchId,
      vaultRecordHash: batch.vaultRecordHash,
      purpose: batch.purpose,
      anchoredAtUtc: batch.anchoredAtUtc,
      leaves: sortedLeaves,
      leafCount: sortedLeaves.length,
      inclusionProof: inclusion,
    }),
  );
}

export async function handleIntegrityGraphNode(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  const catalog = await loadIntegrityFixtureCatalog();
  const nodes = allNodes(catalog);
  const visible = queryCegNodes(nodes, ctx.graphMode, ctx.asOf);
  const node = visible.find((row) => row.nodeId === req.params.id);
  if (!node) {
    return failure(req, ctx, 'NOT_FOUND', 'graph node not found at asOf');
  }
  return success(req, ctx, Object.freeze({ node }));
}

export async function handleIntegrityGraphEdges(req: IntegrityHandlerRequest): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  if (rejectMeasureRankingQuery(req.query)) {
    return failure(req, ctx, 'INVALID_REQUEST', 'I4: directories are alphabetical; ranking and comparison queries are refused');
  }
  const catalog = await loadIntegrityFixtureCatalog();
  const edges = Object.freeze([...catalog.claimPipeline.evidence.graph.edges.edges.values()]);
  const visible = queryCegEdges(edges, ctx.graphMode, ctx.asOf);
  return success(req, ctx, Object.freeze({ edges: visible, mode: ctx.graphMode, at: ctx.asOf }));
}

export async function handleIntegrityCommitments(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  if (rejectMeasureRankingQuery(req.query)) {
    return failure(req, ctx, 'INVALID_REQUEST', 'I4: directories are alphabetical; ranking and comparison queries are refused');
  }
  const catalog = await loadIntegrityFixtureCatalog();
  const subjectId = req.query.subjectId;
  const commitments = allNodes(catalog).filter((node): node is CegCommitmentNode => {
    if (node.kind !== 'COMMITMENT') {
      return false;
    }
    return subjectId === undefined || node.subjectNodeId === subjectId;
  });
  return success(req, ctx, Object.freeze({ commitments }));
}

export async function handleIntegrityCommitmentById(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  const catalog = await loadIntegrityFixtureCatalog();
  const node = allNodes(catalog).find((row) => row.kind === 'COMMITMENT' && row.nodeId === req.params.id);
  if (!node || node.kind !== 'COMMITMENT') {
    return failure(req, ctx, 'NOT_FOUND', 'commitment not found');
  }
  return success(req, ctx, Object.freeze({ commitment: node, byteSpanRefs: node.byteSpanRefs }));
}

export async function handleIntegrityClaimById(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  const catalog = await loadIntegrityFixtureCatalog();
  const records = claimRecords(catalog).filter((row) => row.claimId === req.params.id);
  if (records.length === 0 && req.params.id !== CIVIC_WIRE_FIXTURES.claim.claimId) {
    return failure(req, ctx, 'NOT_FOUND', 'claim not found');
  }
  return success(
    req,
    ctx,
    Object.freeze({
      claimId: req.params.id,
      wireFixture: req.params.id === CIVIC_WIRE_FIXTURES.claim.claimId ? CIVIC_WIRE_FIXTURES.claim : null,
      records,
      statusTransition: CIVIC_WIRE_FIXTURES.statusTransition,
    }),
  );
}

export async function handleIntegrityGateDecision(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const ctx = parseIntegrityRequestContext(req.query);
  const claimId = req.params.claimId;
  const wire = CIVIC_WIRE_FIXTURES.gateDecision;
  if (claimId !== wire.claimId) {
    return failure(req, ctx, 'NOT_FOUND', 'gate decision not found for claim');
  }
  const criteria = wire.criteria;
  return success(
    req,
    ctx,
    Object.freeze({
      claimId,
      decisionId: wire.decisionId,
      criteria: Object.freeze({
        C1: criteria.c1,
        C2: criteria.c2,
        C3: criteria.c3,
        C4: criteria.c4,
        C5: criteria.c5,
        C6: criteria.c6,
      }),
      cappedAggregateWeight: '0',
      verificationEpochRootReference: 'civic.epoch.fixture.001',
      notVerifierIdentifying: true,
    }),
  );
}

export async function handleIntegrityRebuttals(req: IntegrityHandlerRequest): Promise<HandlerSuccess<unknown>> {
  const ctx = parseIntegrityRequestContext(req.query);
  const catalog = await loadIntegrityFixtureCatalog();
  const claimId = req.query.claimId;
  return success(req, ctx, Object.freeze({ rebuttals: rebuttalRows(catalog, claimId) }));
}

export async function handleIntegrityChallenges(req: IntegrityHandlerRequest): Promise<HandlerSuccess<unknown>> {
  const ctx = parseIntegrityRequestContext(req.query);
  return success(req, ctx, Object.freeze({ challenges: [] as const }));
}

export async function handleIntegrityMeasureSubjectDomain(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const invalid = rejectMeasureRankingQuery(req.query);
  if (invalid) {
    const ctx = parseIntegrityRequestContext(req.query);
    return failure(req, ctx, invalid, 'measure routes do not support ranking query parameters');
  }
  const access = measureRouteAccess(req.platformEnvironment);
  const ctx = parseIntegrityRequestContext(req.query);
  if (!access.allowed) {
    return failure(req, ctx, access.code, access.code);
  }
  const catalog = await loadIntegrityFixtureCatalog();
  const subjectNodeId = requirePathParam(req.params.subjectId);
  const policyDomainId = requirePathParam(req.params.domainId);
  if (!subjectNodeId || !policyDomainId) {
    return failure(req, ctx, 'INVALID_REQUEST', 'subject and domain are required');
  }
  const view = buildSubjectDomainMeasureView(catalog.measureSnapshot, {
    subjectNodeId,
    policyDomainId,
    mode: ctx.measureMode,
    at: ctx.asOf,
  });
  return success(req, ctx, Object.freeze({ ...view, NOT_A_RANKING: true }), {
    measurePublication: 'UNPUBLISHED_MEASURE',
  });
}

export async function handleIntegrityMeasureLenses(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  return measureCatalogHandler(req);
}

export async function handleIntegrityMeasureBoardDecisions(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  return measureCatalogHandler(req, (catalog, ctx) =>
    buildBoardDecisionLog(catalog.measureSnapshot, ctx.measureMode, ctx.asOf),
  );
}

async function measureCatalogHandler(
  req: IntegrityHandlerRequest,
  build?: (catalog: IntegrityFixtureCatalog, ctx: IntegrityRequestContext) => unknown,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const invalid = rejectMeasureRankingQuery(req.query);
  if (invalid) {
    const ctx = parseIntegrityRequestContext(req.query);
    return failure(req, ctx, invalid, 'measure routes do not support ranking query parameters');
  }
  const access = measureRouteAccess(req.platformEnvironment);
  const ctx = parseIntegrityRequestContext(req.query);
  if (!access.allowed) {
    return failure(req, ctx, access.code, access.code);
  }
  const catalog = await loadIntegrityFixtureCatalog();
  const data = build
    ? build(catalog, ctx)
    : buildLensCatalogView(catalog.measureSnapshot, ctx.measureMode, ctx.asOf);
  return success(req, ctx, Object.freeze({ ...(data as object), NOT_A_RANKING: true }), {
    measurePublication: 'UNPUBLISHED_MEASURE',
  });
}

export async function handleIntegrityMeasureCoverage(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const invalid = rejectMeasureRankingQuery(req.query);
  if (invalid) {
    const ctx = parseIntegrityRequestContext(req.query);
    return failure(req, ctx, invalid, 'measure routes do not support ranking query parameters');
  }
  const access = measureRouteAccess(req.platformEnvironment);
  const ctx = parseIntegrityRequestContext(req.query);
  if (!access.allowed) {
    return failure(req, ctx, access.code, access.code);
  }
  const catalog = await loadIntegrityFixtureCatalog();
  const subjectNodeId = requirePathParam(req.params.subjectId);
  const policyDomainId = requirePathParam(req.params.domainId);
  if (!subjectNodeId || !policyDomainId) {
    return failure(req, ctx, 'INVALID_REQUEST', 'subject and domain are required');
  }
  const view = buildCoverageView(catalog.measureSnapshot, {
    subjectNodeId,
    policyDomainId,
    mode: ctx.measureMode,
    at: ctx.asOf,
  });
  return success(req, ctx, Object.freeze({ ...view, NOT_A_RANKING: true }), {
    measurePublication: 'UNPUBLISHED_MEASURE',
  });
}

export async function handleIntegrityMeasureTrace(
  req: IntegrityHandlerRequest,
): Promise<HandlerSuccess<unknown> | HandlerFailure> {
  const invalid = rejectMeasureRankingQuery(req.query);
  if (invalid) {
    const ctx = parseIntegrityRequestContext(req.query);
    return failure(req, ctx, invalid, 'measure routes do not support ranking query parameters');
  }
  const access = measureRouteAccess(req.platformEnvironment);
  const ctx = parseIntegrityRequestContext(req.query);
  if (!access.allowed) {
    return failure(req, ctx, access.code, access.code);
  }
  const catalog = await loadIntegrityFixtureCatalog();
  const resultDigest = requirePathParam(req.params.resultDigest);
  if (!resultDigest) {
    return failure(req, ctx, 'INVALID_REQUEST', 'result digest is required');
  }
  const view = buildMeasureTraceView(catalog.measureSnapshot, {
    resultDigest,
    mode: ctx.measureMode,
    at: ctx.asOf,
  });
  return success(req, ctx, Object.freeze({ ...view, NOT_A_RANKING: true }), {
    measurePublication: 'UNPUBLISHED_MEASURE',
  });
}

export async function handleIntegrityExport(
  req: IntegrityHandlerRequest & { readonly liveEnv?: Readonly<Record<string, string | undefined>> },
): Promise<CivicIntegrityHandlerBody> {
  const ctx = parseIntegrityRequestContext(req.query);
  if (!req.query.asOf) {
    return failure(req, ctx, 'INVALID_REQUEST', 'asOf is required');
  }
  if (!civicIntegrityPaidApiAccessActive(req.liveEnv)) {
    return failure(req, ctx, 'LICENSE_REQUIRED', 'paid civic export licence required');
  }
  const catalog = await loadIntegrityFixtureCatalog();
  let chunk: ReturnType<typeof buildIntegrityExportChunk>;
  try {
    chunk = buildIntegrityExportChunk({
      catalog,
      asOf: req.query.asOf,
      ...(req.query.cursor !== undefined ? { cursor: req.query.cursor } : {}),
    });
  } catch (error) {
    if (error instanceof TypeError) {
      return failure(req, ctx, 'INVALID_REQUEST', error.message);
    }
    throw error;
  }
  return success(
    req,
    ctx,
    Object.freeze({
      schema: 'sunrey.civic_integrity.export_page.v1',
      manifestDigest: chunk.manifestDigest,
      recordCount: chunk.recordCount,
      nextCursor: chunk.nextCursor,
      ndjson: chunk.ndjson,
    }),
  );
}

export function verifyFixtureInclusionProof(input: {
  readonly root: string;
  readonly leaf: string;
  readonly catalog: IntegrityFixtureCatalog;
}): boolean {
  const batch = input.catalog.claimPipeline.evidence.anchoredBatches.find((row) => row.batchRoot === input.root);
  if (!batch) {
    return false;
  }
  const leaves = input.catalog.claimPipeline.evidence.anchoredBatchLeaves.get(batch.batchId);
  if (!leaves) {
    return false;
  }
  const sortedLeaves = Object.freeze([...leaves].sort((left, right) => compareCodeUnits(left, right)));
  const proof = civicEvidenceBatchInclusionProof(sortedLeaves, input.leaf);
  if (!proof) {
    return false;
  }
  return verifyCivicEvidenceBatchInclusion(input.root, proof, sortedLeaves);
}