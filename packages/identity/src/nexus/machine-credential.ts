import type { UtcInstant } from '../../../domain/src/time.ts';
import type { SeiAssuranceClassification } from './types.ts';

export type MachineCommunicationCredential = {
  readonly machineCredentialId: string;
  readonly productiveAssetRef: string;
  readonly operatorIdentityId: string;
  readonly authorizedServiceCapabilities: readonly string[];
  readonly assuranceClassification: SeiAssuranceClassification;
  readonly expiresAt: UtcInstant;
  readonly revoked: boolean;
  readonly grantsFinancialAuthority: false;
};

export function bindMachineCredential(input: {
  readonly machineCredentialId: string;
  readonly productiveAssetRef: string;
  readonly operatorIdentityId: string;
  readonly authorizedServiceCapabilities: readonly string[];
  readonly assuranceClassification: SeiAssuranceClassification;
  readonly expiresAt: UtcInstant;
  readonly operatorApproved: boolean;
}): MachineCommunicationCredential | { readonly code: 'UNAUTHORIZED_MACHINE_DELEGATION' } {
  if (!input.operatorApproved) {
    return { code: 'UNAUTHORIZED_MACHINE_DELEGATION' };
  }
  return Object.freeze({
    machineCredentialId: input.machineCredentialId,
    productiveAssetRef: input.productiveAssetRef,
    operatorIdentityId: input.operatorIdentityId,
    authorizedServiceCapabilities: Object.freeze([...input.authorizedServiceCapabilities]),
    assuranceClassification: input.assuranceClassification,
    expiresAt: input.expiresAt,
    revoked: false,
    grantsFinancialAuthority: false,
  });
}