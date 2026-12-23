import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

import { CIVIC_PLATFORM_OPERATIONS } from '../src/api/contract-routes.ts';

const require = createRequire(import.meta.url);
const { checkApiSpecs } = require('../../../scripts/check-api-specs.mjs') as {
  checkApiSpecs: (root: string) => { findings: string[]; files: number };
};

const ROOT = join(import.meta.dirname, '../../..');
const SPEC = readFileSync(join(ROOT, 'api/sunrey-civic-v1.openapi.yaml'), 'utf8');

describe('Wave 9 civic OpenAPI contract', () => {
  it('parses civic specs', () => {
    const api = checkApiSpecs(ROOT);
    assert.deepEqual(api.findings, []);
    assert.match(SPEC, /openapi: 3\.1\.0/);
  });

  it('documents every platform operation', () => {
    for (const op of CIVIC_PLATFORM_OPERATIONS) {
      assert.ok(SPEC.includes(`operationId: ${op.operationId}`), op.operationId);
    }
  });
});