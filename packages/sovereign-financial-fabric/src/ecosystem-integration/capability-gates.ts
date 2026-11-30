import type { EcosystemCapabilityGateRow, Sff3ActivationTier } from './types.ts';

export function buildEcosystemCapabilityGateMatrix(): readonly EcosystemCapabilityGateRow[] {
  const simulated: Sff3ActivationTier = 'SIMULATED';
  return Object.freeze([
    { subsystem: 'SUNREY_CHAIN', capabilityRef: 'sunrey-chain-consensus', tier: simulated },
    { subsystem: 'LEDGER', capabilityRef: 'ledger', tier: 'IMPLEMENTED' },
    { subsystem: 'EXCHANGE', capabilityRef: 'sunrey-exchange', tier: simulated },
    { subsystem: 'HIN', capabilityRef: 'information-market', tier: simulated },
    { subsystem: 'VAULT', capabilityRef: 'personal-data-vault', tier: simulated },
    { subsystem: 'PEG', capabilityRef: 'personal-economic-graph', tier: simulated },
    { subsystem: 'ATLAS', capabilityRef: 'sunrey-sff3-atlas', tier: simulated },
    { subsystem: 'PRISM', capabilityRef: 'sunrey-sff3-prism', tier: simulated },
    { subsystem: 'NEXUS', capabilityRef: 'sunrey-sff3-nexus', tier: simulated },
    { subsystem: 'INTEGRATION', capabilityRef: 'sunrey-sff3-sovereign-economic-ecosystem-integration', tier: simulated },
    { subsystem: 'PRODUCTION', capabilityRef: 'sunrey-production-launch-freeze', tier: 'PRODUCTION_AUTHORIZED' },
    { subsystem: 'LIVE_RAILS', capabilityRef: 'live-payments', tier: 'PRODUCTION_ACTIVE' },
  ]);
}

export function productionActiveRows(rows: readonly EcosystemCapabilityGateRow[]): readonly EcosystemCapabilityGateRow[] {
  return Object.freeze(rows.filter((row) => row.tier === 'PRODUCTION_ACTIVE'));
}