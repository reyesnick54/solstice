/**
 * Provider authentication abstractions for PRISM universal rails.
 * Reuses canonical SecretReference-only rail auth; no plaintext credentials.
 */

export {
  PROVIDER_AUTH_MECHANISMS,
  simulationAuthConfig,
  SimulationProviderAuthenticator,
  assertNoPlaintextCredential,
  type ProviderAuthConfig,
  type ProviderAuthMechanism,
  type ProviderAuthenticator,
} from '../../rail-auth.ts';

export {
  candidateAuthConfig,
  rotateCandidateCredential,
  CandidateProviderAuthenticator,
  type CandidateProviderAuthConfig,
} from '../../production-candidate/auth.ts';