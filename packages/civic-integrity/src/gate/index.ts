export {
  GATE_DECISION_OUTCOMES,
  recordGateDecisionOutcome,
  type GateDecisionOutcome,
  type GateDecisionRecord,
} from './gate-decision.ts';

export type { GateConditionResults, GateDecision } from './decision.ts';
export { runVerificationGate, type GateRuntimeInput, type GateRuntimeOutcome } from './runtime.ts';