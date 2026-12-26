import type { FormalModel } from '../explore.ts';
import type { SkyreyFormalProfileName } from '../types.ts';
import { modelCheckBallotPrivacy } from './ballot-privacy.ts';
import { modelCheckClaimStatusMachine } from './claim-status.ts';
import { modelCheckGateIsolation } from './gate-isolation.ts';
import { modelCheckScoreBlindWise } from './score-blind-wise.ts';
import { modelCheckVaultPostureOff } from './vault-posture-off.ts';

export { modelCheckBallotPrivacy } from './ballot-privacy.ts';
export { modelCheckClaimStatusMachine } from './claim-status.ts';
export { modelCheckGateIsolation } from './gate-isolation.ts';
export { modelCheckScoreBlindWise } from './score-blind-wise.ts';
export { modelCheckVaultPostureOff } from './vault-posture-off.ts';

export const SKYREY_FORMAL_MODEL_IDS = Object.freeze([
  'CIP_CLAIM_STATUS_MACHINE',
  'CIP_GATE_ISOLATION',
  'CIP_SCORE_BLIND_WISE',
  'CIP_BALLOT_IDENTITY_SEPARATION',
  'CIP_TESTIMONY_VAULT_POSTURE',
] as const);

export function runAllSkyreyFormalModelChecks() {
  return Object.freeze([
    modelCheckClaimStatusMachine(),
    modelCheckGateIsolation(),
    modelCheckScoreBlindWise(),
    modelCheckBallotPrivacy(),
    modelCheckVaultPostureOff(),
  ]);
}

export function modelsForProfile(_profile: SkyreyFormalProfileName): readonly FormalModel<unknown>[] {
  return Object.freeze([
    // Profiles share the same bounded models; extended runs repeat with higher property-sequence counts.
  ]);
}