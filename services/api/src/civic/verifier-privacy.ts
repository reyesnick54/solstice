/**
 * P9.2 / P9.5 — verifier-route privacy profile (no cross-epoch logging or IP rate limits).
 */

import { redactRecord, type StructuredLog } from '../logging.ts';
import type { RateLimitKeys, RateLimitPolicy } from '../rate-limit.ts';

export const VERIFIER_ENDPOINT_CLASS = 'civic-verifier' as const;

export function policyForVerifierEndpoint(perMinute: number): RateLimitPolicy {
  return Object.freeze({
    name: 'verifier',
    dimensions: ['verifierEpoch'] as const,
    perMinute,
  });
}

export type VerifierRateLimitKeys = RateLimitKeys & {
  readonly verifierEpoch?: string;
};

export function verifierRateLimitKeys(input: {
  readonly endpointClass: string;
  readonly verifierEpochPseudonym?: string;
}): VerifierRateLimitKeys {
  if (input.endpointClass !== VERIFIER_ENDPOINT_CLASS) {
    return { endpointClass: input.endpointClass };
  }
  return Object.freeze({
    endpointClass: VERIFIER_ENDPOINT_CLASS,
    ...(input.verifierEpochPseudonym ? { verifierEpoch: input.verifierEpochPseudonym } : {}),
  });
}

const VERIFIER_LOG_STRIP = new Set(['ip', 'userAgent', 'forwardedFor', 'sessionId', 'deviceId', 'clientId']);

export function logVerifierHttpRequest(fields: StructuredLog): StructuredLog {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (VERIFIER_LOG_STRIP.has(key)) {
      continue;
    }
    if (key === 'route' || key === 'method' || key === 'status' || key === 'latencyMs') {
      sanitized[key] = value;
    }
  }
  return redactRecord({
    ...sanitized,
    verifierPrivacyProfile: 'P9.2',
  }) as StructuredLog;
}

export const VERIFIER_RESPONSE_HEADERS = Object.freeze({
  'cache-control': 'no-store',
  'pragma': 'no-cache',
});

export function verifierCorsHeaders(allowOrigin: string | null): Readonly<Record<string, string>> {
  const headers: Record<string, string> = {
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers':
      'authorization,content-type,x-request-id,x-correlation-id',
    'access-control-expose-headers': 'x-request-id,x-correlation-id,x-sunrey-api-version,retry-after',
    'access-control-max-age': '600',
  };
  if (allowOrigin) {
    headers['access-control-allow-origin'] = allowOrigin;
    headers['access-control-allow-credentials'] = 'false';
  }
  return Object.freeze(headers);
}