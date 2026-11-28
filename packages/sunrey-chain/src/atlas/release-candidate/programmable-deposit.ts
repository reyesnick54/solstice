/**
 * Programmable Deposit Gateway (simulation) — gated deposit instructions.
 */

import type { InstitutionAccountRef } from '../types.ts';

export type ProgrammableDepositInstruction = {
  readonly instructionId: string;
  readonly institutionId: string;
  readonly accountRef: InstitutionAccountRef;
  readonly amountMinorUnits: bigint;
  readonly purpose: string;
  readonly policyRef: string;
  readonly authorizedBy: string;
};

export type ProgrammableDepositResult = {
  readonly accepted: boolean;
  readonly reasonCode: string;
  readonly instructionId: string;
  readonly reservationRef: string | null;
};

export function evaluateProgrammableDeposit(
  instruction: ProgrammableDepositInstruction,
): ProgrammableDepositResult {
  if (instruction.accountRef.institutionId !== instruction.institutionId) {
    return Object.freeze({
      accepted: false,
      reasonCode: 'TENANT_ISOLATION',
      instructionId: instruction.instructionId,
      reservationRef: null,
    });
  }
  if (instruction.amountMinorUnits <= 0n) {
    return Object.freeze({
      accepted: false,
      reasonCode: 'INVALID_AMOUNT',
      instructionId: instruction.instructionId,
      reservationRef: null,
    });
  }
  const reservationRef = `pdep:${instruction.instructionId}`;
  return Object.freeze({
    accepted: true,
    reasonCode: 'ACCEPTED_SIMULATION',
    instructionId: instruction.instructionId,
    reservationRef,
  });
}