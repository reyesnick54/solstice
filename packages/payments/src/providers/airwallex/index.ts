/**
 * Airwallex provider for SunRey company treasury payouts (live capability
 * `treasury.payouts.airwallex`, ADR-0048). See README.md in this folder.
 */
export { AIRWALLEX_CORRIDORS, airwallexCorridor, type AirwallexCorridor } from './corridors.ts';
export {
  AirwallexTransportError,
  type AirwallexCredentialSource,
  type AirwallexCredentials,
  type AirwallexHttpRequest,
  type AirwallexHttpResponse,
  type AirwallexTransport,
} from './transport.ts';
export { AirwallexGateway, airwallexRequestId, airwallexStatusToCanonical } from './gateway.ts';
export {
  AIRWALLEX_BASE_URLS,
  AIRWALLEX_LIVE_CAPABILITY,
  airwallexCredentialsFromEnv,
  LiveAirwallexTransport,
} from './live-transport.ts';
export { SimulatedAirwallex, type SimAirwallexEndpoint, type SimAirwallexFault } from './simulator.ts';
export { runAirwallexReadinessCheck, type AirwallexReadinessCheck } from './readiness.ts';
