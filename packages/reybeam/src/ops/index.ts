export {
  reybeamFixtureJournalsBalanced,
  reybeamLedgerConservationHolds,
  type ReyBeamLedgerFixtureJournal,
  type ReyBeamLedgerFixturePosting,
} from './ledger-fixture-invariants.ts';
export {
  REYBEAM_KILL_SWITCH_DOMAINS,
  reybeamKillSwitchCatalog,
  reybeamKillSwitchCatalogComplete,
  reybeamKillSwitchFor,
  type ReyBeamKillSwitchDomain,
  type ReyBeamKillSwitchReference,
} from './kill-switches.ts';
export {
  REYBEAM_DOUBLE_SPEND_RECOVERY_ACTIONS,
  planDoubleSpendRecovery,
  type ReyBeamDoubleSpendRecoveryAction,
  type ReyBeamDoubleSpendRecoveryPlan,
  type ReyBeamDoubleSpendSuspect,
} from './reconciliation-double-spend.ts';
export { assessPartitionDelivery, type ReyBeamPartitionHealth } from './partition-handling.ts';
export {
  buildReyBeamDrillFixture,
  captureReyBeamPointInTimeSnapshot,
  restoreReyBeamPointInTimeSnapshot,
  runReyBeamDisasterRecoveryDrill,
  type ReyBeamDrDrillResult,
} from './dr-drill.ts';
export type { ReyBeamPointInTimeSnapshot } from './pit-snapshot.ts';
export {
  exportIdentityMailboxSnapshot,
  importIdentityMailboxSnapshot,
  type ReyBeamMailboxSnapshot,
} from './mailbox-backup.ts';
export { REYBEAM_RUNBOOK_COMMANDS, reybeamRunbookCatalog, type ReyBeamRunbookCommand } from './runbook-commands.ts';
export { reybeamOpsUsage, runReyBeamOps } from './cli.ts';

/** Independent infrastructure kill switches (gateway boundary, simulation only). */
export {
  REYBEAM_KILL_SWITCH_FORBIDDEN_ACTORS,
  REYBEAM_KILL_SWITCH_CONTROL_ACTORS,
  REYBEAM_KILL_SWITCH_SCOPES,
  REYBEAM_GATEWAY_CAPABILITIES,
  asReyBeamKillSwitchId,
  isReyBeamKillSwitchControlActor,
  scopeForGatewayCapability,
  type ReyBeamKillSwitchScope,
  type ReyBeamGatewayCapability,
  type ReyBeamKillSwitchActorKind,
  type ReyBeamKillSwitchControlActor,
  type ReyBeamKillSwitchForbiddenActor,
  type ReyBeamKillSwitchRecord,
  type ReyBeamKillSwitchFlip,
  type ReyBeamKillSwitchHalt,
  type ReyBeamKillSwitchId,
} from './kill-switch-types.ts';
export {
  ReyBeamKillSwitchRegistry,
  type ReyBeamKillSwitchFlipInput,
  type ReyBeamKillSwitchFlipOutcome,
} from './kill-switch-registry.ts';
export {
  evaluateReyBeamKillSwitchHalt,
  mapReyBeamGatewayActionToCapability,
  listEngagedKillSwitchRecords,
} from './kill-switch-evaluate.ts';
export {
  refuseReyBeamGatewayIfHalted,
  type ReyBeamGatewayHaltRefusal,
} from './gateway-admission.ts';
export { killSwitchAuditDigest, orderedKillSwitchFlips } from './kill-switch-audit.ts';
export type {
  ReyBeamOpsEvidencePort,
  ReyBeamOpsEvidenceRef,
  ReyBeamOpsEvidenceSealInput,
} from './evidence-port.ts';
export { REYBEAM_OPS_EVENT_KINDS, type ReyBeamOpsEventKind } from './ops-taxonomy.ts';