import { createHash } from 'node:crypto';

import {
  NATIVE_ASSET_SETTLEMENT_INSTRUCTION_SCHEMA,
  type NativeSettlementMode,
} from './constants.ts';
import type {
  CustodyAuthorizationRef,
  FiatReservation,
  FeeObligation,
  NativeAssetReservation,
  NativeAssetSettlementInstruction,
} from './types.ts';

export type BuildNativeAssetSettlementInstructionInput = {
  readonly settlementId: string;
  readonly orderRef: string;
  readonly fillRef: string;
  readonly buyerRef: string;
  readonly sellerRef: string;
  readonly nativeAssetId: string;
  readonly executedNativeQuantity: bigint;
  readonly fiatConsiderationMinor: bigint;
  readonly settlementCurrency: string;
  readonly feeObligations?: readonly FeeObligation[];
  readonly nativeReservation: NativeAssetReservation;
  readonly fiatReservation: FiatReservation;
  readonly custodyAuthorization: CustodyAuthorizationRef;
  readonly applicablePolicyRef: string;
  readonly finalityRequirement: NativeAssetSettlementInstruction['finalityRequirement'];
  readonly evidenceRefs?: readonly string[];
  readonly settlementMode: NativeSettlementMode;
};

function settlementCapsuleMaterial(input: BuildNativeAssetSettlementInstructionInput): string {
  return [
    input.settlementId,
    input.orderRef,
    input.fillRef,
    input.buyerRef,
    input.sellerRef,
    input.nativeAssetId,
    input.executedNativeQuantity.toString(),
    input.fiatConsiderationMinor.toString(),
    input.settlementCurrency,
    input.settlementMode,
    input.nativeReservation.reservationId,
    input.fiatReservation.reservationId,
  ].join('\0');
}

export function settlementCapsuleRef(input: BuildNativeAssetSettlementInstructionInput): string {
  return createHash('sha256').update(settlementCapsuleMaterial(input)).digest('hex');
}

function instructionMaterial(
  input: BuildNativeAssetSettlementInstructionInput,
  capsuleRef: string,
): string {
  return [NATIVE_ASSET_SETTLEMENT_INSTRUCTION_SCHEMA, settlementCapsuleMaterial(input), capsuleRef].join('\0');
}

export function buildNativeAssetSettlementInstruction(
  input: BuildNativeAssetSettlementInstructionInput,
): NativeAssetSettlementInstruction {
  const capsule = settlementCapsuleRef(input);
  const commitment = createHash('sha256').update(instructionMaterial(input, capsule)).digest('hex');
  return Object.freeze({
    schemaVersion: NATIVE_ASSET_SETTLEMENT_INSTRUCTION_SCHEMA,
    settlementId: input.settlementId,
    orderRef: input.orderRef,
    fillRef: input.fillRef,
    settlementCapsuleRef: capsule,
    buyerRef: input.buyerRef,
    sellerRef: input.sellerRef,
    nativeAssetId: input.nativeAssetId,
    executedNativeQuantity: input.executedNativeQuantity,
    fiatConsiderationMinor: input.fiatConsiderationMinor,
    settlementCurrency: input.settlementCurrency,
    feeObligations: Object.freeze(input.feeObligations ?? []),
    nativeReservation: input.nativeReservation,
    fiatReservation: input.fiatReservation,
    custodyAuthorization: input.custodyAuthorization,
    applicablePolicyRef: input.applicablePolicyRef,
    finalityRequirement: input.finalityRequirement,
    evidenceRefs: Object.freeze(input.evidenceRefs ?? []),
    settlementMode: input.settlementMode,
    instructionCommitment: commitment,
  });
}

export function verifyNativeAssetSettlementInstruction(
  instruction: NativeAssetSettlementInstruction,
): boolean {
  const rebuild = buildNativeAssetSettlementInstruction({
    settlementId: instruction.settlementId,
    orderRef: instruction.orderRef,
    fillRef: instruction.fillRef,
    buyerRef: instruction.buyerRef,
    sellerRef: instruction.sellerRef,
    nativeAssetId: instruction.nativeAssetId,
    executedNativeQuantity: instruction.executedNativeQuantity,
    fiatConsiderationMinor: instruction.fiatConsiderationMinor,
    settlementCurrency: instruction.settlementCurrency,
    feeObligations: instruction.feeObligations,
    nativeReservation: instruction.nativeReservation,
    fiatReservation: instruction.fiatReservation,
    custodyAuthorization: instruction.custodyAuthorization,
    applicablePolicyRef: instruction.applicablePolicyRef,
    finalityRequirement: instruction.finalityRequirement,
    evidenceRefs: instruction.evidenceRefs,
    settlementMode: instruction.settlementMode,
  });
  return rebuild.instructionCommitment === instruction.instructionCommitment;
}