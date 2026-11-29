import { HYBRID_REQUIRED_ROLES, type CryptoMigrationState } from '@solstice/security';

export type MigrationNodeId =
  | 'ML_KEM_CONFIDENTIALITY_WRAP'
  | 'ML_DSA_TRANSACTION_SIGNING'
  | 'ML_DSA_VALIDATOR_HYBRID'
  | 'SLH_DSA_GOVERNANCE_DIVERSIFICATION'
  | 'NEXUS_MLS_OPENMLS_BINDING'
  | 'WALLET_CLIENT_UPGRADE'
  | 'CUSTODY_HSM_PQ'
  | 'INSTITUTIONAL_CREDENTIAL_PQ';

export type MigrationDependency = {
  readonly node: MigrationNodeId;
  readonly dependsOn: readonly MigrationNodeId[];
  readonly requiresCoordinated: readonly string[];
  readonly independent: boolean;
  readonly quantumExposure: 'HIGH' | 'MEDIUM' | 'LOW';
};

export const PQC_MIGRATION_DEPENDENCY_GRAPH: readonly MigrationDependency[] = Object.freeze([
  {
    node: 'ML_KEM_CONFIDENTIALITY_WRAP',
    dependsOn: [],
    requiresCoordinated: ['envelope schema version'],
    independent: true,
    quantumExposure: 'HIGH',
  },
  {
    node: 'ML_DSA_TRANSACTION_SIGNING',
    dependsOn: ['WALLET_CLIENT_UPGRADE'],
    requiresCoordinated: ['protocol version', 'wallet migrations'],
    independent: false,
    quantumExposure: 'HIGH',
  },
  {
    node: 'ML_DSA_VALIDATOR_HYBRID',
    dependsOn: [],
    requiresCoordinated: ['validator upgrades', 'height activation', 'governance approval'],
    independent: false,
    quantumExposure: 'HIGH',
  },
  {
    node: 'SLH_DSA_GOVERNANCE_DIVERSIFICATION',
    dependsOn: ['ML_DSA_VALIDATOR_HYBRID'],
    requiresCoordinated: ['governance approval'],
    independent: false,
    quantumExposure: 'MEDIUM',
  },
  {
    node: 'NEXUS_MLS_OPENMLS_BINDING',
    dependsOn: [],
    requiresCoordinated: ['client upgrades', 'relay upgrades', 'partner integration'],
    independent: false,
    quantumExposure: 'HIGH',
  },
  {
    node: 'WALLET_CLIENT_UPGRADE',
    dependsOn: [],
    requiresCoordinated: ['mobile client compatibility'],
    independent: true,
    quantumExposure: 'HIGH',
  },
  {
    node: 'CUSTODY_HSM_PQ',
    dependsOn: ['ML_DSA_TRANSACTION_SIGNING'],
    requiresCoordinated: ['custody changes', 'provider certification'],
    independent: false,
    quantumExposure: 'HIGH',
  },
  {
    node: 'INSTITUTIONAL_CREDENTIAL_PQ',
    dependsOn: [],
    requiresCoordinated: ['partner integration updates', 'governance approval'],
    independent: false,
    quantumExposure: 'MEDIUM',
  },
]);

export const QUANTUM_EXPOSED_SUBSYSTEMS = Object.freeze([
  'long_lived_confidential_financial_information',
  'private_communication_archives',
  'institutional_authentication',
  'long_term_settlement_evidence',
  'native_asset_signing',
  'blockchain_validator_signing',
  'monetary_governance_credentials',
] as const);

export function migrationStatePermitsHybridRoles(state: CryptoMigrationState): boolean {
  return (
    state === 'HYBRID_REQUIRED_SELECTED_ROLES' ||
    state === 'HYBRID_AVAILABLE' ||
    state === 'PQ_PRIMARY'
  );
}

export function hybridRequiredPurposes(): readonly string[] {
  return HYBRID_REQUIRED_ROLES;
}