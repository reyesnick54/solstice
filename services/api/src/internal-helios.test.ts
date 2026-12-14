import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asJurisdiction } from '@solstice/domain';
import { createSimulationHeliosOperatorDashboard } from '@solstice/platform/helios/operator-dashboard';

import {
  consumerBffRuntimeFromWorld,
  createSandboxWorld,
  sandboxToken,
} from './consumer/fixtures.ts';
import { handleConsumerBff } from './consumer/handler.ts';

function operatorRuntime() {
  const world = createSandboxWorld();
  const runtime = consumerBffRuntimeFromWorld(world);
  const identity = world.runtime.identity.service;
  const provisioned = world.runtime.identity.provisionSimulatedActor({
    actorId: 'actor_helios_operator',
    identityId: 'idn_helios_operator',
    jurisdiction: asJurisdiction('GB'),
    customerId: world.personas.basic_verified.customerId as never,
    capabilities: ['VIEW_ACCOUNT', 'ADMIN_HELIOS'],
    stepUp: true,
  });
  assert.equal(provisioned.ok, true);
  if (!provisioned.ok) {
    throw new Error('provision failed');
  }
  const granted = identity.grantCapability(
    provisioned.value.identityId,
    'ADMIN_HELIOS',
    'IDENTITY_SERVICE',
    'operator_1',
  );
  assert.equal(granted.ok, true);
  const principal = {
    ...world.personas.basic_verified,
    actorId: 'actor_helios_operator',
    identityId: 'idn_helios_operator',
    capabilities: Object.freeze(['VIEW_ACCOUNT', 'ADMIN_HELIOS'] as const),
  };
  const token = 'helios_operator_test_token';
  world.sessions.set(token, principal);
  return {
    runtime: Object.freeze({
      ...runtime,
      heliosOperator: createSimulationHeliosOperatorDashboard(),
    }),
    operatorToken: token,
    customerToken: sandboxToken('basic_verified'),
  };
}

function call(
  runtime: ReturnType<typeof operatorRuntime>['runtime'],
  token: string,
  path: string,
  init: RequestInit & { readonly query?: Record<string, string> } = {},
) {
  const method = init.method ?? 'GET';
  const url = new URL(path, 'http://local');
  const headers = {
    authorization: `Bearer ${token}`,
    ...(init.headers ?? {}),
  };
  const query: Record<string, string> = init.query ?? {};
  for (const [key, value] of url.searchParams.entries()) {
    query[key] = value;
  }
  return handleConsumerBff(runtime, {
    method,
    path: url.pathname,
    query,
    body:
      init.body !== undefined
        ? JSON.parse(typeof init.body === 'string' ? init.body : '')
        : method === 'POST'
          ? {}
          : {},
    authorization: headers.authorization,
    requestId: 'req_helios_operator_test',
  });
}

describe('HELIOS internal operator API', () => {
  it('denies unauthenticated callers', () => {
    const { runtime } = operatorRuntime();
    const res = handleConsumerBff(runtime, {
      method: 'GET',
      path: '/api/v1/internal/helios/status',
      query: {},
      body: {},
      requestId: 'req_unauth',
    });
    assert.equal(res.status, 401);
  });

  it('denies customer sessions without HELIOS_OPERATOR', () => {
    const { runtime, customerToken } = operatorRuntime();
    const res = call(runtime, customerToken, '/api/v1/internal/helios/status');
    assert.equal(res.status, 403);
    const body = res.body as { errorCode: string };
    assert.equal(body.errorCode, 'FORBIDDEN');
  });

  it('returns status with paper labelling for HELIOS_OPERATOR', () => {
    const { runtime, operatorToken } = operatorRuntime();
    const res = call(runtime, operatorToken, '/api/v1/internal/helios/status');
    assert.equal(res.status, 200);
    const body = res.body as {
      schema: string;
      executionLabel?: string;
      desks: readonly { executionLabel: string }[];
      aiSpendToday: { executionLabel: string };
    };
    assert.equal(body.schema, 'sunrey.helios.operator-dashboard.v1');
    assert.equal(body.desks[0]?.executionLabel, 'PAPER');
    assert.equal(body.aiSpendToday.executionLabel, 'PAPER');
  });

  it('paginates orders and fills', () => {
    const { runtime, operatorToken } = operatorRuntime();
    const orders = call(runtime, operatorToken, '/api/v1/internal/helios/orders?pageSize=1');
    assert.equal(orders.status, 200);
    const page = orders.body as { items: unknown[]; hasMore: boolean; nextCursor: string | null };
    assert.equal(page.items.length, 1);
    assert.equal(page.hasMore, false);
  });

  it('requires step-up on kill and records audit on success', () => {
    const { runtime, operatorToken } = operatorRuntime();
    const denied = call(runtime, operatorToken, '/api/v1/internal/helios/kill', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scope: 'GLOBAL', target: 'GLOBAL', reasonCode: 'OPERATOR_MANUAL_HALT' }),
    });
    assert.equal(denied.status, 401);
    const ok = call(runtime, operatorToken, '/api/v1/internal/helios/kill', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        scope: 'GLOBAL',
        target: 'GLOBAL',
        reasonCode: 'OPERATOR_MANUAL_HALT',
        stepUpSatisfied: true,
      }),
    });
    assert.equal(ok.status, 200);
    const body = ok.body as { audit: { kind: string } };
    assert.equal(body.audit.kind, 'KILL_SWITCH_ENGAGED');
    const status = call(runtime, operatorToken, '/api/v1/internal/helios/status');
    const statusBody = status.body as { killSwitches: readonly { killSwitchId: string }[] };
    assert.ok(statusBody.killSwitches.length > 0);
    const rearm = call(runtime, operatorToken, '/api/v1/internal/helios/rearm', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        killSwitchId: statusBody.killSwitches[0]!.killSwitchId,
        reasonCode: 'OPERATOR_MANUAL_HALT',
        stepUpSatisfied: true,
      }),
    });
    assert.equal(rearm.status, 200);
    const rearmBody = rearm.body as { audit: { kind: string } };
    assert.equal(rearmBody.audit.kind, 'KILL_SWITCH_DISENGAGED');
  });
});