/**
 * Seal institution-sourced evidence into the canonical Evidence Vault.
 */

import type { Clock } from '../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../evidence/src/vault.ts';

export type InstitutionEvidenceDetail = {
  readonly institutionId: string;
  readonly operation: string;
  readonly correlationId: string;
  readonly providerObjectId: string | null;
  readonly rawStatus: string;
  readonly payloadDigest: string;
};

export function sealInstitutionGatewayEvidence(
  vault: EvidenceVault,
  clock: Clock,
  detail: InstitutionEvidenceDetail,
): string {
  const sealed = vault.seal('ATLAS_INSTITUTION_EVIDENCE', {
  ...detail,
    actorId: `atlas:${detail.institutionId}`,
    sealedAt: clock.now(),
    grantsExecutionAuthority: false,
    authorizesFinancialExecution: false,
    grantsFinancialEffect: false,
    institutionAuthoritative: true,
  });
  return sealed.evidenceId;
}