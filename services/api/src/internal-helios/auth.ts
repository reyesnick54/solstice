import { assuranceAtLeast, staffRolesFromCapabilities, type AuthenticationAssurance } from '@solstice/identity';
import type { IdentityService } from '@solstice/identity';

import { bffError, type BffErrorEnvelope } from '../consumer/errors.ts';
import type { BffPrincipal } from '../consumer/ports.ts';

export function isHeliosOperatorPrincipal(principal: BffPrincipal): boolean {
  const roles = staffRolesFromCapabilities(principal.capabilities as never);
  return roles.includes('HELIOS_OPERATOR');
}

export function authorizeHeliosOperatorRoute(input: {
  readonly principal: BffPrincipal;
  readonly method: string;
  readonly requestId: string;
  readonly body: unknown;
  readonly identity?: IdentityService;
  readonly authorization?: string;
  readonly mutation: boolean;
}): BffErrorEnvelope | null {
  if (!input.principal.capabilities.includes('ADMIN_HELIOS')) {
    return bffError({
      errorCode: 'FORBIDDEN',
      category: 'AUTHORIZATION',
      message: 'HELIOS_OPERATOR role required',
      retryable: false,
      requestId: input.requestId,
      detailsSafeForClient: { requiredRole: 'HELIOS_OPERATOR' },
    });
  }
  if (!isHeliosOperatorPrincipal(input.principal)) {
    return bffError({
      errorCode: 'FORBIDDEN',
      category: 'AUTHORIZATION',
      message: 'HELIOS_OPERATOR role required',
      retryable: false,
      requestId: input.requestId,
      detailsSafeForClient: { requiredRole: 'HELIOS_OPERATOR' },
    });
  }

  if (!input.mutation) {
    return null;
  }

  const rec =
    input.body && typeof input.body === 'object' && !Array.isArray(input.body)
      ? (input.body as Record<string, unknown>)
      : {};

  if (rec.stepUpSatisfied === true) {
    const strength = sessionStrength(input.identity, input.principal.actorId);
    if (strength && assuranceAtLeast(strength, 'STRONG')) {
      return null;
    }
    return bffError({
      errorCode: 'STEP_UP_REQUIRED',
      category: 'AUTHENTICATION',
      message: 'STRONG step-up session required',
      retryable: false,
      requestId: input.requestId,
      detailsSafeForClient: { code: 'STEP_UP_REQUIRED' },
    });
  }

  return bffError({
    errorCode: 'STEP_UP_REQUIRED',
    category: 'AUTHENTICATION',
    message: 'step-up authentication is required',
    retryable: false,
    requestId: input.requestId,
    detailsSafeForClient: { code: 'STEP_UP_REQUIRED' },
  });
}

function sessionStrength(identity: IdentityService | undefined, actorId: string): AuthenticationAssurance | null {
  if (!identity) {
    return null;
  }
  const session = identity.activeSessionForActor(actorId);
  return session?.authenticationStrength ?? null;
}