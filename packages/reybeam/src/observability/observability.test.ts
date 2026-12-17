import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createReyBeamObservabilityBundle } from './core.ts';
import { assertSafeReyBeamTelemetryRecord } from './privacy.ts';

describe('ReyBeam observability privacy guards', () => {
  it('rejects forbidden memo fields in structured logs', () => {
    assert.throws(() => {
      assertSafeReyBeamTelemetryRecord({ memo: 'hidden' }, 'logs');
    }, /forbidden/);
  });

  it('accepts safe correlation-only log records', () => {
    const bundle = createReyBeamObservabilityBundle();
    assert.doesNotThrow(() => {
      bundle.logs.emit({
        service: 'reybeam-domain',
        severity: 'INFO',
        message: 'phase complete',
        correlationId: 'corr_safe',
        traceId: 'trace_safe',
        requestId: 'req_safe',
        attributes: Object.freeze({ phase: 'kernel_authorization' }),
      });
    });
    assert.equal(bundle.logs.records().length, 1);
  });
});