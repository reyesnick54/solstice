import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import type { HeliosRunnerService } from '../service.ts';
import { buildHeliosRunnerHealth, buildHeliosRunnerReadiness } from './health.ts';
import { readEnvKillEngaged } from '../kill-switches.ts';

export type HeliosRunnerHttpOptions = {
  readonly service: HeliosRunnerService;
  readonly log?: (line: string) => void;
};

export function createHeliosRunnerHttpRuntime(options: HeliosRunnerHttpOptions): Server {
  const log = options.log ?? (() => undefined);
  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = req.url ?? '/';
    if (url === '/health' || url === '/healthz') {
      const checkpoint = await options.service.store.getCheckpoint(options.service.runnerId);
      const health = buildHeliosRunnerHealth({
        store: options.service.store,
        tradingPaused: checkpoint?.tradingPaused ?? false,
        shuttingDown: options.service.isShuttingDown(),
      });
      res.writeHead(health.healthy ? 200 : 503, { 'content-type': 'application/json' });
      res.end(JSON.stringify(health));
      return;
    }
    if (url === '/ready' || url === '/readyz') {
      const readiness = buildHeliosRunnerReadiness({
        store: options.service.store,
        shuttingDown: options.service.isShuttingDown(),
      });
      res.writeHead(readiness.ready ? 200 : 503, { 'content-type': 'application/json' });
      res.end(JSON.stringify(readiness));
      return;
    }
    if (url === '/metrics') {
      const metrics = options.service.collectMetrics();
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ...metrics, envKill: readEnvKillEngaged() }));
      return;
    }
    if (url.startsWith('/api/v1/helios/runner/controls') && req.method === 'GET') {
      const switches = options.service.kill.registry.listActive();
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ envKill: readEnvKillEngaged(), active: switches }));
      return;
    }
    if (url === '/api/v1/helios/runner/controls/kill/global' && req.method === 'POST') {
      options.service.activateGlobalKill('api');
      await options.service.runCycle('CRYPTO_15M').catch(() => undefined);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (url.startsWith('/api/v1/helios/runner/controls/kill/strategy/') && req.method === 'POST') {
      const strategyId = decodeURIComponent(url.split('/').pop() ?? '');
      options.service.activateStrategyKill(strategyId, 'api');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, strategyId }));
      return;
    }
    if (url.startsWith('/api/v1/helios/runner/controls/kill/venue/') && req.method === 'POST') {
      const venueId = decodeURIComponent(url.split('/').pop() ?? '');
      options.service.activateVenueKill(venueId, 'api');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, venueId }));
      return;
    }
    res.writeHead(404);
    res.end();
    log(`helios-runner ${req.method} ${url} -> 404`);
  });
}

export async function serveHeliosRunnerHttpRuntime(
  options: HeliosRunnerHttpOptions & { readonly port: number; readonly host?: string },
): Promise<Server> {
  const server = createHeliosRunnerHttpRuntime(options);
  const host = options.host ?? '127.0.0.1';
  await new Promise<void>((resolve) => server.listen(options.port, host, resolve));
  return server;
}