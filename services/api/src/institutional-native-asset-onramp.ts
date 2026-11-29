/**
 * Institution-facing on-ramp status (simulation). Read-only; no ledger authority.
 */

import { createNativeOnRampOrchestrator } from '@solstice/payments/prism-native-asset-onramp';
import { PlatformApiError } from './errors.ts';
import type { RouteDefinition } from './http.ts';

export function createInstitutionalNativeAssetOnrampRoutes(): readonly RouteDefinition[] {
  const orchestrator = createNativeOnRampOrchestrator();
  return Object.freeze([
    {
      method: 'GET',
      path: '/api/v1/institutional/onramp/purchases/{purchaseId}',
      endpointClass: 'sensitive',
      requiresIdempotency: false,
      handler: async ({ pathParams, headers }) => {
        const institutionId = headers['x-institution-id'] ?? headers['X-Institution-Id'];
        if (typeof institutionId !== 'string') {
          throw new PlatformApiError({
            code: 'AUTHENTICATION_REQUIRED',
            message: 'x-institution-id required',
            category: 'AUTHENTICATION',
            retryable: false,
            httpStatus: 401,
          });
        }
        const purchaseId = pathParams.purchaseId;
        const purchase = orchestrator.getPurchase(purchaseId);
        if (!purchase || purchase.customerId !== institutionId) {
          throw new PlatformApiError({
            code: 'NOT_FOUND',
            message: 'purchase not found',
            category: 'NOT_FOUND',
            retryable: false,
            httpStatus: 404,
          });
        }
        return Object.freeze({
          purchaseId: purchase.purchaseId,
          userState: purchase.userState,
          fundingState: purchase.fundingState,
          targetNativeAsset: purchase.targetNativeAsset,
          nativeDeliveredQuantity: purchase.nativeDeliveredQuantity.toString(),
          capsuleCommitmentId: purchase.capsuleCommitmentId,
          atlasCertificateDigest: purchase.atlasCertificateDigest,
          environment: 'simulation',
          mintsNative: false,
        });
      },
    },
  ]);
}