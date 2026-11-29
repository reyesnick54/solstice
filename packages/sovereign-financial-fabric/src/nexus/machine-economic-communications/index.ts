import { M2M_SIMULATION_POSTURE } from './constants.ts';

export {
  M2M_CAPABILITY_ID,
  M2M_SCHEMA_VERSION,
  M2M_PROTOCOL_VERSION,
  M2M_SIMULATION_POSTURE,
  M2M_COMMUNICATION_PLANES,
  M2M_FORBIDDEN_MESSAGE_EFFECTS,
  type M2mCommunicationPlane,
  type M2mForbiddenMessageEffect,
} from './constants.ts';

export {
  PRODUCTIVE_ASSET_CLASSIFICATIONS,
  ASSET_CLASSIFICATION_DEFAULT_UNITS,
  type ProductiveAssetClassification,
} from './asset-classifications.ts';

export {
  MACHINE_MEASUREMENT_UNITS,
  MACHINE_UNIT_COMPATIBILITY_FAMILIES,
  unitsAreComparable,
  assertUnitCombination,
  type MachineMeasurementUnit,
  type TypedQuantity,
  type UnitConversionModelRef,
} from './units.ts';

export {
  MACHINE_ECONOMIC_MESSAGE_TYPES,
  MACHINE_COMMUNICATION_TYPES,
  PERMITTED_COMMERCIAL_OPERATIONS,
  MACHINE_MESSAGE_TYPE_REGISTRY,
  isMachineEconomicMessageType,
  type MachineEconomicMessageType,
  type MachineCommunicationType,
  type PermittedCommercialOperation,
  type MachineMessageTypeRegistryEntry,
} from './message-types.ts';

export type {
  MachineEconomicCommunicationProfile,
  OperatorCommercialMandate,
  NormalizedMachineTelemetry,
  MachineEconomicStateSlice,
  MachineEconomicMessageEnvelope,
  MachineEconomicMessagePayload,
  DeviceCredentialRef,
  MachineIdentityRef,
  PegIntegrationRef,
  EafObservationInput,
  FutureWorkflowRefs,
} from './types.ts';

export { buildMachineEconomicCommunicationProfile, profileIsActive } from './profile.ts';
export { validateOperatorMandate, mandatePermitsMessage, messageRequiresMandate } from './mandates.ts';
export {
  seedFromDeviceLabel,
  ed25519FromSeed,
  payloadCommitmentMaterial,
  signMachineEconomicEnvelope,
  verifyMachineEconomicEnvelope,
  envelopeBindingFromMessage,
} from './signing.ts';
export { assertEconomicPlaneOnly } from './separation-guards.ts';
export { createReplayTracker, evaluateMessageFreshness, evaluateTelemetryFreshness } from './replay.ts';
export { normalizeMachineTelemetry } from './telemetry.ts';
export {
  createProductiveClaimLedger,
  registerEconomicMessageClaim,
  registerTelemetryClaim,
  economicMessageClaimKey,
} from './deduplication.ts';
export { initialMachineEconomicState, applyEconomicMessageToState } from './economic-state.ts';
export { rotateDeviceCredential, revokeDeviceCredential, reassignOperatorOnProfile } from './credentials.ts';
export { redactSensitiveTelemetry, minimizeEnvelopeForRelay } from './privacy.ts';
export {
  buildPegEvidenceRef,
  buildEafObservationInput,
  empBridgeMessageType,
  futureWorkflowRefsFromEnvelope,
} from './integration.ts';
export * as machineGateway from './gateway/index.ts';
export { validateMachineEconomicMessage } from './validation.ts';
export { createMachineEconomicCommunicationService } from './service.ts';
export { buildOperatorDashboard } from './dashboard.ts';
export { runGpuClusterCommercialSimulation, SIMULATED_MACHINE_ASSETS } from './simulator.ts';
export { runM2mSimulationScenarios, type M2mScenarioResult } from './scenarios.ts';
export {
  FIXTURE_CAPABILITY_AD,
  FIXTURE_NOW,
  FIXTURE_MACHINE_ID,
  fixtureDeviceCredential,
  fixtureGpuClusterProfile,
  fixtureOperatorMandate,
  buildSignedEnvelope,
} from './fixtures.ts';
export { M2M_AUDIT_INVENTORY } from './audit-inventory.ts';

export const NEXUS_MACHINE_ECONOMIC_COMMUNICATIONS_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-nexus-machine-economic-communications',
  family: 'NEXUS' as const,
  schemaVersion: 'sunrey.sff3.nexus-m2m.v1',
  ...M2M_SIMULATION_POSTURE,
  mayControlPhysicalEquipment: false,
  isNotFinancialAuthority: true,
});