export {
  ECF_CAPABILITY,
  ECF_CAPABILITY_ID,
  ECF_EVIDENCE_KIND,
  ECF_INCIDENT_EVIDENCE_KIND,
  ECF_ABUSE_REPORT_EVIDENCE_KIND,
  ECF_OBJECT_SCHEMA,
  ECF_PROTOCOL_VERSION,
  ECF_REFERENCE,
  ECF_SCHEMA_VERSION,
  ECF_SECURITY_CLASSIFICATIONS,
  ECF_EVALUATION_LAYERS,
  type EcfSecurityClassification,
  type EcfEvaluationLayer,
} from './constants.ts';

export type {
  EconomicCommunicationSecurityDecision,
  EcfAuthorizedContractRef,
  EcfCommunicationRestrictions,
  EcfCredentialVerificationStatus,
  EcfEconomicPayloadVerificationStatus,
  EcfEvaluationInput,
  EcfEvidenceSealer,
  EcfIdentityContext,
  EcfKernelPort,
  EcfLayerResult,
  EcfRequiredUserAction,
  EcfRequiredVerification,
  EcfRiskClassification,
  EcfRiskEnginePort,
} from './types.ts';

export {
  EconomicCommunicationFirewallService,
  type EconomicCommunicationFirewallOptions,
} from './service.ts';

export {
  type EconomicCounterpartyTrustProfile,
  assessTrustProfile,
  mapTrustToRisk,
} from './trust-profiles.ts';

export { evaluatePromptInjectionGateway, type PromptInjectionGatewayResult } from './prompt-injection-gateway.ts';
export { fileAbuseReport, type EcfAbuseReport } from './abuse-reporting.ts';
export { openEconomicIncident, type EcfIncidentRecord } from './incidents.ts';
export { InMemoryEcfRevocationRegistry, type EcfRevocationRegistry } from './revocation.ts';
export {
  discloseDecisionForProfile,
  sealSecurityDecision,
  type EcfEvidenceDisclosureProfile,
} from './evidence-integration.ts';
export { EcfSecurityMonitor, type EcfSecurityMetricEvent } from './monitoring.ts';
export { runEcfAdversarialScenarios, type EcfScenarioResult } from './scenarios.ts';
export {
  ECF_AUTHORIZED_CONTRACT,
  ECF_FIXTURE_EXPIRES,
  ECF_FIXTURE_NOW,
  ECF_FIXTURE_POLICY,
  ECF_RELAY_SECRET,
  baselineEvaluationInput,
  baselineIdentity,
  baselineRestrictions,
  fixtureBankImpersonationInvoice,
  fixtureRelayEnvelope,
} from './fixtures.ts';