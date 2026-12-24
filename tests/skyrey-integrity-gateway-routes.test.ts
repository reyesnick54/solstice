import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CIVIC_INTEGRITY_GATEWAY_ROUTES } from '../packages/civic-integrity/src/api/routes.ts';
import { PUBLIC_ROUTES } from '../packages/sunrey-sdk/src/gateway/server.ts';
import { createCivicIntegrityRoutes } from '../services/api/src/civic-integrity-routes.ts';

describe('SkyRey integrity route catalog (ADR-0057: one surface)', () => {
  const mounted = createCivicIntegrityRoutes({ platformEnvironment: 'SIMULATION', networkState: 'simulation' }).map(
    (route) => `${route.method} ${route.path.replace(/:[A-Za-z]+/g, '{}')}`,
  );

  it('serves every civic integrity operation from the platform API', () => {
    for (const route of CIVIC_INTEGRITY_GATEWAY_ROUTES) {
      const normalized = route.replace(/\{[A-Za-z]+\}/g, '{}');
      assert.ok(mounted.includes(normalized), `${route} is not mounted by services/api`);
    }
  });

  it('does not duplicate the Integrity API on the chain RPC gateway', () => {
    for (const route of PUBLIC_ROUTES) {
      assert.doesNotMatch(route, /\/v1\/integrity\/|\/v1\/civic\//, route);
    }
  });
});
