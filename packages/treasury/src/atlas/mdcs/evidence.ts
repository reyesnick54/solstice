import type { Clock } from '../../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../../evidence/src/vault.ts';
import type { SettlementInstruction } from './types.ts';

export const ATLAS_MDCS_EVIDENCE_PREFIX = 'ATLAS_MDCS_SETTLEMENT' as const;

export function sealSettlementTransition(
  vault: EvidenceVault,
  clock: Clock,
  input: {
    readonly instruction: SettlementInstruction;
    readonly transition: string;
    readonly detail: Record<string, unknown>;
  },
): string {
  const record = vault.seal(ATLAS_MDCS_EVIDENCE_PREFIX, Object.freeze({
    settlementId: input.instruction.settlementId,
    transition: input.transition,
    lifecycleState: input.instruction.lifecycleState,
    correlationId: input.instruction.correlationId,
    idempotencyKey: input.instruction.idempotencyKey,
    ...input.detail,
  }));
  return record.evidenceId;
}