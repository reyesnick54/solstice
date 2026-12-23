/**
 * CIP L4 — measures and lenses (Wave 8). Read-only consumers of graph, status, and gate records.
 * Downstream economics must not import this module (CIP I1).
 */

export const CIVIC_MEASURES_WAVE = 8 as const;

export { ONE, q, qmul, qdiv, qsqrt, floorDiv, compareCodeUnits, type Q32 } from './fixed-public.ts';

export {
  CIP_POLICY_DOMAIN_CATALOG_VERSION,
  policyDomainCatalogDigest,
  policyDomainCatalogEntries,
  resolvePolicyDomain,
  assertPolicyDomainCatalogVersion,
  type CipPolicyDomainDefinition,
} from './domains/catalog.ts';

export {
  CIP_LENS_SPEC_SCHEMA,
  buildLensSpecV1,
  lensSpecDigest,
  lensSpecKey,
  compareLensSpecs,
  type LensEvidenceRulesV1,
  type LensSpecV1,
} from './lens/spec.ts';

export {
  BOARD_DECISION_KINDS,
  COMMITMENT_EVIDENCE_STATES,
  CIP_BOARD_DECISION_SCHEMA,
  assertEvidenceWeightsPayload,
  boardDecisionDigest,
  buildBoardDecisionV1,
  type ApproveEvidenceWeightsPayloadV1,
  type ApproveLensVersionPayloadV1,
  type BoardDecisionKind,
  type BoardDecisionPayloadV1,
  type BoardDecisionV1,
  type CommitmentEvidenceState,
} from './board/decisions.ts';

export { MeasureBoardLog } from './board/log.ts';
export {
  WAVE8_FIXTURE_WEIGHTS_V1,
  buildWave8FixtureBoardLog,
  wave8FixtureBoardDecisions,
} from './board/fixtures.ts';

export {
  CIP_COMMITMENT_OBSERVATION_SCHEMA,
  OBSERVATION_REFUSAL_CODES,
  buildCommitmentObservationV1,
  commitmentObservationDigest,
  proposedFactClaimId,
  resolveObservationPredicate,
  validateCommitmentObservationProposal,
  type CommitmentObservationV1,
  type CommitmentObservedV1,
  type ObservationRefusal,
  type ObservationRefusalCode,
} from './observations.ts';

export {
  evidenceIsStale,
  evidenceState,
  evidenceWeightQ32,
  type EvidenceStateInput,
  type SourceRevisionDetected,
} from './evidence-weight.ts';

export { evaluateCommitment, type CommitmentEvidenceSummary, type ObservationEvaluationRow } from './evaluate.ts';