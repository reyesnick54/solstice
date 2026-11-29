import { createHash } from 'node:crypto';

import type { Money } from '../../../money/src/money.ts';
import type { RouteRecommendation } from './types.ts';

export type EscpRouteCapsuleDraft = {
  readonly schemaVersion: 'SFF_SETTLEMENT_CAPSULE_V1';
  readonly capsuleLabel: string;
  readonly settlementMode: 'SEQUENTIAL';
  readonly legs: readonly {
    readonly legIndex: string;
    readonly direction: 'DEBIT' | 'CREDIT';
    readonly amount: { readonly currency: string; readonly minorUnits: string };
    readonly counterpartyRef: string;
    readonly assetRail: 'SIMULATED_PROVIDER';
  }[];
  readonly routePathId: string;
  readonly recommendationId: string;
  readonly commitmentId: string;
};

export function bindRouteRecommendationToEscpCapsule(
  recommendation: RouteRecommendation,
  providerRef: string,
): EscpRouteCapsuleDraft {
  const source = recommendation.sourceAmount;
  const dest = recommendation.expectedDestinationAmount;
  const legs = Object.freeze([
    Object.freeze({
      legIndex: '0',
      direction: 'DEBIT' as const,
      amount: Object.freeze({
        currency: source.currency,
        minorUnits: source.minorUnits.toString(),
      }),
      counterpartyRef: 'customer_funding',
      assetRail: 'SIMULATED_PROVIDER' as const,
    }),
    Object.freeze({
      legIndex: '1',
      direction: 'CREDIT' as const,
      amount: Object.freeze({
        currency: dest.currency,
        minorUnits: dest.minorUnits.toString(),
      }),
      counterpartyRef: providerRef,
      assetRail: 'SIMULATED_PROVIDER' as const,
    }),
  ]);
  const commitmentId = createHash('sha256')
    .update(
      JSON.stringify({
        legs,
        path: recommendation.recommendedPath.pathId,
        rec: recommendation.recommendationId,
      }),
    )
    .digest('hex');
  return Object.freeze({
    schemaVersion: 'SFF_SETTLEMENT_CAPSULE_V1',
    capsuleLabel: `prism_route_${recommendation.recommendedPath.pathId}`,
    settlementMode: 'SEQUENTIAL',
    legs,
    routePathId: recommendation.recommendedPath.pathId,
    recommendationId: recommendation.recommendationId,
    commitmentId,
  });
}

export function liquidityReservationAmountForRoute(recommendation: RouteRecommendation): Money {
  return recommendation.liquidityRequirement;
}