import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import { REYBEAM_GATEWAY_METRIC_NAMES } from '@solstice/reybeam';
import { createReyBeamGatewayPlane, reybeamGatewayHealth, type ReyBeamGatewayPlane } from './plane.ts';

export type ReyBeamGatewayServerOptions = Readonly<{
  readonly plane?: ReyBeamGatewayPlane;
  readonly killSwitchEngaged?: boolean;
}>;

export type ReyBeamGatewayDispatchResult = Readonly<{
  readonly status: number;
  readonly body: string;
  readonly contentType: string;
}>;

function writeJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = `${JSON.stringify(payload)}\n`;
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(body);
}

export function dispatchReyBeamGatewayRequest(
  plane: ReyBeamGatewayPlane,
  method: string,
  path: string,
): ReyBeamGatewayDispatchResult {
  const normalized = path.split('?')[0] ?? path;
  if (method !== 'GET') {
    plane.observability.metrics.observe('reybeam_gateway_request_errors_total', 1n, { route: normalized });
    return Object.freeze({
      status: 405,
      contentType: 'application/json; charset=utf-8',
      body: `${JSON.stringify({ error: 'METHOD_NOT_ALLOWED' })}\n`,
    });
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

  if (normalized === '/metrics') {
    const catalog = [...REYBEAM_GATEWAY_METRIC_NAMES];
    const text = plane.observability.metrics.prometheusText();
    return Object.freeze({
      status: 200,
      contentType: 'text/plain; charset=utf-8',
      body: text.length > 0 ? `${text}\n` : `# reybeam-gateway metrics catalog: ${catalog.join(',')}\n`,
    });
  }

  plane.observability.metrics.observe('reybeam_gateway_request_errors_total', 1n, { route: normalized });
  return Object.freeze({
    status: 404,
    contentType: 'application/json; charset=utf-8',
    body: `${JSON.stringify({ error: 'NOT_FOUND' })}\n`,
  });
}

export function createReyBeamGatewayServer(options: ReyBeamGatewayServerOptions = {}): {
  readonly server: Server;
  readonly plane: ReyBeamGatewayPlane;
} {
  const plane = options.plane ?? createReyBeamGatewayPlane(options.killSwitchEngaged === true);
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const method = req.method ?? 'GET';
    const path = req.url ?? '/';
    const result = dispatchReyBeamGatewayRequest(plane, method, path);
    res.statusCode = result.status;
    res.setHeader('content-type', result.contentType);
    res.setHeader('cache-control', 'no-store');
    res.end(result.body);
  });
  return Object.freeze({ server, plane });
}

export async function listenReyBeamGateway(
  options: ReyBeamGatewayServerOptions & { readonly port?: number } = {},
): Promise<{ readonly server: Server; readonly port: number; readonly plane: ReyBeamGatewayPlane }> {
  const { server, plane } = createReyBeamGatewayServer(options);
  const port = options.port ?? 0;
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, resolve);
  });
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('reybeam gateway failed to bind');
  }
  return Object.freeze({ server, port: address.port, plane });
}

export { writeJson };