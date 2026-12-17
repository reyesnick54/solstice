import { EVIDENCE_KIND_REYBEAM } from '../durable/taxonomy.ts';

export const REYBEAM_OPS_EVENT_KINDS = Object.freeze({
  KILL_SWITCH_ENGAGED: `${EVIDENCE_KIND_REYBEAM}:kill_switch.engaged`,
  KILL_SWITCH_DISENGAGED: `${EVIDENCE_KIND_REYBEAM}:kill_switch.disengaged`,
  CAPABILITY_HALTED: `${EVIDENCE_KIND_REYBEAM}:capability.halted`,
} as const);

export type ReyBeamOpsEventKind = (typeof REYBEAM_OPS_EVENT_KINDS)[keyof typeof REYBEAM_OPS_EVENT_KINDS];