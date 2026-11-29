export {
  EMP_CAPABILITY_ID,
  EMP_CLASSIFICATIONS,
  EMP_MESSAGE_LIFECYCLE_STATES,
  EMP_PAYLOAD_COMMITMENT_DOMAIN,
  EMP_PROTOCOL_VERSION,
  EMP_SCHEMA_VERSION,
  EMP_SIMULATION_POSTURE,
  EMP_SIGNATURE_DOMAIN,
  type EmpMessageClassification,
  type EmpMessageLifecycleState,
} from './constants.ts';

export {
  ECONOMIC_MESSAGE_TYPE_REGISTRY,
  ECONOMIC_MESSAGE_TYPES,
  isEconomicMessageType,
  isFunctionalMessageType,
  lookupMessageTypeEntry,
  type EconomicMessageType,
  type EconomicMessageTypeRegistryEntry,
  type EmpImplementationTier,
} from './message-type-registry.ts';

export type {
  EmpActionIntentTranslationRequest,
  EmpActionIntentTranslationResult,
  EmpContractNegotiationPayload,
  EmpDataPermissionPayload,
  EmpDecryptedPayload,
  EmpPaymentRequestPayload,
  EmpProductiveCapacityPayload,
  EmpProtocolMoneyAmount,
  EmpReservedPayload,
  EmpSettlementCapsuleReferencePayload,
  EmpSettlementCertificatePayload,
  EmpTextMessagePayload,
  EmpValidationContext,
  EmpValidationResult,
  NexusEmpEncryptedEnvelope,
  NexusEmpRoutingMetadata,
  NexusEconomicMessageEnvelope,
} from './types.ts';

export {
  empEnvelopeCommitmentMaterial,
  empPayloadCommitmentId,
  deriveEmpSignatureBindingDigest,
} from './commitment.ts';

export { classifyEconomicMessage, inferFinancialAuthorityFromMessageText } from './classification.ts';
export { assertEmpLifecycleTransition, isTerminalEmpLifecycle } from './lifecycle.ts';
export { EconomicMessageSchemaRegistry, defaultEmpSchemaRegistry, type EmpPayloadSchemaEntry } from './schema-registry.ts';
export { EconomicMessageValidationEngine, defaultEmpValidationEngine } from './validation-engine.ts';
export { translateEconomicMessageToActionIntent } from './action-intent-translation.ts';
export { evaluateEmpSovereignAssetFirewall, type EmpAssetFirewallDecision, type EmpAssetFirewallInput } from './sovereign-asset-guard.ts';
export { sanitizeEconomicMessageForHelios, type HeliosEmpSanitizationResult } from './helios-safety.ts';
export {
  EMP_UI_PAYMENT_STATES,
  mapEmpClassificationToUiPaymentState,
  type EmpUiPaymentState,
} from './ui-contracts.ts';
export {
  buildNexusEconomicMessageEnvelope,
  routingMetadataFromEnvelope,
  type BuildEmpEnvelopeInput,
} from './builder.ts';
export {
  EMP_FIXTURE_EXPIRES,
  EMP_FIXTURE_NONCE,
  EMP_FIXTURE_NOW,
  FIXTURE_CAPACITY_OFFER,
  FIXTURE_DATA_PERMISSION,
  FIXTURE_INVOICE,
  FIXTURE_PAYMENT_REQUEST,
  FIXTURE_SETTLEMENT_CERTIFICATE,
  FIXTURE_TEXT_MESSAGE,
  buildContractOfferFixture,
} from './fixtures.ts';
export { runEmpSimulationScenarios, type EmpScenarioResult } from './scenarios.ts';
export { NexusEmpSdk } from './sdk.ts';