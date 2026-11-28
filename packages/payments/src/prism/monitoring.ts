import type { FirewallBypassSignal } from './firewall-types.ts';

const MAX_SIGNALS = 512;
const bypassSignals: FirewallBypassSignal[] = [];

export function recordFirewallBypassSignal(signal: FirewallBypassSignal): void {
  bypassSignals.push(Object.freeze({ ...signal }));
  if (bypassSignals.length > MAX_SIGNALS) {
    bypassSignals.shift();
  }
}

export function listFirewallBypassSignals(limit = 64): readonly FirewallBypassSignal[] {
  return Object.freeze(bypassSignals.slice(-limit));
}

export function countFirewallBypassSignals(): number {
  return bypassSignals.length;
}

export function resetFirewallMonitoringForTests(): void {
  bypassSignals.length = 0;
}