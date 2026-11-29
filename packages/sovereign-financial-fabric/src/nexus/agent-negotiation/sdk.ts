import { defaultEmpSchemaRegistry } from '../economic-message-protocol/schema-registry.ts';
import { NEGOTIATION_CAPABILITY_ID, NEGOTIATION_PAYLOAD_SCHEMA } from './constants.ts';
import { createAgentCapabilityDiscovery, type AgentCapabilityDiscoveryRegistry } from './discovery.ts';
import { runGpuComputeNegotiationSimulation } from './engine.ts';
import { runNegotiationSimulationScenarios } from './scenarios.ts';
import { runAdversarialNegotiationScenarios } from './adversarial.ts';
import { isNegotiationMessageKind, negotiationKindToEmpType } from './messages.ts';
import type { AgentDiscoveryQuery } from './types.ts';

export const NexusAgentCommerceSdk = Object.freeze({
  capabilityId: NEGOTIATION_CAPABILITY_ID,
  payloadSchema: NEGOTIATION_PAYLOAD_SCHEMA,

  discoverCapabilities(
    registry: AgentCapabilityDiscoveryRegistry,
    query: AgentDiscoveryQuery,
    ctx: { readonly nowUtc: string; readonly manifestSecrets: ReadonlyMap<string, string> },
  ) {
    return createAgentCapabilityDiscovery(registry).search(query, ctx);
  },

  mapNegotiationKindToEmp(messageKind: string) {
    if (!isNegotiationMessageKind(messageKind)) {
      throw new TypeError(`unknown negotiation message kind: ${messageKind}`);
    }
    const empType = negotiationKindToEmpType(messageKind);
    return defaultEmpSchemaRegistry.isCompatible(empType, NEGOTIATION_PAYLOAD_SCHEMA)
      ? empType
      : empType;
  },

  runGpuSimulation() {
    return runGpuComputeNegotiationSimulation();
  },

  runScenarios() {
    return runNegotiationSimulationScenarios();
  },

  runAdversarialScenarios() {
    return runAdversarialNegotiationScenarios();
  },
});

export { runNegotiationSimulationScenarios };
export { runAdversarialNegotiationScenarios };