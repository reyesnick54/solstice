/**
 * Default ATLAS harness with two simulated institutions.
 */

import { systemClock } from '../../../config/src/clock.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import { InMemorySecretProvider } from '../../../security/src/secrets.ts';
import { AtlasInstitutionalGateway } from './gateway.ts';
import { InstitutionalRegistry } from './registry.ts';
import { simBankNorthRegistration, simBankSouthRegistration } from './simulator/fixtures.ts';
import { seedSimulatorInstitutions, type SeededSimulatorPair } from './simulator/seed.ts';

export type AtlasHarness = {
  readonly gateway: AtlasInstitutionalGateway;
  readonly secrets: InMemorySecretProvider;
  readonly vault: EvidenceVault;
  readonly simulators: SeededSimulatorPair;
};

export function createAtlasHarness(): AtlasHarness {
  const clock = systemClock;
  const vault = new EvidenceVault(clock);
  const registry = new InstitutionalRegistry();
  const gateway = new AtlasInstitutionalGateway({ registry, vault, clock });

  const nowUtc = clock.now();
  const northReg = gateway.onboardInstitution(simBankNorthRegistration(nowUtc), 'harness-north-onboard');
  const southReg = gateway.onboardInstitution(simBankSouthRegistration(nowUtc), 'harness-south-onboard');
  if (!northReg.ok || !southReg.ok) {
    throw new Error('failed to seed ATLAS institutions');
  }
  gateway.qualifyInstitution(northReg.value.institutionId, 'harness-north-qualify');
  gateway.qualifyInstitution(southReg.value.institutionId, 'harness-south-qualify');

  const northManifest = registry.getManifest(northReg.value.institutionId);
  const southManifest = registry.getManifest(southReg.value.institutionId);
  if (!northManifest || !southManifest) {
    throw new Error('missing institution manifests');
  }
  const simulators = seedSimulatorInstitutions({ north: northManifest, south: southManifest });
  gateway.bindAdapter(simulators.north.adapter);
  gateway.bindAdapter(simulators.south.adapter);

  const secrets = new InMemorySecretProvider('simulation', {
    'atlas/north/api-key': 'simulation-only',
    'atlas/south/api-key': 'simulation-only',
  });

  return Object.freeze({ gateway, secrets, vault, simulators });
}