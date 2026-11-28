import { commitCanonical } from '../../hash.ts';
import { sourceEvidenceRootFromHashes } from '../institutional-state/commitment.ts';

import {
  ATLAS_SETTLEMENT_INSTRUCTION_DOMAIN,
  ATLAS_SETTLEMENT_LEG_DOMAIN,
  SETTLEMENT_INSTRUCTION_SCHEMA_VERSION,
} from './constants.ts';
import type { AtlasSettlementInstruction, BuildSettlementInstructionInput, SettlementLegEvidenceRef } from './types.ts';

function assertDigest(hex: string, field: string): void {
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw new TypeError(`${field} must be a 64-char hex digest`);
  }
}

export function settlementLegEvidenceCommitment(leg: SettlementLegEvidenceRef): string {
  return commitCanonical({
    domain: ATLAS_SETTLEMENT_LEG_DOMAIN,
    legIndex: leg.legIndex,
    legEvidenceCommitment: leg.legEvidenceCommitment,
    providerOperationRef: leg.providerOperationRef,
    finalityClassification: leg.finalityClassification,
  });
}

export function settlementInstructionMaterial(input: BuildSettlementInstructionInput): string {
  assertDigest(input.economicIntentCommitment, 'economicIntentCommitment');
  assertDigest(input.authorizationEvidenceCommitment, 'authorizationEvidenceCommitment');
  assertDigest(input.policyCommitment, 'policyCommitment');
  assertDigest(input.reservationCommitment, 'reservationCommitment');
  for (const leg of input.legEvidenceRefs) {
    assertDigest(leg.legEvidenceCommitment, 'legEvidenceCommitment');
  }
  const legRoot =
    input.legEvidenceRefs.length === 0
      ? commitCanonical({ domain: `${ATLAS_SETTLEMENT_LEG_DOMAIN}.empty`, instructionId: input.instructionId })
      : sourceEvidenceRootFromHashes(input.legEvidenceRefs.map((row) => settlementLegEvidenceCommitment(row)));
  return commitCanonical({
    domain: ATLAS_SETTLEMENT_INSTRUCTION_DOMAIN,
    schemaVersion: SETTLEMENT_INSTRUCTION_SCHEMA_VERSION,
    instructionId: input.instructionId,
    economicIntentCommitment: input.economicIntentCommitment,
    authorizationEvidenceCommitment: input.authorizationEvidenceCommitment,
    policyCommitment: input.policyCommitment,
    reservationCommitment: input.reservationCommitment,
    sourceAmount: input.sourceAmount,
    destinationAmount: input.destinationAmount,
    legEvidenceRoot: legRoot,
    lifecycleStage: input.lifecycleStage,
    finalityClassification: input.finalityClassification,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
  });
}

export function buildSettlementInstruction(input: BuildSettlementInstructionInput): AtlasSettlementInstruction {
  const instructionCommitment = settlementInstructionMaterial(input);
  return Object.freeze({
    schemaVersion: SETTLEMENT_INSTRUCTION_SCHEMA_VERSION,
    ...input,
    instructionCommitment,
  });
}

export function assertSettlementInstruction(instruction: AtlasSettlementInstruction): boolean {
  return settlementInstructionMaterial(instruction) === instruction.instructionCommitment;
}