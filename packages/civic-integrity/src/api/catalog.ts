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
    operationId: 'listIntegritySubjects',
    method: 'GET',
    path: '/v1/integrity/subjects',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegritySubject',
    method: 'GET',
    path: '/v1/integrity/subjects/:id',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'listIntegritySources',
    method: 'GET',
    path: '/v1/integrity/sources',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegritySource',
    method: 'GET',
    path: '/v1/integrity/sources/:id',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegritySnapshot',
    method: 'GET',
    path: '/v1/integrity/snapshots/:id',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegrityEvidenceBatch',
    method: 'GET',
    path: '/v1/integrity/evidence-batches/:root',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegrityGraphNode',
    method: 'GET',
    path: '/v1/integrity/graph/nodes/:id',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'listIntegrityGraphEdges',
    method: 'GET',
    path: '/v1/integrity/graph/edges',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'listIntegrityCommitments',
    method: 'GET',
    path: '/v1/integrity/commitments',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegrityCommitment',
    method: 'GET',
    path: '/v1/integrity/commitments/:id',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegrityClaim',
    method: 'GET',
    path: '/v1/integrity/claims/:id',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegrityGateDecision',
    method: 'GET',
    path: '/v1/integrity/gate-decisions/:claimId',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'listIntegrityRebuttals',
    method: 'GET',
    path: '/v1/integrity/rebuttals',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'listIntegrityChallenges',
    method: 'GET',
    path: '/v1/integrity/challenges',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegritySubjectDomainMeasures',
    method: 'GET',
    path: '/v1/integrity/measures/subjects/:subjectId/domains/:domainId',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'listIntegrityMeasureLenses',
    method: 'GET',
    path: '/v1/integrity/measures/lenses',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'listIntegrityBoardDecisions',
    method: 'GET',
    path: '/v1/integrity/measures/board-decisions',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegrityMeasureCoverage',
    method: 'GET',
    path: '/v1/integrity/measures/coverage/:subjectId/:domainId',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
  Object.freeze({
    operationId: 'getIntegrityMeasureTrace',
    method: 'GET',
    path: '/v1/integrity/measures/traces/:resultDigest',
    accessClass: 'PUBLIC_READ',
    requiredPermission: null,
  }),
] as const satisfies readonly CivicIntegrityRouteAuthSpec[]);

export function civicIntegrityAuthSpecForPath(
  method: string,
  pathTemplate: string,
): CivicIntegrityRouteAuthSpec | null {
  const normalizedMethod = method.toUpperCase();
  for (const spec of CIVIC_INTEGRITY_ROUTE_AUTH_CATALOG) {
    if (spec.method !== normalizedMethod) {
      continue;
    }
    const templateParts = spec.path.split('/').filter((part) => part.length > 0);
    const pathParts = pathTemplate.split('/').filter((part) => part.length > 0);
    if (templateParts.length !== pathParts.length) {
      continue;
    }
    let matches = true;
    for (let i = 0; i < templateParts.length; i += 1) {
      const expected = templateParts[i] ?? '';
      const actual = pathParts[i] ?? '';
      if (expected.startsWith(':')) {
        continue;
      }
      if (expected !== actual) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return spec;
    }
  }
  return null;
}