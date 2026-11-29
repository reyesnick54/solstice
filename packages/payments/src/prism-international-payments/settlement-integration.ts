import { bindRouteRecommendationToEscpCapsule } from '../prism-route-optimizer/escp-bridge.ts';
import type { RouteRecommendation } from '../prism-route-optimizer/types.ts';

export type EscAtlasInternationalBinding = {
  readonly escCapsuleCommitmentId: string;
  readonly ascCertificateRef: string | null;
  readonly reconciliationRequired: true;
};

export function bindInternationalPaymentToEscAndAsc(
  recommendation: RouteRecommendation,
): EscAtlasInternationalBinding {
  const capsule = bindRouteRecommendationToEscpCapsule(
    recommendation,
    recommendation.recommendedPath.edges[0]?.providerId ?? 'sim-provider',
  );
  return Object.freeze({
    escCapsuleCommitmentId: capsule.commitmentId,
    ascCertificateRef: null,
    reconciliationRequired: true,
  });
}