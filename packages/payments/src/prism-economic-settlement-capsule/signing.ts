import {
  atlasSimulationHmacHex,
  atlasSimulationVerifyHmac,
} from '../../../sunrey-chain/src/atlas/institutional-state/signing-simulation.ts';
import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';

import { ESC_SCHEMA_VERSION, ESC_SIGNATURE_DOMAIN } from './constants.ts';
import {
  authorizationBindingDigest,
  capsuleBodyCommitment,
  deriveCapsuleId,
  extractMaterialTerms,
  materialTermsCommitment,
} from './commitment.ts';
import type { EconomicSettlementCapsule, EscSigningCredential } from './types.ts';

export function escSignatureMaterial(capsule: EconomicSettlementCapsule): string {
  return commitCanonical({
    domain: ESC_SIGNATURE_DOMAIN,
    capsuleId: capsule.capsuleId,
    capsuleCommitmentId: capsule.capsuleCommitmentId,
    materialTermsCommitment: capsule.materialTermsCommitment,
    lifecycleStatus: capsule.lifecycleStatus,
    authorizationBindingDigest: capsule.authorizationBindingDigest,
    principalId: capsule.authorizedPrincipalRef,
  });
}

export type BuildEscCapsuleInput = Omit<
  EconomicSettlementCapsule,
  | 'schemaVersion'
  | 'capsuleCommitmentId'
  | 'materialTermsCommitment'
  | 'capsuleId'
  | 'principalSignatureHex'
  | 'authorizationBindingDigest'
  | 'invalidatedAt'
  | 'executedAt'
  | 'atlasSettlementCertificateRef'
> & {
  readonly capsuleId?: string;
  readonly executionAuthorizationRef?: string | null;
};

export function signEconomicSettlementCapsule(
  input: BuildEscCapsuleInput,
  credential: EscSigningCredential,
): EconomicSettlementCapsule {
  if (credential.principalId !== input.authorizedPrincipalRef) {
    throw new Error('principal signing credential mismatch');
  }
  const material = extractMaterialTerms(input as EconomicSettlementCapsule);
  const materialDigest = materialTermsCommitment(material);
  const capsuleId = input.capsuleId ?? deriveCapsuleId(material, input.tenantId, input.replay.nonce);
  const executionRef = input.executionAuthorizationRef ?? null;
  const authBinding =
    executionRef === null
      ? null
      : authorizationBindingDigest(materialDigest, executionRef);

  const unsignedBase = Object.freeze({
    schemaVersion: ESC_SCHEMA_VERSION,
    ...input,
    capsuleId,
    materialTermsCommitment: materialDigest,
    executionAuthorizationRef: executionRef,
    authorizationBindingDigest: authBinding,
    invalidatedAt: null,
    executedAt: null,
    atlasSettlementCertificateRef: null,
  });

  const capsuleCommitmentId = capsuleBodyCommitment(unsignedBase);
  const unsigned: EconomicSettlementCapsule = Object.freeze({
    ...unsignedBase,
    capsuleCommitmentId,
    principalSignatureHex: '',
  });
  const signatureHex = atlasSimulationHmacHex(credential.secretUtf8, escSignatureMaterial(unsigned));
  return Object.freeze({
    ...unsigned,
    principalSignatureHex: signatureHex,
  });
}

export function verifyEscSignature(capsule: EconomicSettlementCapsule, credential: EscSigningCredential): boolean {
  if (capsule.principalSignatureHex.length === 0) {
    return false;
  }
  return atlasSimulationVerifyHmac(credential.secretUtf8, escSignatureMaterial(capsule), capsule.principalSignatureHex);
}