/**
 * Helios advisory bridge for PRISM payment route optimization research.
 * Deterministic eligibility and scoring remain in packages/payments.
 * This module exposes corridor research signals only; it never issues Execution Authority.
 */

export type HeliosPrismRouteResearchSignal = {
  readonly signalId: string;
  readonly corridorId: string;
  readonly providerId: string;
  readonly topic: 'LATENCY' | 'RELIABILITY' | 'LIQUIDITY' | 'CORRIDOR' | 'COST';
  readonly summary: string;
  readonly advisoryOnly: true;
};

export function heliosPrismRouteResearchSignals(input: {
  readonly corridorId: string;
  readonly providerIds: readonly string[];
}): readonly HeliosPrismRouteResearchSignal[] {
  return Object.freeze(
    input.providerIds.flatMap((providerId) => [
      Object.freeze({
        signalId: `helios:prism:lat:${providerId}`,
        corridorId: input.corridorId,
        providerId,
        topic: 'LATENCY' as const,
        summary: 'Settlement latency forecast available via payments HeliosRouteIntelligencePort',
        advisoryOnly: true,
      }),
      Object.freeze({
        signalId: `helios:prism:rel:${providerId}`,
        corridorId: input.corridorId,
        providerId,
        topic: 'RELIABILITY' as const,
        summary: 'Provider reliability prior; does not override eligibility filters',
        advisoryOnly: true,
      }),
    ]),
  );
}