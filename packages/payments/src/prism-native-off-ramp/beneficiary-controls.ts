import { createHash } from 'node:crypto';

import type { Beneficiary } from '../beneficiary.ts';
import { isUsableBeneficiary } from '../beneficiary.ts';
import type { BeneficiaryId } from '../ids.ts';

export function beneficiaryFingerprint(beneficiary: Beneficiary): string {
  return createHash('sha256')
    .update(
      [
        beneficiary.beneficiaryId,
        beneficiary.ownerId,
        beneficiary.accountCoordinate.coordinateRef,
        beneficiary.accountCoordinate.scheme,
        beneficiary.destinationCountry,
        beneficiary.currency,
      ].join('|'),
    )
    .digest('hex');
}

export function verifyBeneficiaryForPayout(input: {
  readonly beneficiary: Beneficiary;
  readonly expectedOwnerId: string;
  readonly expectedBeneficiaryId: BeneficiaryId;
  readonly fingerprintAtAuthorization: string;
}): { readonly ok: boolean; readonly reason: string | null } {
  if (input.beneficiary.beneficiaryId !== input.expectedBeneficiaryId) {
    return { ok: false, reason: 'beneficiary_mismatch' };
  }
  if (input.beneficiary.ownerId !== input.expectedOwnerId) {
    return { ok: false, reason: 'beneficiary_owner_mismatch' };
  }
  if (!isUsableBeneficiary(input.beneficiary)) {
    return { ok: false, reason: 'beneficiary_not_active' };
  }
  const current = beneficiaryFingerprint(input.beneficiary);
  if (current !== input.fingerprintAtAuthorization) {
    return { ok: false, reason: 'beneficiary_substitution_detected' };
  }
  return { ok: true, reason: null };
}