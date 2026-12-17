import assert from 'node:assert/strict';
import { describe, it, beforeEach, afterEach } from 'node:test';

import { createSandboxWorld } from './fixtures.ts';
import { dispatchReybeam, resetReybeamSimulationForTests } from './reybeam.ts';

const HEADERS = Object.freeze({ 'content-type': 'application/json' });

describe('ReyBeam consumer BFF simulation gateway', () => {
  const prev = process.env.SUNREY_REYBEAM_SIMULATION_COMMANDS;

  beforeEach(() => {
    resetReybeamSimulationForTests();
    delete process.env.SUNREY_REYBEAM_SIMULATION_COMMANDS;
  });

  afterEach(() => {
    if (prev === undefined) delete process.env.SUNREY_REYBEAM_SIMULATION_COMMANDS;
    else process.env.SUNREY_REYBEAM_SIMULATION_COMMANDS = prev;
    resetReybeamSimulationForTests();
  });

  it('serves offline-reserve and recent beam read models', () => {
    const principal = createSandboxWorld().personas.basic_verified;
    const reserve = dispatchReybeam(
      { method: 'GET', path: '/api/v1/reybeam/offline-reserve', body: null },
      principal,
      'req_1',
      HEADERS,
    );
    assert.ok(reserve);
    assert.equal(reserve.status, 200);
    const body = reserve.body as Record<string, unknown>;
    assert.equal(body.schema, 'sunrey.consumer.reybeam.offline-reserve.v1');
    assert.equal(body.commandsEnabled, false);

    const beams = dispatchReybeam(
      { method: 'GET', path: '/api/v1/reybeam/beams/recent', body: null },
      principal,
      'req_2',
      HEADERS,
    );
    assert.ok(beams);
    const items = (beams.body as { items: unknown[] }).items;
    assert.ok(items.length >= 1);
  });

  it('refuses beam-payment when simulation commands flag is off', () => {
    const principal = createSandboxWorld().personas.basic_verified;
    const out = dispatchReybeam(
      {
        method: 'POST',
        path: '/api/v1/reybeam/commands/beam-payment',
        body: { amountMinorUnits: '100', currency: 'USD' },
        idempotencyKey: 'idem_off',
      },
      principal,
      'req_3',
      HEADERS,
    );
    assert.ok(out);
    assert.equal(out.status, 403);
  });

  it('accepts simulated beam-payment when flag is on', () => {
    process.env.SUNREY_REYBEAM_SIMULATION_COMMANDS = 'true';
    const principal = createSandboxWorld().personas.basic_verified;
    const out = dispatchReybeam(
      {
        method: 'POST',
        path: '/api/v1/reybeam/commands/beam-payment',
        body: { amountMinorUnits: '500', currency: 'USD', recipientLabel: 'Sim peer' },
        idempotencyKey: 'idem_on',
      },
      principal,
      'req_4',
      HEADERS,
    );
    assert.ok(out);
    assert.equal(out.status, 201);
    const body = out.body as Record<string, unknown>;
    assert.equal(body.state, 'SIMULATED_QUEUED');
    assert.equal(body.simulationOnly, true);
  });
});