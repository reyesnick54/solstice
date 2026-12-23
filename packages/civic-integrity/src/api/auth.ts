import { isLiveCapabilityActive } from '@solstice/config';

import { SKYREY_LIVE_CAPABILITY_IDS } from '../policy/facts.ts';

export const CIVIC_INTEGRITY_ACCESS_CLASSES = ['PUBLIC_READ', 'DEVELOPER', 'VERIFIER'] as const;
export type CivicIntegrityAccessClass = (typeof CIVIC_INTEGRITY_ACCESS_CLASSES)[number];

export const CIVIC_INTEGRITY_PERMISSIONS = ['CIVIC_INTEGRITY_READ', 'CIVIC_INTEGRITY_EXPORT'] as const;
export type CivicIntegrityPermission = (typeof CIVIC_INTEGRITY_PERMISSIONS)[number];

/** OpenAPI / docs alias → canonical developer permission. */
export const CIVIC_INTEGRITY_SCOPE_ALIASES = Object.freeze({
  'civic:read': 'CIVIC_INTEGRITY_READ',
  'civic:export': 'CIVIC_INTEGRITY_EXPORT',
} as const satisfies Record<string, CivicIntegrityPermission>);

export type CivicIntegrityAuthDecisionCode =
  | 'ALLOWED'
  | 'AUTHENTICATION_REQUIRED'
  | 'WRONG_SCOPE'
  | 'LICENSE_REQUIRED'
  | 'INVALID_REQUEST';

export type CivicIntegrityAuthDecision = Readonly<{
  readonly allowed: boolean;
  readonly code: CivicIntegrityAuthDecisionCode;
  readonly accessClass: CivicIntegrityAccessClass;
  readonly requiredPermission: CivicIntegrityPermission | null;
}>;

export type CivicIntegrityRouteAuthSpec = Readonly<{
  readonly operationId: string;
  readonly method: string;
  readonly path: string;
  readonly accessClass: CivicIntegrityAccessClass;
  readonly requiredPermission: CivicIntegrityPermission | null;
}>;

export function normalizeCivicIntegrityScopes(scopes: readonly string[]): readonly CivicIntegrityPermission[] {
  const out = new Set<CivicIntegrityPermission>();
  for (const raw of scopes) {
    const alias = (CIVIC_INTEGRITY_SCOPE_ALIASES as Record<string, CivicIntegrityPermission | undefined>)[raw];
    if (alias) {
      out.add(alias);
      continue;
    }
    if ((CIVIC_INTEGRITY_PERMISSIONS as readonly string[]).includes(raw)) {
      out.add(raw as CivicIntegrityPermission);
    }
  }
  return Object.freeze([...out]);
}

export function civicIntegrityPermissionGranted(
  granted: readonly string[],
  required: CivicIntegrityPermission,
): boolean {
  const normalized = normalizeCivicIntegrityScopes(granted);
  return normalized.includes(required);
}

export function evaluateCivicIntegrityRouteAuth(input: {
  readonly spec: CivicIntegrityRouteAuthSpec;
  readonly grantedScopes: readonly string[];
  readonly developerAuthenticated: boolean;
}): CivicIntegrityAuthDecision {
  const { spec } = input;
  if (spec.accessClass === 'PUBLIC_READ') {
    return Object.freeze({
      allowed: true,
      code: 'ALLOWED',
      accessClass: spec.accessClass,
      requiredPermission: spec.requiredPermission,
    });
  }

  if (spec.accessClass === 'DEVELOPER') {
    if (!input.developerAuthenticated) {
      return Object.freeze({
        allowed: false,
        code: 'AUTHENTICATION_REQUIRED',
        accessClass: spec.accessClass,
        requiredPermission: spec.requiredPermission,
      });
    }
    if (!spec.requiredPermission || civicIntegrityPermissionGranted(input.grantedScopes, spec.requiredPermission)) {
      return Object.freeze({
        allowed: true,
        code: 'ALLOWED',
        accessClass: spec.accessClass,
        requiredPermission: spec.requiredPermission,
      });
    }
    return Object.freeze({
      allowed: false,
      code: 'WRONG_SCOPE',
      accessClass: spec.accessClass,
      requiredPermission: spec.requiredPermission,
    });
  }

  return Object.freeze({
    allowed: false,
    code: 'INVALID_REQUEST',
    accessClass: spec.accessClass,
    requiredPermission: spec.requiredPermission,
  });
}

export function civicIntegrityPaidApiAccessActive(liveEnv?: Readonly<Record<string, string | undefined>>): boolean {
  return isLiveCapabilityActive(SKYREY_LIVE_CAPABILITY_IDS.integrityApiPaidAccess, liveEnv);
}

export function civicIntegrityExportAccessDecision(input: {
  readonly grantedScopes: readonly string[];
  readonly developerAuthenticated: boolean;
  readonly liveEnv?: Readonly<Record<string, string | undefined>>;
}): CivicIntegrityAuthDecision {
  const base = evaluateCivicIntegrityRouteAuth({
    spec: {
      operationId: 'getIntegrityExport',
      method: 'GET',
      path: '/v1/integrity/export',
      accessClass: 'DEVELOPER',
      requiredPermission: 'CIVIC_INTEGRITY_EXPORT',
    },
    grantedScopes: input.grantedScopes,
    developerAuthenticated: input.developerAuthenticated,
  });
  if (!base.allowed) {
    return base;
  }
  if (!civicIntegrityPaidApiAccessActive(input.liveEnv)) {
    return Object.freeze({
      allowed: false,
      code: 'LICENSE_REQUIRED',
      accessClass: 'DEVELOPER',
      requiredPermission: 'CIVIC_INTEGRITY_EXPORT',
    });
  }
  return base;
}