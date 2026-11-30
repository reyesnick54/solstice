import { runGpuComputeNegotiationSimulation } from '../agent-negotiation/engine.ts';
import { NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY } from '../productive-capacity/capability.ts';

/**
 * Simulation-only wiring notes for Helios autonomous commerce NEXUS ports.
 * Production orchestration uses packages/platform Helios ports with authority staying in canonical owners.
 */
export function describeHeliosNexusIntegrationWiring(): Readonly<Record<string, string>> {
  const negotiation = runGpuComputeNegotiationSimulation();
  return Object.freeze({
    agentNegotiation: 'packages/sovereign-financial-fabric/src/nexus/agent-negotiation',
    productiveCapacity: NEXUS_PRODUCTIVE_CAPACITY_CAPABILITY.capabilityId,
    verifiedQuotes: String(negotiation.verifiedQuotes),
    requiresAuthorization: String(negotiation.requiresAuthorization),
    heliosAnalyzesOnly: 'true',
  });
}