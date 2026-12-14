export const HELIOS_RUNNER_SCHEMA = 'sunrey.helios.runner.v1' as const;

export const HELIOS_RUNNER_SCHEDULE_KINDS = [
  'EQUITY_15M',
  'CRYPTO_15M',
  'PUBLIC_DATA',
  'EQUITY_CLOSE_REBALANCE',
] as const;

export type HeliosRunnerScheduleKind = (typeof HELIOS_RUNNER_SCHEDULE_KINDS)[number];

export const HELIOS_RUNNER_VENUE_MODES = ['SIMULATION', 'PAPER', 'LIVE'] as const;
export type HeliosRunnerVenueMode = (typeof HELIOS_RUNNER_VENUE_MODES)[number];

export const DEFAULT_RUNNER_LEASE_MS = 120_000;

export const RUNNER_CYCLE_INTERVAL_MS: Readonly<Record<HeliosRunnerScheduleKind, number>> = Object.freeze({
  EQUITY_15M: 15 * 60_000,
  CRYPTO_15M: 15 * 60_000,
  PUBLIC_DATA: 15 * 60_000,
  EQUITY_CLOSE_REBALANCE: 24 * 60 * 60_000,
});