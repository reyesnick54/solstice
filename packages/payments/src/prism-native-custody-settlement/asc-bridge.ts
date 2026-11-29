import type { NativeAssetSettlementInstruction, PerFillFinancialSettlement } from './types.ts';

export type AscReconciliationEvidence = {
  readonly schema: 'sunrey.prism.asc-reconciliation-bridge.v1';
  readonly settlementInstructionCommitment: string;
  readonly fillRef: string;
  readonly settlementCertificateBindingRef: string;
  readonly reconciliationStatus: PerFillFinancialSettlement['reconciliationStatus'];
  readonly evidenceRefs: readonly string[];
};

export function bindAscReconciliationEvidence(input: {
  readonly instruction: NativeAssetSettlementInstruction;
  readonly fill: PerFillFinancialSettlement;
  readonly ascCertificateId: string | null;
}): AscReconciliationEvidence {
  return Object.freeze({
    schema: 'sunrey.prism.asc-reconciliation-bridge.v1',
    settlementInstructionCommitment: input.instruction.instructionCommitment,
    fillRef: input.fill.fillRef,
    settlementCertificateBindingRef: input.ascCertificateId ?? `asc_pending_${input.instruction.settlementId}`,
    reconciliationStatus: input.fill.reconciliationStatus,
    evidenceRefs: Object.freeze([
      ...input.instruction.evidenceRefs,
      input.instruction.settlementCapsuleRef,
    ]),
  });
}