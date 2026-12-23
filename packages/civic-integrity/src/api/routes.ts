/** Read-only integrity API routes (P9.3). OpenAPI uses `{param}`; platform HTTP uses `:param`. */
export const CIVIC_INTEGRITY_READ_ROUTES = Object.freeze([
  'GET /v1/integrity/claims/{claimId}',
  'GET /v1/integrity/claims/{claimId}/rebuttals',
  'GET /v1/integrity/claims/{claimId}/challenges',
] as const);

export type CivicIntegrityReadRoute = (typeof CIVIC_INTEGRITY_READ_ROUTES)[number];

/** Catalog of civic integrity operations including bootstrap/export on main. */
export const CIVIC_INTEGRITY_PUBLIC_ROUTES = Object.freeze([
  'GET /v1/integrity/bootstrap',
  'GET /v1/integrity/export',
  ...CIVIC_INTEGRITY_READ_ROUTES,
] as const);