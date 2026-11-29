import { validateSigningScope } from './signature-validation.ts';

/** Reproducible negative conformance vectors for assurance CI. */
export const NEGATIVE_SIGNATURE_VECTORS = Object.freeze([
  {
    id: 'reject-unknown-suite',
    input: {
      suiteId: 'unknown-suite-xyz',
      keyPurpose: 'TRANSACTION_SIGNING',
      protocolVersion: 'sunrey.protocol-0',
      operation: 'SIGN' as const,
    },
    expectReason: 'UNSUPPORTED_ALGORITHM',
  },
  {
    id: 'reject-revoked-credential',
    input: {
      suiteId: 'sunrey-ed25519-v1',
      keyPurpose: 'TRANSACTION_SIGNING',
      protocolVersion: 'sunrey.protocol-0',
      operation: 'SIGN' as const,
      credentialRevoked: true,
    },
    expectReason: 'REVOKED_CREDENTIAL',
  },
  {
    id: 'reject-bad-protocol-domain',
    input: {
      suiteId: 'sunrey-ed25519-v1',
      keyPurpose: 'TRANSACTION_SIGNING',
      protocolVersion: 'evil-protocol',
      operation: 'SIGN' as const,
    },
    expectReason: 'INCORRECT_PROTOCOL_DOMAIN',
  },
  {
    id: 'reject-hmac-consensus-downgrade',
    input: {
      suiteId: 'sunrey-app-hmac-v1',
      keyPurpose: 'VALIDATOR_CONSENSUS_SIGNING',
      protocolVersion: 'sunrey.protocol-0',
      operation: 'SIGN' as const,
    },
    expectReason: 'DOWNGRADE_REJECTED',
  },
] as const);

export function runNegativeSignatureVectors(): readonly { readonly id: string; readonly pass: boolean }[] {
  return NEGATIVE_SIGNATURE_VECTORS.map((vector) => {
    const result = validateSigningScope(vector.input);
    const pass = !result.ok && result.reason === vector.expectReason;
    return Object.freeze({ id: vector.id, pass });
  });
}

export function negativeVectorsPass(): boolean {
  return runNegativeSignatureVectors().every((row) => row.pass);
}