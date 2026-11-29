export {
  SFF3_FORMAL_CLAIM_LANGUAGE,
  SFF3_FORMAL_NOT_WHOLE_SYSTEM,
  type Sff3CounterexampleReport,
  type Sff3FormalAssuranceReport,
  type Sff3InvariantRegistry,
  type Sff3InventoryRow,
} from './types.ts';
export { loadSff3InvariantRegistry, sff3InvariantRegistryPath } from './registry.ts';
export { buildFormalAssuranceInventory } from './inventory.ts';
export { buildFormalAssuranceReport } from './report.ts';
export { counterexampleFromModelFailure, formatCounterexample } from './counterexample.ts';
export { createSff3RuntimeInvariantMonitor, type Sff3RuntimeInvariantMonitor } from './monitor.ts';
export {
  runNativeBalancePropertySequences,
  runSettlementReplayPropertySequences,
} from './property-sequences.ts';
export { runAllSff3FormalModelChecks, modelCheckNativeMonetarySupply } from './models/index.ts';
export { exploreModel, requireVerified, type FormalModel } from './explore.ts';

export const SFF3_FORMAL_ASSURANCE_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-sff3-formal-assurance',
  reference: 'SFF3-055',
  owner: 'packages/sovereign-financial-fabric/src/formal-assurance',
  productionActivated: false,
  environment: 'simulation' as const,
  notWholeSystemVerification: true,
  claimLanguage: 'model checked within stated bounds' as const,
});