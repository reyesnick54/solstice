/** Read-only integrity API routes (P9.3). OpenAPI uses `{param}`; platform HTTP uses `:param`. */
export const CIVIC_INTEGRITY_READ_ROUTES = Object.freeze([
  'GET /v1/integrity/claims/{claimId}',
  'GET /v1/integrity/claims/{claimId}/rebuttals',
  'GET /v1/integrity/claims/{claimId}/challenges',
] as const);

export type CivicIntegrityReadRoute = (typeof CIVIC_INTEGRITY_READ_ROUTES)[number];

/** Mutating due-process routes (P9.4). */
export const CIVIC_INTEGRITY_WRITE_ROUTES = Object.freeze([
  'POST /v1/integrity/claims/{claimId}/rebuttals',
  'POST /v1/integrity/claims/{claimId}/challenges',
] as const);

export type CivicIntegrityWriteRoute = (typeof CIVIC_INTEGRITY_WRITE_ROUTES)[number];

/** Claim dossier and due-process routes served by the platform API (services/api). */
export const CIVIC_INTEGRITY_GATEWAY_ROUTES = Object.freeze([
  ...CIVIC_INTEGRITY_READ_ROUTES,
  ...CIVIC_INTEGRITY_WRITE_ROUTES,
] as const);

export type CivicIntegrityGatewayRoute = (typeof CIVIC_INTEGRITY_GATEWAY_ROUTES)[number];

/** Catalog of civic integrity operations including bootstrap/export on the platform API. */
export const CIVIC_INTEGRITY_PUBLIC_ROUTES = Object.freeze([
  'GET /v1/integrity/bootstrap',
  'GET /v1/integrity/export',
  ...CIVIC_INTEGRITY_GATEWAY_ROUTES,
] as const);