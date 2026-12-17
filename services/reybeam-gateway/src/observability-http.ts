import type { ServerResponse } from 'node:http';

import { REYBEAM_GATEWAY_METRIC_NAMES } from '@solstice/reybeam';

import { createReyBeamGatewayPlane, reybeamGatewayHealth, type ReyBeamGatewayPlane } from './plane.ts';

export type ReyBeamGatewayObservabilityDispatchResult = Readonly<{
  readonly status: number;
  readonly body: string;
  readonly contentType: string;
}>;

export function dispatchReyBeamGatewayObservabilityRequest(
  plane: ReyBeamGatewayPlane,
  method: string,
  path: string,
): ReyBeamGatewayObservabilityDispatchResult | undefined {
  const normalized = path.split('?')[0] ?? path;
  if (method !== 'GET') {
    return undefined;
  }

  if (
    normalized !== '/health' &&
    normalized !== '/healthz' &&
    normalized !== '/ready' &&
    normalized !== '/readyz' &&
    normalized !== '/metrics'
  ) {
    return undefined;
  }

  plane.observability.metrics.observe('reybeam_gateway_requests_total', 1n, { route: normalized });

  if (normalized === '/health' || normalized === '/healthz') {
    const health = reybeamGatewayHealth(plane);
    return Object.freeze({
      status: health.readyToServe ? 200 : 503,
      contentType: 'application/json; charset=utf-8',
      body: `${JSON.stringify(health)}\n`,
    });
  }

  if (normalized === '/ready' || normalized === '/readyz') {
    const health = reybeamGatewayHealth(plane);
    const ready = health.readyToServe;
    return Object.freeze({
      status: ready ? 200 : 503,
      contentType: 'application/json; charset=utf-8',
      body: `${JSON.stringify({ ready, service: health.service })}\n`,
    });
  }

  const catalog = [...REYBEAM_GATEWAY_METRIC_NAMES];
  const text = plane.observability.metrics.prometheusText();
  return Object.freeze({
    status: 200,
    contentType: 'text/plain; charset=utf-8',
    body: text.length > 0 ? `${text}\n` : `# reybeam-gateway metrics catalog: ${catalog.join(',')}\n`,
  });
}

export function writeObservabilityResponse(
  res: ServerResponse,
  result: ReyBeamGatewayObservabilityDispatchResult,
): void {
  res.statusCode = result.status;
  res.setHeader('content-type', result.contentType);
  res.setHeader('cache-control', 'no-store');
  res.end(result.body);
}

export { createReyBeamGatewayPlane, reybeamGatewayHealth, type ReyBeamGatewayPlane };

/** @deprecated Use {@link dispatchReyBeamGatewayObservabilityRequest}. */
export const dispatchReyBeamGatewayRequest = dispatchReyBeamGatewayObservabilityRequest;