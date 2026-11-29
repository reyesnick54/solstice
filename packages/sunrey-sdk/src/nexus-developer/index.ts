/**
 * Consolidated NEXUS Developer SDK (SFF3-048).
 * Financial mutations remain candidate ActionIntent / PEI paths only — never Execution Authority.
 */

/** Sovereign Economic Identity (SEI) enrollment: import `@solstice/identity/nexus` directly — not re-exported here per SDK dependency policy. */

export {
  NexusMlsMessagingEngine,
  NEXUS_E2E_MESSAGING_CAPABILITY,
  fixtureDeviceCredential,
  fixtureIdentity,
} from '@solstice/sovereign-financial-fabric/nexus/messaging';
export { generateMessagingKeyPair } from '@solstice/sovereign-financial-fabric/nexus/messaging';

export {
  NexusEmpSdk,
  runEmpSimulationScenarios,
  EMP_PROTOCOL_VERSION,
  translateEconomicMessageToActionIntent,
} from '@solstice/sovereign-financial-fabric/nexus/economic-message-protocol';

export {
  createPeiService,
  verifyProofOfEconomicIntent,
  NEXUS_PROOF_OF_ECONOMIC_INTENT_CAPABILITY,
} from '@solstice/sovereign-financial-fabric/nexus/proof-of-economic-intent';

export {
  RelayOperatorRegistry,
  createThreeRelaySandboxNetwork,
  NEXUS_RELAY_FABRIC_CAPABILITY,
} from '@solstice/sovereign-financial-fabric/nexus/relay-fabric';

export {
  NEXUS_INFRASTRUCTURE_RC_CAPABILITY,
  NEXUS_PROTOCOL_SPEC_VERSION,
  negotiateNexusProtocolVersion,
  runNexusProtocolConformanceSuite,
  validateRelayOperatorConfiguration,
  describeThirdPartyRelayIsolation,
} from '@solstice/sovereign-financial-fabric/nexus/infrastructure-release-candidate';

export { NexusDeveloperClient } from './client.ts';
export type { NexusDeveloperClientOptions } from './client.ts';