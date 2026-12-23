import type { CivicIntegrityRouteAuthSpec } from './auth.ts';

export const CIVIC_INTEGRITY_ROUTE_AUTH_CATALOG = Object.freeze([
  Object.freeze({
    operationId: 'getIntegrityBootstrap',
    method: 'GET',
    path: '/v1/integrity/bootstrap',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegrityExport',
    method: 'GET',
    path: '/v1/integrity/export',
    accessClass: 'DEVELOPER',
    requiredPermission: 'CIVIC_INTEGRITY_EXPORT',
  }),
  Object.freeze({
    operationId: 'getIntegrityClaim',
    method: 'GET',
    path: '/v1/integrity/claims/{claimId}',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'listIntegrityRebuttals',
    method: 'GET',
    path: '/v1/integrity/claims/{claimId}/rebuttals',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'listIntegrityChallenges',
    method: 'GET',
    path: '/v1/integrity/claims/{claimId}/challenges',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
] as const satisfies readonly CivicIntegrityRouteAuthSpec[]);

export function civicIntegrityAuthSpecForPath(
  method: string,
  path: string,
): CivicIntegrityRouteAuthSpec | null {
  const normalizedMethod = method.toUpperCase();
  for (const spec of CIVIC_INTEGRITY_ROUTE_AUTH_CATALOG) {
    if (spec.method === normalizedMethod && spec.path === path) {
      return spec;
    }
  }
  return null;
}