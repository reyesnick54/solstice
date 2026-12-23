import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CIVIC_INTEGRITY_GATEWAY_ROUTES } from '../packages/civic-integrity/src/api/routes.ts';
import { PUBLIC_ROUTES } from '../packages/sunrey-sdk/src/gateway/server.ts';

describe('SkyRey integrity gateway route catalog', () => {
  it('lists civic integrity operations on the public RPC gateway', () => {
    for (const route of CIVIC_INTEGRITY_GATEWAY_ROUTES) {
      assert.ok(PUBLIC_ROUTES.includes(route as (typeof PUBLIC_ROUTES)[number]), route);
    }
  });
});