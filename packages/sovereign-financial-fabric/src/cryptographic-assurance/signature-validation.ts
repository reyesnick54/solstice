import {
  createDefaultCryptoSuiteRegistry,
  evaluateCryptoPolicy,
  INITIAL_CRYPTO_MIGRATION_STATE,
  SUITE_SUNREY_ED25519_V1,
  isKeyPurpose,
  type KeyPurpose,
} from '@solstice/security';

export type SignatureValidationFailureReason =
  | 'UNSUPPORTED_ALGORITHM'
  | 'INVALID_SIGNATURE'
  | 'INCORRECT_KEY_USAGE'
  | 'INCORRECT_PROTOCOL_DOMAIN'
  | 'INVALID_KEY_VERSION'
  | 'EXPIRED_CREDENTIAL'
  | 'REVOKED_CREDENTIAL'
  | 'UNAUTHORIZED_SIGNING_SCOPE'
  | 'DOWNGRADE_REJECTED';

export type SignatureValidationInput = {
  readonly suiteId: string;
  readonly keyPurpose: string;
  readonly protocolVersion: string;
  readonly operation: 'SIGN' | 'VERIFY';
  readonly keyVersion?: number;
  readonly credentialRevoked?: boolean;
  readonly credentialExpired?: boolean;
};

export type SignatureValidationResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: SignatureValidationFailureReason };

const defaultRegistry = createDefaultCryptoSuiteRegistry();

export function validateSigningScope(input: SignatureValidationInput): SignatureValidationResult {
  if (!isKeyPurpose(input.keyPurpose)) {
    return { ok: false, reason: 'INCORRECT_KEY_USAGE' };
  }
  if (input.credentialRevoked) {
    return { ok: false, reason: 'REVOKED_CREDENTIAL' };
  }
  if (input.credentialExpired) {
    return { ok: false, reason: 'EXPIRED_CREDENTIAL' };
  }
  if (input.keyVersion !== undefined && (!Number.isInteger(input.keyVersion) || input.keyVersion < 1)) {
    return { ok: false, reason: 'INVALID_KEY_VERSION' };
  }
  if (!input.protocolVersion.startsWith('sunrey.')) {
    return { ok: false, reason: 'INCORRECT_PROTOCOL_DOMAIN' };
  }

  if (rejectDowngradeToHmacConsensus(input.keyPurpose, input.suiteId)) {
    return { ok: false, reason: 'DOWNGRADE_REJECTED' };
  }

  const policy = evaluateCryptoPolicy(defaultRegistry, {
    protocolVersion: input.protocolVersion,
    networkId: 'sunrey-sim',
    actorType: 'APPLICATION',
    keyPurpose: input.keyPurpose as KeyPurpose,
    suiteId: input.suiteId,
    environment: 'simulation',
    migrationState: INITIAL_CRYPTO_MIGRATION_STATE,
    operation: input.operation,
  });

  if (policy.outcome === 'REJECT') {
    if (policy.reasonCode === 'UNKNOWN_SUITE' || policy.reasonCode === 'UNKNOWN_ALGORITHM') {
      return { ok: false, reason: 'UNSUPPORTED_ALGORITHM' };
    }
    if (policy.reasonCode === 'DOWNGRADE_REJECTED' || policy.reasonCode === 'HMAC_NOT_CONSENSUS') {
      return { ok: false, reason: 'DOWNGRADE_REJECTED' };
    }
    if (policy.reasonCode === 'PURPOSE_NOT_IN_SUITE') {
      return { ok: false, reason: 'UNAUTHORIZED_SIGNING_SCOPE' };
    }
    return { ok: false, reason: 'INVALID_SIGNATURE' };
  }

  return { ok: true };
}

export function rejectDowngradeToHmacConsensus(keyPurpose: string, suiteId: string): boolean {
  if (
    (keyPurpose === 'VALIDATOR_CONSENSUS_SIGNING' || keyPurpose === 'BLOCK_PROPOSAL_SIGNING') &&
    suiteId.includes('hmac')
  ) {
    return true;
  }
  return false;
}

export const DEFAULT_ALLOWED_SUITE = SUITE_SUNREY_ED25519_V1;