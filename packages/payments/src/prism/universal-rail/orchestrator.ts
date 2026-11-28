import { asUtcInstant } from '../../../../domain/src/time.ts';
import type { UtcInstant } from '../../../../domain/src/time.ts';
import { snapshotFinancialReconciliation } from '../../production-adapters/reconciliation/bridge.ts';
import type { FinancialProviderReconciliationPort } from '../../production-adapters/reconciliation/contract.ts';
import type { FinancialRailAdapter } from './adapter-port.ts';
import { FinancialRailEventStore } from './events.ts';
import { createSimulationFinancialRailRegistry, findRail, type FinancialRailRegistry } from './registry.ts';
import { FinancialRailMetricsCollector } from './metrics.ts';
import { FinancialRailReliabilityGuard } from './reliability.ts';
import { recommendFailoverRail, evaluateRouteEligibility, type RouteEligibilityInput } from './eligibility.ts';
import { SimulatedFinancialRailAdapter } from './simulated-adapter.ts';
import {
  simulationAuthConfig,
  type ProviderAuthConfig,
  type ProviderAuthenticator,
} from '../../rail-auth.ts';
import { assertNoPlaintextCredential } from '../../rail-auth.ts';
import type { FinancialRailInstruction } from './types.ts';

export type PrismUniversalRailRuntime = {
  readonly registry: FinancialRailRegistry;
  readonly events: FinancialRailEventStore;
  readonly metrics: FinancialRailMetricsCollector;
  readonly reliability: FinancialRailReliabilityGuard;
  readonly adapters: ReadonlyMap<string, FinancialRailAdapter>;
};

const SIM_NOW = asUtcInstant('2026-11-28T15:00:00.000Z');

export function createPrismUniversalRailRuntime(
  now: () => UtcInstant = () => SIM_NOW,
): PrismUniversalRailRuntime {
  const registry = createSimulationFinancialRailRegistry();
  const adapters = new Map<string, FinancialRailAdapter>();
  for (const rail of registry.rails) {
    adapters.set(rail.railId, new SimulatedFinancialRailAdapter(rail, now));
  }
  return Object.freeze({
    registry,
    events: new FinancialRailEventStore(),
    metrics: new FinancialRailMetricsCollector(),
    reliability: new FinancialRailReliabilityGuard(now),
    adapters,
  });
}

export function adapterFor(runtime: PrismUniversalRailRuntime, railId: string): FinancialRailAdapter | null {
  return runtime.adapters.get(railId) ?? null;
}

export function providerAuthForRail(providerId: string): ProviderAuthConfig {
  const config = simulationAuthConfig(providerId as never);
  assertNoPlaintextCredential(config);
  return config;
}

export function verifyProviderWebhook(
  authenticator: ProviderAuthenticator,
  config: ProviderAuthConfig,
  payload: string,
  signatureHex: string,
): boolean {
  return authenticator.verifyWebhook(config, payload, signatureHex);
}

export function eligibilityForRail(railId: string, input: RouteEligibilityInput, runtime: PrismUniversalRailRuntime) {
  const rail = findRail(runtime.registry, railId);
  if (!rail) {
    return Object.freeze({ eligible: false as const, reasons: Object.freeze(['rail_not_found']) });
  }
  return evaluateRouteEligibility(rail, input);
}

export function failoverRecommendation(
  runtime: PrismUniversalRailRuntime,
  input: Omit<RouteEligibilityInput, 'providerAvailable'> & { readonly failedRailId: string },
) {
  return recommendFailoverRail(runtime.registry.rails, { ...input, excludeRailId: input.failedRailId });
}

export async function executeAuthorizedPayout(
  runtime: PrismUniversalRailRuntime,
  railId: string,
  instruction: FinancialRailInstruction,
) {
  const adapter = adapterFor(runtime, railId);
  const rail = findRail(runtime.registry, railId);
  if (!adapter || !rail) {
    return { ok: false as const, reason: 'rail_not_found' };
  }
  const limit = runtime.reliability.checkRateLimit(rail.providerId);
  if (limit.tokens <= 0) {
    runtime.metrics.recordOutcome('UNAVAILABLE');
    return { ok: false as const, reason: 'rate_limited' };
  }
  const health = adapter.retrieveProviderHealth();
  if (health.ok && !health.value.available) {
    runtime.metrics.recordOutage();
    runtime.reliability.recordFailure(rail.providerId, 'SERVER_ERROR');
    return { ok: false as const, reason: 'provider_outage' };
  }
  const result = await adapter.initiateAuthorizedPayout(instruction);
  if (result.ok) {
    runtime.metrics.recordOutcome(result.value.classification);
    runtime.reliability.recordSuccess(rail.providerId);
    const recon = await adapter.retrieveReconciliationRecords(instruction.transactionId);
    if (recon.ok) {
      runtime.metrics.recordReconciliation(recon.value.length);
    }
  }
  return { ok: true as const, result };
}

export function atlasReconciliationSnapshot(
  port: FinancialProviderReconciliationPort,
  window: { readonly from: UtcInstant; readonly to: UtcInstant },
) {
  return snapshotFinancialReconciliation(port, window);
}