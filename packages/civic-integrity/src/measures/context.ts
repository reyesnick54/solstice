import type { UtcInstant } from '@solstice/domain';

import type { CegEdgeStore } from '../graph/edges.ts';
import type { CegNode, CegNodeStore } from '../graph/nodes.ts';
import type { BoardDecision } from './board-decisions.ts';
import type { EvidenceWeightsDecision } from './board-decisions.ts';
import type { LensSpec } from './lens.ts';
import type {
  CommitmentDomainBinding,
  MeasureObservation,
  SnapshotRecord,
  SourceAdmissionRecord,
} from './types.ts';

export type MeasureComputationContext = {
  readonly asOf: UtcInstant;
  readonly lens: LensSpec;
  readonly seed: string;
  readonly weightsDecision: EvidenceWeightsDecision;
  readonly boardDecisions: readonly BoardDecision[];
  readonly graphNodes: CegNodeStore;
  readonly graphEdges: CegEdgeStore;
  readonly domainBindings: readonly CommitmentDomainBinding[];
  readonly observations: readonly MeasureObservation[];
  readonly admissions: readonly SourceAdmissionRecord[];
  readonly snapshots: readonly SnapshotRecord[];
  readonly approveLensDigest: string;
};