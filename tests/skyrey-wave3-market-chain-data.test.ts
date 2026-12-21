import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  DUAL_ECONOMY_ASSET_IDS,
  NATIVE_ASSET_DESCRIPTORS,
} from '../packages/sunrey-chain/src/protocol/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SkyRey Wave 3 — market and chain data prerequisites', () => {
  it('exports protocol asset descriptors and dual-economy ids', () => {
    assert.ok(NATIVE_ASSET_DESCRIPTORS.SKYREY_COIN);
    assert.deepEqual([...DUAL_ECONOMY_ASSET_IDS], ['SUNREY_COIN', 'MOONREY_COIN']);
  });

  it('documents SkyRey cap route in chain OpenAPI', () => {
    const yaml = readFileSync(join(ROOT, 'api/sunrey-chain-v1.openapi.yaml'), 'utf8');
    assert.match(yaml, /\/v1\/monetary\/emission\/skyrey\/cap:/);
    assert.match(yaml, /\/v1\/monetary\/supply\/skyrey\/epochs:/);
  });
});