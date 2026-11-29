import type { Result } from '../../../domain/src/result.ts';
import { err, ok, isErr } from '../../../domain/src/result.ts';
import type { CreateBeneficiaryPayload } from '../../../permissions/src/action-types.ts';
import {
  SimulationBeneficiaryValidator,
  type BeneficiaryValidationFailure,
} from '../beneficiary-validation.ts';
import type { BeneficiaryIdentityRef } from './types.ts';

const validator = new SimulationBeneficiaryValidator();

export type BeneficiaryVerificationOutcome =
  | { readonly outcome: 'VERIFIED'; readonly coordinateRef: string }
  | { readonly outcome: 'REJECTED'; readonly code: string; readonly message: string };

export function verifyInternationalBeneficiary(
  payload: CreateBeneficiaryPayload,
  ownerId: string,
): BeneficiaryVerificationOutcome {
  const result: Result<{ coordinateRef: string }, BeneficiaryValidationFailure> = validator.validate(
    payload,
    ownerId,
  );
  if (isErr(result)) {
    return Object.freeze({
      outcome: 'REJECTED',
      code: result.error.code,
      message: result.error.message,
    });
  }
  return Object.freeze({
    outcome: 'VERIFIED',
    coordinateRef: result.value.coordinateRef,
  });
}

export function beneficiaryRefFromPayload(
  payload: CreateBeneficiaryPayload,
  beneficiaryId: string | null,
  verification: BeneficiaryVerificationOutcome,
): Result<BeneficiaryIdentityRef, string> {
  if (verification.outcome !== 'VERIFIED') {
    return err('beneficiary_not_verified');
  }
  return ok(
    Object.freeze({
      beneficiaryId,
      verifiedReference: verification.coordinateRef,
      destinationCountry: payload.destinationCountry,
      legalName: payload.legalName,
    }),
  );
}