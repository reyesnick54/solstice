/**
 * SFF3-054 acceptance — product APIs, BFF extensions, enterprise contracts.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import {
  SFF3_PRODUCT_API_CAPABILITY,
  buildProductCapabilityManifest,
  buildSff3ProductApiReadinessReport,
} from '../packages/sovereign-financial-fabric/src/product-apis/index.ts';
import { createSandboxWorld, sandboxToken } from '../services/api/src/consumer/fixtures.ts';
import { handleConsumerBff, CONSUMER_BFF_ROUTES } from '../services/api/src/consumer/handler.ts';
import { SFF3_PRODUCT_BFF_ROUTES } from '../services/api/src/consumer/sff3-product-dispatch.ts';
import { createRoutes } from '../services/api/src/routes.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-054 acceptance — product APIs', () => {
  it('1. simulation posture and canonical documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(SFF3_PRODUCT_API_CAPABILITY.productionActivated, false);
    assert.equal(SFF3_PRODUCT_API_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(existsSync(join(ROOT, 'docs/architecture/chunks/sff3-054-product-apis.json')), true);
    assert.equal(existsSync(join(ROOT, 'docs/architecture/sff-3.0/SFF3-054_PRODUCT_API_READINESS_REPORT.md')), true);
    assert.equal(existsSync(join(ROOT, 'packages/sovereign-financial-fabric/src/product-apis/index.ts')), true);
    assert.equal(existsSync(join(ROOT, 'api/sff3-product-v1.openapi.yaml')), true);
  });

  it('2. product capability manifest', () => {
    const manifest = buildProductCapabilityManifest('2026-11-29T00:00:00.000Z');
    assert.equal(manifest.reference, 'SFF3-054');
    assert.equal(manifest.productionActive, false);
    assert.ok(manifest.capabilities.some((row) => row.family === 'PRISM'));
    assert.ok(manifest.capabilities.some((row) => row.family === 'NEXUS'));
  });

  it('3. readiness report marks production blocked', () => {
    const report = buildSff3ProductApiReadinessReport(ROOT, '2026-11-29T00:00:00.000Z');
    assert.equal(report.readyForProduction, false);
    assert.equal(report.reference, 'SFF3-054');
  });

  it('4. registers Consumer BFF routes', () => {
    for (const route of SFF3_PRODUCT_BFF_ROUTES) {
      assert.ok(CONSUMER_BFF_ROUTES.includes(route), `missing route ${route}`);
    }
  });

  it('5. BFF product capabilities and Helios advisory', async () => {
    const world = createSandboxWorld();
    const runtime = Object.freeze({ bff: world.bff, sessions: world.sessions });
    const auth = `Bearer ${sandboxToken('basic_verified')}`;
    const caps = await Promise.resolve(
      handleConsumerBff(runtime, {
        method: 'GET',
        path: '/api/v1/product/capabilities',
        query: {},
        body: {},
        authorization: auth,
        requestId: 'sff3_054_caps',
      }),
    );
    assert.equal(caps.status, 200);
    const helio = await Promise.resolve(
      handleConsumerBff(runtime, {
        method: 'GET',
        path: '/api/v1/helios/intelligence',
        query: {},
        body: {},
        authorization: auth,
        requestId: 'sff3_054_helios',
      }),
    );
    assert.equal(helio.status, 200);
    const body = helio.body as { advisoryOnly?: boolean };
    assert.equal(body.advisoryOnly, true);
  });

  it('6. platform API exposes product manifest route', () => {
    const routes = createRoutes({
      config: {
        environment: 'simulation',
        deploymentTier: 'development',
        apiBasePath: '/api/v1',
        databaseConfigured: false,
        featureFlags: { testRoutes: false },
      },
      readiness: async () => ({
        ready: true,
        checks: [],
      }),
    });
    assert.ok(routes.some((r) => r.path === '/api/v1/product/capabilities' && r.method === 'GET'));
    assert.ok(routes.some((r) => r.path === '/api/v1/admin/production-activate' && r.method === 'POST'));
  });
});