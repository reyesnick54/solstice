import type { ReyBeamGatewayRefusal, ReyBeamGatewayRefusalCode } from '@solstice/reybeam';

export class ReyBeamGatewayHttpError extends Error {
  readonly code: ReyBeamGatewayRefusalCode;
  readonly httpStatus: number;
  readonly retryAfterMs?: number;

  constructor(refusal: ReyBeamGatewayRefusal, httpStatus: number) {
    super(refusal.message);
    this.name = 'ReyBeamGatewayHttpError';
    this.code = refusal.code;
    this.httpStatus = httpStatus;
    if (refusal.retryAfterMs !== undefined) {
      this.retryAfterMs = refusal.retryAfterMs;
    }
  }
}

export function httpStatusForRefusal(code: ReyBeamGatewayRefusalCode): number {
  switch (code) {
    case 'AUTH_REQUIRED':
      return 401;
    case 'DEVICE_BINDING_REQUIRED':
    case 'DEVICE_BINDING_MISMATCH':
    case 'CAPABILITY_REQUIRED':
    case 'CAPABILITY_MALFORMED':
    case 'CAPABILITY_SIGNATURE_INVALID':
    case 'CAPABILITY_SUBJECT_MISMATCH':
    case 'CAPABILITY_ACTION_DENIED':
    case 'CAPABILITY_EXPIRED':
    case 'CAPABILITY_REVOKED':
      return 403;
    case 'RATE_LIMITED':
      return 429;
    case 'KILL_SWITCH_ACTIVE':
      return 503;
    default: {
      const exhaustive: never = code;
      return exhaustive;
    }
  }
}