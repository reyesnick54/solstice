import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createSandboxWorld, sandboxToken } from './fixtures.ts';
import { handleConsumerBff } from './handler.ts';
import { SFF3_PRODUCT_BFF_ROUTES } from './sff3-product-dispatch.ts';

describe('SFF3-054 consumer contract routes', () => {
  it('off-ramp quote route is registered', () => {
    assert.ok(SFF3_PRODUCT_BFF_ROUTES.includes('POST /api/v1/offramp/sales/quote'));
  });

  it('GET product capabilities returns manifest reference', async () => {
    const world = createSandboxWorld();
    const response = await Promise.resolve(
      handleConsumerBff(
        { bff: world.bff, sessions: world.sessions },
        {
          method: 'GET',
          path: '/api/v1/product/capabilities',
          query: {},
          body: {},
          authorization: `Bearer ${sandboxToken('basic_verified')}`,
          requestId: 'contract_test',
        },
      ),
    );
    assert.equal(response.status, 200);
    const body = response.body as { reference?: string };
    assert.equal(body.reference, 'SFF3-054');
  });
});