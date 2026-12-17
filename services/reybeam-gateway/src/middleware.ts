import {
  evaluateReyBeamGatewayAdmission,
  type ReyBeamGatewayAction,
  type ReyBeamGatewayAdmissionSuccess,
  type ReyBeamGatewayKillSwitchPort,
  type ReyBeamGatewayRateLimiter,
} from '@solstice/reybeam';
import type { Clock } from '@solstice/config';
import type { AuthenticationService, AuthenticatedRequestContext } from '@solstice/identity';
import { authenticateRequestMiddleware } from '@solstice/identity';
import { ReyBeamGatewayHttpError, httpStatusForRefusal } from './errors.ts';

export type ReyBeamGatewayMiddlewareDeps = {
  readonly auth: AuthenticationService;
  readonly capabilitySigningSecretUtf8: string;
  readonly revokedCapabilityTokenIds: ReadonlySet<string>;
  readonly killSwitch: ReyBeamGatewayKillSwitchPort;
  readonly rateLimiter: ReyBeamGatewayRateLimiter;
  readonly rateLimitPerMinute: number;
  readonly clock: Clock;
};

export type ReyBeamGatewayRequestHeaders = {
  readonly authorization: string | undefined;
  readonly deviceId: string | undefined;
  readonly capability: string | undefined;
};

export function enforceReyBeamGatewayMiddleware(
  deps: ReyBeamGatewayMiddlewareDeps,
  input: {
    readonly action: ReyBeamGatewayAction;
    readonly headers: ReyBeamGatewayRequestHeaders;
    readonly untrustedBody?: Readonly<Record<string, unknown>>;
  },
): ReyBeamGatewayAdmissionSuccess {
  let authContext: AuthenticatedRequestContext | null = null;
  const token = bearerToken(input.headers.authorization);
  if (token) {
    const authenticated = authenticateRequestMiddleware(deps.auth, token);
    if (authenticated.ok) {
      authContext = authenticated.context;
    }
  }

  const admission = evaluateReyBeamGatewayAdmission({
    action: input.action,
    now: deps.clock.now(),
    auth: {
      authenticated: authContext !== null,
      identityId: authContext?.identityId ?? null,
      sessionDeviceId: authContext?.session.deviceId ?? authContext?.device?.deviceId ?? null,
    },
    presentedDeviceId: input.headers.deviceId ?? null,
    capabilityHeader: input.headers.capability,
    capabilitySigningSecretUtf8: deps.capabilitySigningSecretUtf8,
    revokedCapabilityTokenIds: deps.revokedCapabilityTokenIds,
    killSwitch: deps.killSwitch,
    rateLimiter: deps.rateLimiter,
    rateLimitPerMinute: deps.rateLimitPerMinute,
    ...(input.untrustedBody !== undefined ? { untrustedRequestHints: input.untrustedBody } : {}),
  });

  if (!admission.ok) {
    throw new ReyBeamGatewayHttpError(admission.refusal, httpStatusForRefusal(admission.refusal.code));
  }
  return admission.admission;
}

function bearerToken(authorization: string | undefined): string | undefined {
  if (!authorization) {
    return undefined;
  }
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  return match?.[1];
}