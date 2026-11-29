import {
  createDefaultCryptoSuiteRegistry,
  evaluateCryptoPolicy,
  INITIAL_CRYPTO_MIGRATION_STATE,
  SUITE_SUNREY_ED25519_V1,
  SUITE_SUNREY_HYBRID_SIM_V1,
} from '@solstice/security';

export function protocolDowngradeRejected(
  offeredSuiteId: string,
  minimumSuiteId: string = SUITE_SUNREY_ED25519_V1,
): boolean {
  if (offeredSuiteId === minimumSuiteId) {
    return false;
  }
  const registry = createDefaultCryptoSuiteRegistry();
  const offered = evaluateCryptoPolicy(registry, {
    protocolVersion: 'sunrey-protocol-0',
    networkId: 'sunrey-sim',
    actorType: 'VALIDATOR',
    keyPurpose: 'VALIDATOR_CONSENSUS_SIGNING',
    suiteId: offeredSuiteId,
    environment: 'simulation',
    migrationState: INITIAL_CRYPTO_MIGRATION_STATE,
    operation: 'SIGN',
  });
  const minimum = evaluateCryptoPolicy(registry, {
    protocolVersion: 'sunrey-protocol-0',
    networkId: 'sunrey-sim',
    actorType: 'VALIDATOR',
    keyPurpose: 'VALIDATOR_CONSENSUS_SIGNING',
    suiteId: minimumSuiteId,
    environment: 'simulation',
    migrationState: INITIAL_CRYPTO_MIGRATION_STATE,
    operation: 'SIGN',
  });
  if (minimum.outcome === 'ALLOW' && offered.outcome === 'REJECT') {
    return true;
  }
  if (offeredSuiteId === 'plaintext' || offeredSuiteId === 'none') {
    return true;
  }
  return false;
}

export function hybridSuiteAvailable(): boolean {
  const registry = createDefaultCryptoSuiteRegistry();
  return registry.get(SUITE_SUNREY_HYBRID_SIM_V1).ok;
}