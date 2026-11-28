/**
 * Default ATLAS harness with three independently configured simulated institutions.
 */

import { systemClock } from '../../../config/src/clock.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import { InMemorySecretProvider } from '../../../security/src/secrets.ts';
import { AtlasInstitutionalGateway } from './gateway.ts';
import { InstitutionalRegistry } from './registry.ts';
import {
  simBankNorthRegistration,
  simBankSouthRegistration,
  simBankWestRegistration,
} from './simulator/fixtures.ts';
import { seedMultiInstitutionSimulator, type SeededMultiInstitutionSimulators } from './simulator/seed.ts';

export type AtlasHarness = {
  readonly gateway: AtlasInstitutionalGateway;
  readonly secrets: InMemorySecretProvider;
  readonly vault: EvidenceVault;
  readonly simulators: SeededMultiInstitutionSimulators;
};

export function createAtlasHarness(): AtlasHarness {
  const clock = systemClock;
  const vault = new EvidenceVault(clock);
  const registry = new InstitutionalRegistry();
  const gateway = new AtlasInstitutionalGateway({ registry, vault, clock });

  const nowUtc = clock.now();
  const northReg = gateway.onboardInstitution(simBankNorthRegistration(nowUtc), 'harness-north-onboard');
  const southReg = gateway.onboardInstitution(simBankSouthRegistration(nowUtc), 'harness-south-onboard');
  const westReg = gateway.onboardInstitution(simBankWestRegistration(nowUtc), 'harness-west-onboard');
  if (!northReg.ok || !southReg.ok || !westReg.ok) {
    throw new Error('failed to seed ATLAS institutions');
  }
  gateway.qualifyInstitution(northReg.value.institutionId, 'harness-north-qualify');
  gateway.qualifyInstitution(southReg.value.institutionId, 'harness-south-qualify');
  gateway.qualifyInstitution(westReg.value.institutionId, 'harness-west-qualify');

  const northManifest = registry.getManifest(northReg.value.institutionId);
  const southManifest = registry.getManifest(southReg.value.institutionId);
  const westManifest = registry.getManifest(westReg.value.institutionId);
  if (!northManifest || !southManifest || !westManifest) {
    throw new Error('missing institution manifests');
  }
  const simulators = seedMultiInstitutionSimulator({
    north: northManifest,
    south: southManifest,
    west: westManifest,
  });
  gateway.bindAdapter(simulators.north.adapter);
  gateway.bindAdapter(simulators.south.adapter);
  gateway.bindAdapter(simulators.west.adapter);

  const secrets = new InMemorySecretProvider('simulation', {
    'atlas/north/api-key': 'simulation-only-north',
    'atlas/south/api-key': 'simulation-only-south',
    'atlas/west/api-key': 'simulation-only-west',
  });

  return Object.freeze({ gateway, secrets, vault, simulators });
}