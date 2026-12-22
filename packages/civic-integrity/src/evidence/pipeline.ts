import { FrozenClock } from '@solstice/config';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import { EvidenceVault, type EvidenceRecord } from '@solstice/evidence';

import { digestCivicEvidence } from '../codec/records.ts';
import { evidenceBatchLeafDigest, sourceVersionHeadDigest } from '../codec/hash.ts';
import { CIP_CONDUCT_EVENT_KIND_CATALOGUE_VERSION } from '../graph/conduct/event-catalogue.ts';
import {
  createCegEdgeStore,
  type CegEdge,
  type CegEvidencesEdge,
  type CegLinkJustification,
} from '../graph/edges.ts';
import {
  createCegNodeStore,
  type CegCommitmentNode,
  type CegEventNode,
  type CegEvidenceNode,
  type CegInstrumentNode,
  type CegNode,
  type CegSubjectNode,
} from '../graph/nodes.ts';
import { civicSnapshotSliceSha256 } from '../graph/commitments/byte-span.ts';
import { asCegVersion } from '../graph/time.ts';
import {
  readWave4SyntheticBytes,
  WAVE4_DISPUTED_ABSENCE_SOURCE_ID,
  WAVE4_FOUR_VALIDATOR_FETCHERS,
  WAVE4_PIPELINE_SEED,
  WAVE4_SYNTHETIC_DOCUMENTS,
  wave4DocumentByKey,
  wave4SourceAdmissions,
  type Wave4FixtureDocumentKey,
  type Wave4SyntheticDocument,
} from '../sources/fixtures.ts';
import { createCivicSourceRegistry, requireAdmittedSource } from '../sources/registry.ts';
import type { CivicAnchoredEvidenceBatch } from './anchor.ts';
import { civicEvidenceAnchorPurpose, CIVIC_EVIDENCE_ANCHOR_SCHEMA } from './anchor.ts';
import {
  cegGraphDigestAsKnown,
  type CivicEvidenceGraphState,
  type CivicTranslationLink,
} from './digest.ts';
import {
  civicEvidenceBatchInclusionProof,
  civicEvidenceBatchRoot,
  stableLeafOrder,
  type CivicMerkleInclusionProof,
} from './merkle.ts';
import { buildFixtureObserverCells, observeSourceWithCells, type FixtureCellBehaviour } from './observer-fixtures.ts';
import { registerTranslationLink } from './translate.ts';
import { simulatedCivicSourceFetch } from './simulated-transport.ts';
import { createInMemorySnapshotStore, type SnapshotStore, snapshotContentDigest } from './snapshot.ts';

export type CivicEvidencePipelineResult = Readonly<{
  seed: string;
  graph: CivicEvidenceGraphState;
  snapshotStore: SnapshotStore;
  vault: EvidenceVault;
  anchoredBatches: readonly CivicAnchoredEvidenceBatch[];
  versionHeads: ReadonlyMap<string, string>;
  graphDigests: ReadonlyMap<string, string>;
  /** Snapshot digests quarantined for personal data (never anchored as evidence). */
  quarantinedSnapshotDigests: ReadonlySet<string>;
  /** Per anchored snapshot: the batch leaf and its inclusion proof. */
  anchoredSnapshotInclusions: readonly CivicAnchoredSnapshotInclusion[];
  /** Ordered leaves per anchored batch id (for proof verification). */
  anchoredBatchLeaves: ReadonlyMap<string, readonly string[]>;
}>;

export type CivicAnchoredSnapshotInclusion = Readonly<{
  snapshotDigest: string;
  evidenceDigest: string;
  batchId: string;
  leafIndex: number;
  proof: CivicMerkleInclusionProof;
}>;

const GENESIS_HEAD = '0'.repeat(64);
const WAVE4_PIPELINE_CURATOR_ID = 'curator-wave4-pipeline-synthetic';

function sealEvent(vault: EvidenceVault, kind: string, payload: unknown): EvidenceRecord {
  return vault.seal(kind, payload);
}

function fetcherPseudonym(validatorId: string): { kind: 'EPOCH_PSEUDONYM'; epochPseudonym: string } {
  return Object.freeze({
    kind: 'EPOCH_PSEUDONYM',
    epochPseudonym: `civic.fetch.${validatorId}.wave4.synthetic`,
  });
}

function subjectNode(doc: Wave4SyntheticDocument, recordedAt: UtcInstant): CegSubjectNode {
  return Object.freeze({
    nodeId: `ceg.subject.${doc.subjectId}`,
    kind: 'SUBJECT',
    version: 0n,
    validTime: doc.validTime,
    knowableAt: doc.knowableAt,
    recordedAt,
    subjectType: doc.subjectKind,
    institutionRef: doc.subjectId,
    displayLabel: doc.subjectId,
    legalReviewState: 'RESEARCH_REQUIRED',
  });
}

function evidenceNode(input: {
  readonly evidenceId: string;
  readonly snapshotDigest: string;
  readonly sourceId: string;
  readonly times: Wave4SyntheticDocument;
  readonly recordedAt: UtcInstant;
  readonly byteLength: bigint;
}): CegEvidenceNode {
  return Object.freeze({
    nodeId: input.evidenceId,
    kind: 'EVIDENCE',
    version: 0n,
    validTime: input.times.validTime,
    knowableAt: input.times.knowableAt,
    recordedAt: input.recordedAt,
    snapshotDigest: input.snapshotDigest,
    sourceId: input.sourceId,
    licenceId: 'cip.licence.synthetic.wave4',
    byteSpanRefs: Object.freeze([{ offset: 0n, length: input.byteLength }]),
  });
}

function instrumentForBudget(doc: Wave4SyntheticDocument, recordedAt: UtcInstant): CegInstrumentNode {
  return Object.freeze({
    nodeId: `ceg.instrument.${doc.key}`,
    kind: 'INSTRUMENT',
    version: 0n,
    validTime: doc.validTime,
    knowableAt: doc.knowableAt,
    recordedAt,
    instrumentKind: 'BUDGET',
    instrumentRef: `instref.${doc.key}`,
    title: `Synthetic budget instrument ${doc.key}`,
    legalReviewState: 'RESEARCH_REQUIRED',
  });
}

function commitmentForBudget(
  doc: Wave4SyntheticDocument,
  recordedAt: UtcInstant,
  context: Readonly<{
    readonly subjectNodeId: string;
    readonly instrumentNodeId: string;
    readonly snapshotId: string;
    readonly content: Uint8Array;
  }>,
): CegCommitmentNode {
  const byteLength = BigInt(context.content.length);
  return Object.freeze({
    nodeId: `ceg.commitment.${doc.key}`,
    kind: 'COMMITMENT',
    version: 0n,
    validTime: doc.validTime,
    knowableAt: doc.knowableAt,
    recordedAt,
    commitmentRef: `commit.${doc.key}`,
    subjectNodeId: context.subjectNodeId,
    instrumentNodeId: context.instrumentNodeId,
    predicate: Object.freeze({ predicateId: 'cip.predicate.reporting_cadence.v1', schemaVersion: '1' }),
    unit: Object.freeze({ unitId: 'cip.unit.calendar_quarter.v1', dimension: 'time' }),
    targetValueMinor: 0n,
    deadline: doc.validTime,
    scope: `synthetic.wave4.${doc.key}`,
    byteSpanRefs: Object.freeze([
      Object.freeze({
        snapshotId: context.snapshotId,
        offset: 0n,
        length: byteLength,
        contentSha256: civicSnapshotSliceSha256(context.content),
      }),
    ]),
    description: 'Maintain statutory reporting cadence for execution reports.',
    legalReviewState: 'RESEARCH_REQUIRED',
  });
}

function conductEvent(
  doc: Wave4SyntheticDocument,
  recordedAt: UtcInstant,
  snapshotDigest: string,
  byteLength: bigint,
): CegEventNode {
  return Object.freeze({
    nodeId: `ceg.event.${doc.key}`,
    kind: 'EVENT',
    version: 0n,
    validTime: doc.validTime,
    knowableAt: doc.knowableAt,
    recordedAt,
    eventKindCatalogueVersion: CIP_CONDUCT_EVENT_KIND_CATALOGUE_VERSION,
    eventKind: 'BUDGET_EXECUTION_FIGURE',
    eventRef: `conduct.${doc.key}`,
    summary: 'Disbursement batch posted to institutional ledger (synthetic).',
    subjectNodeId: `ceg.subject.${doc.subjectId}`,
    eventTime: doc.validTime,
    snapshotDigest,
    byteSpanRefs: Object.freeze([Object.freeze({ offset: 0n, length: byteLength })]),
  });
}

function linkJustification(snapshotDigest: string, byteLength: bigint): CegLinkJustification {
  return Object.freeze({
    snapshotDigest,
    byteSpanRefs: Object.freeze([Object.freeze({ offset: 0n, length: byteLength })]),
  });
}

function bindEdge(id: string, from: string, to: string, recordedAt: UtcInstant, knowableAt: UtcInstant): CegEdge {
  return Object.freeze({
    edgeId: id,
    kind: 'BINDS',
    version: 0n,
    validTime: knowableAt,
    knowableAt,
    recordedAt,
    fromNodeId: from,
    toNodeId: to,
  });
}

function evidencesEdge(
  id: string,
  from: string,
  to: string,
  recordedAt: UtcInstant,
  knowableAt: UtcInstant,
  justification: CegLinkJustification,
): CegEvidencesEdge {
  return Object.freeze({
    edgeId: id,
    kind: 'EVIDENCES',
    version: 0n,
    validTime: knowableAt,
    knowableAt,
    recordedAt,
    fromNodeId: from,
    toNodeId: to,
    curatorId: WAVE4_PIPELINE_CURATOR_ID,
    justification,
  });
}

function createsEdge(id: string, from: string, to: string, recordedAt: UtcInstant, knowableAt: UtcInstant): CegEdge {
  return Object.freeze({
    edgeId: id,
    kind: 'CREATES',
    version: 0n,
    validTime: knowableAt,
    knowableAt,
    recordedAt,
    fromNodeId: from,
    toNodeId: to,
  });
}

function supersedesEdge(id: string, from: string, to: string, recordedAt: UtcInstant, knowableAt: UtcInstant): CegEdge {
  return Object.freeze({
    edgeId: id,
    kind: 'SUPERSEDES',
    version: asCegVersion(1),
    validTime: knowableAt,
    knowableAt,
    recordedAt,
    fromNodeId: from,
    toNodeId: to,
  });
}

export function runCivicEvidencePipeline(
  clock: FrozenClock = new FrozenClock('2026-01-01T00:00:00.000Z' as UtcInstant),
): CivicEvidencePipelineResult {
  const registry = createCivicSourceRegistry(wave4SourceAdmissions());
  const snapshotStore = createInMemorySnapshotStore();
  const vault = new EvidenceVault(clock);
  const nodes: CegNode[] = [];
  const edges: CegEdge[] = [];
  const translationLinks: CivicTranslationLink[] = [];
  const versionHeads = new Map<string, string>();
  const sequenceBySource = new Map<string, bigint>();
  const digestByDocKey = new Map<Wave4FixtureDocumentKey, string>();
  const anchoredBatches: CivicAnchoredEvidenceBatch[] = [];
  const graphDigestTimes: UtcInstant[] = [];
  const batchLeaves: { batchId: string; leaves: string[] }[] = [];
  const quarantinedSnapshotDigests = new Set<string>();
  const observerLeafDigests: string[] = [];
  const observers = buildFixtureObserverCells();
  const sealCorroboration = (
    sourceId: string,
    behaviours: Readonly<Record<string, FixtureCellBehaviour>>,
    anchoredDigest: string | null,
    observedAt: UtcInstant,
  ) => {
    const result = observeSourceWithCells({ observers, sourceId, behaviours, anchoredDigest, observedAt });
    for (const attestation of [...result.attestations, ...result.rejectedAttestations]) {
      sealEvent(vault, 'cip.source.observer_attestation.v1', attestation);
      observerLeafDigests.push(attestation.attestationDigest);
    }
    const resultKind =
      result.outcome === 'RECORDED'
        ? 'cip.source.absence_attested.v1'
        : result.outcome === 'DISPUTED'
          ? 'cip.source.absence_disputed.v1'
          : 'cip.source.observation_insufficient.v1';
    sealEvent(vault, resultKind, {
      sourceId,
      outcome: result.outcome,
      kind: result.kind,
      observedDigest: result.observedDigest,
      agreeingCells: result.agreeingCells,
      contradictingCells: result.contradictingCells,
      attestationDigests: result.attestations.map((row) => row.attestationDigest),
      resultDigest: result.resultDigest,
      observedAtUtc: observedAt,
      legalReviewState: 'RESEARCH_REQUIRED',
    });
    sealEvent(vault, 'cip.source.observer_corroboration.v1', { resultDigest: result.resultDigest });
    observerLeafDigests.push(result.resultDigest);
    return result;
  };
  const snapshotByEvidenceDigest = new Map<string, string>();

  for (const admission of registry.byId.values()) {
    sealEvent(vault, 'cip.civic_source.admitted.v1', {
      sourceId: admission.sourceId,
      subjectKind: admission.subjectKind,
      subjectId: admission.subjectId,
      admissionPolicyVersion: admission.admissionPolicyVersion,
      admittedAtUtc: admission.admittedAtUtc,
      legalReviewState: admission.legalReviewState,
      synthetic: true,
    });
  }

  for (const doc of WAVE4_SYNTHETIC_DOCUMENTS) {
    requireAdmittedSource(registry, doc.sourceId);
    const admission = registry.byId.get(doc.sourceId)!;
    for (const recordedAt of doc.recordedAtSchedule) {
      clock.set(recordedAt);
      const fetch = simulatedCivicSourceFetch({
        sourceId: doc.sourceId,
        url: `${admission.baseUrl}/${doc.filename}`,
        fixtureFilename: doc.filename,
      });
      if (!fetch.ok) {
        throw new Error(`fetch failed for ${doc.key}: ${fetch.code}`);
      }
      snapshotStore.put(fetch.snapshotDigest, fetch.bytes);
      digestByDocKey.set(doc.key, fetch.snapshotDigest);

      const fetcherId = fetcherPseudonym(WAVE4_FOUR_VALIDATOR_FETCHERS[0]!);
      const snapshotEvent = {
        snapshotId: `civic.snap.${doc.key}`,
        sourceId: doc.sourceId,
        snapshotDigest: fetch.snapshotDigest,
        fetchedAtUtc: recordedAt,
        fetcherId,
        legalReviewState: 'RESEARCH_REQUIRED' as const,
        synthetic: true,
        quarantined: fetch.quarantined,
      };
      sealEvent(vault, 'cip.evidence.snapshot_recorded.v1', snapshotEvent);

      if (fetch.quarantined) {
        quarantinedSnapshotDigests.add(fetch.snapshotDigest);
        continue;
      }

      const seq = (sequenceBySource.get(doc.sourceId) ?? 0n) + 1n;
      sequenceBySource.set(doc.sourceId, seq);
      const prev = versionHeads.get(doc.sourceId) ?? GENESIS_HEAD;
      const head = sourceVersionHeadDigest({
        prevHeadDigest: prev,
        sourceId: doc.sourceId,
        sequence: seq,
        snapshotDigest: fetch.snapshotDigest,
        fetchedAtUtc: recordedAt as string,
        fetcherId: WAVE4_FOUR_VALIDATOR_FETCHERS[0]!,
      });
      versionHeads.set(doc.sourceId, head);
      if (prev !== GENESIS_HEAD) {
        sealEvent(vault, 'cip.source.revision_detected.v1', {
          sourceId: doc.sourceId,
          priorHeadDigest: prev,
          newHeadDigest: head,
          detectedAtUtc: recordedAt,
          legalReviewState: 'RESEARCH_REQUIRED',
        });
      }

      if (doc.deleted && seq === 2n) {
        // Independent observer cells re-fetch the withdrawn notice; cell.d times out.
        sealCorroboration(
          doc.sourceId,
          { 'cell.a': { http: 410 }, 'cell.b': { http: 410 }, 'cell.c': { http: 410 }, 'cell.d': { error: 'TIMEOUT' } },
          fetch.snapshotDigest,
          recordedAt,
        );
      }

      const evidenceId = `civic.evidence.${doc.key}.v${seq}`;
      const evNode = evidenceNode({
        evidenceId,
        snapshotDigest: fetch.snapshotDigest,
        sourceId: doc.sourceId,
        times: doc,
        recordedAt,
        byteLength: BigInt(fetch.bytes.length),
      });
      nodes.push(evNode);
      const subj = subjectNode(doc, recordedAt);
      if (!nodes.some((n) => n.nodeId === subj.nodeId)) {
        nodes.push(subj);
      }
      if (doc.revisionOf) {
        const priorDigest = digestByDocKey.get(doc.revisionOf);
        if (priorDigest) {
          edges.push(
            supersedesEdge(
              `ceg.edge.supersedes.${doc.key}`,
              evidenceId,
              `civic.evidence.${doc.revisionOf}.v1`,
              recordedAt,
              doc.knowableAt,
            ),
          );
        }
      }

      if (doc.key === 'borealis.budget.en.v1') {
        const instrument = instrumentForBudget(doc, recordedAt);
        const commitment = commitmentForBudget(doc, recordedAt, {
          subjectNodeId: subj.nodeId,
          instrumentNodeId: instrument.nodeId,
          snapshotId: `civic.snap.${doc.key}.v${seq}`,
          content: fetch.bytes,
        });
        nodes.push(instrument, commitment);
        edges.push(createsEdge(`ceg.edge.creates.${doc.key}`, instrument.nodeId, commitment.nodeId, recordedAt, doc.knowableAt));
        edges.push(bindEdge(`ceg.edge.binds.${doc.key}`, commitment.nodeId, subj.nodeId, recordedAt, doc.knowableAt));
        sealEvent(vault, 'cip.commitment.registered.v1', {
          commitmentId: commitment.commitmentRef,
          claimId: 'none.wave4.no_claims',
          commitmentDigest: snapshotContentDigest(fetch.bytes),
          registeredAtUtc: recordedAt,
          legalReviewState: 'RESEARCH_REQUIRED',
        });
      }

      if (doc.key === 'borealis.execution.en.v1') {
        const event = conductEvent(doc, recordedAt, fetch.snapshotDigest, BigInt(fetch.bytes.length));
        nodes.push(event);
        const budgetEvidenceId = `civic.evidence.borealis.budget.en.v1.v1`;
        const budgetDigest = digestByDocKey.get('borealis.budget.en.v1');
        const budgetBytes = budgetDigest ? snapshotStore.get(budgetDigest) : undefined;
        if (budgetDigest && budgetBytes) {
          edges.push(
            evidencesEdge(
              `ceg.edge.evidences.conduct.${doc.key}`,
              budgetEvidenceId,
              event.nodeId,
              recordedAt,
              doc.knowableAt,
              linkJustification(budgetDigest, BigInt(budgetBytes.length)),
            ),
          );
        }
      }
    }
  }

  // Disputed absence — only two validators attest 404
  const absenceAt = '2026-04-20T10:00:00.000Z' as UtcInstant;
  clock.set(absenceAt);
  const absenceAdmission = requireAdmittedSource(registry, WAVE4_DISPUTED_ABSENCE_SOURCE_ID);
  const absenceFetch = simulatedCivicSourceFetch({
    sourceId: WAVE4_DISPUTED_ABSENCE_SOURCE_ID,
    url: `${absenceAdmission.baseUrl}/missing.json`,
    fixtureFilename: 'alpina-gazette-en-v1.txt',
    absenceProbe: true,
  });
  if (!absenceFetch.ok && absenceFetch.code === 'HTTP_404') {
    // Two cells see 404, one still sees the page, one times out: disputed, not recorded.
    const presentDigest = snapshotContentDigest(readWave4SyntheticBytes('alpina-gazette-en-v1.txt'));
    sealCorroboration(
      WAVE4_DISPUTED_ABSENCE_SOURCE_ID,
      {
        'cell.a': { http: 404 },
        'cell.b': { http: 404 },
        'cell.c': { http: 200, bodyDigest: presentDigest },
        'cell.d': { error: 'TIMEOUT' },
      },
      presentDigest,
      absenceAt,
    );
  }

  // Translation links
  for (const doc of WAVE4_SYNTHETIC_DOCUMENTS) {
    if (!doc.translationOf) {
      continue;
    }
    const sourceDigest = digestByDocKey.get(doc.translationOf);
    const targetDigest = digestByDocKey.get(doc.key);
    if (!sourceDigest || !targetDigest) {
      continue;
    }
    const link = registerTranslationLink({
      sourceSnapshotDigest: sourceDigest,
      targetSnapshotDigest: targetDigest,
      languageFrom: doc.translationOf.startsWith('coralense') ? 'en' : 'en',
      languageTo: doc.language,
      knowableAt: doc.knowableAt,
      recordedAt: doc.recordedAtSchedule[0]!,
    });
    translationLinks.push(link);
    sealEvent(vault, 'cip.translation.link.v1', link);
  }

  for (const digestTime of [
    '2026-03-01T14:00:00.000Z',
    '2026-04-13T10:00:00.000Z',
    '2026-04-16T00:00:00.000Z',
    '2026-04-21T00:00:00.000Z',
  ] as const) {
    graphDigestTimes.push(asUtcInstant(digestTime));
  }

  for (const node of nodes) {
    sealEvent(vault, 'cip.ceg.materialized_node.v1', node);
  }
  for (const edge of edges) {
    sealEvent(vault, 'cip.ceg.materialized_edge.v1', edge);
  }

  const graphState = (): CivicEvidenceGraphState =>
    Object.freeze({
      nodes: createCegNodeStore(nodes),
      edges: createCegEdgeStore(edges),
      translationLinks: Object.freeze([...translationLinks]),
    });

  const evidenceDigests: string[] = [];
  for (const node of nodes) {
    if (node.kind !== 'EVIDENCE') {
      continue;
    }
    const evidenceDigest = digestCivicEvidence({
      schemaVersion: 'cip.evidence.v1',
      evidenceId: node.nodeId,
      sourceId: node.sourceId,
      snapshotDigest: node.snapshotDigest,
      recordedAtUtc: node.recordedAt as string,
    });
    evidenceDigests.push(evidenceDigest);
    snapshotByEvidenceDigest.set(evidenceDigest, node.snapshotDigest);
  }

  const batchId = `civic.batch.${WAVE4_PIPELINE_SEED}`;
  const orderedEntries = stableLeafOrder(
    [...evidenceDigests, ...observerLeafDigests].map((digest, index) => ({ digest, index: BigInt(index) })),
    (entry) => entry.digest,
  );
  const orderedLeaves = orderedEntries.map((entry, leafIndex) =>
    evidenceBatchLeafDigest({
      batchId,
      leafIndex: BigInt(leafIndex),
      evidenceDigest: entry.digest,
    }),
  );
  const batchRoot = civicEvidenceBatchRoot(orderedLeaves);
  const batchPayload = Object.freeze({
    batchId,
    batchRoot,
    leafCount: orderedLeaves.length,
    seed: WAVE4_PIPELINE_SEED,
  });
  const batchRecord = sealEvent(vault, CIVIC_EVIDENCE_ANCHOR_SCHEMA, batchPayload);
  anchoredBatches.push(
    Object.freeze({
      batchId,
      batchRoot,
      vaultRecordHash: batchRecord.recordSha256,
      schemaId: CIVIC_EVIDENCE_ANCHOR_SCHEMA,
      purpose: civicEvidenceAnchorPurpose(batchId),
      anchoredAtUtc: batchRecord.sealedAt,
    }),
  );
  batchLeaves.push({ batchId, leaves: orderedLeaves });
  const anchoredSnapshotInclusions: CivicAnchoredSnapshotInclusion[] = [];
  orderedEntries.forEach((entry, leafIndex) => {
    const snapshotDigest = snapshotByEvidenceDigest.get(entry.digest);
    const leafDigest = orderedLeaves[leafIndex]!;
    const proof = civicEvidenceBatchInclusionProof(orderedLeaves, leafDigest);
    if (snapshotDigest && proof) {
      anchoredSnapshotInclusions.push(
        Object.freeze({ snapshotDigest, evidenceDigest: entry.digest, batchId, leafIndex, proof }),
      );
    }
  });

  const graphDigests = new Map<string, string>();
  const state = graphState();
  for (const t of graphDigestTimes) {
    graphDigests.set(t as string, cegGraphDigestAsKnown(state, t));
  }

  return Object.freeze({
    seed: WAVE4_PIPELINE_SEED,
    graph: state,
    snapshotStore,
    vault,
    anchoredBatches: Object.freeze(anchoredBatches),
    versionHeads,
    graphDigests,
    quarantinedSnapshotDigests,
    anchoredSnapshotInclusions: Object.freeze(anchoredSnapshotInclusions),
    anchoredBatchLeaves: new Map(batchLeaves.map((row) => [row.batchId, Object.freeze([...row.leaves])])),
  });
}