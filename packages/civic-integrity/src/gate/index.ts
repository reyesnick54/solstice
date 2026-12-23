export {
  GATE_DECISION_OUTCOMES,
  recordGateDecisionOutcome,
  type GateDecisionOutcome,
  type GateDecisionRecord,
} from './gate-decision.ts';

export { issueGateDecision, type GateConditionResults, type GateDecision } from './decision.ts';
export {
  computeClaimMetrics,
  decideGateTarget,
  evaluateC1,
  evaluateC4Corroboration,
  evaluateC4CorroborationV2,
  evaluateC4Disputed,
  evaluateC4DisputedV2,
  evaluateC5,
  runVerificationEpochGate,
  type GateClaimContext,
  type GateClaimMetrics,
  type GateClaimOutcome,
  type GateEpochInput,
  type GateEpochOutcome,
  type GateRevealedBallot,
  type GateVerifierEntry,
  type SourceRevisionAdmissionIndex,
} from './runtime.ts';
export { workPackagePassesI3 } from './i3-scan.ts';
export { applyGateDecision } from './apply.ts';