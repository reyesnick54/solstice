/**
 * Cryptographic Asset Registry — SFF 3.0 extensions atop packages/security inventory.
 */

import { CRYPTOGRAPHIC_INVENTORY } from '@solstice/security';

export type PqIntegrationClass =
  | 'STANDARDS_BASED_IMPLEMENTATION'
  | 'EXPERIMENTAL_INTEGRATION'
  | 'INTEROPERABILITY_TESTED'
  | 'INDEPENDENTLY_REVIEWED'
  | 'PRODUCTION_QUALIFIED';

export type CryptographicAssetRecord = {
  readonly id: string;
  readonly algorithm: string;
  readonly library: string;
  readonly libraryVersion: string | null;
  readonly keyType: string;
  readonly securityPurpose: string;
  readonly owningSubsystem: string;
  readonly keyStorage: string;
  readonly keyLifecycle: string;
  readonly supportedProtocolVersion: string;
  readonly threatAssumptions: string;
  readonly migrationCapability: string;
  readonly knownLimitations: string;
  readonly pqIntegrationClass?: PqIntegrationClass;
};

type InventoryRow = (typeof CRYPTOGRAPHIC_INVENTORY)[number];

function inventoryToAssetRecord(row: InventoryRow): CryptographicAssetRecord {
  const libraryVersion =
    'libraryVersion' in row && typeof row.libraryVersion === 'string' ? row.libraryVersion : null;
  const keyLifecycle = 'keyLifecycle' in row ? String(row.keyLifecycle) : 'canonical descriptor';
  const threatAssumptions =
    'quantumExposure' in row ? String(row.quantumExposure) : 'application-dependent';
  const migrationCapability =
    'migrationPriority' in row ? String(row.migrationPriority) : 'coordinated upgrade';

  const base: CryptographicAssetRecord = {
    id: row.id,
    algorithm: row.algorithm,
    library: row.provider,
    libraryVersion,
    keyType: row.purpose,
    securityPurpose: row.purpose,
    owningSubsystem: row.owner,
    keyStorage: 'simulation KeyProvider / future HSM-KMS port',
    keyLifecycle,
    supportedProtocolVersion: 'sunrey-protocol-0',
    threatAssumptions,
    migrationCapability,
    knownLimitations: 'Not production-certified; simulation posture only',
  };

  if (row.algorithm.includes('ML_')) {
    return Object.freeze({ ...base, pqIntegrationClass: 'STANDARDS_BASED_IMPLEMENTATION' });
  }
  return Object.freeze(base);
}

const BASE_RECORDS: readonly CryptographicAssetRecord[] = CRYPTOGRAPHIC_INVENTORY.map(
  inventoryToAssetRecord,
);

export const SFF3_CRYPTOGRAPHIC_EXTENSIONS: readonly CryptographicAssetRecord[] = Object.freeze([
  {
    id: 'nexus-pei-intent-signing',
    algorithm: 'Ed25519 / domain-separated SHA-256 commitments',
    library: 'node:crypto + @solstice/sff-shared-foundations',
    libraryVersion: null,
    keyType: 'ECONOMIC_INTENT_SIGNING',
    securityPurpose: 'Proof of Economic Intent signatures and commitments',
    owningSubsystem: 'packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent',
    keyStorage: 'separate from EXECUTION_AUTHORITY_SIGNING and NEXUS device keys',
    keyLifecycle: 'ACTIVE / DEPRECATED verify',
    supportedProtocolVersion: 'sunrey.sff3.pei.v1',
    threatAssumptions: 'Intent signature forgery; does not grant financial execution',
    migrationCapability: 'hybrid ML-DSA when protocol version bumps',
    knownLimitations: 'PEI ALLOW is not Execution Authority',
  },
  {
    id: 'nexus-ver-receipt-signing',
    algorithm: 'HMAC-SHA256 simulation + Ed25519 suite path',
    library: 'node:crypto',
    libraryVersion: null,
    keyType: 'ECONOMIC_RECEIPT_SIGNING',
    securityPurpose: 'Verified Economic Receipt integrity',
    owningSubsystem: 'packages/sovereign-financial-fabric/src/nexus/verified-economic-receipt',
    keyStorage: 'receipt signing keys isolated from custody',
    keyLifecycle: 'ACTIVE / hiding salt per field',
    supportedProtocolVersion: 'sunrey.sff3.ver.v1',
    threatAssumptions: 'dictionary attacks mitigated via salted hiding commitments',
    migrationCapability: 'ML-DSA for long-lived receipt archives',
    knownLimitations: 'Not withdrawable balance proof',
  },
  {
    id: 'prism-esc-capsule-commitment',
    algorithm: 'domain-separated SHA-256 (ESC_MATERIAL_TERMS_DOMAIN)',
    library: '@solstice/sff-shared-foundations',
    libraryVersion: null,
    keyType: 'SETTLEMENT_CAPSULE_COMMITMENT',
    securityPurpose: 'Economic Settlement Capsule material terms binding',
    owningSubsystem: 'packages/payments/src/prism-economic-settlement-capsule',
    keyStorage: 'commitment-only; signing via PRISM ports',
    keyLifecycle: 'immutable capsule commitment at creation',
    supportedProtocolVersion: 'sunrey.sff3.prism.economic-settlement-capsule.v1',
    threatAssumptions: 'malleability prevented by canonical encoding',
    migrationCapability: 'versioned ESC schema only',
    knownLimitations: 'Reservation is not ledger posting',
  },
  {
    id: 'nexus-mls-messaging-encryption',
    algorithm: 'SUNREY_NEXUS_MLS_SIMULATION_V1 (AES-GCM envelope inside MLS-shaped state)',
    library: 'packages/sovereign-financial-fabric/src/nexus/messaging',
    libraryVersion: null,
    keyType: 'NEXUS_MESSAGING_DEVICE',
    securityPurpose: 'NEXUS end-to-end encrypted economic messaging',
    owningSubsystem: 'packages/sovereign-financial-fabric/src/nexus/messaging',
    keyStorage: 'device-local simulation; not custody HSM',
    keyLifecycle: 'epoch-ordered group keys',
    supportedProtocolVersion: 'sunrey.nexus.messaging.v1',
    threatAssumptions: 'relay-opaque; no RFC 9420 interop claimed',
    migrationCapability: 'OpenMLS binding when independently reviewed',
    knownLimitations: 'Does not provide full MLS TreeKEM PCS in simulation profile',
  },
  {
    id: 'atlas-settlement-certificate',
    algorithm: 'Ed25519 / institutional HMAC simulation',
    library: 'packages/sovereign-financial-fabric/src/atlas',
    libraryVersion: null,
    keyType: 'INSTITUTIONAL_SETTLEMENT_EVIDENCE',
    securityPurpose: 'ATLAS settlement certificate signing',
    owningSubsystem: 'packages/sovereign-financial-fabric/src/atlas',
    keyStorage: 'institutional signing port; separated from user wallet',
    keyLifecycle: 'ACTIVE / ROTATION_PENDING via assurance vocabulary',
    supportedProtocolVersion: 'sunrey.sff3.atlas.v1',
    threatAssumptions: 'certificate replay blocked by correlation IDs',
    migrationCapability: 'hybrid institutional credentials',
    knownLimitations: 'Not legal enforceability',
  },
  {
    id: 'agent-proposal-signing',
    algorithm: 'mandate-bound HMAC; no Execution Authority',
    library: 'packages/sunrey-agent + packages/security',
    libraryVersion: null,
    keyType: 'AGENT_PROPOSAL',
    securityPurpose: 'AgentProposal authenticity (not ActionIntent)',
    owningSubsystem: 'packages/sunrey-agent',
    keyStorage: 'no private keys in model context',
    keyLifecycle: 'narrow mandate scopes only',
    supportedProtocolVersion: 'sunrey.agent.proposal.v1',
    threatAssumptions: 'Agent cannot receive raw custody material',
    migrationCapability: 'ML-DSA agent identity when reviewed',
    knownLimitations: 'ALLOW at Kernel for agents is human-review only',
    pqIntegrationClass: 'EXPERIMENTAL_INTEGRATION',
  },
]);

export const CRYPTOGRAPHIC_ASSET_REGISTRY: readonly CryptographicAssetRecord[] = Object.freeze([
  ...BASE_RECORDS,
  ...SFF3_CRYPTOGRAPHIC_EXTENSIONS,
]);

export function findCryptographicAsset(id: string): CryptographicAssetRecord | undefined {
  return CRYPTOGRAPHIC_ASSET_REGISTRY.find((row) => row.id === id);
}