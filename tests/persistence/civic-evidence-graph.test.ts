import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runCegStoreContractSuite } from '@solstice/civic-integrity/graph';
import { createPgCegStore } from '../../packages/persistence/src/civic-integrity/pg-ceg-store.ts';
import {
  closePersistencePools,
  createPersistencePools,
} from '../../packages/persistence/src/postgres/pools.ts';

import { persistenceAvailable, preparePersistence } from './helpers.ts';

describe('Civic Evidence Graph persistence', () => {
  it('PgCegStore satisfies the shared CEG store contract', async (t) => {
    if (!persistenceAvailable()) {
      t.skip('SUNREY_PERSISTENCE_TEST is not set');
      return;
    }
    const env = await preparePersistence();
    const pools = createPersistencePools(env);
    try {
      await runCegStoreContractSuite(async () => {
        const store = createPgCegStore(pools.customer);
        assert.ok(store);
        return store;
      });
    } finally {
      await closePersistencePools(pools);
    }
  });
});