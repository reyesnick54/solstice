import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import type { ReyBeamGatewayAction } from '@solstice/reybeam';
import { enforceReyBeamGatewayMiddleware, type ReyBeamGatewayMiddlewareDeps } from './middleware.ts';
import { ReyBeamGatewayHttpError } from './errors.ts';
import {
  createReyBeamGatewayPlane,
  dispatchReyBeamGatewayObservabilityRequest,
  writeObservabilityResponse,
  type ReyBeamGatewayPlane,
} from './observability-http.ts';

export type ReyBeamGatewayRoute = {
  readonly method: 'POST';
  readonly path: string;
  readonly action: ReyBeamGatewayAction;
};

export const REYBEAM_GATEWAY_ROUTES: readonly ReyBeamGatewayRoute[] = Object.freeze([
  { method: 'POST', path: '/reybeam/v1/messaging/send', action: 'MESSAGING_SEND' },
  { method: 'POST', path: '/reybeam/v1/mailbox/sync', action: 'MAILBOX_SYNC' },
  { method: 'POST', path: '/reybeam/v1/transfer/propose', action: 'TRANSFER_PROPOSE' },
]);

export type RunningReyBeamGateway = {
  readonly url: string;
  readonly close: () => Promise<void>;
};

export type ReyBeamGatewayServerOptions = Readonly<{
  readonly plane?: ReyBeamGatewayPlane;
  readonly killSwitchEngaged?: boolean;
}>;

export function startReyBeamAdmissionGateway(input: {
  readonly port: number;
  readonly middleware: ReyBeamGatewayMiddlewareDeps;
  readonly host?: string;
  readonly plane?: ReyBeamGatewayPlane;
  readonly killSwitchEngaged?: boolean;
}): Promise<RunningReyBeamGateway> {
  const host = input.host ?? '127.0.0.1';
  const plane =
    input.plane ?? createReyBeamGatewayPlane(input.killSwitchEngaged === true);
  const server: Server = createServer((req, res) => {
    void handle(req, res);
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = (req.method ?? 'GET').toUpperCase();
    const path = new URL(req.url ?? '/', `http://${host}`).pathname;

    const observability = dispatchReyBeamGatewayObservabilityRequest(plane, method, path);
    if (observability !== undefined) {
      writeObservabilityResponse(res, observability);
      return;
    }

    const route = REYBEAM_GATEWAY_ROUTES.find((row) => row.method === method && row.path === path);
    if (!route) {
      if (method !== 'GET') {
        plane.observability.metrics.observe('reybeam_gateway_request_errors_total', 1n, { route: path });
      }
      sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'route not found' } });
      return;
    }

    plane.observability.metrics.observe('reybeam_gateway_requests_total', 1n, { route: path });

    try {
      const rawBody = await readBody(req);
      const body =
        rawBody.length > 0 ? (JSON.parse(rawBody) as Record<string, unknown>) : ({} as Record<string, unknown>);
      const admission = enforceReyBeamGatewayMiddleware(input.middleware, {
        action: route.action,
        headers: {
          authorization: header(req, 'authorization'),
          deviceId: header(req, 'x-solstice-device-id'),
          capability: header(req, 'x-reybeam-agent-capability'),
        },
        untrustedBody: body,
      });
      sendJson(res, 202, {
        accepted: true,
        action: route.action,
        identity_id: admission.identityId,
        device_id: admission.deviceId,
        capability_token_id: admission.capability.tokenId,
      });
    } catch (error) {
      plane.observability.metrics.observe('reybeam_gateway_request_errors_total', 1n, { route: path });
      if (error instanceof ReyBeamGatewayHttpError) {
        const headers: Record<string, string> = {};
        if (error.retryAfterMs !== undefined) {
          headers['retry-after'] = String(Math.ceil(error.retryAfterMs / 1000));
        }
        sendJson(res, error.httpStatus, { error: { code: error.code, message: error.message } }, headers);
        return;
      }
      sendJson(res, 500, { error: { code: 'INTERNAL', message: 'internal error' } });
    }
  }

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(input.port, host, () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('gateway did not bind'));
        return;
      }
      resolve({
        url: `http://${host}:${address.port}`,
        close: () =>
          new Promise((closeResolve, closeReject) => {
            server.close((err) => (err ? closeReject(err) : closeResolve()));
          }),
      });
    });
  });
}

function header(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name];
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {},
): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json',
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}