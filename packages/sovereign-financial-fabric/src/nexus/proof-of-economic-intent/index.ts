export {
  PEI_CAPABILITY_ID,
  PEI_REFERENCE,
  PEI_SCHEMA_VERSION,
  PEI_PROTOCOL_VERSION,
  PEI_SIGNATURE_ALGORITHM,
  PEI_PROOF_CLASSIFICATIONS,
  PEI_CONSUMPTION_MODES,
  PEI_DISCLOSURE_PROFILES,
  type PeiProofClassification,
  type PeiConsumptionMode,
  type PeiDisclosureProfile,
} from './constants.ts';

export * from './sdk.ts';
export * from './types.ts';
export { runPeiIntegratedSandbox, type PeiSandboxRunResult } from './sandbox.ts';
export { bindPeiToEscSlot, correlateEconomicEvidence, type PeiEscBindingSlot } from './integration.ts';
export { PEI_GOLDEN_INTENT_COMMITMENT, PEI_GOLDEN_TERMS_COMMITMENT, PEI_GOLDEN_VECTOR } from './vectors.ts';
export {
  PEI_FIXTURE_NOW,
  PEI_FIXTURE_EXPIRES,
  PEI_FIXTURE_TERMS,
  PEI_FIXTURE_TENANT,
  PEI_FIXTURE_DOMAIN,
  PEI_FIXTURE_AUDIENCE,
  PEI_FIXTURE_COUNTERPARTY,
  PEI_FIXTURE_IDENTITY,
  PEI_FIXTURE_PRINCIPAL,
  PEI_FIXTURE_HIDING_SALT,
  PEI_FIXTURE_INVOICE_PAYLOAD,
  peiFixtureCredential,
} from './fixtures.ts';

export const NEXUS_PROOF_OF_ECONOMIC_INTENT_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-nexus-proof-of-economic-intent',
  family: 'NEXUS' as const,
  reference: 'SFF3-040',
  schemaVersion: 'sunrey.nexus.proof-of-economic-intent.v1',
  environment: 'simulation' as const,
  mayVerifyEconomicIntent: true,
  mayBindToActionIntent: true,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayBypassKernel: false,
  isNotFinancialAuthority: true,
});