/**
 * HELIOS venue gateway: real-venue order connectivity for HELIOS, built and
 * tested in simulation. See README.md in this folder.
 */
export { decimalToUnits, mulDivHalfUp, unitsToDecimal, type RoundingMode } from './decimal.ts';
export type { HeliosVenueOrderGateway, VenueBalance, VenueOrderSnapshot, VenueQuote } from './types.ts';
export { OutboxHeliosProviderPort, VenueOrderPump, type PumpReport } from './outbox.ts';
export { KRAKEN_INSTRUMENTS, krakenInstrument, QUOTE_MINOR_DECIMALS, type KrakenInstrument } from './kraken/instruments.ts';
export { encodeKrakenForm, krakenClientOrderId, signKrakenRequest } from './kraken/signing.ts';
export {
  KrakenTransportError,
  type KrakenCredentialSource,
  type KrakenHttpRequest,
  type KrakenHttpResponse,
  type KrakenTransport,
} from './kraken/transport.ts';
export { classifyKrakenErrors, KrakenNonceSource, KrakenRestClient, type KrakenErrorClass } from './kraken/client.ts';
export { KrakenVenueGateway, krakenPriceString, type KrakenPermissionProbe } from './kraken/gateway.ts';
export { SimulatedKrakenExchange, type SimFault, type SimPermission } from './kraken/simulator.ts';
export { KRAKEN_LIVE_CAPABILITY, krakenCredentialsFromEnv, LiveKrakenTransport } from './kraken/live-transport.ts';
export { ALPACA_PAPER_CAPABILITY, AlpacaPaperTransport } from './alpaca/paper-transport.ts';
export { runKrakenReadinessCheck, type ReadinessCheck, type ReadinessReport } from './kraken/readiness.ts';
export {
  DEFAULT_EXPERIMENT_LIMITS,
  evaluateExperimentOrder,
  type ExperimentDecision,
  type ExperimentMode,
  type ExperimentOrderContext,
  type ExperimentRiskLimits,
} from './experiment/policy.ts';
export { ExperimentBook, type BookFill, type BookPosition } from './experiment/book.ts';
export { ALPACA_INSTRUMENTS, alpacaInstrument, type AlpacaInstrument } from './alpaca/instruments.ts';
export { SimulatedAlpacaExchange } from './alpaca/simulator.ts';
export { AlpacaVenueGateway } from './alpaca/gateway.ts';
export { ALPACA_LIVE_CAPABILITY, LiveAlpacaTransport } from './alpaca/live-transport.ts';
export {
  HeliosExperimentDesk,
  type DeskEvent,
  type DeskSnapshot,
  type ExperimentKernelPort,
  type ExperimentProposal,
  type ProposalResult,
} from './experiment/desk.ts';
