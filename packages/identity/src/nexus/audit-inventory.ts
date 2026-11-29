/**
 * SFF3-034 audit map — canonical owners only (read-only inventory).
 */
export const NEXUS_IDENTITY_AUDIT_INVENTORY = Object.freeze({
  humanIdentity: Object.freeze({ owner: 'packages/identity', capability: 'IDENTITY' }),
  institutionalIdentity: Object.freeze({ owner: 'packages/identity/src/production-candidate/kyb.ts', note: 'KYB metadata' }),
  enterpriseIdentity: Object.freeze({ owner: 'packages/identity/src/fine-grained', note: 'enterprise tuples' }),
  aiAgentIdentity: Object.freeze({ owner: 'packages/sunrey-agent/src/institutional-firewall', note: 'ATLAS passport' }),
  deviceIdentity: Object.freeze({ owner: 'packages/identity/src/auth.ts', note: 'RegisteredDevice' }),
  machineProductiveAssetIdentity: Object.freeze({
    owner: 'packages/economic-asset-registry',
    note: 'productive asset nodes',
  }),
  walletIdentity: Object.freeze({ owner: 'packages/identity/src/fine-grained/identity-separation.ts', note: 'WALLET plane' }),
  verifiableCredentials: Object.freeze({ owner: 'packages/identity/src/verifiable-credentials', note: 'VC adapter port' }),
  capabilityTokens: Object.freeze({ owner: 'packages/identity/src/capability.ts', note: 'session capability grants' }),
  identityAttestations: Object.freeze({ owner: 'packages/identity/src/assurance.ts', note: 'authentication assurance' }),
  keyManagement: Object.freeze({ owner: 'packages/security', note: 'KeyProvider simulation' }),
  credentialRevocation: Object.freeze({
    owner: 'packages/human-economic-contribution/src/identity/revocation.ts',
    note: 'HIN economic identity revocation',
  }),
  hinPermissions: Object.freeze({ owner: 'packages/information-market', note: 'HIN rights engine' }),
});