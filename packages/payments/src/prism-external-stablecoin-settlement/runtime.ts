import { asUtcInstant } from '../../../domain/src/time.ts';

import { createPrismUniversalRailRuntime, adapterFor } from '../prism-universal-rail/orchestrator.ts';
import type { FinancialRailRecord } from '../prism-universal-rail/types.ts';

import { StablecoinSettlementProviderSimulator } from './simulator.ts';
import type { ExternalStablecoinSettlementAdapter } from './adapter-port.ts';

export type ExternalStablecoinSettlementRuntime = {
  readonly railId: string;
  readonly adapter: ExternalStablecoinSettlementAdapter;
};

export function createExternalStablecoinSettlementRuntime(
  railId = 'prism-sim-stablecoin-fiat-bridge',
): ExternalStablecoinSettlementRuntime | null {
  const runtime = createPrismUniversalRailRuntime();
  const base = adapterFor(runtime, railId);
  if (!base) {
    return null;
  }
  const rail = base.getCapabilities().rail as FinancialRailRecord;
  const adapter = new StablecoinSettlementProviderSimulator(rail, () => asUtcInstant(new Date().toISOString()));
  return Object.freeze({ railId, adapter });
}