/**
 * Public read-only API for the explorer and dashboard. GET only: nothing here
 * can submit a transaction, and validator ports are never exposed.
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import { COIN_DOMAINS, DATABASE_SOURCES, DATASETS, readDatabases, SOURCES, type WorldDataStore } from '@solstice/sunrey-chain/world-data';
import type { ChainReply } from './chain-client.ts';

/** Live sources first, then those that exist only as compiled databases. */
const ALL_SOURCES = [...SOURCES, ...DATABASE_SOURCES.filter((s) => !SOURCES.includes(s))];
const DATABASES = readDatabases();

export type GatewayDeps = {
  readonly chain: { read(path: string): Promise<ChainReply> };
  readonly store: WorldDataStore;
  readonly allowedOrigins: readonly string[];
  /** False while open-data collection is switched off for this deployment. */
  readonly collecting: () => boolean;
  readonly now?: () => number;
};

const WINDOW_MS = 10_000;
const MAX_REQUESTS_PER_WINDOW = 120;
const MAX_TRACKED_CLIENTS = 10_000;
const SUMMARY_CACHE_MS = 2_000;
const UNHEALTHY_AFTER_MS = 5 * 60_000;

const HASH = /^[0-9a-f]{64}$/;
const NUMBER = /^\d{1,15}$/;
const ACCOUNT = /^srtst1[a-z2-7]{20,90}$/;
const LABEL = /^[A-Za-z0-9._:,\- ()'’/&]{1,120}$/;

/** Chain routes that pass through, with the only parameters each accepts. */
const CHAIN_ROUTES: Readonly<Record<string, Readonly<Record<string, RegExp>>>> = {
  '/v1/blocks': { before: NUMBER, limit: NUMBER },
  '/v1/block': { height: NUMBER },
  '/v1/tx': { id: HASH },
  '/v1/anchors': { coin: /^(SUNREY|MOONREY|SKYREY)_COIN$/, skip: NUMBER, limit: NUMBER },
  '/v1/anchor': { batch: HASH },
  '/v1/account': { id: ACCOUNT, limit: NUMBER },
  '/v1/validators': {},
};

class BadRequest extends Error {}

export function createGateway(deps: GatewayDeps): Server {
  const now = deps.now ?? Date.now;
  const clients = new Map<string, { windowStart: number; count: number }>();
  const startedAt = now();
  let lastAdvancing = startedAt;
  let cached: { at: number; value: Promise<Record<string, unknown>> } | null = null;

  function allowed(client: string): boolean {
    const at = now();
    const entry = clients.get(client);
    if (entry === undefined || at - entry.windowStart >= WINDOW_MS) {
      if (clients.size >= MAX_TRACKED_CLIENTS) {
        for (const [key, value] of clients) if (at - value.windowStart >= WINDOW_MS) clients.delete(key);
        if (clients.size >= MAX_TRACKED_CLIENTS) return false;
      }
      clients.set(client, { windowStart: at, count: 1 });
      return true;
    }
    entry.count += 1;
    return entry.count <= MAX_REQUESTS_PER_WINDOW;
  }

  async function chainSummary(): Promise<Record<string, unknown>> {
    const at = now();
    if (cached === null || at - cached.at > SUMMARY_CACHE_MS) {
      const value = deps.chain.read('/v1/summary').then((reply) => reply.body as Record<string, unknown>);
      cached = { at, value };
      value.catch(() => (cached = null));
    }
    const summary = await cached.value;
    if (summary['advancing'] === true) lastAdvancing = now();
    return summary;
  }

  function sources(): unknown {
    const status = new Map(deps.store.statuses().map((s) => [s.datasetId, s]));
    return {
      collecting: deps.collecting(),
      sources: ALL_SOURCES.map((source) => ({
        ...source,
        datasets: [...DATASETS, ...DATABASES].filter((d) => d.sourceId === source.id).map((dataset) => {
          const state = status.get(dataset.datasetId);
          // A compiled database is a fixed edition, so it has no refresh and is never late.
          const refreshMs = 'refreshMs' in dataset ? dataset.refreshMs : null;
          return {
            datasetId: dataset.datasetId,
            title: dataset.title,
            coinDomain: dataset.coinDomain,
            refreshMs,
            observations: state?.observations ?? 0,
            lastSuccessMs: state?.lastSuccessMs ?? null,
            // Messages can carry upstream text; expose only that it failed.
            failing: state?.lastError != null,
            stale: refreshMs !== null && state?.lastSuccessMs != null && now() - state.lastSuccessMs > refreshMs * 3,
          };
        }),
      })),
    };
  }

  function observations(query: URLSearchParams): unknown {
    const text = (name: string, pattern: RegExp): string | undefined => {
      const value = query.get(name);
      if (value === null) return undefined;
      if (!pattern.test(value)) throw new BadRequest(`invalid ${name}`);
      return value;
    };
    const coinDomain = text('coin', /^[A-Z_]+$/);
    if (coinDomain !== undefined && !(COIN_DOMAINS as readonly string[]).includes(coinDomain)) throw new BadRequest('invalid coin');
    const before = text('before', NUMBER);
    const limit = Math.min(Math.max(Number(text('limit', NUMBER) ?? 25), 1), 100);
    return deps.store.observations({
      coinDomain,
      datasetId: text('dataset', LABEL),
      subjectId: text('subject', LABEL),
      before: before === undefined ? undefined : Number(before),
      limit,
    });
  }

  /** One current record per dataset, so a reader sees the breadth of the data and not one long series. */
  function latest(query: URLSearchParams): unknown {
    const coin = query.get('coin');
    if (!(COIN_DOMAINS as readonly (string | null)[]).includes(coin)) throw new BadRequest('invalid coin');
    return { items: deps.store.latest(DATASETS.filter((d) => d.coinDomain === coin).map((d) => d.datasetId)) };
  }

  async function route(url: URL): Promise<ChainReply> {
    if (url.pathname === '/v1/summary') {
      return { status: 200, body: { ...(await chainSummary()), collecting: deps.collecting(), backlog: deps.store.backlog() } };
    }
    if (url.pathname === '/v1/sources') return { status: 200, body: sources() };
    if (url.pathname === '/v1/observations') return { status: 200, body: observations(url.searchParams) };
    if (url.pathname === '/v1/latest') return { status: 200, body: latest(url.searchParams) };
    if (url.pathname === '/v1/proof') {
      const id = url.searchParams.get('id') ?? '';
      if (!HASH.test(id)) throw new BadRequest('invalid id');
      const proof = deps.store.proof(id);
      return proof === null ? { status: 404, body: { error: 'observation not found' } } : { status: 200, body: proof };
    }
    const accepted = Object.hasOwn(CHAIN_ROUTES, url.pathname) ? CHAIN_ROUTES[url.pathname] : undefined;
    if (accepted === undefined) return { status: 404, body: { error: 'unknown route' } };
    const forward = new URLSearchParams();
    for (const [name, pattern] of Object.entries(accepted)) {
      const value = url.searchParams.get(name);
      if (value === null) continue;
      if (!pattern.test(value)) throw new BadRequest(`invalid ${name}`);
      forward.set(name, value);
    }
    return deps.chain.read(`${url.pathname}?${forward.toString()}`);
  }

  async function health(): Promise<ChainReply> {
    try {
      const summary = await chainSummary();
      const stalled = now() - lastAdvancing > UNHEALTHY_AFTER_MS;
      const ok = !stalled && summary['halted'] === null;
      return { status: ok ? 200 : 503, body: { ok, height: summary['height'], advancing: summary['advancing'], halted: summary['halted'] } };
    } catch {
      const starting = now() - lastAdvancing <= UNHEALTHY_AFTER_MS;
      return { status: starting ? 200 : 503, body: { ok: starting, starting } };
    }
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const origin = request.headers.origin;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      Vary: 'Origin',
    };
    if (origin !== undefined && deps.allowedOrigins.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
    const reply = (status: number, body: unknown): void => {
      response.writeHead(status, headers);
      response.end(request.method === 'HEAD' ? undefined : JSON.stringify(body));
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      headers['Allow'] = 'GET, HEAD';
      reply(405, { error: 'read-only API' });
      return;
    }
    const url = new URL(request.url ?? '/', 'http://gateway.local');
    if (url.pathname === '/health') {
      const state = await health();
      reply(state.status, state.body);
      return;
    }
    if (!allowed(clientOf(request))) {
      headers['Retry-After'] = '10';
      reply(429, { error: 'too many requests' });
      return;
    }
    try {
      const result = await route(url);
      reply(result.status, result.body);
    } catch (error) {
      if (error instanceof BadRequest) reply(400, { error: error.message });
      else reply(503, { error: 'the network is not answering' });
    }
  }

  const server = createServer((request, response) => {
    handle(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  server.requestTimeout = 10_000;
  server.headersTimeout = 5_000;
  return server;
}

/**
 * The platform proxy appends the address it saw, so only the last entry can be
 * trusted; earlier ones are whatever the client wrote.
 */
function clientOf(request: IncomingMessage): string {
  const forwarded = request.headers['x-forwarded-for'];
  const chain = (Array.isArray(forwarded) ? forwarded.join(',') : (forwarded ?? '')).split(',');
  return chain.at(-1)?.trim() || (request.socket.remoteAddress ?? 'unknown');
}
