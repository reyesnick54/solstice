/**
 * Identity method selection for NEXUS SEI (simulation).
 * W3C DID Core 1.0 and Verifiable Credentials Data Model 1.1 alignment via
 * existing packages/identity/src/verifiable-credentials — not a second issuer.
 */
export const NEXUS_SEI_IDENTITY_METHOD = Object.freeze({
  method: 'did:web:simulation.sunrey.example' as const,
  didCoreSpec: 'https://www.w3.org/TR/did-core/',
  vcDataModelSpec: 'https://www.w3.org/TR/vc-data-model/',
  presentationProfile: 'SunReyNexusSeiCommunicationCredential v1',
  interoperabilityLimitations: Object.freeze([
    'Simulation trust registry only; no live universal resolver.',
    'Selective disclosure uses fixed claim names; no BBS+ in simulation.',
    'Rotatable communication identifiers are relay-scoped, not global DIDs.',
  ]),
  threatAssumptions: Object.freeze([
    'Relays may cache revocation up to configured TTL; sensitive paths fail closed.',
    'Compromised communication keys cannot sign financial authorization domains.',
    'Directory endpoints reject enumerable contact probes.',
  ]),
});