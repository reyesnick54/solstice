import type { Clock } from '../../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../../evidence/src/vault.ts';
import { commitCanonical } from '../../hash.ts';

export function sealProgrammableDepositEvidence(
  vault: EvidenceVault,
  clock: Clock,
  detail: {
    readonly operation: string;
    readonly institutionId: string;
    readonly claimId: string;
    readonly correlationId: string;
    readonly payload: Record<string, unknown>;
  },
): string {
  const payloadDigest = commitCanonical(detail.payload);
  const sealed = vault.seal('ATLAS_PROGRAMMABLE_DEPOSIT_EVIDENCE', {
    operation: detail.operation,
    institutionId: detail.institutionId,
    claimId: detail.claimId,
    correlationId: detail.correlationId,
    payloadDigest,
    actorId: `atlas-pdc:${detail.institutionId}`,
    sealedAt: clock.now(),
    grantsExecutionAuthority: false,
    authorizesFinancialExecution: false,
    grantsFinancialEffect: false,
    institutionAuthoritative: true,
    altersNativeSupply: false,
  });
  return sealed.evidenceId;
}