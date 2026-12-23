import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { createRoutes } from './routes.ts';
import { CIVIC_VERIFICATION_ROUTE_OPERATIONS } from './civic-verification-routes.ts';

const ROOT = join(import.meta.dirname, '../../..');

function extractOperations(yaml: string): { method: string; path: string; operationId: string }[] {
  const ops: { method: string; path: string; operationId: string | null }[] = [];
  let currentPath: string | null = null;
  let current: { method: string; path: string; operationId: string | null } | null = null;
  for (const line of yaml.split(/\r?\n/)) {
    const pathMatch = /^  (\/\S+):\s*$/.exec(line);
    if (pathMatch) {
      currentPath = pathMatch[1]!;
      continue;
    }
    const methodMatch = /^    ([a-z]+):\s*$/.exec(line);
    if (methodMatch && currentPath) {
      current = { method: methodMatch[1]!.toUpperCase(), path: currentPath, operationId: null };
      ops.push(current);
      continue;
    }
    const idMatch = /^      operationId:\s*(\S+)\s*$/.exec(line);
    if (idMatch && current) {
      current.operationId = idMatch[1]!;
    }
  }
  return ops.filter((op): op is { method: string; path: string; operationId: string } => op.operationId !== null);
}

describe('P9.5 civic verification OpenAPI contract', () => {
  it('lists the same operations as the platform routes', () => {
    const yaml = readFileSync(join(ROOT, 'api/sunrey-verification-v1.openapi.yaml'), 'utf8');
    const specOps = extractOperations(yaml).map((op) => `${op.method} ${op.path}`);
    const routeOps = createRoutes({
      config: {
        environment: 'simulation',
        host: '127.0.0.1',
        port: 0,
        deploymentTier: 'development',
        allowedOrigins: [],
        allowWildcardCors: false,
        shutdownTimeoutMs: 1000,
        idempotencyTtlSeconds: 60,
        rateLimitPerMinute: 120,
        logLevel: 'info',
        databaseConfigured: false,
        featureFlags: { testRoutes: false, requirePersistenceForReady: false },
        PRODUCTION_READY: false,
      } as never,
      readiness: async () =>
        Object.freeze({
          ready: true,
          productionReady: false as const,
          productionActive: false as const,
          liveConnectivityEnabled: false as const,
          environment: 'simulation' as const,
          checks: Object.freeze([]),
        }),
    })
      .filter((route) => route.path.startsWith('/v1/verification'))
      .map((route) => `${route.method} ${route.path.replace(':epoch', '{epoch}')}`);
    for (const op of CIVIC_VERIFICATION_ROUTE_OPERATIONS) {
      const normalized = `${op.method} ${op.path}`;
      assert.ok(routeOps.includes(normalized.replace(':epoch', '{epoch}')), `route missing for ${normalized}`);
      assert.ok(specOps.includes(normalized), `spec missing for ${normalized}`);
    }
  });
});