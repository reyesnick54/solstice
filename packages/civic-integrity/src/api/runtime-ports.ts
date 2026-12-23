import type { FrozenClock } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import type { ClaimEnginePipelineResult } from '../claim-engine/batch-fixture-pipeline.ts';
import type { ClaimEngineOutputRecord } from '../claim-engine/records.ts';
import type { CegEdge } from '../graph/edges.ts';
import type { CegGraphQueryMode, CegGraphSnapshot } from '../graph/query.ts';
import type { CegNode } from '../graph/nodes.ts';
import type { AssignmentEpochRecord } from '../verification/assignment.ts';
import type { BallotWindow, InMemoryBallotStore } from '../verification/ballots.ts';
export type CivicVerificationEpochSummary = Readonly<{
  readonly epochId: string;
  readonly verificationEpochRoot: string;
  readonly openedAtUtc: string;
  readonly settledAtUtc: string | null;
}>;

/**
 * Fixture runtime surface for Wave 9 platform handlers. Intentionally omits measures types (CIP I1).
 */
export type CivicApiRuntime = Readonly<{
  readonly clock: FrozenClock;
  readonly claimPipeline: ClaimEnginePipelineResult;
  readonly cegNodes: readonly CegNode[];
  readonly cegEdges: readonly CegEdge[];
  readonly verificationEpochs: readonly CivicVerificationEpochSummary[];
  readonly ballotStore: InMemoryBallotStore;
  readonly ballotWindow: BallotWindow;
  readonly ballotAssignment: AssignmentEpochRecord;
  readonly fixtureEpochPseudonym: string;
  readonly wave6Scenario: unknown;
  readonly listClaims: () => readonly ClaimEngineOutputRecord[];
  readonly graphSnapshot: (mode: CegGraphQueryMode, at: UtcInstant) => CegGraphSnapshot;
  readonly listFixtureSubjects: () => readonly string[];
  readonly subjectMeasureViewAt: (subjectId: string, at: UtcInstant) => unknown;
  readonly lensCatalogAt: (at: UtcInstant) => unknown;
  readonly boardDecisionsAt: (at: UtcInstant) => unknown;
}>;