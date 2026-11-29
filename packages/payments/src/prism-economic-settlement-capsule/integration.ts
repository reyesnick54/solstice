/**
 * Integration hooks for PRISM rail, ATLAS conditional settlement, ASC, custody, exchange, and NEXUS slots.
 * Orchestration references only — no live connectivity or journal posting.
 */

import { settlementCapsuleCommitmentId } from '../../../sunrey-chain/src/atlas/release-candidate/conditional-settlement.ts';

import type { NexusEconomicMessageSlot, ProofOfEconomicIntentSlot } from './types.ts';

export type EscUniversalRailBinding = {
  readonly railCapabilityId: 'sunrey-prism-universal-financial-rail';
  readonly providerRailId: string;
  readonly finalityProfile: string;
};

export type EscAtlasConditionalSettlementBinding = {
  readonly settlementId: string;
  readonly selectedOptionId: string;
  readonly conditionalCapsuleCommitmentId: string;
};

export function bindEscToConditionalSettlement(
  settlementId: string,
  selectedOptionId: string,
): EscAtlasConditionalSettlementBinding {
  return Object.freeze({
    settlementId,
    selectedOptionId,
    conditionalCapsuleCommitmentId: settlementCapsuleCommitmentId(settlementId, selectedOptionId),
  });
}

export type EscSettlementCertificateSlot = {
  readonly certificateRef: string;
  readonly capsuleCommitmentId: string;
};

export function bindEscToAtlasSettlementCertificate(
  capsuleCommitmentId: string,
  certificateRef: string,
): EscSettlementCertificateSlot {
  return Object.freeze({
    certificateRef,
    capsuleCommitmentId,
  });
}

/** Reserved interface for future NEXUS Economic Messages — not a second messaging protocol. */
export type NexusEconomicMessagePort = {
  readonly reserveMessageSlot: (input: {
    readonly capsuleCommitmentId: string;
    readonly messageKind: NexusEconomicMessageSlot['messageKind'];
    readonly bodyCommitmentId: string;
  }) => NexusEconomicMessageSlot;
};

export const UNIMPLEMENTED_NEXUS_MESSAGE_PORT: NexusEconomicMessagePort = Object.freeze({
  reserveMessageSlot(input) {
    return Object.freeze({
      slotRef: `nexus-slot:reserved:${input.capsuleCommitmentId.slice(0, 16)}`,
      messageKind: input.messageKind,
      bodyCommitmentId: input.bodyCommitmentId,
      boundCapsuleCommitmentId: input.capsuleCommitmentId,
    });
  },
});

export type ProofOfEconomicIntentPort = {
  readonly bindPresentation: (input: ProofOfEconomicIntentSlot) => ProofOfEconomicIntentSlot;
};

export const UNIMPLEMENTED_POEI_PORT: ProofOfEconomicIntentPort = Object.freeze({
  bindPresentation(input) {
    return Object.freeze({ ...input });
  },
});