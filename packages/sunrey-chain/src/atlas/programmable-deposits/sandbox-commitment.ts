/**
 * Sandbox-only permissioned claim representation for SunRey Chain evidence surfaces.
 * Not a tradable token wrapper.
 */

import { commitCanonical } from '../../hash.ts';
import type { InstitutionalDepositClaim } from './types.ts';

export type PermissionedClaimCommitment = {
  readonly commitmentId: string;
  readonly claimId: string;
  readonly institutionId: string;
  readonly classification: InstitutionalDepositClaim['classification'];
  readonly outstandingAmountMinorUnits: string;
  readonly currency: string;
  readonly permissioned: true;
  readonly tradable: false;
  readonly evidenceReference: string;
};

export function commitPermissionedClaimRepresentation(claim: InstitutionalDepositClaim): PermissionedClaimCommitment {
  const commitmentId = commitCanonical({
    domain: 'sunrey.atlas.pdc.permissioned-representation.v1',
    claimId: claim.claimId,
    institutionId: claim.issuingInstitutionId,
    underlyingLiabilityRef: claim.underlyingLiabilityRef,
    outstanding: claim.outstandingAmountMinorUnits.toString(),
    currency: claim.currency,
    lifecycleStatus: claim.lifecycleStatus,
  });
  return Object.freeze({
    commitmentId,
    claimId: claim.claimId,
    institutionId: claim.issuingInstitutionId,
    classification: claim.classification,
    outstandingAmountMinorUnits: claim.outstandingAmountMinorUnits.toString(),
    currency: claim.currency,
    permissioned: true,
    tradable: false,
    evidenceReference: claim.evidenceReference,
  });
}