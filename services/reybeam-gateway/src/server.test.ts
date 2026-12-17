import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { logBlobContainsForbiddenTokens } from '@solstice/reybeam';

import {
  createReyBeamGatewayPlane,
  dispatchReyBeamGatewayRequest,
} from './observability-http.ts';

describe('ReyBeam gateway health and telemetry surfaces', () => {
  it('responds to health and readiness checks', () => {
    const plane = createReyBeamGatewayPlane();
    const health = dispatchReyBeamGatewayRequest(plane, 'GET', '/health');
    assert.ok(health);
    assert.equal(health.status, 200);
    const ready = dispatchReyBeamGatewayRequest(plane, 'GET', '/ready');
    assert.ok(ready);
    assert.equal(ready.status, 200);
  });

  it('returns 503 when kill switch is engaged', () => {
    const plane = createReyBeamGatewayPlane(true);
    const health = dispatchReyBeamGatewayRequest(plane, 'GET', '/healthz');
    assert.ok(health);
    assert.equal(health.status, 503);
    assert.match(health.body, /kill switch engaged/);
  });

  it('exposes metrics without sensitive log fields', () => {
    const plane = createReyBeamGatewayPlane();
    dispatchReyBeamGatewayRequest(plane, 'GET', '/metrics');
    const forbiddenMemo = 'secret-transfer-memo-for-test';
    for (const record of plane.observability.logs.records()) {
      const blob = JSON.stringify(record);
      assert.equal(logBlobContainsForbiddenTokens(blob, [forbiddenMemo, 'message_body', forbiddenMemo]), false);
    }
  });
});