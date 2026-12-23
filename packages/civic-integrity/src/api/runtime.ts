import { FrozenClock } from '@solstice/config';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { runClaimEngineFixturePipeline, type ClaimEnginePipelineResult } from '../claim-engine/batch-fixture-pipeline.ts';
import type { ClaimEngineOutputRecord } from '../claim-engine/records.ts';
import type { CegEdge } from '../graph/edges.ts';
import {
  buildCegGraphSnapshot,
  queryCegEdges,
  queryCegNodes,
  type CegGraphQueryMode,
  type CegGraphSnapshot,
} from '../graph/query.ts';
import type { CegNode } from '../graph/nodes.ts';
import {
  applyIncrementalAnchored,
  buildBoardDecisionLog,
  buildLensCatalogView,
  buildSubjectDomainMeasureView,
  createInMemoryMeasureStore,
  projectAnchoredRecords,
  wave8AnchoredFixtureRecords,
  WAVE8_FIXTURE_DOMAIN,
  WAVE8_FIXTURE_SUBJECT,
  WAVE8_FIXTURE_TIMES,
  type MeasureStoreSnapshot,
} from '../measures/index.ts';
import { WAVE4_SYNTHETIC_DOCUMENTS } from '../sources/fixtures.ts';
import { buildAssignments, type AssignmentEpochRecord } from '../verification/assignment.ts';
import { InMemoryBallotStore, type BallotWindow } from '../verification/ballots.ts';
import { epochPseudonym, verifierPseudonymFromSecret } from '../verification/identity.ts';
import { buildVerificationEpochRoot } from '../verification/epoch-root.ts';
import { buildWave6ReferenceScenario } from '../verification/fixtures/wave6-reference.ts';
import { verificationEpochWindowSchedule } from '../verification/params.ts';

export const CIVIC_API_FIXTURE_CLOCK_ISO = '2026-07-02T12:00:00.000Z' as const;
export const CIVIC_API_DEFAULT_AS_OF = WAVE8_FIXTURE_TIMES.T_ASOF;

export type CivicVerificationEpochSummary = Readonly<{
  readonly epochId: string;
  readonly verificationEpochRoot: string;
  readonly openedAtUtc: string;
  readonly settledAtUtc: string | null;
}>;

export type CivicApiRuntime = Readonly<{
  readonly clock: FrozenClock;
  readonly claimPipeline: ClaimEnginePipelineResult;
  readonly measureSnapshot: MeasureStoreSnapshot;
  readonly cegNodes: readonly CegNode[];
  readonly cegEdges: readonly CegEdge[];
  readonly verificationEpochs: readonly CivicVerificationEpochSummary[];
  readonly ballotStore: InMemoryBallotStore;
  readonly ballotWindow: BallotWindow;
  readonly ballotAssignment: AssignmentEpochRecord;
  readonly fixtureEpochPseudonym: string;
  readonly wave6Scenario: ReturnType<typeof buildWave6ReferenceScenario>;
  readonly listClaims: () => readonly ClaimEngineOutputRecord[];
  readonly graphSnapshot: (mode: CegGraphQueryMode, at: UtcInstant) => CegGraphSnapshot;
}>;

export async function createCivicApiRuntimeReady(): Promise<CivicApiRuntime> {
  const clock = new FrozenClock(asUtcInstant(CIVIC_API_FIXTURE_CLOCK_ISO));
  const claimPipeline = runClaimEngineFixturePipeline(clock);
  const graphNodes = Object.freeze([...claimPipeline.evidence.graph.nodes.nodes.values()]);
  const graphEdges = Object.freeze([...claimPipeline.evidence.graph.edges.edges.values()]);

  const measureStore = createInMemoryMeasureStore();
  await applyIncrementalAnchored(measureStore, wave8AnchoredFixtureRecords());
  const measureSnapshot = await projectAnchoredRecords(wave8AnchoredFixtureRecords());

  const wave6Scenario = buildWave6ReferenceScenario();
  const epochId = 'epoch.wave9.fixture';
  const placeholder = 'aa'.repeat(32);
  const verificationEpochRoot = buildVerificationEpochRoot({
    epochId,
    beaconDigest: placeholder,
    epochRegistryRootDigest: placeholder,
    assignmentRootDigest: placeholder,
    ballotCommitmentRootDigest: placeholder,
    revealRootDigest: placeholder,
    coreMembershipDigest: placeholder,
    coreModelDigest: placeholder,
    foldedModelDigest: placeholder,
    collusionRecordDigest: placeholder,
    gateDecisionRecordDigests: [placeholder],
    trackRecordUpdateDigests: [],
  });
  const schedule = verificationEpochWindowSchedule(epochId, asUtcInstant('2026-07-01T00:00:00.000Z'));
  const ballotWindow: BallotWindow = Object.freeze({
    commitStartUtc: schedule.commitOpenUtc,
    commitEndUtc: schedule.commitCloseUtc,
    revealStartUtc: schedule.revealOpenUtc,
    revealEndUtc: schedule.revealCloseUtc,
  });
  const fixtureEpochPseudonym = epochPseudonym(verifierPseudonymFromSecret(new Uint8Array(32).fill(0x71)), epochId);
  const fixtureClaimId = 'cip.claim.wave5.borealis.budget.en.v1';
  const ballotAssignment = buildAssignments({
    epoch: epochId,
    beaconDigest: placeholder,
    k: 1,
    claims: [
      Object.freeze({
        claimId: fixtureClaimId,
        claimKind: 'FACT',
        subjectId: WAVE8_FIXTURE_SUBJECT,
        languages: ['en'],
      }),
    ],
    registry: [
      Object.freeze({
        sequence: 0,
        epochId,
        epochPseudonym: fixtureEpochPseudonym,
        recordPseudonym: `rp.${fixtureEpochPseudonym}`,
        issuerId: 'issuer.wave9.fixture',
        tier: 'BASIC',
        credentialDigest: placeholder,
        subjectConflictIds: Object.freeze([]),
        languages: Object.freeze(['en']),
        registeredAtUtc: schedule.registrationOpenUtc,
        registrationDigest: placeholder,
      }),
    ],
  });

  const verificationEpochs = Object.freeze([
    Object.freeze({
      epochId,
      verificationEpochRoot,
      openedAtUtc: '2026-07-01T00:00:00.000Z',
      settledAtUtc: '2026-07-20T00:00:00.000Z',
    }),
  ]);

  return Object.freeze({
    clock,
    claimPipeline,
    measureSnapshot,
    cegNodes: graphNodes,
    cegEdges: graphEdges,
    verificationEpochs,
    ballotStore: new InMemoryBallotStore(),
    ballotWindow,
    ballotAssignment,
    fixtureEpochPseudonym,
    wave6Scenario,
    listClaims: () => Object.freeze([...claimPipeline.records]),
    graphSnapshot: (mode, at) =>
      buildCegGraphSnapshot({
        mode,
        at,
        nodes: queryCegNodes(graphNodes, mode, at),
        edges: queryCegEdges(graphEdges, mode, at),
      }),
  });
}

export function createCivicApiRuntime(): CivicApiRuntime {
  throw new Error('createCivicApiRuntime is async; use createCivicApiRuntimeReady()');
}

export function fixtureSubjectDirectory(): readonly string[] {
  const ids = new Set<string>([WAVE8_FIXTURE_SUBJECT]);
  for (const doc of WAVE4_SYNTHETIC_DOCUMENTS) {
    ids.add(doc.subjectId);
  }
  return Object.freeze([...ids].sort((a, b) => a.localeCompare(b)));
}

export function subjectMeasureViewAt(runtime: CivicApiRuntime, subjectId: string, at: UtcInstant) {
  return buildSubjectDomainMeasureView(runtime.measureSnapshot, {
    subjectNodeId: subjectId,
    policyDomainId: WAVE8_FIXTURE_DOMAIN,
    mode: 'asPublished',
    at,
  });
}

export function lensCatalogAt(runtime: CivicApiRuntime, at: UtcInstant) {
  return buildLensCatalogView(runtime.measureSnapshot, 'asPublished', at);
}

export function boardDecisionsAt(runtime: CivicApiRuntime, at: UtcInstant) {
  return buildBoardDecisionLog(runtime.measureSnapshot, 'asPublished', at);
}