import type { PcdSigningCredential } from './types.ts';

export function pcdFixtureCredential(overrides: Partial<PcdSigningCredential> = {}): PcdSigningCredential {
  return Object.freeze({
    credentialId: 'pcd-cred-acme-001',
    principalRef: 'legal-entity:acme-corp',
    signerRef: 'identity:acme-signer',
    keyId: 'key:pcd-sim-001',
    keyVersion: '1',
    secretUtf8: 'pcd-simulation-hmac-secret-042',
    legalEntityRef: 'legal-entity:acme-corp',
    ...overrides,
  });
}