import type { UtcInstant } from '@solstice/domain';

import { Exec13KillSwitchRegistry } from '../execution-connectivity/exec13/kill-switch.ts';

export type HeliosRunnerKillSwitchView = {
  readonly envKillEngaged: boolean;
  readonly registry: Exec13KillSwitchRegistry;
};

export function readEnvKillEngaged(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.SUNREY_HELIOS_KILL === '1';
}

export function createRunnerKillSwitchView(env: NodeJS.ProcessEnv = process.env): HeliosRunnerKillSwitchView {
  return Object.freeze({
    envKillEngaged: readEnvKillEngaged(env),
    registry: new Exec13KillSwitchRegistry(),
  });
}

export function runnerKillBlocksTrading(view: HeliosRunnerKillSwitchView, input: {
  readonly venueId: string;
  readonly strategyId: string;
}): { readonly blocked: boolean; readonly reasons: readonly string[] } {
  const reasons: string[] = [];
  if (view.envKillEngaged) {
    reasons.push('env:SUNREY_HELIOS_KILL');
  }
  const connectivity = view.registry.evaluateConnectivityState({
    global: true,
    providerId: input.venueId,
    strategyId: input.strategyId,
  });
  if (connectivity.state !== 'NORMAL') {
    reasons.push(...connectivity.reasons);
  }
  return Object.freeze({ blocked: reasons.length > 0, reasons: Object.freeze(reasons) });
}

export function engageGlobalKill(view: HeliosRunnerKillSwitchView, now: UtcInstant, reason: string): void {
  view.registry.activate({
    scope: 'global',
    target: 'GLOBAL',
    mode: 'EXIT_ONLY',
    reason,
    actorKind: 'HUMAN_OPERATOR',
    activatedAt: now,
  });
}

export function engageStrategyKill(
  view: HeliosRunnerKillSwitchView,
  strategyId: string,
  now: UtcInstant,
  reason: string,
): void {
  view.registry.activate({
    scope: 'strategy',
    target: strategyId,
    mode: 'CANCEL_ONLY',
    reason,
    actorKind: 'HUMAN_OPERATOR',
    activatedAt: now,
  });
}

export function engageVenueKill(view: HeliosRunnerKillSwitchView, venueId: string, now: UtcInstant, reason: string): void {
  view.registry.activate({
    scope: 'provider',
    target: venueId,
    mode: 'CANCEL_ONLY',
    reason,
    actorKind: 'HUMAN_OPERATOR',
    activatedAt: now,
  });
}