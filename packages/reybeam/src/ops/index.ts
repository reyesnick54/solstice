/**
 * ReyBeam Wave 5 ops: runbooks, DR, scoped kill switches, reconciliation, auditor export.
 */

export {
  REYBEAM_KILL_SWITCHES,
  discoverReyBeamOpsKillSwitches,
  type ReyBeamOpsKillSwitchDescriptor,
} from './kill-switches.ts';
export { REYBEAM_OPS_DR_DRILL, REYBEAM_OPS_RUNBOOKS } from './runbooks.ts';
export type { ReyBeamOpsRunbookSection } from './runbooks.ts';
export {
  REYBEAM_OPS_EVIDENCE_TYPE,
  sealReyBeamOpsEvidence,
  type ReyBeamOpsEvidenceSealInput,
  type ReyBeamOpsEvidenceSealResult,
} from './evidence-seal.ts';
export {
  evaluateReyBeamReconciliation,
  describeReyBeamReconciliation,
  type ReyBeamReconciliationAssessment,
} from './reconciliation.ts';

export {
  REYBEAM_KILL_SWITCH_FORBIDDEN_ACTOR_CLASSES,
  REYBEAM_KILL_SWITCH_SCOPES,
  REYBEAM_KILL_SWITCH_GATEWAY_CAPABILITIES,
  REYBEAM_CONTROL_ACTOR_CLASSES,
  deriveReyBeamKillSwitchScopeForCustomer,
  deriveReyBeamKillSwitchScopeForJurisdiction,
  isReyBeamKillSwitchScope,
  isReyBeamGatewayCapability,
  type ReyBeamKillSwitchScope,
  type ReyBeamGatewayCapability,
  type ReyBeamKillSwitchActorClass,
  type ReyBeamKillSwitchRecord,
  type ReyBeamKillSwitchAuditEntry,
  type ReyBeamKillSwitchEvaluationInput,
  type ReyBeamKillSwitchHalt,
} from './kill-switch-types.ts';
export { ReyBeamKillSwitchRegistry } from './kill-switch-registry.ts';
export {
  evaluateReyBeamKillSwitchHalt,
  mapReyBeamGatewayActionToCapability,
} from './kill-switch-evaluate.ts';
export {
  refuseReyBeamGatewayIfHalted,
  type RefuseReyBeamGatewayIfHaltedInput,
  type RefuseReyBeamGatewayIfHaltedResult,
} from './gateway-admission.ts';
export {
  assertReyBeamInfrastructureKillSwitchActor,
  isReyBeamKillSwitchInfrastructureActor,
} from './kill-switch-audit.ts';
export type { ReyBeamOpsEvidencePort } from './evidence-port.ts';
export { REYBEAM_OPS_EVIDENCE_KINDS } from './ops-taxonomy.ts';