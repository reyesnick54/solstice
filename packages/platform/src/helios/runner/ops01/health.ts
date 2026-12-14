import { ENVIRONMENT, LIVE_TRADING_ENABLED } from '@solstice/config';

import { HELIOS_RUNNER_SCHEMA } from '../taxonomy.ts';
import type { HeliosRunnerDurableStore } from '../ports.ts';
import type { HeliosRunnerHealth, HeliosRunnerReadiness } from '../types.ts';

export function buildHeliosRunnerHealth(input: {
  readonly store: HeliosRunnerDurableStore;
  readonly tradingPaused: boolean;
  readonly shuttingDown: boolean;
}): HeliosRunnerHealth {
  const notes: string[] = [];
  if (input.shuttingDown) notes.push('graceful shutdown in progress');
  if (input.tradingPaused) notes.push('trading paused');
  if (ENVIRONMENT !== 'simulation') notes.push('ENVIRONMENT must remain simulation');
  if (LIVE_TRADING_ENABLED) notes.push('LIVE_TRADING_ENABLED must remain false');
  const healthy =
    input.store.persistenceAvailable && ENVIRONMENT === 'simulation' && !LIVE_TRADING_ENABLED && !input.shuttingDown;
  return Object.freeze({
    schema: HELIOS_RUNNER_SCHEMA,
    healthy,
    persistenceAvailable: input.store.persistenceAvailable,
    tradingPaused: input.tradingPaused,
    notes: Object.freeze(notes),
  });
}

export function buildHeliosRunnerReadiness(input: {
  readonly store: HeliosRunnerDurableStore;
  readonly shuttingDown: boolean;
}): HeliosRunnerReadiness {
  const blockers: string[] = [];
  if (!input.store.persistenceAvailable) blockers.push('persistence unavailable');
  if (input.shuttingDown) blockers.push('shutting down');
  if (LIVE_TRADING_ENABLED) blockers.push('live trading enabled');
  return Object.freeze({
    ready: blockers.length === 0,
    blockers: Object.freeze(blockers),
  });
}