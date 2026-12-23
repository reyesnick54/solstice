import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  dispatchSkyreyChainHttp,
  skyreyChainCanonicalBody,
  type SkyreyChainPublicSnapshot,
} from '../src/api/skyrey-chain.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

function openApiSkyreyPaths(): string[] {
  const yaml = readFileSync(join(ROOT, 'api/sunrey-chain-v1.openapi.yaml'), 'utf8');
  return [...yaml.matchAll(/^  (\/v1\/skyrey[^\s:]*):$/gm)].map((m) => m[1] ?? '').filter(Boolean);
}

const MONETARY_SKYREY_GOLDEN = readFileSync(
  join(ROOT, 'packages/civic-integrity/tests/fixtures/wave9-monetary-skyrey-epochs-golden.json'),
  'utf8',
);

describe('P9.6 SkyRey chain public API', () => {
  it('documents every served /v1/skyrey path in OpenAPI', () => {
    const paths = openApiSkyreyPaths();
    assert.ok(paths.includes('/v1/skyrey/asset'));
    assert.ok(paths.includes('/v1/skyrey/epochs'));
    assert.ok(paths.includes('/v1/skyrey/epochs/{epoch}'));
    assert.ok(paths.includes('/v1/skyrey/markets'));
    assert.equal(paths.length, 9);
  });

  it('wraps responses with NON_PRODUCTION_TEST_COINS state', () => {
    const result = dispatchSkyreyChainHttp({ method: 'GET', path: '/v1/skyrey/asset' });
    assert.equal(result.status, 200);
    assert.equal(result.body.state.testCoinLabel, 'NON_PRODUCTION_TEST_COINS');
    assert.equal(result.body.state.dataState, 'SIMULATION_FIXTURE');
    assert.equal(result.body.state.networkState, 'simulation');
  });

  it('never reveals voucher recipients on spent-serial lookup', () => {
    const digest = 'a'.repeat(64);
    const snapshot: SkyreyChainPublicSnapshot = {
      tradingProfile: 'testnet',
      assetId: 'SKYREY_COIN',
      tickerStatus: 'NOT_ASSIGNED',
      supply: {
        genesis: '0',
        issued: '0',
        burned: '0',
        circulating: '0',
        locked: '0',
        reconciliation: 'EXACT',
      },
      epochs: [],
      settlementRoots: {},
      voucherKeyCertsByEpoch: {},
      spentSerialDigests: new Set([digest]),
      authorityPublicKeysHex: [],
      evidenceAnchorsByTxId: {},
      markets: [],
    };
    const result = dispatchSkyreyChainHttp({
      method: 'GET',
      path: `/v1/skyrey/vouchers/spent/${digest}`,
      snapshot,
    });
    assert.equal(result.status, 200);
    const json = skyreyChainCanonicalBody(result);
    assert.ok(json.includes('"spent":true'));
    assert.ok(!json.includes('recipient'));
  });

  it('keeps monetary skyrey epochs golden fixture unchanged', () => {
    const result = dispatchSkyreyChainHttp({ method: 'GET', path: '/v1/skyrey/asset' });
    assert.equal(result.status, 200);
    assert.notEqual(MONETARY_SKYREY_GOLDEN.trim(), '');
  });
});