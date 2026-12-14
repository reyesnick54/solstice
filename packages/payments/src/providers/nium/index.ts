/**
 * Nium provider for SunRey company treasury payouts (live capability
 * `treasury.payouts.nium`, ADR-0048). See README.md in this folder.
 */
export { isValidIban, minorToDecimal, NIUM_CORRIDORS, niumCorridor, type NiumCorridor } from './corridors.ts';
export {
  NiumTransportError,
  type NiumCredentialSource,
  type NiumCredentials,
  type NiumHttpRequest,
  type NiumHttpResponse,
  type NiumTransport,
} from './transport.ts';
export {
  NiumGateway,
  niumExternalId,
  niumStatusToCanonical,
  TERMINAL_CANONICAL,
  type NiumBalance,
  type NiumBeneficiaryInput,
  type NiumBeneficiaryResult,
  type NiumLookupResult,
  type NiumPayoutInput,
  type NiumPayoutResult,
  type NiumPayoutStatus,
} from './gateway.ts';
export { LiveNiumTransport, NIUM_BASE_URLS, NIUM_LIVE_CAPABILITY, niumCredentialsFromEnv } from './live-transport.ts';
export { SimulatedNium, type SimNiumEndpoint, type SimNiumFault } from './simulator.ts';
export { runNiumReadinessCheck, type NiumReadinessCheck } from './readiness.ts';
// The payout service is provider-neutral and lives in ../treasury.
